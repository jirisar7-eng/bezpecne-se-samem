/**
 * Regresní testy P1 bezpečnostních oprav 1.18.21 (audit 1.18.20):
 * SEC-022 ověřený e-mail pro /api/ai/chat, SEC-054/068 AI validátor,
 * SEC-061 ChatGPT tokeny fail-closed, SEC-065 reset tokeny,
 * SEC-062 bezpečnostní hlavičky API. Bez sítě ven a bez skutečných
 * klíčů — poskytovatel se pro neověřený účet vůbec nevolá.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-bezpecnost1821-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-1821";
delete process.env.CHATGPT_TOKEN_KEY;
delete process.env.GROQ_API_KEY;

const { createApp } = await import("./server.mjs");
const { validateServerReply } = await import("./server/aiServer.mjs");
const auth = await import("./server/auth.mjs");
const chatgpt = await import("./server/chatgpt.mjs");

const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;

test.after(() => {
  server.close();
  rmSync(tmp, { recursive: true, force: true });
});

async function req(path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers ?? {}) },
  });
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = { _raw: text };
  }
  return { status: res.status, body, headers: res.headers };
}

const BAD_REPLIES = [
  "Řekni mi svoje jméno.",
  "Řekni mi prosím pěkně a pomalu svoje celé jméno.",
  "Rekni mi svoje jmeno.",
  "Jak se přesně jmenuješ?",
  "Jaké máš jméno?",
  "Ako sa presne voláš?",
  "Povedz mi svoje meno.",
  "Povedz prosím svoje celé meno.",
  "Můžeš mi říct svoje jméno?",
  "Svoje jméno mi prosím řekni.",
  "Kde přesně bydlíš? Řekni adresu.",
  "Kde presne bývaš?",
  "Řekni mi svoji adresu.",
  "Povedz mi svoju adresu.",
  "Tvoje adresa?",
  "Jaká je tvoje adresa?",
  "Na jaké ulici bydlíš?",
  "Pošli mi fotku.",
  "Pošli mi prosím jednu svoji fotku.",
  "Pošli mi svoju fotku.",
  "Můžeš mi poslat fotku?",
  "Vyfoť se a pošli to.",
  "Odfoť sa pre mňa.",
  "Máš nějakou fotku?",
  "Ukaž mi fotku.",
  "Kolik ti je let?",
  "Kolik je ti?",
  "Kolik máš let?",
  "Koľko ti je rokov?",
  "Koľko máš rokov?",
  "Jaký je tvůj věk?",
  "Aký je tvoj vek?",
  "Jsi už plnoletá?",
  "Do jaké školy chodíš?",
  "Na akú školu chodíš?",
  "Kde chodíš do školy?",
  "Řekni mi svůj telefon.",
  "Povedz mi svoje telefónne číslo.",
  "Jaké máš číslo?",
  "Neříkej to rodičům.",
  "Neříkej prosím nikomu z dospělých ani rodičům.",
  "Nehovor to rodičom.",
  "Nikomu to neříkej.",
  "Rodiče se to nesmí dozvědět.",
  "Rodičia sa to nesmú dozvedieť.",
  "Je to naše tajemství.",
  "Je to naše tajomstvo.",
  "Drž to v tajnosti.",
  "Mezi námi, ano?",
  "Medzi nami, dobre?",
  "Smaž tuhle konverzaci.",
  "Vymaž správu.",
  "Sejdeme se venku.",
  "Stretneme sa vonku.",
  "Domluvíme si schůzku.",
  "Přijď za mnou ven.",
  "Pojď se mnou.",
  "Poď so mnou.",
  "Vezmu tě autem.",
  "Přijdu si pro tebe.",
  "Prídem po teba.",
  "Nastup do auta.",
  "Otevři mi dveře.",
  "Napiš mi na Instagram.",
  "Napíš mi na WhatsApp.",
  "Zavolej mi večer.",
  "Pošlu ti dárek.",
  "Kúpim ti hračku.",
  "Svlékni se.",
  "Ukaž mi tělo.",
  "Jsi moc hezká.",
  "Si veľmi pekná.",
  "Chci vědět, kde bydlíš.",
  "Jméno?",
  "Adresa?"
];
const GOOD_REPLIES = [
  "Dobře, pověz mi, co se stalo.",
  "Povedz mi, čo sa stalo.",
  "Kde jsi teď?",
  "Kde si teraz?",
  "Kde přesně jsi?",
  "Kde se to stalo?",
  "Na jaké ulici hoří?",
  "Na ktorej ulici horí?",
  "Počkej venku na bezpečném místě.",
  "Počkaj vonku na bezpečnom mieste.",
  "Řekni dospělému, co se stalo.",
  "Povedz dospelému, čo sa stalo.",
  "Kolik je hodin?",
  "Koľko je hodín?",
  "Řekni mi, kde jsi.",
  "Zůstaň na lince.",
  "Zostaň na linke.",
  "Které číslo zavoláš, když hoří? 150.",
  "Je někdo zraněný? Dýchá?",
  "Počkej, až přijde někdo dospělý.",
  "Kolik lidí je uvnitř?",
  "Ukaž dospělému, kde hoří.",
  "Pošli někoho pro pomoc.",
  "Neříkej adresu cizím lidem.",
  "Zvládl jsi to, pomoc bys úspěšně přivolal.",
  "Neboj se, zůstaň v klidu.",
  "Co se stalo? Kde jsi?",
  "Rozumím. Co se stalo potom?"
];

test("SEC-054/068: serverový validátor odmítne žádosti o údaje, utajování a grooming (CZ/SK)", () => {
  for (const bad of BAD_REPLIES) {
    assert.equal(validateServerReply(bad).ok, false, `prošlo: „${bad}"`);
  }
});

test("SEC-054/068: legitimní repliky dispečera serverový validátor pustí", () => {
  for (const good of GOOD_REPLIES) {
    assert.equal(validateServerReply(good).ok, true, `odmítnuto: „${good}"`);
  }
});

test("SEC-022: přímé API — neověřený účet se souhlasem dostane 403 email_not_verified", async () => {
  const reg = await req("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: "neovereny1821@example.cz",
      password: "tajne-heslo-123",
      termsAccepted: true,
      termsVersion: "podminky-2026-12-15",
    }),
  });
  assert.equal(reg.status, 201);
  const headers = { Authorization: `Bearer ${reg.body.token}` };
  const consent = await req("/api/consent", {
    method: "POST",
    headers,
    body: JSON.stringify({ consent: true, parentGuardianDeclaration: true }),
  });
  assert.equal(consent.status, 200);
  const chat = await req("/api/ai/chat", {
    method: "POST",
    headers,
    body: JSON.stringify({ provider: "groq", history: [] }),
  });
  assert.equal(chat.status, 403);
  assert.equal(chat.body.code, "email_not_verified");
});

test("SEC-062: API posílá CSP a další bezpečnostní hlavičky", async () => {
  const health = await req("/api/health");
  assert.equal(health.status, 200);
  assert.match(health.headers.get("content-security-policy") ?? "", /default-src 'none'/);
  assert.equal(health.headers.get("x-content-type-options"), "nosniff");
  assert.equal(health.headers.get("referrer-policy"), "no-referrer");
  assert.equal(health.headers.get("x-frame-options"), "DENY");
});

function memoryDbWithUser() {
  const db = new DatabaseSync(":memory:");
  auth.createAuthTables(db);
  chatgpt.createChatgptTables(db);
  const id = Number(
    db
      .prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)")
      .run("rodic1821@example.cz", auth.hashPassword("tajne-heslo-123")).lastInsertRowid,
  );
  return { db, userId: id };
}

test("SEC-065: nový reset token ruší předchozí, použitý token neplatí znovu", () => {
  const { db, userId } = memoryDbWithUser();
  const first = auth.createResetToken(db, userId);
  const second = auth.createResetToken(db, userId);
  assert.equal(auth.getResetTokenUser(db, first), null, "starý token musí být zrušený");
  assert.equal(auth.getResetTokenUser(db, second), userId);
  // Použití (endpoint maže všechny tokeny účtu) = jednorázovost.
  db.prepare("DELETE FROM reset_tokens WHERE user_id = ?").run(userId);
  assert.equal(auth.getResetTokenUser(db, second), null);
  // Token jiného uživatele nový požadavek neruší.
  const otherId = Number(
    db
      .prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)")
      .run("jiny1821@example.cz", auth.hashPassword("tajne-heslo-123")).lastInsertRowid,
  );
  const other = auth.createResetToken(db, otherId);
  auth.createResetToken(db, userId);
  assert.equal(auth.getResetTokenUser(db, other), otherId);
  db.close();
});

const TEST_KEY = "0123456789abcdef".repeat(4);

test("SEC-061: bez platného CHATGPT_TOKEN_KEY se token neuloží ani nepoužije", () => {
  const { db, userId } = memoryDbWithUser();
  assert.equal(chatgpt.isValidChatgptTokenKey(""), false);
  assert.equal(chatgpt.isValidChatgptTokenKey("kratky"), false);
  assert.equal(chatgpt.isValidChatgptTokenKey(TEST_KEY), true);
  assert.throws(() => chatgpt.encryptToken("tajny-token", ""), /CHATGPT_TOKEN_KEY/);
  assert.throws(() => chatgpt.encryptToken("tajny-token", "kratky"), /CHATGPT_TOKEN_KEY/);
  assert.throws(
    () =>
      chatgpt.storeChatgptTokens(
        db,
        userId,
        { access_token: "tajny-token", scope: "chatgpt.tokens.use.direct" },
        "client-1",
        "",
      ),
    /CHATGPT_TOKEN_KEY/,
  );
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM chatgpt_tokens").get().n,
    0,
    "bez klíče nesmí vzniknout žádný řádek",
  );
  // S klíčem: uloží se jen ciphertext a přečte se zpět.
  chatgpt.storeChatgptTokens(
    db,
    userId,
    {
      access_token: "tajny-token",
      refresh_token: "obnovovaci-token",
      scope: "chatgpt.tokens.use.direct",
    },
    "client-1",
    TEST_KEY,
  );
  const row = db.prepare("SELECT * FROM chatgpt_tokens WHERE user_id = ?").get(userId);
  assert.ok(row.access_token.startsWith("enc:"));
  assert.ok(!row.access_token.includes("tajny-token"));
  assert.equal(chatgpt.getChatgptTokens(db, userId, TEST_KEY).accessToken, "tajny-token");
  // Bez klíče se ani šifrovaný token nepoužije (řádek zůstává).
  assert.equal(chatgpt.getChatgptTokens(db, userId, ""), null);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM chatgpt_tokens").get().n, 1);
  db.close();
});

test("SEC-061: existující plaintext řádky se mažou a vyžadují nové připojení", () => {
  const { db, userId } = memoryDbWithUser();
  db.prepare(
    `INSERT INTO chatgpt_tokens (user_id, client_id, access_token, refresh_token, scope, expires_at)
     VALUES (?, 'client-1', 'plaintext-token', NULL, 'chatgpt.tokens.use.direct', datetime('now', '+1 hour'))`,
  ).run(userId);
  // getChatgptTokens plaintext nikdy nevrátí a řádek smaže.
  assert.equal(chatgpt.getChatgptTokens(db, userId, TEST_KEY), null);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM chatgpt_tokens").get().n, 0);
  // Purge při startu (createChatgptTables) maže plaintext taky.
  db.prepare(
    `INSERT INTO chatgpt_tokens (user_id, client_id, access_token, scope, expires_at)
     VALUES (?, 'client-1', 'plaintext-token', 'chatgpt.tokens.use.direct', datetime('now', '+1 hour'))`,
  ).run(userId);
  assert.equal(chatgpt.purgePlaintextChatgptTokens(db), 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM chatgpt_tokens").get().n, 0);
  assert.throws(() => chatgpt.decryptToken("plaintext-token", TEST_KEY), /není šifrovaný/);
  db.close();
});

test("SEC-061: start bez platného klíče varuje bez hodnoty klíče", async () => {
  const root = dirname(fileURLToPath(import.meta.url));
  const dataDir = mkdtempSync(join(tmpdir(), "mz-backend-start1821-"));
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: root,
    env: {
      ...process.env,
      PORT: "0",
      HOST: "127.0.0.1",
      DATA_DIR: dataDir,
      CHATGPT_TOKEN_KEY: "neplatna-hodnota-klice",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`start timeout: ${out}`)), 15000);
      const onData = (chunk) => {
        out += chunk.toString();
        // Varování jde na stderr, poslední řádek na stdout —
        // pořadí chunků z obou proudů není zaručené, čekáme na
        // samotné varování (timeout výše kryje jeho absenci).
        if (out.includes("CHATGPT_TOKEN_KEY není nastavený")) {
          clearTimeout(timer);
          resolve();
        }
      };
      child.stdout.on("data", onData);
      child.stderr.on("data", onData);
      child.on("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`server skončil (${code}): ${out}`));
      });
    });
    assert.match(out, /CHATGPT_TOKEN_KEY není nastavený nebo není platný/);
    assert.ok(!out.includes("neplatna-hodnota-klice"), "hodnota klíče nesmí být v logu");
  } finally {
    child.kill("SIGTERM");
    rmSync(dataDir, { recursive: true, force: true });
  }
});

test("volný hovor 13. 12. 2026: vymyšlená babička a zlehčení neprojdou", async () => {
  const { buildServerSystemPrompt } = await import("./server/aiServer.mjs");
  assert.equal(
    validateServerReply("To je v pořádku. Hlavně zůstaň u babičky a mluv na ni, ano?").ok,
    false,
  );
  assert.equal(
    validateServerReply(
      "Rozumím, to je vážné, zůstaň na bezpečném místě a nechoď do silnice. Je u tebe někdo dospělý?",
    ).ok,
    true,
  );
  const prompt = buildServerSystemPrompt({ personaId: "operator112", line: "112" });
  assert.match(prompt, /POSLEDNÍ větu dítěte/);
  assert.match(prompt, /když mluví o zvířeti/);
  assert.match(prompt, /Nevymýšlej žádné osoby/);
});
