/**
 * Testy odesílání e-mailů přes SMTP (1.18.16) — node:test, bez
 * externích závislostí a bez skutečného serveru: mock SMTP běží
 * lokálně (node:net, plain + AUTH) a backend se spouští jako
 * podproces s dočasnou databází, stejně jako v produkci.
 *
 * Ověřuje: konfiguraci z env (vypnuto / částečná / výchozí porty),
 * MIME hlavičky (RFC 2047 předmět, Date, Message-ID, base64 tělo),
 * EHLO + AUTH PLAIN i LOGIN, odmítnutí STARTTLS bez nabídky
 * serveru (heslo nikdy po nešifrovaném spojení), reset hesla
 * e-mailem od požadavku po přihlášení novým heslem, upozornění
 * na ticket/podnět, chování bez SMTP a při chybě SMTP a to, že
 * heslo ani reset token nejsou v logu backendu.
 *
 * Implicitní TLS (465) a skutečný STARTTLS handshake se tu
 * netestují — mock by potřeboval certifikát; ověří se až proti
 * živému Mailcow (NOT_VERIFIED do nasazení).
 */
import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildMessage,
  createMailer,
  encodeHeaderText,
  licenseVerifyLink,
  parseMailConfig,
  resetLink,
  sendMail,
  teacherInviteLink,
  verificationLink,
} from "./server/mail.mjs";
import { DatabaseSync } from "node:sqlite";

const root = dirname(fileURLToPath(import.meta.url));
const SMTP_PASS = "testovaci-heslo-schranky-123";

/** Mock SMTP server: plain, AUTH podle nastavení, zachytí zprávy. */
function startMockSmtp({ auth = "LOGIN PLAIN", advertiseStarttls = false } = {}) {
  const captured = { commands: [], messages: [], authUser: null, authPass: null };
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let buffer = "";
    let dataMode = false;
    let dataBuffer = "";
    let current = null;
    let authStage = null;
    socket.write("220 mock.local ESMTP\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk;
      for (;;) {
        if (dataMode) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end === -1) return;
          dataBuffer += buffer.slice(0, end + 2);
          buffer = buffer.slice(end + 5);
          dataMode = false;
          current.data = dataBuffer;
          captured.messages.push(current);
          current = null;
          dataBuffer = "";
          socket.write("250 OK: zpráva přijata\r\n");
          continue;
        }
        const nl = buffer.indexOf("\r\n");
        if (nl === -1) return;
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 2);
        captured.commands.push(line);

        if (authStage === "login-user") {
          captured.authUser = Buffer.from(line, "base64").toString("utf8");
          authStage = "login-pass";
          socket.write("334 UGFzc3dvcmQ6\r\n");
          continue;
        }
        if (authStage === "login-pass") {
          captured.authPass = Buffer.from(line, "base64").toString("utf8");
          authStage = null;
          socket.write("235 Authentication successful\r\n");
          continue;
        }

        const upper = line.toUpperCase();
        if (upper.startsWith("EHLO") || upper.startsWith("HELO")) {
          const lines = ["250-mock.local"];
          if (advertiseStarttls) lines.push("250-STARTTLS");
          if (auth) lines.push(`250-AUTH ${auth}`);
          lines.push("250 OK");
          socket.write(`${lines.join("\r\n")}\r\n`);
        } else if (upper.startsWith("AUTH PLAIN")) {
          const decoded = Buffer.from(line.slice(11).trim(), "base64").toString("utf8");
          const parts = decoded.split("\0");
          captured.authUser = parts[1] ?? null;
          captured.authPass = parts[2] ?? null;
          socket.write("235 Authentication successful\r\n");
        } else if (upper === "AUTH LOGIN") {
          authStage = "login-user";
          socket.write("334 VXNlcm5hbWU6\r\n");
        } else if (upper.startsWith("MAIL FROM:")) {
          current = { mailFrom: line.slice(10).trim(), rcpts: [], data: "" };
          socket.write("250 OK\r\n");
        } else if (upper.startsWith("RCPT TO:")) {
          current?.rcpts.push(line.slice(8).trim());
          socket.write("250 OK\r\n");
        } else if (upper === "DATA") {
          dataMode = true;
          socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
        } else if (upper === "QUIT") {
          socket.write("221 Bye\r\n");
          socket.end();
        } else if (upper === "STARTTLS") {
          socket.write("454 TLS not available\r\n");
        } else {
          socket.write("250 OK\r\n");
        }
      }
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () =>
      resolve({ server, captured, port: server.address().port }),
    );
  });
}

function mockConfig(port, extra = {}) {
  return parseMailConfig(
    {
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: String(port),
      SMTP_SECURE: "none",
      SMTP_USER: "sam@example.cz",
      SMTP_PASS,
      SMTP_FROM: "Bezpečně se Samem <sam@example.cz>",
      ...extra,
    },
    [],
  );
}

/** Dekóduje base64 tělo zachycené zprávy zpět na text. */
function decodeBody(data) {
  const splitAt = data.indexOf("\r\n\r\n");
  const body = data.slice(splitAt + 4).replace(/\s+/g, "");
  return Buffer.from(body, "base64").toString("utf8");
}

/** Dekóduje RFC 2047 encoded-words v hlavičce zpět na text. */
function decodeHeader(value) {
  // Mezera mezi dvěma encoded-words se podle RFC 2047 ignoruje.
  return value
    .replace(/(=\?UTF-8\?B\?[^?]+\?=)\s+(=\?UTF-8\?B\?)/g, "$1$2")
    .replace(/=\?UTF-8\?B\?([^?]+)\?=/g, (_, b64) =>
      Buffer.from(b64, "base64").toString("utf8"),
    );
}

test("mail: konfigurace — bez env tiše vypnuto, částečná vypnuto s varováním bez hodnot", () => {
  const off = parseMailConfig({}, []);
  assert.equal(off.enabled, false);
  assert.deepEqual(off.warnings, []);

  const partial = parseMailConfig({ SMTP_USER: "sam@example.cz" }, []);
  assert.equal(partial.enabled, false);
  assert.ok(partial.warnings.length > 0);
  assert.ok(!partial.warnings.join(" ").includes("sam@example.cz"));

  const userNoPass = parseMailConfig(
    { SMTP_HOST: "mail.example.cz", SMTP_FROM: "sam@example.cz", SMTP_USER: "sam@example.cz" },
    [],
  );
  assert.equal(userNoPass.enabled, false);
  assert.ok(userNoPass.warnings.join(" ").includes("SMTP_USER"));

  const badSecure = parseMailConfig(
    { SMTP_HOST: "mail.example.cz", SMTP_FROM: "sam@example.cz", SMTP_SECURE: "ssl" },
    [],
  );
  assert.equal(badSecure.enabled, false);

  const badPort = parseMailConfig(
    { SMTP_HOST: "mail.example.cz", SMTP_FROM: "sam@example.cz", SMTP_PORT: "abc" },
    [],
  );
  assert.equal(badPort.enabled, false);
});

test("mail: konfigurace — výchozí port 587 STARTTLS, 465 TLS, admin adresy", () => {
  const starttls = parseMailConfig(
    { SMTP_HOST: "mail.example.cz", SMTP_FROM: "sam@example.cz" },
    ["admin@example.cz"],
  );
  assert.equal(starttls.enabled, true);
  assert.equal(starttls.port, 587);
  assert.equal(starttls.secure, "starttls");
  assert.deepEqual(starttls.adminTo, ["admin@example.cz"]);

  const tls465 = parseMailConfig(
    { SMTP_HOST: "mail.example.cz", SMTP_FROM: "sam@example.cz", SMTP_PORT: "465" },
    [],
  );
  assert.equal(tls465.secure, "tls");
  assert.deepEqual(tls465.adminTo, ["sam@example.cz"], "bez ADMIN_EMAILS padá na SMTP_FROM");

  const explicit = parseMailConfig(
    {
      SMTP_HOST: "mail.example.cz",
      SMTP_FROM: "sam@example.cz",
      SMTP_ADMIN_TO: "a@example.cz, b@example.cz",
    },
    ["admin@example.cz"],
  );
  assert.deepEqual(explicit.adminTo, ["a@example.cz", "b@example.cz"]);

  assert.equal(
    resetLink(starttls, "abc123"),
    "https://zachranar.tatovacesta.cz/app/?reset=abc123",
  );
  // Ověřovací token je ve fragmentu, ne v query (1.18.17).
  assert.equal(
    verificationLink(starttls, "abc123"),
    "https://zachranar.tatovacesta.cz/app/#overeni=abc123",
  );
});

test("mail: MIME zpráva — hlavičky, RFC 2047 předmět, base64 tělo", () => {
  const config = mockConfig(2525);
  const raw = buildMessage(config, {
    to: "rodic@example.cz",
    replyTo: "jana@example.cz",
    subject: "Bezpečně se Samem — nastavení nového hesla",
    text: "Dobrý den,\nodkaz platí 1 hodinu.\n",
  });
  const [headers] = raw.split("\r\n\r\n");
  assert.match(headers, /^From: =\?UTF-8\?B\?[^?]+\?= <sam@example\.cz>$/m);
  assert.match(headers, /^To: rodic@example\.cz$/m);
  assert.match(headers, /^Reply-To: jana@example\.cz$/m);
  assert.match(headers, /^Date: .+ \+0000$/m);
  assert.match(headers, /^Message-ID: <[0-9a-f]{32}@example\.cz>$/m);
  assert.match(headers, /^Content-Type: text\/plain; charset=utf-8$/m);
  assert.match(headers, /^Content-Transfer-Encoding: base64$/m);
  const subjectLine = headers
    .split("\r\n")
    .filter((l) => l.startsWith("Subject:") || l.startsWith(" "))
    .join(" ");
  assert.equal(
    decodeHeader(subjectLine.replace(/^Subject: /, "")).replace(/\s+/g, " ").trim(),
    "Bezpečně se Samem — nastavení nového hesla",
  );
  assert.equal(decodeBody(raw), "Dobrý den,\nodkaz platí 1 hodinu.\n");
  // ASCII předmět se nekóduje, injekce hlavičky se čistí.
  assert.equal(encodeHeaderText("Novy ticket"), "Novy ticket");
  assert.ok(!encodeHeaderText("a\r\nBcc: x@example.cz").includes("\r\nBcc"));
});

test("mail: odeslání plain + AUTH PLAIN přes mock SMTP", async () => {
  const mock = await startMockSmtp({ auth: "LOGIN PLAIN" });
  try {
    await sendMail(mockConfig(mock.port), {
      to: "rodic@example.cz",
      subject: "Testovací zpráva",
      text: "Ahoj,\ntohle je test.\n",
    });
    assert.equal(mock.captured.messages.length, 1);
    assert.equal(mock.captured.authUser, "sam@example.cz");
    assert.equal(mock.captured.authPass, SMTP_PASS);
    assert.ok(mock.captured.commands.some((c) => c.startsWith("EHLO ")));
    assert.ok(mock.captured.commands.some((c) => c.startsWith("AUTH PLAIN")));
    assert.deepEqual(mock.captured.messages[0].rcpts, ["<rodic@example.cz>"]);
    assert.equal(decodeBody(mock.captured.messages[0].data), "Ahoj,\ntohle je test.\n");
  } finally {
    mock.server.close();
  }
});

test("mail: odeslání plain + AUTH LOGIN, když PLAIN není nabízený", async () => {
  const mock = await startMockSmtp({ auth: "LOGIN" });
  try {
    await sendMail(mockConfig(mock.port), {
      to: "rodic@example.cz",
      subject: "Test",
      text: "Text zprávy.\n",
    });
    assert.equal(mock.captured.authUser, "sam@example.cz");
    assert.equal(mock.captured.authPass, SMTP_PASS);
    assert.ok(mock.captured.commands.includes("AUTH LOGIN"));
    assert.equal(mock.captured.messages.length, 1);
  } finally {
    mock.server.close();
  }
});

test("mail: STARTTLS požadované, ale server ho nenabízí — chyba a heslo se neposílá", async () => {
  const mock = await startMockSmtp({ auth: "LOGIN PLAIN", advertiseStarttls: false });
  try {
    const config = mockConfig(mock.port, { SMTP_SECURE: "starttls" });
    await assert.rejects(
      sendMail(config, { to: "rodic@example.cz", subject: "Test", text: "Text.\n" }),
      /STARTTLS/,
    );
    assert.equal(mock.captured.authUser, null, "přihlášení nesmí proběhnout bez TLS");
    assert.equal(mock.captured.messages.length, 0);
    assert.ok(!mock.captured.commands.join("\n").includes(Buffer.from(SMTP_PASS).toString("base64")));
  } finally {
    mock.server.close();
  }
});

/** Volný port pro backend podproces. */
function freePort() {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

/** Spustí backend jako podproces s daným env; vrací base + log. */
async function startBackend(env) {
  const tmp = mkdtempSync(join(tmpdir(), "mz-backend-mail-"));
  const port = await freePort();
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: root,
    env: {
      PATH: process.env.PATH,
      DATA_DIR: tmp,
      PORT: String(port),
      HOST: "127.0.0.1",
      ADMIN_TOKEN: "test-admin-token",
      CONTROL_BASE_URL: "", // testy bez Controlu: local-only (QA-001 fail-closed jinak zavře registraci)
      ...env,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 10_000;
  for (;;) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) break;
    } catch {
      // Server ještě nestartuje.
    }
    if (Date.now() > deadline) throw new Error(`Backend nenastartoval. Log:\n${log}`);
    await new Promise((r) => setTimeout(r, 100));
  }
  return {
    base,
    tmp,
    log: () => log,
    async stop() {
      child.kill("SIGTERM");
      await new Promise((r) => child.once("exit", r));
      rmSync(tmp, { recursive: true, force: true });
    },
  };
}

async function req(base, path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers ?? {}) },
  });
  return { status: res.status, body: await res.json() };
}

/** Počká, až mock zachytí aspoň n zpráv (odeslání je async). */
async function waitForMessages(mock, n) {
  const deadline = Date.now() + 5_000;
  while (mock.captured.messages.length < n) {
    if (Date.now() > deadline) {
      throw new Error(`Mock SMTP zachytil jen ${mock.captured.messages.length}/${n} zpráv.`);
    }
    await new Promise((r) => setTimeout(r, 50));
  }
}

test("mail: integrace — reset e-mail, upozornění ticket/podnět, log bez hesla a tokenu", async () => {
  const mock = await startMockSmtp({ auth: "LOGIN PLAIN" });
  const backend = await startBackend({
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(mock.port),
    SMTP_SECURE: "none",
    SMTP_USER: "sam@example.cz",
    SMTP_PASS,
    SMTP_FROM: "Bezpečně se Samem <sam@example.cz>",
    SMTP_ADMIN_TO: "admin@example.cz",
  });
  try {
    const registered = await req(backend.base, "/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email: "rodic@example.cz", password: "puvodni-heslo-1", termsAccepted: true, termsVersion: "podminky-2026-12-15" }),
    });
    assert.equal(registered.status, 201);
    assert.equal(registered.body.emailVerified, false);
    assert.equal(registered.body.verificationEmailQueued, true);

    // Ověřovací e-mail (1.18.17): odkaz ve fragmentu, platnost 24 h.
    await waitForMessages(mock, 1);
    const verifyMail = mock.captured.messages[0];
    assert.deepEqual(verifyMail.rcpts, ["<rodic@example.cz>"]);
    const verifyText = decodeBody(verifyMail.data);
    const verifyMatch = verifyText.match(
      /https:\/\/zachranar\.tatovacesta\.cz\/app\/#overeni=([0-9a-f]{64})/,
    );
    assert.ok(verifyMatch, `v e-mailu chybí ověřovací odkaz:\n${verifyText}`);
    assert.match(verifyText, /platí 24 hodin/);
    const firstVerifyToken = verifyMatch[1];

    // Resend hned po registraci: cooldown, žádný další e-mail;
    // neexistující účet dostane stejnou odpověď a taky žádný e-mail.
    const resendSoon = await req(backend.base, "/api/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email: "rodic@example.cz" }),
    });
    assert.equal(resendSoon.status, 200);
    const resendGhost = await req(backend.base, "/api/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email: "nikdo@example.cz" }),
    });
    assert.equal(resendGhost.body.message, resendSoon.body.message);
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(mock.captured.messages.length, 1, "cooldown a neexistující účet = žádný e-mail");

    // Po cooldownu (simulace posunem času tokenu v DB) přijde nový
    // odkaz a starý přestane platit.
    const db = new DatabaseSync(join(backend.tmp, "maly-zachranar.db"));
    db.prepare(
      "UPDATE email_verification_tokens SET created_at = datetime('now', '-2 minutes')",
    ).run();
    db.close();
    const resend = await req(backend.base, "/api/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email: "rodic@example.cz" }),
    });
    assert.equal(resend.status, 200);
    await waitForMessages(mock, 2);
    const secondVerifyText = decodeBody(mock.captured.messages[1].data);
    const secondVerifyToken = secondVerifyText.match(/#overeni=([0-9a-f]{64})/)[1];
    assert.notEqual(secondVerifyToken, firstVerifyToken);
    const verifyOld = await req(backend.base, "/api/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token: firstVerifyToken }),
    });
    assert.equal(verifyOld.status, 400, "starý odkaz po resendu neplatí");
    const verifyNew = await req(backend.base, "/api/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token: secondVerifyToken }),
    });
    assert.equal(verifyNew.status, 200);
    assert.equal(verifyNew.body.emailVerified, true);

    const resetReq = await req(backend.base, "/api/auth/reset-request", {
      method: "POST",
      body: JSON.stringify({ email: "rodic@example.cz" }),
    });
    assert.equal(resetReq.status, 200);
    assert.match(resetReq.body.message, /Pokud účet s tímto e-mailem existuje/);

    // Neexistující účet: stejná odpověď, žádný e-mail navíc.
    const ghostReq = await req(backend.base, "/api/auth/reset-request", {
      method: "POST",
      body: JSON.stringify({ email: "nikdo@example.cz" }),
    });
    assert.equal(ghostReq.status, 200);
    assert.equal(ghostReq.body.message, resetReq.body.message);

    await waitForMessages(mock, 3);
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(mock.captured.messages.length, 3, "neexistujícímu účtu e-mail nechodí");

    const resetMail = mock.captured.messages[2];
    assert.deepEqual(resetMail.rcpts, ["<rodic@example.cz>"]);
    const resetText = decodeBody(resetMail.data);
    const linkMatch = resetText.match(
      /https:\/\/zachranar\.tatovacesta\.cz\/app\/\?reset=([0-9a-f]{64})/,
    );
    assert.ok(linkMatch, `v e-mailu chybí reset odkaz:\n${resetText}`);
    assert.match(resetText, /platí 1 hodinu/);
    const token = linkMatch[1];

    // Dokončení resetu tokenem z e-mailu + přihlášení novým heslem.
    const reset = await req(backend.base, "/api/auth/reset", {
      method: "POST",
      body: JSON.stringify({ token, newPassword: "nove-heslo-2" }),
    });
    assert.equal(reset.status, 200);
    const loginNew = await req(backend.base, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "rodic@example.cz", password: "nove-heslo-2", termsAccepted: true, termsVersion: "podminky-2026-12-15" }),
    });
    assert.equal(loginNew.status, 200);
    const loginOld = await req(backend.base, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "rodic@example.cz", password: "puvodni-heslo-1", termsAccepted: true, termsVersion: "podminky-2026-12-15" }),
    });
    assert.equal(loginOld.status, 401);

    // Ticket → upozornění adminovi s Reply-To na odesílatele.
    const ticket = await req(backend.base, "/api/tickets", {
      method: "POST",
      body: JSON.stringify({
        name: "Jana",
        email: "jana@example.cz",
        category: "bug",
        message: "V kvízu na adresu se mi nedaří odeslat odpověď.",
      }),
    });
    assert.equal(ticket.status, 201);
    await waitForMessages(mock, 4);
    const ticketMail = mock.captured.messages[3];
    assert.deepEqual(ticketMail.rcpts, ["<admin@example.cz>"]);
    assert.match(ticketMail.data, /^Reply-To: jana@example\.cz$/m);
    const ticketText = decodeBody(ticketMail.data);
    assert.match(ticketText, /Kategorie: bug/);
    assert.match(ticketText, /Jana/);
    assert.match(ticketText, /kvízu na adresu/);

    // Podnět → upozornění adminovi, kontakt se do e-mailu nekopíruje.
    const feedback = await req(backend.base, "/api/feedback", {
      method: "POST",
      body: JSON.stringify({
        text: "Bylo by fajn přidat scénář s bouřkou pro starší děti.",
        contact: "tajny-kontakt@example.cz",
        publishConsent: true,
      }),
    });
    assert.equal(feedback.status, 201);
    await waitForMessages(mock, 5);
    const feedbackText = decodeBody(mock.captured.messages[4].data);
    assert.match(feedbackText, /scénář s bouřkou/);
    assert.ok(!feedbackText.includes("tajny-kontakt@example.cz"));

    const log = backend.log();
    assert.match(log, /Odesílání e-mailů: zapnuté/);
    assert.ok(!log.includes(SMTP_PASS), "heslo schránky nesmí být v logu");
    assert.ok(!log.includes(token), "reset token nesmí být v logu");
    assert.ok(!log.includes(firstVerifyToken), "ověřovací token nesmí být v logu");
    assert.ok(!log.includes(secondVerifyToken), "ověřovací token nesmí být v logu");
  } finally {
    await backend.stop();
    mock.server.close();
  }
});

test("mail: integrace — bez SMTP vše běží jako dosud a log to poctivě řekne", async () => {
  const backend = await startBackend({});
  try {
    const registered = await req(backend.base, "/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email: "rodic@example.cz", password: "puvodni-heslo-1", termsAccepted: true, termsVersion: "podminky-2026-12-15" }),
    });
    // Bez SMTP účet plně aktivní nevznikne (1.18.17).
    assert.equal(registered.body.emailVerified, false);
    assert.equal(registered.body.verificationEmailQueued, false);
    assert.equal(registered.body.role, "user");
    const resend = await req(backend.base, "/api/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email: "rodic@example.cz" }),
    });
    assert.match(resend.body.message, /není na serveru zapnuté/);
    const resetReq = await req(backend.base, "/api/auth/reset-request", {
      method: "POST",
      body: JSON.stringify({ email: "rodic@example.cz" }),
    });
    assert.equal(resetReq.status, 200);
    assert.match(resetReq.body.message, /zatím e-mailem nechodí/);

    const ticket = await req(backend.base, "/api/tickets", {
      method: "POST",
      body: JSON.stringify({
        email: "jana@example.cz",
        category: "question",
        message: "Jak přidám druhý profil pro sourozence?",
      }),
    });
    assert.equal(ticket.status, 201);
    assert.match(backend.log(), /Odesílání e-mailů: vypnuté/);
  } finally {
    await backend.stop();
  }
});

test("mail: integrace — částečná konfigurace: varování v logu, odesílání vypnuté", async () => {
  const backend = await startBackend({ SMTP_USER: "sam@example.cz" });
  try {
    const resetReq = await req(backend.base, "/api/auth/reset-request", {
      method: "POST",
      body: JSON.stringify({ email: "rodic@example.cz" }),
    });
    assert.equal(resetReq.status, 200);
    assert.match(resetReq.body.message, /zatím e-mailem nechodí/);
    assert.match(backend.log(), /Varování: SMTP není nastavené celé/);
    assert.match(backend.log(), /Odesílání e-mailů: vypnuté/);
    assert.ok(!backend.log().includes("sam@example.cz"), "varování nesmí nést hodnoty");
  } finally {
    await backend.stop();
  }
});

test("mail: integrace — chyba SMTP neshodí ani nezdrží request", async () => {
  const closedPort = await freePort(); // nic na něm neposlouchá
  const backend = await startBackend({
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(closedPort),
    SMTP_SECURE: "none",
    SMTP_USER: "sam@example.cz",
    SMTP_PASS,
    SMTP_FROM: "sam@example.cz",
  });
  try {
    await req(backend.base, "/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email: "rodic@example.cz", password: "puvodni-heslo-1", termsAccepted: true, termsVersion: "podminky-2026-12-15" }),
    });
    const started = Date.now();
    const resetReq = await req(backend.base, "/api/auth/reset-request", {
      method: "POST",
      body: JSON.stringify({ email: "rodic@example.cz" }),
    });
    assert.equal(resetReq.status, 200);
    assert.match(resetReq.body.message, /Pokud účet s tímto e-mailem existuje/);
    assert.ok(Date.now() - started < 5_000, "odpověď nesmí čekat na SMTP");

    const ticket = await req(backend.base, "/api/tickets", {
      method: "POST",
      body: JSON.stringify({
        email: "jana@example.cz",
        category: "bug",
        message: "Něco nefunguje, prosím o pomoc s nastavením.",
      }),
    });
    assert.equal(ticket.status, 201);

    // Chyba se zaloguje (bez hesla), API dál běží.
    await new Promise((r) => setTimeout(r, 500));
    assert.match(backend.log(), /se nepodařilo odeslat/);
    assert.ok(!backend.log().includes(SMTP_PASS));
    const health = await fetch(`${backend.base}/api/health`);
    assert.equal(health.status, 200);
  } finally {
    await backend.stop();
  }
});

test("P1-5: odkazy licence a pozvánky učitele jsou absolutní, token ve fragmentu", () => {
  const def = parseMailConfig({ SMTP_HOST: "mail.example.cz", SMTP_FROM: "sam@example.cz" }, []);
  assert.equal(def.publicBaseUrl, "https://zachranar.tatovacesta.cz");
  assert.equal(
    licenseVerifyLink(def, "abc123", "cs"),
    "https://zachranar.tatovacesta.cz/zadost-o-licenci.html#overeni=abc123",
  );
  assert.equal(
    licenseVerifyLink(def, "abc123", "sk"),
    "https://zachranar.tatovacesta.cz/sk/zadost-o-licenci.html#overeni=abc123",
  );
  assert.equal(
    teacherInviteLink(def, "abc123"),
    "https://zachranar.tatovacesta.cz/app/#pozvanka-ucitele=abc123",
  );
  // Vlastní APP_BASE_URL: licence míří na origin, pozvánka do aplikace.
  const custom = parseMailConfig(
    {
      SMTP_HOST: "mail.example.cz", SMTP_FROM: "sam@example.cz",
      APP_BASE_URL: "https://sam.example.cz/app/",
    },
    [],
  );
  assert.equal(custom.enabled, true);
  assert.equal(
    licenseVerifyLink(custom, "t", "cs"),
    "https://sam.example.cz/zadost-o-licenci.html#overeni=t",
  );
  assert.equal(teacherInviteLink(custom, "t"), "https://sam.example.cz/app/#pozvanka-ucitele=t");
  // Samostatný PUBLIC_BASE_URL pro web mimo doménu aplikace.
  const pub = parseMailConfig(
    {
      SMTP_HOST: "mail.example.cz", SMTP_FROM: "sam@example.cz",
      APP_BASE_URL: "https://sam.example.cz/app/",
      PUBLIC_BASE_URL: "https://www.example.cz/",
    },
    [],
  );
  assert.equal(pub.enabled, true);
  assert.equal(
    licenseVerifyLink(pub, "t", "cs"),
    "https://www.example.cz/zadost-o-licenci.html#overeni=t",
  );
});

test("P1-5: neplatná APP_BASE_URL/PUBLIC_BASE_URL = e-maily fail-closed vypnuté", async () => {
  for (const env of [
    { APP_BASE_URL: "/app/" },
    { APP_BASE_URL: "zachranar.tatovacesta.cz/app/" },
    { APP_BASE_URL: "http://zachranar.tatovacesta.cz/app/" },
    { APP_BASE_URL: "https://zachranar.tatovacesta.cz/app/?x=1" },
    { PUBLIC_BASE_URL: "https://example.cz/cesta" },
    { PUBLIC_BASE_URL: "relativni" },
  ]) {
    const cfg = parseMailConfig(
      { SMTP_HOST: "mail.example.cz", SMTP_FROM: "sam@example.cz", ...env },
      [],
    );
    assert.equal(cfg.enabled, false, JSON.stringify(env));
    assert.ok(cfg.warnings.length > 0);
    assert.ok(!cfg.warnings.join(" ").includes("example.cz"), "varování bez hodnot");
    const mailer = createMailer(cfg, { error() {} });
    assert.equal(await mailer.sendLicenseVerifyEmail("a@skola.cz", { token: "t" }), false);
    assert.equal(await mailer.sendTeacherInviteEmail("a@skola.cz", { token: "t" }), false);
  }
  // Odkazové funkce samy o sobě nikdy nevyrábějí relativní odkaz.
  assert.equal(licenseVerifyLink({ appBaseUrl: "/app/" }, "t", "cs"), null);
  assert.equal(teacherInviteLink({ appBaseUrl: "neni-url" }, "t"), null);
});
