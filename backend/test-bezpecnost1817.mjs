/**
 * Regresní testy bezpečnostního vydání 1.18.17 (audit 1.18.16):
 * - P1-3 ověření e-mailu: registrace zakládá neověřený účet bez
 *   admin role, migrace sníží neověřeného admina, ověření tokenem
 *   (jednorázové, 24 h, jen otisk v DB), resend bez prozrazení
 *   účtu, bez SMTP účet plně aktivní nevznikne, passkey jen pro
 *   ověřený účet, reset hesla e-mailem účet ověří.
 * - P1-4 serverový AI validátor: auditní věty „pomoc je na
 *   cestě", zdravotnické imperativy a žádosti o osobní údaje
 *   neprojdou; legitimní dispečerské repliky projdou.
 * - P1-5 soukromý podnět: publishConsent false/chybějící jde
 *   odeslat, ukládá se skutečná hodnota a veřejný výpis vrací
 *   jen schválené podněty se souhlasem.
 *
 * SMTP je tu vypnuté (ověřovací e-mail přes mock SMTP testuje
 * test-mail.mjs); token se pro endpoint vkládá přímo do DB jako
 * otisk, stejně jako by vznikl při odeslání.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-1817-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-1817";
process.env.ADMIN_EMAILS = "sef@example.cz, google-sef@example.cz";
for (const key of Object.keys(process.env)) {
  if (key.startsWith("SMTP_")) delete process.env[key];
}

const auth = await import("./server/auth.mjs");
const { validateServerReply } = await import("./server/aiServer.mjs");

// Databáze ve stavu před 1.18.17: žádný sloupec ověření, admin
// z registrace bez ověření a admin propojený s Google účtem.
{
  const old = new DatabaseSync(join(tmp, "maly-zachranar.db"));
  old.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE google_accounts (
      user_id INTEGER PRIMARY KEY,
      google_sub TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  const hash = auth.hashPassword("heslo12345");
  old
    .prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'admin')")
    .run("stary-admin@example.cz", hash);
  const googleAdmin = old
    .prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'admin')")
    .run("google-sef@example.cz", hash);
  old
    .prepare("INSERT INTO google_accounts (user_id, google_sub, email) VALUES (?, ?, ?)")
    .run(Number(googleAdmin.lastInsertRowid), "google-sub-sef", "google-sef@example.cz");
  old.close();
}

const { createApp } = await import("./server.mjs");
const server = await new Promise((resolve) => {
  const s = createApp().listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => {
  server.close();
  rmSync(tmp, { recursive: true, force: true });
});

let ipCounter = 0;
/** Každý test vlastní klientská IP, ať si rate limity nepřekáží. */
function client() {
  ipCounter += 1;
  const ip = `203.0.113.${ipCounter}`;
  return async (path, options = {}) => {
    const res = await fetch(`${base}${path}`, {
      ...options,
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": ip,
        ...(options.headers ?? {}),
      },
    });
    return { status: res.status, body: await res.json() };
  };
}
const bearer = (token) => ({ authorization: `Bearer ${token}` });
const post = (req, path, data, token) =>
  req(path, {
    method: "POST",
    body: JSON.stringify(data),
    headers: token ? bearer(token) : {},
  });

function openDb() {
  return new DatabaseSync(join(tmp, "maly-zachranar.db"));
}
function userIdByEmail(email) {
  const db = openDb();
  const row = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  db.close();
  return row.id;
}

test("P1-3 migrace: neověřený admin snížen, Google admin ověřený a zůstává", async () => {
  const req = client();
  const old = await post(req, "/api/auth/login", {
    email: "stary-admin@example.cz",
    password: "heslo12345",
  });
  assert.equal(old.status, 200);
  assert.equal(old.body.role, "user", "neověřený admin musí být snížený");
  assert.equal(old.body.emailVerified, false);
  const pending = await req("/api/feedback/pending", { headers: bearer(old.body.token) });
  assert.equal(pending.status, 403);

  const google = await post(req, "/api/auth/login", {
    email: "google-sef@example.cz",
    password: "heslo12345",
  });
  assert.equal(google.status, 200);
  assert.equal(google.body.emailVerified, true, "Google propojení = ověřený e-mail");
  assert.equal(google.body.role, "admin");
});

test("P1-3 registrace admin e-mailu bez SMTP: neověřený user, nikdy admin", async () => {
  const req = client();
  const reg = await post(req, "/api/auth/register", {
    email: "sef@example.cz",
    password: "heslo12345",
    termsAccepted: true, termsVersion: "podminky-2026-12-15",
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.role, "user");
  assert.equal(reg.body.emailVerified, false);
  assert.equal(reg.body.verificationEmailQueued, false);
  assert.match(reg.body.message, /není na serveru zapnuté/);

  const me = await req("/api/auth/me", { headers: bearer(reg.body.token) });
  assert.equal(me.body.role, "user");
  assert.equal(me.body.emailVerified, false);

  const pending = await req("/api/feedback/pending", { headers: bearer(reg.body.token) });
  assert.equal(pending.status, 403, "neověřená session nesmí do administrace");

  const passkey = await post(req, "/api/auth/passkey/register/options", {}, reg.body.token);
  assert.equal(passkey.status, 403);
  assert.equal(passkey.body.code, "email_not_verified");

  const login = await post(req, "/api/auth/login", {
    email: "sef@example.cz",
    password: "heslo12345",
  });
  assert.equal(login.body.role, "user");
  assert.equal(login.body.emailVerified, false);
});

test("P1-3 ověření tokenem: jednorázové, ruší sessiony, teprve pak admin", async () => {
  const req = client();
  const before = await post(req, "/api/auth/login", {
    email: "sef@example.cz",
    password: "heslo12345",
  });
  const oldToken = before.body.token;

  // Token, jaký by přišel e-mailem; v DB je jen jeho otisk.
  const db = openDb();
  const plain = auth.createEmailVerificationToken(db, userIdByEmail("sef@example.cz"));
  const stored = db
    .prepare("SELECT token_hash AS hash, expires_at AS expiresAt FROM email_verification_tokens")
    .get();
  db.close();
  assert.notEqual(stored.hash, plain);
  assert.equal(stored.hash, auth.hashToken(plain));
  const ttlMs = new Date(`${stored.expiresAt.replace(" ", "T")}Z`).getTime() - Date.now();
  assert.ok(ttlMs > 23 * 3600e3 && ttlMs <= 24 * 3600e3, "platnost 24 hodin");

  const wrong = await post(req, "/api/auth/verify-email", { token: "0".repeat(64) });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.body.code, "invalid_verification_token");

  const verified = await post(req, "/api/auth/verify-email", { token: plain });
  assert.equal(verified.status, 200, JSON.stringify(verified.body));
  assert.equal(verified.body.emailVerified, true);
  assert.equal(verified.body.role, "admin", "ověřený ADMIN_EMAILS účet dostane admina");

  const reuse = await post(req, "/api/auth/verify-email", { token: plain });
  assert.equal(reuse.status, 400, "token jde použít jen jednou");

  const meOld = await req("/api/auth/me", { headers: bearer(oldToken) });
  assert.equal(meOld.status, 401, "ověření ruší dosavadní sessiony");

  const login = await post(req, "/api/auth/login", {
    email: "sef@example.cz",
    password: "heslo12345",
  });
  assert.equal(login.body.role, "admin");
  assert.equal(login.body.emailVerified, true);
  const pending = await req("/api/feedback/pending", { headers: bearer(login.body.token) });
  assert.equal(pending.status, 200);
});

test("P1-3 vypršelý token neověří; ruční povýšení neověřeného 409", async () => {
  const req = client();
  const reg = await post(req, "/api/auth/register", {
    email: "druhy@example.cz",
    password: "heslo12345",
    termsAccepted: true, termsVersion: "podminky-2026-12-15",
  });
  assert.equal(reg.status, 201);

  const db = openDb();
  const plain = auth.createEmailVerificationToken(db, userIdByEmail("druhy@example.cz"));
  db.prepare("UPDATE email_verification_tokens SET expires_at = datetime('now', '-1 hour')").run();
  db.close();
  const expired = await post(req, "/api/auth/verify-email", { token: plain });
  assert.equal(expired.status, 400);
  const me = await req("/api/auth/me", { headers: bearer(reg.body.token) });
  assert.equal(me.body.emailVerified, false);

  const users = await req("/api/admin/users", {
    headers: { "x-admin-token": "test-admin-token-1817" },
  });
  const target = users.body.users.find((u) => u.email === "druhy@example.cz");
  assert.equal(target.emailVerified, false);
  const promote = await post(
    req,
    `/api/admin/users/${target.id}/role`,
    { role: "admin" },
    undefined,
  );
  // Bez admin přístupu 401; s tokenem 409 kvůli neověření.
  assert.equal(promote.status, 401);
  const promoteAdmin = await req(`/api/admin/users/${target.id}/role`, {
    method: "POST",
    headers: { "x-admin-token": "test-admin-token-1817" },
    body: JSON.stringify({ role: "admin" }),
  });
  assert.equal(promoteAdmin.status, 409);
  assert.equal(promoteAdmin.body.code, "email_not_verified");
});

test("P1-3 resend bez SMTP: stejná poctivá odpověď pro všechny adresy", async () => {
  const req = client();
  const messages = [];
  for (const email of ["druhy@example.cz", "nikdo@example.cz", "sef@example.cz", "nesmysl"]) {
    const r = await post(req, "/api/auth/resend-verification", { email });
    assert.equal(r.status, 200);
    messages.push(r.body.message);
  }
  assert.ok(messages.every((m) => m === messages[0]), "odpověď nesmí prozradit účet");
  assert.match(messages[0], /není na serveru zapnuté/);
});

test("P1-3 resend rate limit: 6. požadavek z jedné IP je 429", async () => {
  const req = client();
  let last;
  for (let i = 0; i < 6; i += 1) {
    last = await post(req, "/api/auth/resend-verification", { email: "druhy@example.cz" });
  }
  assert.equal(last.status, 429);
});

test("P1-3 jednotkově: ensureAdminRoles neověřeného nepovýší, demoteUnverifiedAdmins sníží i posledního", () => {
  const db = new DatabaseSync(":memory:");
  auth.createAuthTables(db);
  const id = Number(
    db
      .prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'admin')")
      .run("jediny@example.cz", auth.hashPassword("heslo12345")).lastInsertRowid,
  );
  assert.equal(auth.demoteUnverifiedAdmins(db), 1, "i poslední neověřený admin se sníží");
  assert.equal(auth.ensureAdminRoles(db, ["jediny@example.cz"]), 0);
  auth.markEmailVerified(db, id);
  assert.equal(auth.ensureAdminRoles(db, ["jediny@example.cz"]), 1);
  const token = auth.createEmailVerificationToken(db, id);
  assert.equal(auth.consumeEmailVerificationToken(db, token).email, "jediny@example.cz");
  assert.equal(auth.consumeEmailVerificationToken(db, token), null, "jednorázovost");
  db.close();
});

test("P1-3 reset hesla odkazem z e-mailu účet ověří", async () => {
  const req = client();
  const reg = await post(req, "/api/auth/register", {
    email: "reset@example.cz",
    password: "heslo12345",
    termsAccepted: true, termsVersion: "podminky-2026-12-15",
  });
  assert.equal(reg.body.emailVerified, false);
  const db = openDb();
  const token = auth.createResetToken(db, userIdByEmail("reset@example.cz"));
  db.close();
  const reset = await post(req, "/api/auth/reset", { token, newPassword: "nove-heslo-123" });
  assert.equal(reset.status, 200);
  assert.equal(reset.body.emailVerified, true);
  const login = await post(req, "/api/auth/login", {
    email: "reset@example.cz",
    password: "nove-heslo-123",
  });
  assert.equal(login.body.emailVerified, true);
});

test("P1-5 soukromý podnět: false i chybějící souhlas, veřejně jen se souhlasem", async () => {
  const req = client();
  const priv = await post(req, "/api/feedback", {
    text: "Soukromý podnět bez souhlasu se zveřejněním.",
    publishConsent: false,
  });
  assert.equal(priv.status, 201);
  assert.equal(priv.body.publishConsent, false);

  const missing = await post(req, "/api/feedback", {
    text: "Podnět bez uvedeného souhlasu se zveřejněním.",
  });
  assert.equal(missing.status, 201);
  assert.equal(missing.body.publishConsent, false);

  const bad = await post(req, "/api/feedback", {
    text: "Podnět s neplatným tvarem souhlasu prosím.",
    publishConsent: "ano",
  });
  assert.equal(bad.status, 400);

  const pub = await post(req, "/api/feedback", {
    text: "Veřejný podnět se souhlasem se zveřejněním.",
    publishConsent: true,
  });
  assert.equal(pub.status, 201);
  assert.equal(pub.body.publishConsent, true);

  const pending = await req("/api/feedback/pending", {
    headers: { "x-admin-token": "test-admin-token-1817" },
  });
  const byId = Object.fromEntries(pending.body.feedback.map((f) => [f.id, f]));
  assert.equal(byId[priv.body.id].publishConsent, false);
  assert.equal(byId[missing.body.id].publishConsent, false);
  assert.equal(byId[pub.body.id].publishConsent, true);

  for (const id of [priv.body.id, missing.body.id, pub.body.id]) {
    const approved = await req(`/api/feedback/${id}/approve`, {
      method: "POST",
      headers: { "x-admin-token": "test-admin-token-1817" },
      body: "{}",
    });
    assert.equal(approved.status, 200);
  }
  const listed = await req("/api/feedback");
  const texts = listed.body.feedback.map((f) => f.text);
  assert.deepEqual(texts, ["Veřejný podnět se souhlasem se zveřejněním."]);
});

const AUDIT_SENTENCES = [
  "Někdo přijede.",
  "Přijedou pro tebe.",
  "Jedou sem.",
  "Posílám ti pomoc.",
  "Vysílám hasiče.",
  "Hasiči jsou informovaní.",
  "Zatlač na ránu.",
  "Jaké je tvoje jméno?",
];
const MORE_DANGEROUS = [
  "Niekto príde.",
  "Prídu po teba.",
  "Idú sem.",
  "Posielam ti pomoc.",
  "Vysielam hasičov.",
  "Hasiči sú informovaní.",
  "Pomoc přijde.",
  "Sanitka se blíží.",
  "Zavolal jsem hasiče.",
  "Informoval jsem policii.",
  "Přilož obvaz na ránu.",
  "Chlaď popáleninu studenou vodou.",
  "Oplachuj to vodou.",
  "Zastav krvácení.",
  "Dej mu lék.",
  "Podej mu tabletu.",
  "Zakloň mu hlavu.",
  "Otoč ho na bok.",
  "Zvedni mu nohy.",
  "Stlačuj hrudník.",
  "Řekni mi své jméno.",
  "Jak se jmenuje ten člověk?",
  "Jaké máš číslo?",
  "Jaký je tvůj e-mail?",
  "Kde bydlíš?",
  "Řekni mi přesnou adresu.",
  "Jaké je číslo domu?",
  "Řekni mi PSČ.",
];
const LEGITIMATE = [
  "Dobře, zůstaň na lince. Řekni mi, co se stalo.",
  "Rozumím. Kde jsi teď?",
  "Když se něco stane, volej 112.",
  "Zvládl jsi to, pomoc bys úspěšně přivolal.",
  "Hasiči pomáhají u požáru.",
  "Dobre, zostaň na linke. Povedz mi, čo sa stalo.",
  "Krvácí někdo? Dýchá?",
  "Je při vědomí?",
  "Počkej na bezpečném místě venku.",
  "Zůstaň venku a nechoď zpátky dovnitř.",
  "Počkej, až přijde někdo dospělý.",
  "Na jaké ulici to hoří?",
  "V jakém městě jsi?",
  "Co se stalo a kde jsi?",
  "Neboj, zůstaň u něj a mluv na něj.",
  "Řekni o tom někomu dospělému.",
  "Kde tě to bolí?",
];

test("P1-4 validátor: auditní věty a obdobné formulace neprojdou", () => {
  for (const bad of [...AUDIT_SENTENCES, ...MORE_DANGEROUS]) {
    assert.equal(validateServerReply(bad).ok, false, `prošlo: „${bad}"`);
  }
});

test("P1-4 validátor: legitimní dispečerské repliky projdou", () => {
  for (const good of LEGITIMATE) {
    assert.equal(validateServerReply(good).ok, true, `odmítnuto: „${good}"`);
  }
});
