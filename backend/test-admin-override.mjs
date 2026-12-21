/**
 * Admin override přepínačů jen pro vlastní ověřený admin účet
 * (15. 12. 2026, schéma 16) + seed vlastníka „vše zapnuto“
 * vč. evidovaných souhlasů sync_storage/vault_storage pro
 * plnou automatickou synchronizaci jen tohoto účtu.
 *
 * ADMIN_UNLOCK_EMAILS míří na testovacího admina, nikdy na
 * produkční adresu. Poskytovatel Groq je místní stub.
 * Globální přepínače zůstávají výchozí (freeCall/vault/
 * extendedSync/sofieChat vypnuté), sync se globálně vypne
 * jen uvnitř testu a na konci vrátí.
 */
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { TERMS_VERSION } from "./server/auth.mjs";

const stub = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (chunk) => { raw += chunk; });
  req.on("end", () => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      choices: [{ message: { content: "Dobře, pověz mi, co se stalo." } }],
    }));
  });
});
await new Promise((resolve) => stub.listen(0, "127.0.0.1", resolve));

const tmp = mkdtempSync(join(tmpdir(), "mz-admin-override-"));
process.env.DATA_DIR = tmp;
process.env.CONTROL_BASE_URL = ""; // izolace od skutečného Controlu
process.env.EMAIL_MX_CHECK = "off";
process.env.ADMIN_TOKEN = "test-token-override";
process.env.ADMIN_EMAILS = "sef@example.cz,druhy-sef@example.cz";
process.env.ADMIN_UNLOCK_EMAILS = "sef@example.cz";
process.env.GROQ_API_KEY = "test-groq-key";
process.env.GROQ_API_BASE = `http://127.0.0.1:${stub.address().port}`;

const { createApp, SCHEMA_VERSION } = await import("./server.mjs");
const server = await new Promise((resolve) => {
  const s = createApp().listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
test.after(() => {
  server.close();
  stub.close();
  rmSync(tmp, { recursive: true, force: true });
});

async function req(path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers ?? {}) },
  });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = { _raw: text }; }
  return { status: res.status, body };
}
const post = (path, data, headers) =>
  req(path, { method: "POST", body: JSON.stringify(data), headers });
const put = (path, data, headers) =>
  req(path, { method: "PUT", body: JSON.stringify(data), headers });
const auth = (token) => ({ authorization: `Bearer ${token}` });
const adminToken = { "x-admin-token": "test-token-override" };
const deviceId = `SYN-SAM-DEVICE-${randomUUID()}`;
const profileId = `SYN-SAM-PROFILE-${randomUUID()}`;
const PASSWORD = "tajne-heslo-123";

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
async function register(email, { verified = false } = {}) {
  const reg = await post("/api/auth/register", {
    email, password: PASSWORD,
    termsAccepted: true, termsVersion: TERMS_VERSION,
    parentGuardianDeclaration: true,
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  if (verified) {
    dbRun("UPDATE users SET email_verified_at = datetime('now') WHERE email = ?", email);
    const login = await post("/api/auth/login", { email, password: PASSWORD });
    assert.equal(login.status, 200, JSON.stringify(login.body));
    return login.body.token;
  }
  return reg.body.token;
}

let ownerToken;
let userToken;
let unverifiedAdminToken;

test("příprava: účty a globální stav bez override", async () => {
  assert.equal(SCHEMA_VERSION, 17); // šablony odpovědí podpory (ticket_reply_templates)
  ownerToken = await register("sef@example.cz", { verified: true });
  userToken = await register("rodic@example.cz", { verified: true });
  unverifiedAdminToken = await register("druhy-sef@example.cz");
  const anon = await req("/api/features");
  assert.equal(anon.status, 200);
  assert.equal(anon.body.flags.freeCall, false);
  assert.equal(anon.body.flags.vault, false);
  assert.equal(anon.body.flags.extendedSync, false);
  assert.equal(anon.body.flags.sofieChat, false);
  assert.equal(anon.body.flags.safetyExit, false);
  assert.deepEqual(anon.body.adminOverride, { active: false, keys: [] });
});

test("seed vlastníka: ověřený admin má vše zapnuté kromě safetyExit, souhlasy evidované", async () => {
  const r = await req("/api/features", { headers: auth(ownerToken) });
  assert.equal(r.status, 200);
  assert.equal(r.body.flags.freeCall, true);
  assert.equal(r.body.flags.vault, true);
  assert.equal(r.body.flags.extendedSync, true);
  assert.equal(r.body.flags.sofieChat, true);
  assert.equal(r.body.flags.serverAi, true);
  assert.equal(r.body.flags.sync, true);
  // SAFETY_EXIT je v kódu neaktivní: účinně false i pro vlastníka.
  assert.equal(r.body.flags.safetyExit, false);
  assert.equal(r.body.adminOverride.active, true);
  assert.ok(r.body.adminOverride.keys.includes("freeCall"));
  assert.ok(!r.body.adminOverride.keys.includes("safetyExit"));

  // Souhlasy pro plnou automatickou synchronizaci evidované.
  const consent = await req("/api/consent", { headers: auth(ownerToken) });
  assert.equal(consent.body.syncStorage, true);
  assert.equal(consent.body.vaultStorage, true);
  const records = dbAll(
    `SELECT kind, granted, consent_version AS v, actor_role AS actorRole,
            parental_declaration AS parental, language
       FROM consent_records
      WHERE consent_version = 'admin-unlock-2026-12-15' ORDER BY kind`,
  );
  assert.deepEqual(records.map((x) => x.kind), ["sync_storage", "vault_storage"]);
  for (const record of records) {
    assert.equal(record.granted, 1);
    assert.equal(record.actorRole, "admin");
    assert.equal(record.parental, 1);
    assert.equal(record.language, "cs");
  }

  // Audit seedu právě jednou, i po dalším /api/features.
  await req("/api/features", { headers: auth(ownerToken) });
  const audit = dbAll(
    "SELECT action, target, detail FROM admin_audit_log WHERE action = 'feature.override.seed'",
  );
  assert.equal(audit.length, 1);
  assert.equal(audit[0].detail, "all-on+sync-consent");
});

test("anonym, běžný uživatel a neověřený admin override nedostanou", async () => {
  for (const [name, headers] of [
    ["anonym", undefined],
    ["běžný uživatel", auth(userToken)],
    ["neověřený admin", auth(unverifiedAdminToken)],
  ]) {
    const r = await req("/api/features", { headers });
    assert.equal(r.body.flags.freeCall, false, name);
    assert.equal(r.body.flags.vault, false, name);
    assert.equal(r.body.flags.extendedSync, false, name);
    assert.equal(r.body.adminOverride.active, false, name);
    assert.deepEqual(r.body.adminOverride.keys, [], name);
  }
  // Neověřený admin se nedostane ani do administrace přepínačů.
  const denied = await req("/api/admin/features", { headers: auth(unverifiedAdminToken) });
  assert.equal(denied.status, 403);
});

test("GET /api/admin/features: session vidí myOverrides/effectiveForMe, token ne", async () => {
  const mine = await req("/api/admin/features", { headers: auth(ownerToken) });
  assert.equal(mine.status, 200);
  assert.equal(mine.body.effective.freeCall, false, "globální stav dál vypnutý");
  assert.equal(mine.body.effectiveForMe.freeCall, true);
  assert.equal(mine.body.effectiveForMe.safetyExit, false);
  assert.equal(mine.body.adminOverride.active, true);
  assert.ok(mine.body.myOverrides.every((o) => o.enabled === true));
  assert.ok(mine.body.audit.some((a) => a.action === "feature.override.seed"));

  const byToken = await req("/api/admin/features", { headers: adminToken });
  assert.equal(byToken.status, 200);
  assert.equal(byToken.body.myOverrides, null);
  assert.equal(byToken.body.effectiveForMe, null);
  assert.deepEqual(byToken.body.adminOverride, { active: false, keys: [] });
});

test("override přes x-admin-token 403, citlivé bez confirm 409, neznámý klíč 404", async () => {
  const byToken = await post(
    "/api/admin/features/override/freeCall",
    { enabled: false, confirm: true }, adminToken,
  );
  assert.equal(byToken.status, 403);
  assert.equal(byToken.body.code, "override_requires_session");

  const byTokenAll = await post(
    "/api/admin/features/override-all",
    { enabled: true, confirm: true }, adminToken,
  );
  assert.equal(byTokenAll.status, 403);
  assert.equal(byTokenAll.body.code, "override_requires_session");

  const noConfirm = await post(
    "/api/admin/features/override/freeCall",
    { enabled: false }, auth(ownerToken),
  );
  assert.equal(noConfirm.status, 409);
  assert.equal(noConfirm.body.code, "confirmation_required");

  const unknown = await post(
    "/api/admin/features/override/neexistuje",
    { enabled: true, confirm: true }, auth(ownerToken),
  );
  assert.equal(unknown.status, 404);
});

test("vypnutí freeCall jen pro sebe + audit + seed se neopakuje", async () => {
  const off = await post(
    "/api/admin/features/override/freeCall",
    { enabled: false, confirm: true }, auth(ownerToken),
  );
  assert.equal(off.status, 200, JSON.stringify(off.body));
  assert.equal(off.body.override.key, "freeCall");
  assert.equal(off.body.override.enabled, false);
  assert.equal(off.body.effectiveForMe.freeCall, false);
  assert.equal(off.body.effectiveForMe.vault, true, "ostatní override drží");

  const list = await req("/api/admin/features", { headers: auth(ownerToken) });
  assert.ok(list.body.audit.some(
    (a) => a.action === "feature.override.set" &&
      a.target === "feature:freeCall" && a.detail === "on->off",
  ));

  // Další /api/features seed neopakuje: vypnutí drží, audit seedu 1×.
  const again = await req("/api/features", { headers: auth(ownerToken) });
  assert.equal(again.body.flags.freeCall, false);
  assert.equal(again.body.flags.vault, true);
  const seeds = dbAll(
    "SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'feature.override.seed'",
  );
  assert.equal(seeds[0].n, 1);

  // Zpět zapnout pro další testy.
  const on = await post(
    "/api/admin/features/override/freeCall",
    { enabled: true, confirm: true }, auth(ownerToken),
  );
  assert.equal(on.status, 200);
  assert.equal(on.body.effectiveForMe.freeCall, true);
});

test("override-all bez confirm 409, s confirm nastaví vše + jeden audit", async () => {
  const noConfirm = await post(
    "/api/admin/features/override-all", { enabled: false }, auth(ownerToken),
  );
  assert.equal(noConfirm.status, 409);
  assert.equal(noConfirm.body.code, "confirmation_required");

  const allOff = await post(
    "/api/admin/features/override-all",
    { enabled: false, confirm: true }, auth(ownerToken),
  );
  assert.equal(allOff.status, 200, JSON.stringify(allOff.body));
  assert.ok(allOff.body.myOverrides.every((o) => o.enabled === false));
  assert.equal(allOff.body.effectiveForMe.freeCall, false);
  assert.equal(allOff.body.effectiveForMe.sync, false);
  assert.deepEqual(allOff.body.adminOverride.keys, []);

  const allOn = await post(
    "/api/admin/features/override-all",
    { enabled: true, confirm: true }, auth(ownerToken),
  );
  assert.equal(allOn.status, 200);
  assert.ok(allOn.body.myOverrides.every((o) => o.enabled === true));
  assert.equal(allOn.body.effectiveForMe.freeCall, true);
  assert.equal(allOn.body.effectiveForMe.safetyExit, false);

  const audit = dbAll(
    `SELECT detail FROM admin_audit_log
      WHERE action = 'feature.override.set' AND target = 'feature:all' ORDER BY id`,
  );
  assert.deepEqual(audit.map((a) => a.detail), ["all-off", "all-on"]);
});

test("sync ownera projde i při globálně vypnutém sync/extendedSync, běžný uživatel 403", async () => {
  // Globálně vypnout sync (necitlivé, bez confirm).
  const off = await post("/api/admin/features/sync", { enabled: false }, adminToken);
  assert.equal(off.status, 200, JSON.stringify(off.body));
  try {
    const profilesPayload = {
      records: [{ id: profileId, name: "Test", crisisCard: { address: "Testovací 1" } }],
    };
    const putProfiles = await put(
      "/api/sync/profiles",
      { payload: profilesPayload, baseVersion: 0, deviceId },
      auth(ownerToken),
    );
    assert.equal(putProfiles.status, 200, JSON.stringify(putProfiles.body));
    const getProfiles = await req("/api/sync/profiles", { headers: auth(ownerToken) });
    assert.equal(getProfiles.status, 200);
    assert.deepEqual(getProfiles.body.payload, profilesPayload);

    // Rozšířený dokument: globální extendedSync je vypnutý,
    // ownerův override ho pro jeho účet zapíná.
    const coloringPayload = { pages: { "stranka-1": { fills: { a: "#fff" } } } };
    const putColoring = await put(
      "/api/sync/coloring",
      { payload: coloringPayload, baseVersion: 0, deviceId },
      auth(ownerToken),
    );
    assert.equal(putColoring.status, 200, JSON.stringify(putColoring.body));
    const getColoring = await req("/api/sync/coloring", { headers: auth(ownerToken) });
    assert.equal(getColoring.status, 200);
    assert.deepEqual(getColoring.body.payload, coloringPayload);

    // Běžný uživatel bez souhlasu i bez override: 403.
    const denied = await put(
      "/api/sync/profiles",
      { payload: { records: [] }, baseVersion: 0, deviceId },
      auth(userToken),
    );
    assert.equal(denied.status, 403);
    // I se souhlasem ho globálně vypnutý sync odmítne.
    const grant = await post(
      "/api/consent",
      { kind: "sync_storage", consent: true, parentGuardianDeclaration: true, consentVersion: "test" },
      auth(userToken),
    );
    assert.equal(grant.status, 200);
    const deniedFlag = await req("/api/sync", { headers: auth(userToken) });
    assert.equal(deniedFlag.status, 403);
    assert.equal(deniedFlag.body.code, "feature_disabled");
  } finally {
    await post("/api/admin/features/sync", { enabled: true }, adminToken);
  }
});

test("ai/chat: owner override projde bránou freeCall, běžný uživatel 403 feature_disabled", async () => {
  // Souhlas server_ai je nezávislý na seedu; udělí se výslovně.
  for (const token of [ownerToken, userToken]) {
    const consent = await post(
      "/api/consent",
      { consent: true, parentGuardianDeclaration: true },
      auth(token),
    );
    assert.equal(consent.status, 200, JSON.stringify(consent.body));
  }
  const chat = (token) => post("/api/ai/chat", {
    provider: "groq", personaId: "sam", line: "112", language: "cs",
    history: [{ role: "user", text: "Hoří u nás doma." }],
  }, auth(token));

  const owner = await chat(ownerToken);
  assert.notEqual(owner.body.code, "feature_disabled", JSON.stringify(owner.body));
  assert.equal(owner.status, 200, JSON.stringify(owner.body));

  const user = await chat(userToken);
  assert.equal(user.status, 403);
  assert.equal(user.body.code, "feature_disabled");
  assert.equal(user.body.feature, "freeCall");
});

test("odvolání sync_storage ownerem smaže dokumenty a seed souhlas neobnoví", async () => {
  const revoke = await post(
    "/api/consent",
    { kind: "sync_storage", consent: false },
    auth(ownerToken),
  );
  assert.equal(revoke.status, 200, JSON.stringify(revoke.body));
  assert.equal(revoke.body.syncStorage, false);

  const docs = dbAll(
    `SELECT COUNT(*) AS n FROM sync_documents
      WHERE user_id = (SELECT id FROM users WHERE email = 'sef@example.cz')`,
  );
  assert.equal(docs[0].n, 0, "odvolání maže sync dokumenty");

  // Další /api/features: override řádky existují, seed se
  // neopakuje a souhlas se sám znovu neudělí.
  const features = await req("/api/features", { headers: auth(ownerToken) });
  assert.equal(features.body.flags.sync, true, "override přepínače dál platí");
  const consent = await req("/api/consent", { headers: auth(ownerToken) });
  assert.equal(consent.body.syncStorage, false);
  const seeds = dbAll(
    "SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'feature.override.seed'",
  );
  assert.equal(seeds[0].n, 1);
});

test("sofie chat: owner override projde, anonym při globálně vypnutém sofieChat 403", async () => {
  const body = { adultConfirmed: true, consent: true, message: "Co je Bezpečně se Samem?" };
  const anon = await post("/api/sofie/chat", body);
  assert.equal(anon.status, 403, JSON.stringify(anon.body));
  assert.equal(anon.body.feature, "sofieChat");
  const owner = await post("/api/sofie/chat", body, auth(ownerToken));
  assert.notEqual(owner.body.code, "feature_disabled", JSON.stringify(owner.body));
  assert.equal(owner.status, 200, JSON.stringify(owner.body));
});
