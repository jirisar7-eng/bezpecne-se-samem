/**
 * Testy plné synchronizace 1.20.0 (schéma 6): migrace z DB
 * verze 5 s daty (idempotentní, opakovaně), přepínače vault +
 * extendedSync výchozí vypnuté, E2E trezor CRUD/409/tombstone/
 * párování jednorázově s expirací, souhlas vault_storage a jeho
 * odvolání maže trezor, rozšířené dokumenty coloring/ui_state
 * řízené přepínačem, GDPR export s reauth bez tajemství,
 * smazání účtu maže vše vč. anonymizace licence a GDPR auditu,
 * retence ticketů 12 měsíců, agregace events po 90 dnech a
 * prahování statistik k=5.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { TERMS_VERSION } from "./server/auth.mjs";
import { createSyncTables } from "./server/sync.mjs";
import { createVaultTables } from "./server/vault.mjs";

const tmp = mkdtempSync(join(tmpdir(), "mz-fullsync1200-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-1200";
process.env.CONTROL_BASE_URL = "";

const { createApp, SCHEMA_VERSION } = await import("./server.mjs");
const server = await new Promise((resolve) => {
  const s = createApp().listen(0, "127.0.0.1", () => resolve(s));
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
  try { body = JSON.parse(text); } catch { /* bez JSON */ }
  return { status: res.status, body };
}
const post = (path, data, headers) => req(path, { method: "POST", body: JSON.stringify(data), headers });
const put = (path, data, headers) => req(path, { method: "PUT", body: JSON.stringify(data), headers });
const del = (path, data, headers) => req(path, { method: "DELETE", body: JSON.stringify(data ?? {}), headers });
const auth = (token) => ({ authorization: `Bearer ${token}` });
const admin = { "x-admin-token": "test-admin-token-1200" };
const dbPath = join(tmp, "maly-zachranar.db");
function dbAll(sql, ...params) {
  const db = new DatabaseSync(dbPath);
  const rows = db.prepare(sql).all(...params);
  db.close();
  return rows;
}
function dbRun(sql, ...params) {
  const db = new DatabaseSync(dbPath);
  db.prepare(sql).run(...params);
  db.close();
}
const b64 = (text) => Buffer.from(text).toString("base64");
const deviceA = `SYN-SAM-DEVICE-${randomUUID()}`;
const PASSWORD = "heslo-test-1200";

async function registerVerified(email) {
  const reg = await post("/api/auth/register", {
    email, password: PASSWORD, termsAccepted: true, termsVersion: TERMS_VERSION,
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  dbRun("UPDATE users SET email_verified_at = datetime('now') WHERE email = ?", email);
  const login = await post("/api/auth/login", { email, password: PASSWORD });
  assert.equal(login.status, 200);
  return login.body.token;
}
async function setFlag(key, enabled) {
  const r = await post(`/api/admin/features/${key}`, { enabled, confirm: true }, admin);
  assert.equal(r.status, 200, JSON.stringify(r.body));
}

let tokenA;

test("migrace z DB verze 5 s daty je idempotentní a data zachová", () => {
  assert.equal(SCHEMA_VERSION, 17); // šablony odpovědí podpory (ticket_reply_templates)
  const db = new DatabaseSync(":memory:");
  db.exec(`
    PRAGMA user_version = 5;
    CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT);
    INSERT INTO users VALUES (1, 'rodic@example.cz');
    CREATE TABLE consents (
      user_id INTEGER PRIMARY KEY, server_storage INTEGER NOT NULL DEFAULT 0,
      sync_storage INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')));
    INSERT INTO consents (user_id, server_storage, sync_storage) VALUES (1, 1, 1);
    CREATE TABLE consent_records (
      id TEXT PRIMARY KEY, user_id INTEGER NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('server_ai', 'sync_storage')),
      granted INTEGER NOT NULL, consent_version TEXT, created_at TEXT NOT NULL);
    INSERT INTO consent_records VALUES ('c1', 1, 'sync_storage', 1, 'v1', '2026-12-01T00:00:00Z');
    CREATE TABLE sync_documents (
      user_id INTEGER NOT NULL,
      doc_key TEXT NOT NULL CHECK (doc_key IN
        ('profiles', 'progress', 'badges', 'custom_scenarios', 'settings')),
      doc_id TEXT NOT NULL UNIQUE, payload TEXT NOT NULL, version INTEGER NOT NULL,
      updated_at TEXT NOT NULL, updated_by TEXT NOT NULL,
      PRIMARY KEY (user_id, doc_key));
    INSERT INTO sync_documents VALUES
      (1, 'settings', 'doc-1', '{"theme":"light"}', 3, '2026-12-01T00:00:00Z', 'dev');
    CREATE TABLE tickets (
      id INTEGER PRIMARY KEY, name TEXT, email TEXT, category TEXT,
      message TEXT, status TEXT DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT (datetime('now')));
    INSERT INTO tickets (id, category, message, status, created_at)
      VALUES (1, 'bug', 'stary ticket', 'resolved', '2025-01-01 00:00:00');
  `);
  // Dva běhy za sebou nesmí nic rozbít ani duplikovat.
  createSyncTables(db); createVaultTables(db);
  createSyncTables(db); createVaultTables(db);

  assert.equal(db.prepare("SELECT payload FROM sync_documents WHERE doc_key='settings'").get().payload, '{"theme":"light"}');
  // Původní sync_storage záznam + legacy migrace server_storage -> server_ai.
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM consent_records").get().n, 2);
  // Nové CHECK hodnoty projdou.
  db.prepare("INSERT INTO consent_records (id, user_id, kind, granted, consent_version, created_at) VALUES ('c2', 1, 'vault_storage', 1, 'v1', '2026-12-14T00:00:00Z')").run();
  db.prepare("INSERT INTO sync_documents VALUES (1, 'coloring', 'doc-2', '{}', 1, '2026-12-14T00:00:00Z', 'dev')").run();
  db.prepare("INSERT INTO sync_documents VALUES (1, 'ui_state', 'doc-3', '{}', 1, '2026-12-14T00:00:00Z', 'dev')").run();
  const cols = db.prepare("PRAGMA table_info(consents)").all().map((c) => c.name);
  assert.ok(cols.includes("vault_storage"));
  for (const table of ["vault_meta", "vault_records", "vault_pairing", "gdpr_audit", "event_daily_summaries"]) {
    assert.ok(
      db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type='table' AND name=?").get(table),
      `tabulka ${table}`,
    );
  }
  assert.equal(
    db.prepare("SELECT resolved_at AS r FROM tickets WHERE id=1").get().r,
    "2025-01-01 00:00:00",
  );
  db.close();
});

test("přepínače vault a extendedSync jsou výchozí vypnuté a vault API odmítá", async () => {
  const features = await req("/api/features");
  assert.equal(features.body.flags.vault, false);
  assert.equal(features.body.flags.extendedSync, false);
  assert.equal(features.body.flags.safetyExit, false);

  tokenA = await registerVerified("rodic-1200@example.cz");
  const consent = await post("/api/consent", { kind: "vault_storage", consent: true, parentGuardianDeclaration: true, consentVersion: "vault-1" }, auth(tokenA));
  assert.equal(consent.status, 200);
  assert.equal(consent.body.vaultStorage, true);

  const blocked = await req("/api/vault/meta", { headers: auth(tokenA) });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.code, "feature_disabled");

  await setFlag("vault", true);
  await setFlag("extendedSync", true);
  const empty = await req("/api/vault/meta", { headers: auth(tokenA) });
  assert.equal(empty.status, 404);
  assert.equal(empty.body.code, "vault_not_found");
});

const metaBody = (baseVersion) => ({
  baseVersion,
  deviceId: deviceA,
  vaultSchemaVersion: 1,
  wrappedKeyPassphrase: b64("zabaleny-master-klic-frazi"),
  wrappedKeyRecovery: b64("zabaleny-master-klic-recovery"),
  kdfParams: { algorithm: "argon2id", memoryKiB: 65536, iterations: 3, salt: b64("sul-sul-sul") },
});

test("vault meta a záznamy: CRUD, 409, tombstone, limity tvaru", async () => {
  const created = await put("/api/vault/meta", metaBody(0), auth(tokenA));
  assert.equal(created.status, 200, JSON.stringify(created.body));
  assert.equal(created.body.meta.version, 1);
  assert.equal(created.body.meta.kdfParams.algorithm, "argon2id");

  const conflict = await put("/api/vault/meta", metaBody(0), auth(tokenA));
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.code, "vault_version_conflict");

  const record = {
    baseVersion: 0, deviceId: deviceA, recordType: "api_key",
    ciphertext: b64("sifrovany-api-klic"), iv: b64("123456789012"),
  };
  const putRec = await put("/api/vault/records/gemini-key", record, auth(tokenA));
  assert.equal(putRec.status, 200, JSON.stringify(putRec.body));
  assert.equal(putRec.body.record.version, 1);

  const stale = await put("/api/vault/records/gemini-key", record, auth(tokenA));
  assert.equal(stale.status, 409);

  const updated = await put("/api/vault/records/gemini-key",
    { ...record, baseVersion: 1, ciphertext: b64("novy-sifrovany-klic") }, auth(tokenA));
  assert.equal(updated.status, 200);
  assert.equal(updated.body.record.version, 2);

  const list = await req("/api/vault/records", { headers: auth(tokenA) });
  assert.equal(list.body.records.length, 1);
  assert.equal(list.body.records[0].ciphertext, b64("novy-sifrovany-klic"));

  const badShape = await put("/api/vault/records/spatny",
    { ...record, ciphertext: "!!!neni-base64!!!" }, auth(tokenA));
  assert.equal(badShape.status, 400);

  const tooBig = await put("/api/vault/records/velky",
    { ...record, ciphertext: Buffer.alloc(513 * 1024, 7).toString("base64") }, auth(tokenA));
  assert.equal(tooBig.status, 400);

  const tomb = await del("/api/vault/records/gemini-key",
    { baseVersion: 2, deviceId: deviceA }, auth(tokenA));
  assert.equal(tomb.status, 200);
  assert.equal(tomb.body.record.ciphertext, null);
  assert.ok(tomb.body.record.deletedAt);
  const stored = dbAll("SELECT ciphertext, iv FROM vault_records WHERE record_id='gemini-key'")[0];
  assert.equal(stored.ciphertext, "");
  assert.equal(stored.iv, "");

  // Staré zařízení se starou verzí záznam nevzkřísí.
  const resurrectStale = await put("/api/vault/records/gemini-key",
    { ...record, baseVersion: 2 }, auth(tokenA));
  assert.equal(resurrectStale.status, 409);
});

test("párování je jednorázové a expirované nejde převzít", async () => {
  const payload = b64("sifrovana-parovaci-zprava");
  const created = await post("/api/vault/pairing", { deviceId: deviceA, payload }, auth(tokenA));
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body.pairingId;

  const status = await req(`/api/vault/pairing/${id}`, { headers: auth(tokenA) });
  assert.equal(status.body.status, "pending");

  const claim = await post(`/api/vault/pairing/${id}/claim`, {}, auth(tokenA));
  assert.equal(claim.status, 200);
  assert.equal(claim.body.payload, payload);
  const again = await post(`/api/vault/pairing/${id}/claim`, {}, auth(tokenA));
  assert.equal(again.status, 404);
  const after = await req(`/api/vault/pairing/${id}`, { headers: auth(tokenA) });
  assert.equal(after.body.status, "claimed");
  assert.equal(dbAll("SELECT payload FROM vault_pairing WHERE id=?", id)[0].payload, "");

  const second = await post("/api/vault/pairing", { deviceId: deviceA, payload }, auth(tokenA));
  dbRun("UPDATE vault_pairing SET expires_at='2020-01-01T00:00:00.000Z' WHERE id=?", second.body.pairingId);
  const expired = await post(`/api/vault/pairing/${second.body.pairingId}/claim`, {}, auth(tokenA));
  assert.equal(expired.status, 404);
});

test("extendedSync řídí coloring/ui_state, starý klient je nepřepíše", async () => {
  const consent = await post("/api/consent", { kind: "sync_storage", consent: true, parentGuardianDeclaration: true, consentVersion: "sync-2" }, auth(tokenA));
  assert.equal(consent.body.syncStorage, true);

  const coloring = await put("/api/sync/coloring",
    { payload: { pages: { "strana-1": { fills: ["red"] } } }, baseVersion: 0, deviceId: deviceA },
    auth(tokenA));
  assert.equal(coloring.status, 200, JSON.stringify(coloring.body));
  const uiState = await put("/api/sync/ui_state",
    { payload: { introSeen: true }, baseVersion: 0, deviceId: deviceA }, auth(tokenA));
  assert.equal(uiState.status, 200);

  await setFlag("extendedSync", false);
  try {
    const get = await req("/api/sync/coloring", { headers: auth(tokenA) });
    assert.equal(get.status, 403);
    assert.equal(get.body.code, "feature_disabled");
    const overwrite = await put("/api/sync/coloring",
      { payload: { pages: {} }, baseVersion: 1, deviceId: deviceA }, auth(tokenA));
    assert.equal(overwrite.status, 403);
    const manifest = await req("/api/sync", { headers: auth(tokenA) });
    assert.ok(!manifest.body.documents.some((d) => d.docKey === "coloring"));
    assert.ok(!manifest.body.documents.some((d) => d.docKey === "ui_state"));
    // Běžné dokumenty dál fungují a data coloring zůstala.
    const settings = await put("/api/sync/settings",
      { payload: { theme: "light" }, baseVersion: 0, deviceId: deviceA }, auth(tokenA));
    assert.equal(settings.status, 200);
    assert.equal(
      dbAll("SELECT COUNT(*) AS n FROM sync_documents WHERE doc_key='coloring'")[0].n, 1);
  } finally {
    await setFlag("extendedSync", true);
  }
});

test("odvolání vault_storage maže trezor, odvolání sync_storage i nové dokumenty", async () => {
  const revoke = await post("/api/consent", { kind: "vault_storage", consent: false }, auth(tokenA));
  assert.equal(revoke.body.vaultStorage, false);
  assert.equal(dbAll("SELECT COUNT(*) AS n FROM vault_meta")[0].n, 0);
  assert.equal(dbAll("SELECT COUNT(*) AS n FROM vault_records")[0].n, 0);
  assert.equal(dbAll("SELECT COUNT(*) AS n FROM vault_pairing")[0].n, 0);

  // Bez souhlasu vault API odmítá, po opětovném udělení je trezor prázdný.
  const denied = await req("/api/vault/meta", { headers: auth(tokenA) });
  assert.equal(denied.status, 403);
  assert.equal(denied.body.code, "vault_consent_required");
  await post("/api/consent", { kind: "vault_storage", consent: true, parentGuardianDeclaration: true, consentVersion: "vault-1" }, auth(tokenA));
  assert.equal((await req("/api/vault/meta", { headers: auth(tokenA) })).status, 404);

  const revokeSync = await post("/api/consent", { kind: "sync_storage", consent: false }, auth(tokenA));
  assert.equal(revokeSync.body.syncStorage, false);
  assert.equal(dbAll("SELECT COUNT(*) AS n FROM sync_documents")[0].n, 0);
  // Obnovit pro export.
  await post("/api/consent", { kind: "sync_storage", consent: true, parentGuardianDeclaration: true, consentVersion: "sync-2" }, auth(tokenA));
  const settings = await put("/api/sync/settings",
    { payload: { theme: "dark" }, baseVersion: 0, deviceId: deviceA }, auth(tokenA));
  assert.equal(settings.status, 200);
  const meta = await put("/api/vault/meta", metaBody(0), auth(tokenA));
  assert.equal(meta.status, 200);
  const rec = await put("/api/vault/records/log-1",
    { baseVersion: 0, deviceId: deviceA, recordType: "call_log", ciphertext: b64("sifrovany-log"), iv: b64("123456789012") },
    auth(tokenA));
  assert.equal(rec.status, 200);
});

test("GDPR export vyžaduje reauth a neobsahuje tajemství", async () => {
  dbRun(
    `INSERT INTO licenses (license_id, product_id, edition, kind, holder_name, holder_email,
       entitlements, issued_at) VALUES ('LIC-1200', 'BEZPECNE_SE_SAMEM', 'COMMUNITY', NULL,
       'Rodic Test', 'rodic-1200@example.cz', '["core"]', '2026-12-14T00:00:00Z')`,
  );
  const userId = dbAll("SELECT id FROM users WHERE email='rodic-1200@example.cz'")[0].id;
  dbRun(
    `INSERT INTO passkey_credentials (credential_id, user_id, public_key_jwk, alg)
     VALUES ('cred-tajne-id', ?, '{"k":"TAJNY-VEREJNY-KLIC"}', -7)`, userId,
  );

  const noReauth = await post("/api/account/export", {}, auth(tokenA));
  assert.equal(noReauth.status, 403);
  assert.equal(noReauth.body.code, "reauth_required");
  const wrong = await post("/api/account/export", { password: "spatne-heslo" }, auth(tokenA));
  assert.equal(wrong.status, 403);

  const exp = await post("/api/account/export", { password: PASSWORD }, auth(tokenA));
  assert.equal(exp.status, 200, JSON.stringify(exp.body));
  assert.equal(exp.body.account.email, "rodic-1200@example.cz");
  assert.equal(exp.body.consents.current.vaultStorage, true);
  assert.ok(exp.body.consents.history.some((h) => h.kind === "vault_storage" && h.granted));
  assert.ok(exp.body.syncDocuments.some((d) => d.docKey === "settings"));
  assert.equal(exp.body.vault.records.length, 1);
  assert.equal(exp.body.vault.records[0].ciphertext, b64("sifrovany-log"));
  assert.equal(exp.body.licenses.length, 1);
  assert.equal(exp.body.loginMethods.passkeys.length, 1);

  const serialized = JSON.stringify(exp.body);
  const hash = dbAll("SELECT password_hash AS h FROM users WHERE id=?", userId)[0].h;
  assert.ok(!serialized.includes(hash), "export nesmí obsahovat hash hesla");
  assert.ok(!serialized.includes("password_hash"));
  assert.ok(!serialized.includes(tokenA), "export nesmí obsahovat session token");
  assert.ok(!serialized.includes("TAJNY-VEREJNY-KLIC"));
  assert.ok(!serialized.includes("cred-tajne-id"));
  assert.ok(!serialized.includes("refresh_token"));
});

test("retence: tickety 12 měsíců, agregace events 90 dnů, k=5 ve statistikách", async () => {
  const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 19).replace("T", " ");
  // Tickety: starý vyřízený pryč, čerstvý vyřízený a starý nový zůstávají.
  dbRun("INSERT INTO tickets (category, message, status, created_at, resolved_at) VALUES ('bug','stary vyrizeny','resolved',?,?)",
    daysAgo(500), daysAgo(400));
  dbRun("INSERT INTO tickets (category, message, status, created_at, resolved_at) VALUES ('bug','cerstvy vyrizeny','resolved',?,?)",
    daysAgo(40), daysAgo(30));
  dbRun("INSERT INTO tickets (category, message, status, created_at) VALUES ('bug','stary novy','new',?)",
    daysAgo(500));
  // GDPR audit starší 3 let pryč.
  dbRun("INSERT INTO gdpr_audit (id, subject_ref, action, created_at) VALUES ('old-audit','x','account_export',?)",
    new Date(Date.now() - 4 * 365 * 86400000).toISOString());

  const insertEvent = (type, scenario, source, createdAt) =>
    dbRun("INSERT INTO events (type, scenario_id, app_version, utm_source, created_at) VALUES (?,?,?,?,?)",
      type, scenario, "1.20.0", source, createdAt);
  for (let i = 0; i < 6; i += 1) insertEvent("visit", null, "velky-zdroj", daysAgo(1));
  for (let i = 0; i < 3; i += 1) insertEvent("visit", null, "maly-a", daysAgo(1));
  for (let i = 0; i < 2; i += 1) insertEvent("visit", null, "maly-b", daysAgo(1));
  for (let i = 0; i < 6; i += 1) insertEvent("training_started", "pozar", null, daysAgo(1));
  for (let i = 0; i < 3; i += 1) insertEvent("training_started", "uraz", null, daysAgo(1));
  for (let i = 0; i < 2; i += 1) insertEvent("training_started", "zlomenina", null, daysAgo(1));
  // Staré události k agregaci.
  for (let i = 0; i < 4; i += 1) insertEvent("visit", null, "stary-zdroj", daysAgo(100));
  for (let i = 0; i < 2; i += 1) insertEvent("training_started", "pozar", null, daysAgo(100));

  const purge = await post("/api/admin/purge", {}, admin);
  assert.equal(purge.status, 200, JSON.stringify(purge.body));
  assert.equal(purge.body.purged.ticketsResolved, 1);
  assert.equal(purge.body.purged.eventsAggregated, 6);
  assert.equal(purge.body.purged.gdprAudit, 1);
  assert.equal(dbAll("SELECT COUNT(*) AS n FROM tickets")[0].n, 2);
  assert.equal(dbAll("SELECT COUNT(*) AS n FROM events WHERE created_at < ?", daysAgo(90))[0].n, 0);
  const summaryRows = dbAll("SELECT COALESCE(SUM(count),0) AS n FROM event_daily_summaries");
  assert.equal(Number(summaryRows[0].n), 6);

  const stats = await req("/api/stats/summary");
  assert.equal(stats.status, 200);
  assert.equal(stats.body.visits, 15);
  assert.equal(stats.body.trainingsStarted, 13);
  const big = stats.body.bySource.find((s) => s.source === "velky-zdroj");
  assert.equal(big.visits, 6);
  assert.ok(!stats.body.bySource.some((s) => s.source === "maly-a"));
  assert.ok(!stats.body.bySource.some((s) => s.source === "stary-zdroj"));
  const otherSource = stats.body.bySource.find((s) => s.source === "ostatní");
  assert.equal(otherSource.visits, 9);
  const pozar = stats.body.byScenario.find((s) => s.scenarioId === "pozar");
  assert.equal(pozar.started, 8);
  assert.ok(!stats.body.byScenario.some((s) => s.scenarioId === "uraz"));
  const otherScenario = stats.body.byScenario.find((s) => s.scenarioId === "ostatní");
  assert.equal(otherScenario.started, 5);
});

test("smazání účtu: reauth + opsání e-mailu, maže vše, licence anonymizovaná, audit bez obsahu", async () => {
  const noConfirm = await post("/api/account/delete", { password: PASSWORD }, auth(tokenA));
  assert.equal(noConfirm.status, 400);
  assert.equal(noConfirm.body.code, "confirm_email_required");
  const wrongPass = await post("/api/account/delete",
    { password: "spatne", confirmEmail: "rodic-1200@example.cz" }, auth(tokenA));
  assert.equal(wrongPass.status, 403);

  const userId = dbAll("SELECT id FROM users WHERE email='rodic-1200@example.cz'")[0].id;
  const deleted = await post("/api/account/delete",
    { password: PASSWORD, confirmEmail: "rodic-1200@example.cz" }, auth(tokenA));
  assert.equal(deleted.status, 200, JSON.stringify(deleted.body));

  for (const table of ["users", "sessions", "consents", "consent_records", "sync_documents",
    "vault_meta", "vault_records", "vault_pairing", "passkey_credentials"]) {
    const col = table === "users" ? "id" : "user_id";
    assert.equal(
      dbAll(`SELECT COUNT(*) AS n FROM ${table} WHERE ${col}=?`, userId)[0].n, 0, table);
  }
  const license = dbAll("SELECT holder_name AS n, holder_email AS e FROM licenses WHERE license_id='LIC-1200'")[0];
  assert.equal(license.e, null);
  assert.ok(!String(license.n).includes("Rodic"));
  const audit = dbAll("SELECT subject_ref AS ref, detail FROM gdpr_audit WHERE action='account_delete'");
  assert.equal(audit.length, 1);
  assert.ok(!audit[0].ref.includes("rodic-1200"));
  assert.ok(!String(audit[0].detail).includes("rodic-1200"));
  assert.equal((await req("/api/auth/me", { headers: auth(tokenA) })).status, 401);
});

test("passkey účet: export a smazání přes session + opsání e-mailu", async () => {
  const tokenC = await registerVerified("passkey-1200@example.cz");
  const userId = dbAll("SELECT id FROM users WHERE email='passkey-1200@example.cz'")[0].id;
  dbRun(
    `INSERT INTO passkey_credentials (credential_id, user_id, public_key_jwk, alg)
     VALUES ('cred-c', ?, '{}', -7)`, userId,
  );
  const exp = await post("/api/account/export",
    { confirmEmail: "passkey-1200@example.cz" }, auth(tokenC));
  assert.equal(exp.status, 200, JSON.stringify(exp.body));
  const deleted = await post("/api/account/delete",
    { confirmEmail: "passkey-1200@example.cz" }, auth(tokenC));
  assert.equal(deleted.status, 200);
  assert.equal(dbAll("SELECT COUNT(*) AS n FROM users WHERE id=?", userId)[0].n, 0);
});
