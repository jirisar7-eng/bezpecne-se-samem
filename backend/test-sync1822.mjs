/**
 * Testy synchronizace a dvou souhlasů (1.18.22):
 * server_ai (zpětně kompatibilní { consent }) a sync_storage
 * (vlastní opt-in) jsou nezávislé; sync endpointy vyžadují
 * přihlášení + ověřený e-mail + sync souhlas (403
 * sync_consent_required); PUT/GET/manifest/export, 409 konflikt
 * verzí, cizí uživatel ani admin token sync data nevidí, citlivé
 * klíče v payloadu 400, odvolání souhlasu maže dokumenty, výmaz
 * účtu maže sync dokumenty i consent_records, migrace
 * server_storage -> server_ai záznam je idempotentní.
 * E-mail se v testech ověřuje přímým zápisem do DB (jako
 * v test-ucet1818), SMTP není nastavené.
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

const tmp = mkdtempSync(join(tmpdir(), "mz-sync1822-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-sync1822";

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
  try {
    body = JSON.parse(text);
  } catch {
    // odpověď bez JSON těla
  }
  return { status: res.status, body };
}
const post = (path, data, headers) =>
  req(path, { method: "POST", body: JSON.stringify(data), headers });
const put = (path, data, headers) =>
  req(path, { method: "PUT", body: JSON.stringify(data), headers });
const auth = (token) => ({ authorization: `Bearer ${token}` });

function dbExec(sql, ...params) {
  const db = new DatabaseSync(join(tmp, "maly-zachranar.db"));
  const row = db.prepare(sql).get(...params);
  db.close();
  return row;
}
function dbRun(sql, ...params) {
  const db = new DatabaseSync(join(tmp, "maly-zachranar.db"));
  db.prepare(sql).run(...params);
  db.close();
}

/** Registrace + ověření e-mailu zápisem do DB + přihlášení. */
async function registerVerified(email) {
  const reg = await post("/api/auth/register", {
    email,
    password: "heslo-test-1822",
    termsAccepted: true,
    termsVersion: TERMS_VERSION,
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  dbRun("UPDATE users SET email_verified_at = datetime('now') WHERE email = ?", email);
  const login = await post("/api/auth/login", { email, password: "heslo-test-1822" });
  assert.equal(login.status, 200);
  assert.equal(login.body.emailVerified, true);
  return login.body.token;
}

const deviceA = `SYN-SAM-DEVICE-${randomUUID()}`;
const profileId = `SYN-SAM-PROFILE-${randomUUID()}`;
const scenarioId = `SYN-SAM-SCENARIO-${randomUUID()}`;
let tokenA;
let tokenB;
let profilesDocId;

test("SCHEMA_VERSION je 4 (1.19.0) a migrace server_storage -> server_ai je idempotentní", () => {
  assert.equal(SCHEMA_VERSION, 17); // šablony odpovědí podpory (ticket_reply_templates)
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY);
    CREATE TABLE consents (
      user_id INTEGER PRIMARY KEY, server_storage INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')));
    INSERT INTO users (id) VALUES (1), (2);
    INSERT INTO consents (user_id, server_storage) VALUES (1, 1), (2, 0);
  `);
  createSyncTables(db);
  createSyncTables(db); // druhý běh nesmí duplikovat
  const rows = db.prepare("SELECT * FROM consent_records").all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].user_id, 1);
  assert.equal(rows[0].kind, "server_ai");
  assert.equal(rows[0].granted, 1);
  assert.equal(rows[0].consent_version, null);
  assert.match(rows[0].id, /^SYN-SAM-CONSENT-[0-9a-f-]{36}$/);
  const cols = db.prepare("PRAGMA table_info(consents)").all().map((c) => c.name);
  assert.ok(cols.includes("sync_storage"));
  db.close();
});

test("bez sync souhlasu 403 sync_consent_required; server_ai je nezávislý", async () => {
  tokenA = await registerVerified("rodic-a@example.cz");

  const manifest = await req("/api/sync", { headers: auth(tokenA) });
  assert.equal(manifest.status, 403);
  assert.equal(manifest.body.code, "sync_consent_required");

  const putDoc = await put(
    "/api/sync/profiles",
    { payload: { records: [] }, baseVersion: 0, deviceId: deviceA },
    auth(tokenA),
  );
  assert.equal(putDoc.status, 403);
  assert.equal(putDoc.body.code, "sync_consent_required");

  // Zpětně kompatibilní tvar = server_ai, sync tím nevzniká.
  const consent = await post("/api/consent", { consent: true, parentGuardianDeclaration: true }, auth(tokenA));
  assert.equal(consent.status, 200);
  assert.equal(consent.body.consent, true);
  assert.equal(consent.body.serverAi, true);
  assert.equal(consent.body.syncStorage, false);

  const state = await req("/api/consent", { headers: auth(tokenA) });
  assert.deepEqual(
    { consent: state.body.consent, serverAi: state.body.serverAi, syncStorage: state.body.syncStorage },
    { consent: true, serverAi: true, syncStorage: false },
  );
  const stillForbidden = await req("/api/sync", { headers: auth(tokenA) });
  assert.equal(stillForbidden.status, 403);
});

test("neověřený e-mail sync nepustí ani se souhlasem", async () => {
  const reg = await post("/api/auth/register", {
    email: "neovereny@example.cz",
    password: "heslo-test-1822",
    termsAccepted: true,
    termsVersion: TERMS_VERSION,
  });
  assert.equal(reg.status, 201);
  const grant = await post(
    "/api/consent",
    { kind: "sync_storage", consent: true, parentGuardianDeclaration: true, consentVersion: "sync-1.18.22" },
    auth(reg.body.token),
  );
  assert.equal(grant.status, 200);
  const manifest = await req("/api/sync", { headers: auth(reg.body.token) });
  assert.equal(manifest.status, 403);
  assert.equal(manifest.body.code, "email_not_verified");
});

test("udělení sync souhlasu, PUT/GET/manifest a 409 konflikt", async () => {
  const grant = await post(
    "/api/consent",
    { kind: "sync_storage", consent: true, parentGuardianDeclaration: true, consentVersion: "sync-1.18.22" },
    auth(tokenA),
  );
  assert.equal(grant.status, 200);
  assert.equal(grant.body.kind, "sync_storage");
  assert.equal(grant.body.syncStorage, true);
  assert.equal(grant.body.serverAi, true);

  const me = await req("/api/auth/me", { headers: auth(tokenA) });
  assert.equal(me.body.serverConsent, true);
  assert.equal(me.body.syncConsent, true);

  const payload = { records: [{ id: profileId, name: "Dítě", updatedAt: "2026-12-13T10:00:00Z" }] };
  const created = await put(
    "/api/sync/profiles",
    { payload, baseVersion: 0, deviceId: deviceA },
    auth(tokenA),
  );
  assert.equal(created.status, 200, JSON.stringify(created.body));
  assert.equal(created.body.version, 1);
  assert.match(created.body.docId, /^SYN-SAM-DOCUMENT-[0-9a-f-]{36}$/);
  assert.equal(created.body.updatedBy, deviceA);
  profilesDocId = created.body.docId;

  const fetched = await req("/api/sync/profiles", { headers: auth(tokenA) });
  assert.equal(fetched.status, 200);
  assert.deepEqual(fetched.body.payload, payload);
  assert.equal(fetched.body.version, 1);
  assert.equal(fetched.body.docId, profilesDocId);

  const manifest = await req("/api/sync", { headers: auth(tokenA) });
  assert.equal(manifest.status, 200);
  assert.equal(manifest.body.documents.length, 1);
  assert.equal(manifest.body.documents[0].docKey, "profiles");
  assert.equal(manifest.body.documents[0].payload, undefined);

  const payload2 = { records: [{ id: profileId, name: "Dítě 2" }] };
  const updated = await put(
    "/api/sync/profiles",
    { payload: payload2, baseVersion: 1, deviceId: deviceA },
    auth(tokenA),
  );
  assert.equal(updated.status, 200);
  assert.equal(updated.body.version, 2);
  assert.equal(updated.body.docId, profilesDocId); // doc_id stabilní

  const conflict = await put(
    "/api/sync/profiles",
    { payload, baseVersion: 1, deviceId: deviceA },
    auth(tokenA),
  );
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.ok, false);
  assert.equal(conflict.body.code, "sync_version_conflict");
  assert.equal(conflict.body.current.version, 2);
  assert.deepEqual(conflict.body.current.payload, payload2);
  assert.ok(conflict.body.current.updatedAt);

  // Vytvoření s nenulovou baseVersion = konflikt bez aktuálního dokumentu.
  const badCreate = await put(
    "/api/sync/settings",
    { payload: { theme: "light" }, baseVersion: 5, deviceId: deviceA },
    auth(tokenA),
  );
  assert.equal(badCreate.status, 409);
  assert.equal(badCreate.body.current, null);
});

test("ostatní tvary dokumentů vč. tombstony a většího těla do 256kb", async () => {
  const settings = await put(
    "/api/sync/settings",
    { payload: { theme: "dark", pinEnabled: true }, baseVersion: 0, deviceId: deviceA },
    auth(tokenA),
  );
  assert.equal(settings.status, 200, JSON.stringify(settings.body));

  const progress = await put(
    "/api/sync/progress",
    { payload: { byProfile: { [profileId]: { done: 3 } } }, baseVersion: 0, deviceId: deviceA },
    auth(tokenA),
  );
  assert.equal(progress.status, 200);

  const badges = await put(
    "/api/sync/badges",
    { payload: { byProfile: { [profileId]: { firstCall: true } } }, baseVersion: 0, deviceId: deviceA },
    auth(tokenA),
  );
  assert.equal(badges.status, 200);

  const scenarios = await put(
    "/api/sync/custom_scenarios",
    {
      payload: {
        records: [
          { id: scenarioId, title: "Vlastní", deletedAt: "2026-12-13T11:00:00Z" },
        ],
      },
      baseVersion: 0,
      deviceId: deviceA,
    },
    auth(tokenA),
  );
  assert.equal(scenarios.status, 200);

  // Tělo nad globálních 16kb, ale pod sync limitem 256kb projde.
  const bigRecords = Array.from({ length: 30 }, () => ({
    id: `SYN-SAM-SCENARIO-${randomUUID()}`,
    text: "x".repeat(1000),
  }));
  const big = await put(
    "/api/sync/custom_scenarios",
    { payload: { records: bigRecords }, baseVersion: 1, deviceId: deviceA },
    auth(tokenA),
  );
  assert.equal(big.status, 200, JSON.stringify(big.body));
  assert.equal(big.body.version, 2);

  // Nad 256kb už ne.
  const tooBig = await put(
    "/api/sync/custom_scenarios",
    {
      payload: { records: [{ id: scenarioId, text: "y".repeat(20000) }], pad: "z".repeat(20000) },
      baseVersion: 2,
      deviceId: deviceA,
    },
    auth(tokenA),
  );
  // 40kb projde limitem těla, ale řetězec 20000 je na hraně validace;
  // skutečný 413 ověříme tělem přes 256kb níže.
  assert.ok([200, 400].includes(tooBig.status));
  const huge = await req("/api/sync/settings", {
    method: "PUT",
    headers: auth(tokenA),
    body: JSON.stringify({
      payload: { blob: "q".repeat(300 * 1024) },
      baseVersion: 1,
      deviceId: deviceA,
    }),
  });
  assert.equal(huge.status, 413);
});

test("validace: citlivé klíče, id záznamů, deviceId, tvar, docKey", async () => {
  const sensitive = await put(
    "/api/sync/settings",
    { payload: { geminiApiKey: "tajne" }, baseVersion: 1, deviceId: deviceA },
    auth(tokenA),
  );
  assert.equal(sensitive.status, 400);
  assert.equal(sensitive.body.code, "invalid_sync_payload");

  const nested = await put(
    "/api/sync/settings",
    { payload: { parent: { PIN: "1234" } }, baseVersion: 1, deviceId: deviceA },
    auth(tokenA),
  );
  assert.equal(nested.status, 400);

  const badRecordId = await put(
    "/api/sync/profiles",
    { payload: { records: [{ id: "profil-1", name: "X" }] }, baseVersion: 2, deviceId: deviceA },
    auth(tokenA),
  );
  assert.equal(badRecordId.status, 400);

  const badDevice = await put(
    "/api/sync/profiles",
    { payload: { records: [] }, baseVersion: 2, deviceId: "telefon-1" },
    auth(tokenA),
  );
  assert.equal(badDevice.status, 400);
  assert.equal(badDevice.body.code, "invalid_device_id");

  const badShape = await put(
    "/api/sync/progress",
    { payload: { records: [] }, baseVersion: 1, deviceId: deviceA },
    auth(tokenA),
  );
  assert.equal(badShape.status, 400);

  const badKey = await req("/api/sync/hesla", { headers: auth(tokenA) });
  assert.equal(badKey.status, 400);
  assert.equal(badKey.body.code, "invalid_doc_key");
});

test("cizí uživatel ani admin token sync data nevidí; export vlastní", async () => {
  tokenB = await registerVerified("rodic-b@example.cz");
  await post(
    "/api/consent",
    { kind: "sync_storage", consent: true, parentGuardianDeclaration: true, consentVersion: "sync-1.18.22" },
    auth(tokenB),
  );
  // B je navíc admin — ani admin session cizí sync data nečte.
  dbRun("UPDATE users SET role = 'admin' WHERE email = 'rodic-b@example.cz'");

  const foreign = await req("/api/sync/profiles", { headers: auth(tokenB) });
  assert.equal(foreign.status, 404);
  const foreignManifest = await req("/api/sync", { headers: auth(tokenB) });
  assert.deepEqual(foreignManifest.body.documents, []);

  const adminToken = await req("/api/sync", {
    headers: { "x-admin-token": "test-admin-token-sync1822" },
  });
  assert.equal(adminToken.status, 401);
  const adminTokenDoc = await req("/api/sync/profiles", {
    headers: { "x-admin-token": "test-admin-token-sync1822" },
  });
  assert.equal(adminTokenDoc.status, 401);

  const exported = await req("/api/sync/export", { headers: auth(tokenA) });
  assert.equal(exported.status, 200);
  const keys = exported.body.documents.map((d) => d.docKey).sort();
  assert.deepEqual(keys, ["badges", "custom_scenarios", "profiles", "progress", "settings"]);
  const profiles = exported.body.documents.find((d) => d.docKey === "profiles");
  assert.equal(profiles.docId, profilesDocId);
  assert.equal(profiles.payload.records[0].id, profileId);
});

test("záznamy souhlasů v consent_records", () => {
  const userA = dbExec("SELECT id FROM users WHERE email = 'rodic-a@example.cz'");
  const db = new DatabaseSync(join(tmp, "maly-zachranar.db"));
  const rows = db
    .prepare("SELECT * FROM consent_records WHERE user_id = ? ORDER BY created_at, rowid")
    .all(userA.id);
  db.close();
  assert.ok(rows.length >= 2);
  for (const row of rows) assert.match(row.id, /^SYN-SAM-CONSENT-[0-9a-f-]{36}$/);
  const syncGrant = rows.find((r) => r.kind === "sync_storage" && r.granted === 1);
  assert.equal(syncGrant.consent_version, "sync-1.18.22");
  assert.ok(rows.some((r) => r.kind === "server_ai" && r.granted === 1));
});

test("odvolání sync souhlasu okamžitě maže dokumenty, server_ai zůstává", async () => {
  const revoke = await post(
    "/api/consent",
    { kind: "sync_storage", consent: false, consentVersion: "sync-1.18.22" },
    auth(tokenA),
  );
  assert.equal(revoke.status, 200);
  assert.equal(revoke.body.syncStorage, false);
  assert.equal(revoke.body.serverAi, true);

  const userA = dbExec("SELECT id FROM users WHERE email = 'rodic-a@example.cz'");
  const count = dbExec(
    "SELECT COUNT(*) AS n FROM sync_documents WHERE user_id = ?",
    userA.id,
  );
  assert.equal(count.n, 0);

  const forbidden = await req("/api/sync", { headers: auth(tokenA) });
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.body.code, "sync_consent_required");

  const state = await req("/api/consent", { headers: auth(tokenA) });
  assert.equal(state.body.serverAi, true);
  assert.equal(state.body.syncStorage, false);

  // Znovu udělený souhlas začíná s prázdným serverem.
  await post(
    "/api/consent",
    { kind: "sync_storage", consent: true, parentGuardianDeclaration: true, consentVersion: "sync-1.18.22" },
    auth(tokenA),
  );
  const manifest = await req("/api/sync", { headers: auth(tokenA) });
  assert.deepEqual(manifest.body.documents, []);
  const gone = await req("/api/sync/profiles", { headers: auth(tokenA) });
  assert.equal(gone.status, 404);
});

test("QA-001: vypnutá synchronizace odmítne čtení i zápis, export zůstává", async () => {
  const adminHeaders = { "x-admin-token": "test-admin-token-sync1822" };
  const off = await post("/api/admin/features/sync", { enabled: false }, adminHeaders);
  assert.equal(off.status, 200);
  try {
    const manifest = await req("/api/sync", { headers: auth(tokenA) });
    assert.equal(manifest.status, 403);
    assert.equal(manifest.body.code, "feature_disabled");
    const doc = await req("/api/sync/profiles", { headers: auth(tokenA) });
    assert.equal(doc.status, 403);
    assert.equal(doc.body.code, "feature_disabled");
    const exp = await req("/api/sync/export", { headers: auth(tokenA) });
    assert.equal(exp.status, 200, "export (přenositelnost) zůstává dostupný");
  } finally {
    await post("/api/admin/features/sync", { enabled: true }, adminHeaders);
  }
});

test("výmaz účtu maže sync dokumenty i consent_records", async () => {
  const putDoc = await put(
    "/api/sync/settings",
    { payload: { theme: "light" }, baseVersion: 0, deviceId: deviceA },
    auth(tokenA),
  );
  assert.equal(putDoc.status, 200);
  const userA = dbExec("SELECT id FROM users WHERE email = 'rodic-a@example.cz'");

  const deleted = await post("/api/account/delete", { password: "heslo-test-1822", confirmEmail: "rodic-a@example.cz" }, auth(tokenA));
  assert.equal(deleted.status, 200);

  assert.equal(
    dbExec("SELECT COUNT(*) AS n FROM sync_documents WHERE user_id = ?", userA.id).n,
    0,
  );
  assert.equal(
    dbExec("SELECT COUNT(*) AS n FROM consent_records WHERE user_id = ?", userA.id).n,
    0,
  );
  assert.equal(dbExec("SELECT id FROM users WHERE id = ?", userA.id), undefined);

  const me = await req("/api/auth/me", { headers: auth(tokenA) });
  assert.equal(me.status, 401);
});
