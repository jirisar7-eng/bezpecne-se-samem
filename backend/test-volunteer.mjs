/**
 * Testy e-smlouvy dobrovolníka: jen přihlášený účet s ověřeným
 * e-mailem, výslovný checkbox souhlasu, evidence verze/otisku/času
 * a HMAC otisku IP (IP sama se neukládá), kopie TXT/PDF, odvolání.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import net from "node:net";
import { TERMS_VERSION } from "./server/auth.mjs";
import {
  createMailer,
  parseMailConfig,
  volunteerAgreementLink,
  volunteerConfirmationEmailTemplate,
} from "./server/mail.mjs";

// Mock SMTP (plain, bez AUTH) — potvrzovací e-maily se zachytí,
// nikam se doopravdy neposílají. Musí běžet před importem serveru,
// protože mailer se konfiguruje z env při startu.
const capturedMail = [];
const smtpServer = net.createServer((socket) => {
  socket.setEncoding("utf8");
  let buffer = "";
  let dataMode = false;
  let current = null;
  socket.write("220 mock.local ESMTP\r\n");
  socket.on("data", (chunk) => {
    buffer += chunk;
    for (;;) {
      if (dataMode) {
        const end = buffer.indexOf("\r\n.\r\n");
        if (end === -1) return;
        current.data = buffer.slice(0, end + 2);
        buffer = buffer.slice(end + 5);
        dataMode = false;
        capturedMail.push(current);
        current = null;
        socket.write("250 OK\r\n");
        continue;
      }
      const nl = buffer.indexOf("\r\n");
      if (nl === -1) return;
      const line = buffer.slice(0, nl);
      buffer = buffer.slice(nl + 2);
      const upper = line.toUpperCase();
      if (upper.startsWith("EHLO") || upper.startsWith("HELO")) {
        socket.write("250-mock.local\r\n250 OK\r\n");
      } else if (upper.startsWith("MAIL FROM:")) {
        current = { rcpts: [], data: "" };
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
      } else {
        socket.write("250 OK\r\n");
      }
    }
  });
});
await new Promise((resolve) => smtpServer.listen(0, "127.0.0.1", resolve));
process.env.SMTP_HOST = "127.0.0.1";
process.env.SMTP_PORT = String(smtpServer.address().port);
process.env.SMTP_SECURE = "none";
process.env.SMTP_FROM = "Bezpečně se Samem <sam@example.cz>";

/** Dekóduje zachycenou zprávu: předmět (RFC 2047) + tělo (base64). */
function decodeMail(message) {
  const [headers, ...bodyParts] = message.data.split("\r\n\r\n");
  const subjectRaw = (headers.match(/^Subject: (.+(?:\r\n .+)*)/m)?.[1] ?? "")
    .replace(/\r\n /g, "");
  const subject = subjectRaw.replace(
    /=\?UTF-8\?B\?([^?]+)\?=/g,
    (_, b64) => Buffer.from(b64, "base64").toString("utf8"),
  );
  const text = Buffer.from(bodyParts.join("\r\n\r\n").replace(/\s/g, ""), "base64")
    .toString("utf8");
  return { rcpts: message.rcpts, subject, text };
}

function confirmationMailsTo(email) {
  return capturedMail
    .map(decodeMail)
    .filter((m) => m.rcpts.some((r) => r.includes(email))
      && /e-smlouvy|e-zmluvy/.test(m.subject));
}

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-volunteer-"));
process.env.DATA_DIR = tmp;
process.env.VOLUNTEER_IP_SECRET = "test-volunteer-secret";
process.env.ADMIN_TOKEN = "test-admin-token-volunteer";

const { createApp } = await import("./server.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");

test.after(() => {
  server.close();
  smtpServer.close();
  rmSync(tmp, { recursive: true, force: true });
});

async function req(path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers ?? {}) },
  });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body, headers: res.headers };
}

async function registerVerified(email) {
  const reg = await req("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email,
      password: "heslo-dobrovolnik-123",
      termsAccepted: true,
      termsVersion: TERMS_VERSION,
    }),
  });
  assert.ok([200, 201].includes(reg.status), JSON.stringify(reg.body));
  const db = new DatabaseSync(dbPath);
  db.prepare("UPDATE users SET email_verified_at = datetime('now') WHERE email = ?").run(email);
  db.close();
  const login = await req("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password: "heslo-dobrovolnik-123" }),
  });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  return login.body.token;
}

test("e-smlouva: přihlášení, souhlas, evidence, kopie, odvolání", async () => {
  const anon = await req("/api/volunteer/agreement");
  assert.equal(anon.status, 401);

  const token = await registerVerified("dobrovolnik@example.cz");
  const auth = { authorization: `Bearer ${token}` };

  const before = await req("/api/volunteer/agreement", { headers: auth });
  assert.equal(before.status, 200);
  assert.equal(before.body.agreement, null);
  assert.equal(before.body.emailConfirmationAvailable, true);
  const meBefore = await req("/api/auth/me", { headers: auth });
  assert.equal(meBefore.body.volunteerAgreement, null);
  assert.match(before.body.documents.codex, /DOBROVOLNICKÝ KODEX/);
  assert.match(before.body.documents.agreement, /DOHODA O DOBROVOLNICKÉ/);
  const { version, documentHash } = before.body.documents;

  const noConsent = await req("/api/volunteer/agreement/accept", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ consent: false, version, documentHash }),
  });
  assert.equal(noConsent.status, 400);

  const wrongHash = await req("/api/volunteer/agreement/accept", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ consent: true, version, documentHash: "0".repeat(64) }),
  });
  assert.equal(wrongHash.status, 409);

  const accepted = await req("/api/volunteer/agreement/accept", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ consent: true, language: "cs", version, documentHash }),
  });
  assert.equal(accepted.status, 201, JSON.stringify(accepted.body));
  // Podání samo neaktivuje: čeká na schválení administrátorem.
  assert.equal(accepted.body.agreement.status, "pending");
  assert.equal(accepted.body.agreement.pending, true);
  assert.equal(accepted.body.agreement.active, false);
  assert.equal(accepted.body.agreement.version, version);
  assert.equal(accepted.body.agreement.documentHash, documentHash);
  assert.ok(accepted.body.agreement.acceptedAt);
  assert.equal(accepted.body.agreement.ipHashStored, true);
  assert.equal(accepted.body.emailSent, true);

  // Potvrzovací e-mail: verze, čas, otisk, odkaz na stav/kopii,
  // žádné citlivé údaje (IP ani její otisk).
  const mails = confirmationMailsTo("dobrovolnik@example.cz");
  assert.equal(mails.length, 1);
  assert.match(mails[0].subject, /potvrzení e-smlouvy dobrovolníka/);
  assert.ok(mails[0].text.includes(version));
  assert.ok(mails[0].text.includes(accepted.body.agreement.acceptedAt));
  assert.ok(mails[0].text.includes(documentHash));
  assert.match(mails[0].text, /čeká na schválení/);
  assert.ok(mails[0].text.includes(
    "https://zachranar.tatovacesta.cz/e-smlouva-dobrovolnika.html"));
  assert.ok(!mails[0].text.includes("127.0.0.1"));

  // Stav e-smlouvy je vidět i v odpovědi účtu.
  const meActive = await req("/api/auth/me", { headers: auth });
  assert.equal(meActive.body.volunteerAgreement.status, "pending");
  assert.equal(meActive.body.volunteerAgreement.active, false);
  assert.equal(meActive.body.volunteerAgreement.version, version);
  assert.equal(meActive.body.volunteerAgreement.documentHash, documentHash);
  assert.equal(meActive.body.volunteerAgreement.acceptedAt,
    accepted.body.agreement.acceptedAt);

  // IP sama se neukládá, jen HMAC otisk.
  const db = new DatabaseSync(dbPath);
  const row = db.prepare("SELECT ip_hash FROM volunteer_agreements").get();
  assert.match(row.ip_hash, /^[0-9a-f]{64}$/);
  assert.ok(!row.ip_hash.includes("127.0.0.1"));
  db.close();

  const again = await req("/api/volunteer/agreement/accept", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ consent: true, language: "cs", version, documentHash }),
  });
  assert.equal(again.status, 200);
  assert.equal(again.body.created, false);
  // Opakovaný souhlas potvrzovací e-mail znovu neposílá.
  assert.equal(again.body.emailSent, false);
  assert.equal(confirmationMailsTo("dobrovolnik@example.cz").length, 1);

  // Schválení administrátorem (token): teprve pak aktivní,
  // rozhodnutí přijde e-mailem a audit je bez důvodu/kontaktu.
  const adminToken = { "x-admin-token": "test-admin-token-volunteer" };
  const pendingList = await req("/api/volunteer-admin/agreements/pending",
    { headers: adminToken });
  assert.equal(pendingList.status, 200, JSON.stringify(pendingList.body));
  const mine = pendingList.body.pending.find((x) => x.email === "dobrovolnik@example.cz");
  assert.ok(mine, "čekající e-smlouva není v seznamu administrátora");
  const approved = await req(
    `/api/volunteer-admin/agreements/${mine.id}/approve`,
    { method: "POST", headers: adminToken, body: "{}" });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.agreement.status, "approved");
  assert.equal(approved.body.agreement.active, true);
  assert.ok(approved.body.agreement.decidedAt);
  assert.equal(approved.body.emailSent, true);
  const decisionMails = capturedMail.map(decodeMail).filter(
    (m) => m.rcpts.some((r) => r.includes("dobrovolnik@example.cz"))
      && /schválena/.test(m.subject));
  assert.equal(decisionMails.length, 1);
  assert.match(decisionMails[0].text, /E-smlouva je nyní aktivní/);
  // Druhé rozhodnutí o stejném záznamu nejde.
  const againDecide = await req(
    `/api/volunteer-admin/agreements/${mine.id}/approve`,
    { method: "POST", headers: adminToken, body: "{}" });
  assert.equal(againDecide.status, 409);
  const meApproved = await req("/api/auth/me", { headers: auth });
  assert.equal(meApproved.body.volunteerAgreement.active, true);
  assert.equal(meApproved.body.volunteerAgreement.status, "approved");

  const txt = await req("/api/volunteer/agreement/copy.txt", { headers: auth });
  assert.equal(txt.status, 200);
  assert.match(txt.body, /E-SMLOUVA DOBROVOLNÍKA/);
  assert.match(txt.body, /Stav schválení: schváleno administrátorem/);
  assert.match(txt.body, /dobrovolnik@example\.cz/);

  const pdfRes = await fetch(`${base}/api/volunteer/agreement/copy.pdf`, { headers: auth });
  assert.equal(pdfRes.status, 200);
  assert.match(pdfRes.headers.get("content-type"), /application\/pdf/);
  const pdf = Buffer.from(await pdfRes.arrayBuffer());
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.length > 10000);

  const revoked = await req("/api/volunteer/agreement/revoke", {
    method: "POST",
    headers: auth,
    body: "{}",
  });
  assert.equal(revoked.status, 200);
  assert.equal(revoked.body.revoked, true);
  assert.equal(revoked.body.agreement.active, false);
  assert.ok(revoked.body.agreement.revokedAt);
  const meRevoked = await req("/api/auth/me", { headers: auth });
  assert.equal(meRevoked.body.volunteerAgreement.active, false);
  assert.ok(meRevoked.body.volunteerAgreement.revokedAt);
});

test("e-smlouva: neověřený e-mail souhlas nedá", async () => {
  const reg = await req("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: "neovereny@example.cz",
      password: "heslo-dobrovolnik-123",
      termsAccepted: true,
      termsVersion: TERMS_VERSION,
    }),
  });
  const token = reg.body.token;
  assert.ok(token);
  const auth = { authorization: `Bearer ${token}` };
  const docs = (await req("/api/volunteer/agreement?lang=sk", { headers: auth })).body.documents;
  assert.match(docs.codex, /DOBROVOĽNÍCKY KÓDEX/);
  const res = await req("/api/volunteer/agreement/accept", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({
      consent: true,
      language: "sk",
      version: docs.version,
      documentHash: docs.documentHash,
    }),
  });
  assert.equal(res.status, 403);
});

test("e-smlouva: slovenské podání pošle slovenské potvrzení", async () => {
  const token = await registerVerified("dobrovolnik-sk@example.sk");
  const auth = { authorization: `Bearer ${token}` };
  const docs = (await req("/api/volunteer/agreement?lang=sk", { headers: auth }))
    .body.documents;
  const accepted = await req("/api/volunteer/agreement/accept", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({
      consent: true,
      language: "sk",
      version: docs.version,
      documentHash: docs.documentHash,
    }),
  });
  assert.equal(accepted.status, 201, JSON.stringify(accepted.body));
  assert.equal(accepted.body.emailSent, true);
  const mails = confirmationMailsTo("dobrovolnik-sk@example.sk");
  assert.equal(mails.length, 1);
  assert.match(mails[0].subject, /potvrdenie e-zmluvy dobrovoľníka/);
  assert.ok(mails[0].text.includes(docs.version));
  assert.ok(mails[0].text.includes(docs.documentHash));
  assert.ok(mails[0].text.includes(
    "https://zachranar.tatovacesta.cz/sk/e-smlouva-dobrovolnika.html"));
  assert.ok(!/potvrzení|Verze dokumentů/.test(mails[0].subject + mails[0].text),
    "SK potvrzení obsahuje češtinu");
});

test("e-smlouva: bez SMTP mailer vrátí false, šablony CZ+SK", async () => {
  // Bez SMTP_HOST/SMTP_FROM je odesílání vypnuté — accept pak
  // v server.mjs projde dál s emailSent:false (mailer nevyhodí).
  const disabled = createMailer(parseMailConfig({}, []));
  assert.equal(disabled.enabled, false);
  assert.equal(await disabled.sendVolunteerConfirmationEmail(
    "nekdo@example.cz",
    { language: "cs", version: "2026-12-14", acceptedAt: "2026-12-14 18:00:00",
      documentHash: "a".repeat(64) },
  ), false);

  const link = volunteerAgreementLink(
    { appBaseUrl: "https://zachranar.tatovacesta.cz/app/" }, "sk");
  assert.equal(link, "https://zachranar.tatovacesta.cz/sk/e-smlouva-dobrovolnika.html");
  const cs = volunteerConfirmationEmailTemplate("cs", {
    version: "2026-12-14", acceptedAt: "2026-12-14 18:00:00",
    documentHash: "a".repeat(64), link,
  });
  assert.ok(cs.text.includes("advokát"));
  assert.ok(cs.text.includes("Nic není potřeba tisknout"));
});

test("e-smlouva: zamítnutí s důvodem, nové podání, odvolání čekající", async () => {
  const token = await registerVerified("zamitnuty@example.cz");
  const auth = { authorization: `Bearer ${token}` };
  const docs = (await req("/api/volunteer/agreement", { headers: auth })).body.documents;
  const accepted = await req("/api/volunteer/agreement/accept", {
    method: "POST", headers: auth,
    body: JSON.stringify({ consent: true, language: "cs",
      version: docs.version, documentHash: docs.documentHash }),
  });
  assert.equal(accepted.body.agreement.status, "pending");
  const adminToken = { "x-admin-token": "test-admin-token-volunteer" };
  const id = accepted.body.agreement.id;

  // Bez důvodu zamítnout nejde; bez admin oprávnění také ne.
  const noReason = await req(`/api/volunteer-admin/agreements/${id}/reject`,
    { method: "POST", headers: adminToken, body: "{}" });
  assert.equal(noReason.status, 400);
  assert.equal(noReason.body.code, "reason_required");
  const noAdmin = await req(`/api/volunteer-admin/agreements/${id}/reject`,
    { method: "POST", headers: auth, body: JSON.stringify({ reason: "x" }) });
  assert.equal(noAdmin.status, 403);

  const rejected = await req(`/api/volunteer-admin/agreements/${id}/reject`,
    { method: "POST", headers: adminToken,
      body: JSON.stringify({ reason: "Chybí domluvená oblast pomoci." }) });
  assert.equal(rejected.status, 200, JSON.stringify(rejected.body));
  assert.equal(rejected.body.agreement.status, "rejected");
  assert.equal(rejected.body.agreement.active, false);
  assert.equal(rejected.body.agreement.decisionReason,
    "Chybí domluvená oblast pomoci.");
  assert.equal(rejected.body.emailSent, true);
  const mails = capturedMail.map(decodeMail).filter(
    (m) => m.rcpts.some((r) => r.includes("zamitnuty@example.cz"))
      && /zamítnuta/.test(m.subject));
  assert.equal(mails.length, 1);
  assert.match(mails[0].text, /Důvod zamítnutí: Chybí domluvená oblast pomoci\./);
  assert.match(mails[0].text, /podat znovu/);

  // Audit rozhodnutí neobsahuje důvod ani kontakt.
  const db = new DatabaseSync(dbPath);
  const audit = db.prepare(
    "SELECT action, target, detail FROM admin_audit_log WHERE action LIKE 'volunteer.agreement.%'",
  ).all();
  assert.ok(audit.some((a) => a.action === "volunteer.agreement.reject"
    && a.target === `agreement:${id}` && a.detail === "reason_recorded"));
  assert.ok(!JSON.stringify(audit).includes("Chybí domluvená"));
  assert.ok(!JSON.stringify(audit).includes("zamitnuty@example.cz"));
  db.close();

  // Po zamítnutí lze podat znovu; čekající jde odvolat.
  const resubmitted = await req("/api/volunteer/agreement/accept", {
    method: "POST", headers: auth,
    body: JSON.stringify({ consent: true, language: "cs",
      version: docs.version, documentHash: docs.documentHash }),
  });
  assert.equal(resubmitted.status, 201);
  assert.equal(resubmitted.body.agreement.status, "pending");
  assert.notEqual(resubmitted.body.agreement.id, id);
  const revokedPending = await req("/api/volunteer/agreement/revoke",
    { method: "POST", headers: auth, body: "{}" });
  assert.equal(revokedPending.body.revoked, true);
  assert.equal(revokedPending.body.agreement.active, false);
  assert.ok(revokedPending.body.agreement.revokedAt);
});

test("migrace: existující e-smlouvy zůstanou schválené (grandfathered)", async () => {
  const {
    createVolunteerTables, getVolunteerAgreement,
    isVolunteerAgreementVersionValid, volunteerDocuments,
    VOLUNTEER_DOC_VERSION,
  } = await import("./server/volunteer.mjs");
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT);
           INSERT INTO users VALUES (1, 'stary@example.cz'), (2, 'odvolany@example.cz');
           CREATE TABLE volunteer_agreements (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             user_id INTEGER NOT NULL, doc_version TEXT NOT NULL,
             language TEXT NOT NULL DEFAULT 'cs',
             document_hash TEXT NOT NULL,
             accepted_at TEXT NOT NULL DEFAULT (datetime('now')),
             revoked_at TEXT, ip_hash TEXT);
           INSERT INTO volunteer_agreements (user_id, doc_version, document_hash, accepted_at)
             VALUES (1, '2026-12-14.1', '${"a".repeat(64)}', '2026-12-14 19:43:28');
           INSERT INTO volunteer_agreements (user_id, doc_version, document_hash, accepted_at, revoked_at)
             VALUES (2, '2026-12-14.1', '${"b".repeat(64)}', '2026-12-14 10:00:00', '2026-12-14 11:00:00');`);
  createVolunteerTables(db);
  const old = getVolunteerAgreement(db, 1);
  assert.equal(old.status, "approved");
  assert.equal(old.active, true);
  assert.equal(old.decidedAt, "2026-12-14 19:43:28");
  // Grandfathered verze .1 platí i pro roli po zvýšení na .2.
  assert.equal(old.grandfathered, true);
  assert.equal(isVolunteerAgreementVersionValid(old), true);
  assert.equal(VOLUNTEER_DOC_VERSION, "2026-12-14.2");
  const docsCs = volunteerDocuments("cs");
  assert.ok(docsCs.agreement.includes("9. Schválení spolupráce"));
  assert.ok(docsCs.agreement.includes("samo nezakládá dobrovolnickou spolupráci"));
  assert.ok(docsCs.codex.includes("11. Schválení"));
  const docsSk = volunteerDocuments("sk");
  assert.ok(docsSk.agreement.includes("9. Schválenie spolupráce"));
  assert.ok(docsSk.agreement.includes("samo nezakladá dobrovoľnícku spoluprácu"));
  // Neschválená stará verze pro roli neplatí.
  assert.equal(isVolunteerAgreementVersionValid(
    { version: "2026-12-14.1", status: "approved", grandfathered: false }), false);
  assert.equal(isVolunteerAgreementVersionValid(
    { version: "2026-12-14.2", status: "approved", grandfathered: false }), true);
  const revoked = getVolunteerAgreement(db, 2);
  assert.equal(revoked.status, "approved");
  assert.equal(revoked.active, false);
  // Idempotentní opakování migrace nic nepřepíše.
  createVolunteerTables(db);
  assert.equal(getVolunteerAgreement(db, 1).active, true);
  db.close();
});
