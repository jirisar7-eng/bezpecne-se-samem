/**
 * P1-4 (audit C-20261214-05): úplnost GDPR exportu a výmazu
 * účtu nad inventurou všech tabulek + idempotentní úklid
 * osiřelých řádků před zapnutím FK.
 *
 * Testovací účet má data ve všech tabulkách, které jdou
 * navázat na účet/e-mail; anonymní/systémové tabulky mají
 * řádky bez vazby a po výmazu zůstávají podle retence.
 * Tickety a podněty vázané e-mailem se anonymizují (kontakt
 * i text) a zůstane jen anonymizovaná evidence — rozhodnutí
 * k potvrzení Jiřím a právní revizi.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { TERMS_VERSION, cleanupOrphanedRows } from "./server/auth.mjs";
import { setConsent } from "./server/sync.mjs";

const tmp = mkdtempSync(join(tmpdir(), "mz-gdpr-p14-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-p14";
process.env.CONTROL_BASE_URL = "";
delete process.env.ORG_PROFILE_TRANSFER_ENABLED;

const { createApp, SCHEMA_VERSION } = await import("./server.mjs");
const server = await new Promise((resolve) => {
  const s = createApp().listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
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
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
}
const post = (path, data, headers) =>
  req(path, { method: "POST", body: JSON.stringify(data), headers });
function withDb(fn) {
  const db = new DatabaseSync(dbPath);
  try { return fn(db); } finally { db.close(); }
}
const dbRun = (sql, ...params) => withDb((db) => db.prepare(sql).run(...params));
const dbGet = (sql, ...params) => withDb((db) => db.prepare(sql).get(...params));
const dbAll = (sql, ...params) => withDb((db) => db.prepare(sql).all(...params));

const PASSWORD = "heslo-p14-test-123";
const MAIN_EMAIL = "mazany-ucet@example.cz";
const OTHER_EMAIL = "jiny-ucet@example.cz";
let mainId;
let otherId;
let mainAuth;
let orgWithOtherAdmin;
let orgSoleMember;
let orgLeftWithoutAdmin;

async function registerVerified(email) {
  const reg = await post("/api/auth/register", {
    email, password: PASSWORD, termsAccepted: true, termsVersion: TERMS_VERSION,
    parentGuardianDeclaration: true, usageTypes: ["home"],
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  dbRun("UPDATE users SET email_verified_at = datetime('now') WHERE email = ?", email);
  const login = await post("/api/auth/login", { email, password: PASSWORD });
  assert.equal(login.status, 200);
  return { token: login.body.token, auth: { authorization: `Bearer ${login.body.token}` } };
}

test("schéma 17, FK zapnuté, inventura 59 tabulek (+úkoly/revize/poznámky/obsah/ankety/bloky, layout webu, admin override a šablony podpory)", () => {
  assert.equal(SCHEMA_VERSION, 17); // šablony odpovědí podpory (ticket_reply_templates)
  const tables = dbAll(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  ).map((row) => row.name);
  assert.equal(tables.length, 59, tables.join(","));
  assert.ok(tables.includes("feature_flag_overrides"));
  assert.ok(tables.includes("ticket_reply_templates"));
  assert.ok(tables.includes("web_blocks"));
  assert.ok(tables.includes("web_block_revisions"));
  assert.ok(tables.includes("web_page_layouts"));
  assert.ok(tables.includes("web_page_layout_revisions"));
  assert.ok(tables.includes("ai_safety_conversations"));
  assert.ok(tables.includes("ai_safety_cooldowns"));
  assert.ok(tables.includes("org_profile_transfer_consents"));
});

test("seed: účet s daty ve všech navazatelných tabulkách", async () => {
  const main = await registerVerified(MAIN_EMAIL);
  mainAuth = main.auth;
  const other = await registerVerified(OTHER_EMAIL);
  mainId = dbGet("SELECT id FROM users WHERE email = ?", MAIN_EMAIL).id;
  otherId = dbGet("SELECT id FROM users WHERE email = ?", OTHER_EMAIL).id;
  assert.ok(other.token);

  withDb((db) => {
    const run = (sql, ...params) => db.prepare(sql).run(...params);
    setConsent(db, mainId, "server_ai", true, "v1");
    setConsent(db, mainId, "sync_storage", true, "v1");
    setConsent(db, mainId, "vault_storage", true, "v1");
    // Sync dokument s profilem dítěte vč. adresy (marker).
    run(
      `INSERT INTO sync_documents (user_id, doc_key, doc_id, payload, version, updated_at, updated_by)
       VALUES (?, 'profiles', 'doc-p14', ?, 1, datetime('now'), 'dev')`,
      mainId,
      JSON.stringify({ records: [{ id: "SYN-SAM-PROFILE-00000000-0000-4000-8000-0000000000aa", name: "DiteMarkerP14", street: "UliceMarkerP14" }] }),
    );
    run(
      `INSERT INTO vault_meta (user_id, wrapped_key_passphrase, kdf_params, vault_schema_version, version, created_at, updated_at, updated_by)
       VALUES (?, 'wrapped-marker', '{}', 1, 1, datetime('now'), datetime('now'), 'dev')`, mainId);
    run(
      `INSERT INTO vault_records (user_id, record_id, record_type, ciphertext, iv, version, updated_at, updated_by)
       VALUES (?, 'rec-p14', 'api_key', 'cipher-marker', 'iv', 1, datetime('now'), 'dev')`, mainId);
    run(
      `INSERT INTO vault_pairing (id, user_id, payload, created_at, expires_at, created_by)
       VALUES ('pair-p14', ?, 'pair-marker', datetime('now'), datetime('now', '+1 hour'), 'dev')`, mainId);
    run("INSERT INTO reset_tokens (token_hash, user_id, expires_at) VALUES ('reset-marker-hash', ?, datetime('now', '+1 hour'))", mainId);
    run("INSERT INTO email_verification_tokens (token_hash, user_id, expires_at) VALUES ('verify-marker-hash', ?, datetime('now', '+1 hour'))", mainId);
    run(
      `INSERT INTO chatgpt_tokens (user_id, client_id, access_token, email, expires_at)
       VALUES (?, 'client', 'enc:chatgpt-marker', ?, datetime('now', '+1 hour'))`, mainId, MAIN_EMAIL);
    run(
      `INSERT INTO oauth_states (state, user_id, code_verifier, nonce, redirect_uri, client_id)
       VALUES ('state-p14', ?, 'verifier', 'nonce', 'https://example.cz/cb', 'client')`, mainId);
    run(
      `INSERT INTO passkey_credentials (credential_id, user_id, public_key_jwk, alg)
       VALUES ('cred-p14', ?, '{}', -7)`, mainId);
    run(
      `INSERT INTO passkey_challenges (challenge_hash, purpose, user_id, expires_at)
       VALUES ('challenge-p14', 'login', ?, datetime('now', '+5 minutes'))`, mainId);
    run("INSERT INTO google_accounts (user_id, google_sub, email) VALUES (?, 'sub-p14', ?)", mainId, MAIN_EMAIL);
    run("INSERT INTO google_login_codes (code_hash, user_id, expires_at) VALUES ('gcode-p14', ?, datetime('now', '+5 minutes'))", mainId);
    // Dobrovolník + safeguarding + comms.
    run(
      `INSERT INTO volunteer_agreements (user_id, doc_version, document_hash, status, decided_by)
       VALUES (?, 'v1', 'hash', 'approved', ?)`, mainId, `session:user:${otherId}`);
    run(
      `INSERT INTO volunteer_agreements (user_id, doc_version, document_hash, status, decided_by)
       VALUES (?, 'v1', 'hash', 'approved', ?)`, otherId, `session:user:${mainId}`);
    run("INSERT INTO volunteer_roles (user_id, role, granted_by) VALUES (?, 'volunteer', 'token')", mainId);
    run(
      `INSERT INTO volunteer_training_records (user_id, module, training_version, completed_at, expires_at, recorded_by)
       VALUES (?, 'safeguarding_basics', 'v1', datetime('now'), datetime('now', '+1 year'), ?)`,
      mainId, `session:user:${otherId}`);
    run(
      `INSERT INTO volunteer_identity_verifications (user_id, method, verified_at, expires_at, verified_by)
       VALUES (?, 'coordinator_video_call', datetime('now'), datetime('now', '+1 year'), 'token')`, mainId);
    run(
      `INSERT INTO volunteer_permission_overrides (user_id, permission, effect, set_by)
       VALUES (?, 'feedback.read', 'grant', 'token')`, mainId);
    const thread = run(
      "INSERT INTO volunteer_comms_threads (room_key, title, author_id) VALUES ('spolecna', ?, ?)",
      `Vlákno ${MAIN_EMAIL}`, mainId);
    const threadId = Number(thread.lastInsertRowid);
    const ownMessage = run(
      `INSERT INTO volunteer_comms_messages (room_key, thread_id, author_id, body)
       VALUES ('spolecna', ?, ?, 'Moje zpráva marker P14')`, threadId, mainId);
    run(
      `INSERT INTO volunteer_comms_messages (room_key, thread_id, author_id, body)
       VALUES ('spolecna', ?, ?, ?)`, threadId, otherId, `Odpověď pro ${MAIN_EMAIL}`);
    const otherMessage = run(
      `INSERT INTO volunteer_comms_messages (room_key, author_id, body)
       VALUES ('spolecna', ?, 'Cizí zpráva')`, otherId);
    run(
      `INSERT INTO volunteer_comms_reports (message_id, reporter_id, reason)
       VALUES (?, ?, 'důvod marker')`, Number(otherMessage.lastInsertRowid), mainId);
    run(
      `INSERT INTO volunteer_comms_reports (message_id, reporter_id, reason)
       VALUES (?, ?, 'hlášení na moji zprávu')`, Number(ownMessage.lastInsertRowid), otherId);

    // Organizace: A (jiný správce), B (jen já), C (já správce + učitel).
    const org = (name) => Number(run(
      "INSERT INTO organizations (name, usage_type) VALUES (?, 'school')", name,
    ).lastInsertRowid);
    orgWithOtherAdmin = org("Škola A P14");
    orgSoleMember = org("Škola B P14");
    orgLeftWithoutAdmin = org("Škola C P14");
    const member = (orgId, userId, email, role, invitedBy = null) => run(
      `INSERT INTO organization_members
         (organization_id, user_id, email, role, status, invite_token_hash, invited_by, joined_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?, datetime('now'))`,
      orgId, userId, email, role,
      userId === mainId ? "invite-hash-marker" : null, invitedBy);
    member(orgWithOtherAdmin, otherId, OTHER_EMAIL, "admin");
    member(orgWithOtherAdmin, mainId, MAIN_EMAIL, "teacher", otherId);
    member(orgSoleMember, mainId, MAIN_EMAIL, "admin");
    member(orgLeftWithoutAdmin, mainId, MAIN_EMAIL, "admin");
    member(orgLeftWithoutAdmin, otherId, OTHER_EMAIL, "teacher", mainId);
    // Odebrané členství podle e-mailu bez user_id.
    run(
      `INSERT INTO organization_members (organization_id, user_id, email, role, status, removed_at)
       VALUES (?, NULL, ?, 'teacher', 'removed', datetime('now'))`,
      orgWithOtherAdmin, MAIN_EMAIL);

    // Žádosti, licence, tickety, podněty.
    const linkedTicket = run(
      `INSERT INTO tickets (name, email, category, message)
       VALUES ('Jméno Marker', 'jiny-kontakt@example.cz', 'limit', 'Ticket marker P14')`);
    run(
      `INSERT INTO profile_limit_requests (user_id, requested_count, reason, ticket_id)
       VALUES (?, 9, 'Důvod marker P14', ?)`, mainId, Number(linkedTicket.lastInsertRowid));
    run(
      `INSERT INTO license_requests
         (user_id, contact_name, contact_email, organization_name, usage_type, note, verify_token_hash)
       VALUES (?, 'Kontakt Marker', ?, 'Škola Marker', 'school', 'Poznámka marker', 'verify-license-marker')`,
      mainId, MAIN_EMAIL);
    run(
      `INSERT INTO license_requests (user_id, contact_email, organization_name, usage_type, status, decided_by)
       VALUES (NULL, ?, 'Webová škola', 'club', 'pending', ?)`, MAIN_EMAIL, `session:user:${mainId}`);
    run(
      `INSERT INTO licenses (license_id, product_id, edition, kind, holder_name, holder_email, entitlements, issued_at, created_by)
       VALUES ('LIC-P14', 'sam', 'GRANTED_PARTNER', 'school', 'Držitel Marker', ?, '[]', datetime('now'), ?)`,
      MAIN_EMAIL, `session:user:${mainId}`);
    run(
      `INSERT INTO tickets (name, email, category, message)
       VALUES ('Jméno Marker', ?, 'bug', 'Můj ticket marker P14')`, MAIN_EMAIL);
    run(
      `INSERT INTO tickets (name, email, category, message)
       VALUES ('Cizí', ?, 'bug', ?)`, OTHER_EMAIL, `Píšu o ${MAIN_EMAIL} v textu`);
    run(
      `INSERT INTO tickets (name, email, category, message)
       VALUES ('Cizí', ?, 'bug', 'Nesouvisející ticket')`, OTHER_EMAIL);
    run(
      `INSERT INTO feedback (text, contact, publish_consent, status)
       VALUES ('Můj podnět marker P14', ?, 1, 'approved')`, MAIN_EMAIL);
    run(
      `INSERT INTO feedback (text, contact, publish_consent, status)
       VALUES ('Druhý podnět marker', ?, 0, 'pending')`, `Jméno Marker, ${MAIN_EMAIL}, tel 123`);
    run(
      `INSERT INTO feedback (text, contact, publish_consent, status)
       VALUES (?, ?, 0, 'pending')`, `Cizí podnět o ${MAIN_EMAIL}`, OTHER_EMAIL);
    run(
      `INSERT INTO feedback (text, contact, publish_consent, status)
       VALUES ('Podnět jen s telefonem', '606000000', 0, 'pending')`);

    // Audit a actor odkazy.
    run(
      `INSERT INTO admin_audit_log (actor, action, target, detail)
       VALUES (?, 'test.action', ?, ?)`,
      `session:user:${mainId}`, `user:${mainId}`, `detail ${MAIN_EMAIL}`);
    run("UPDATE feature_flags SET updated_by = ? WHERE key = 'feedback'", `session:user:${mainId}`);
    // Souhlasy s převodem: já jako učitel + já jako vykonavatel.
    run(
      `INSERT INTO org_profile_transfer_consents
         (organization_id, teacher_user_id, teacher_email, profile_ids_json, profile_count,
          delete_from_teacher, consent_version, status, expires_at, consumed_at,
          executed_by, legal_basis_type, legal_basis_reference, transferred_count, skipped_count)
       VALUES (?, ?, ?, '["SYN-SAM-PROFILE-00000000-0000-4000-8000-0000000000aa"]', 1,
               1, 'prevod-profilu-2026-12-14', 'consumed', datetime('now', '+1 day'),
               datetime('now'), ?, 'parental_consent', 'doklad-1', 1, 0)`,
      orgWithOtherAdmin, mainId, MAIN_EMAIL, `session:user:${otherId}`);
    run(
      `INSERT INTO org_profile_transfer_consents
         (organization_id, teacher_user_id, teacher_email, profile_ids_json, profile_count,
          delete_from_teacher, consent_version, status, expires_at, consumed_at,
          executed_by, legal_basis_type, legal_basis_reference, transferred_count, skipped_count)
       VALUES (?, ?, ?, '[]', 2, 1, 'prevod-profilu-2026-12-14', 'consumed',
               datetime('now', '+1 day'), datetime('now'), ?, 'public_task', 'doklad-2', 2, 0)`,
      orgLeftWithoutAdmin, otherId, OTHER_EMAIL, `session:user:${mainId}`);

    // Anonymní/systémové řádky bez vazby na účet (zůstávají).
    run("INSERT INTO events (type, app_version) VALUES ('visit', '1.20.4')");
    run("INSERT INTO visitor_day_hashes (day, visitor_hash) VALUES ('2026-12-14', 'hash-p14')");
    run("INSERT INTO visitor_day_summaries (day, unique_visitors) VALUES ('2026-12-13', 7)");
    run(
      `INSERT INTO event_daily_summaries (day, type, count) VALUES ('2026-12-01', 'visit', 9)`);
    run(
      `INSERT INTO call_log_reports (app_version, log_count, logs_json)
       VALUES ('1.20.4', 1, '[{"text":"anonymizovaný záznam"}]')`);
    run(
      `INSERT INTO google_oauth_states (state_hash, nonce, code_verifier, expires_at)
       VALUES ('gstate-p14', 'nonce', 'verifier', datetime('now', '+5 minutes'))`);
  });
});

test("export schéma 4: tickety, podněty, členství, souhlasy; bez tajemství a cizích kontaktů", async () => {
  const exp = await post("/api/account/export", { password: PASSWORD }, mainAuth);
  assert.equal(exp.status, 200, JSON.stringify(exp.body).slice(0, 300));
  assert.equal(exp.body.exportSchemaVersion, 4, "4 = featureFlagOverrides v exportu");
  assert.ok(exp.body.aiSafetyState, "export obsahuje bezpečnostní stav Safety Core");
  assert.ok(Array.isArray(exp.body.aiSafetyState.conversations));
  assert.equal(exp.body.tickets.length, 2, "vlastní + navázaný přes žádost");
  assert.ok(exp.body.tickets.some((t) => t.message.includes("Můj ticket marker")));
  assert.equal(exp.body.feedback.length, 2);
  assert.equal(exp.body.organizationMemberships.length, 4, "3 aktivní + 1 odebrané");
  assert.ok(exp.body.organizationMemberships.every((m) => m.email === MAIN_EMAIL));
  assert.equal(exp.body.profileTransferConsents.length, 2);
  const ownConsent = exp.body.profileTransferConsents.find((c) => c.teacherEmail === MAIN_EMAIL);
  assert.ok(ownConsent.profileIds.length === 1);
  const executed = exp.body.profileTransferConsents.find((c) => c.id !== ownConsent.id);
  assert.equal(executed.teacherEmail, undefined, "bez e-mailu učitele u provedeného převodu");
  assert.equal(exp.body.volunteerCommsThreads.length, 1);
  assert.equal(exp.body.volunteerCommsReports.length, 1);
  assert.ok(exp.body.gdprAudit.some((row) => row.action === "account_export"));
  assert.ok(exp.body.adminAuditLog.length >= 1);
  const json = JSON.stringify(exp.body);
  for (const secret of [
    "reset-marker-hash", "verify-marker-hash", "verify-license-marker",
    "invite-hash-marker", "chatgpt-marker", "password_hash", "token_hash",
    OTHER_EMAIL,
  ]) {
    assert.ok(!json.includes(secret), `export nesmí obsahovat ${secret}`);
  }
});

test("výmaz: varování jediného správce, pak úplný výmaz a anonymizace", async () => {
  const blocked = await post(
    "/api/account/delete",
    { password: PASSWORD, confirmEmail: MAIN_EMAIL },
    mainAuth,
  );
  assert.equal(blocked.status, 409, JSON.stringify(blocked.body));
  assert.equal(blocked.body.code, "organization_admin_last");
  assert.deepEqual(blocked.body.organizations.map((o) => o.id), [orgLeftWithoutAdmin]);
  assert.ok(dbGet("SELECT id FROM users WHERE id = ?", mainId), "účet zatím existuje");

  const deleted = await post(
    "/api/account/delete",
    { password: PASSWORD, confirmEmail: MAIN_EMAIL, confirmOrganizationWithoutAdmin: true },
    mainAuth,
  );
  assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
  assert.deepEqual(deleted.body.organizationsWithoutAdmin, [orgLeftWithoutAdmin]);
  assert.equal((await req("/api/auth/me", { headers: mainAuth })).status, 401);
  const login = await post("/api/auth/login", { email: MAIN_EMAIL, password: PASSWORD });
  assert.notEqual(login.status, 200);

  // Žádný řádek v žádné tabulce nesmí nést e-mail, markery
  // obsahu ani actor odkaz na smazaný účet.
  const tables = dbAll(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
  ).map((row) => row.name);
  const forbidden = [
    MAIN_EMAIL, "DiteMarkerP14", "UliceMarkerP14", "Ticket marker P14",
    "Můj ticket marker", "podnět marker", "Kontakt Marker", "Jméno Marker",
    "Držitel Marker", "Důvod marker", "Poznámka marker", "Moje zpráva marker",
    `session:user:${mainId}`, `user:${mainId}`, "reset-marker-hash",
    "verify-license-marker", "invite-hash-marker", "chatgpt-marker",
  ];
  for (const table of tables) {
    const rows = dbAll(`SELECT * FROM ${table}`);
    const json = JSON.stringify(rows);
    for (const marker of forbidden) {
      assert.ok(!json.includes(marker), `${table} stále obsahuje ${marker}`);
    }
    const columns = dbAll(`PRAGMA table_info(${table})`).map((c) => c.name);
    for (const column of ["user_id", "author_id", "reporter_id", "teacher_user_id", "invited_by"]) {
      if (columns.includes(column)) {
        assert.ok(
          rows.every((row) => row[column] !== mainId),
          `${table}.${column} stále odkazuje na smazaný účet`,
        );
      }
    }
  }
  assert.deepEqual(dbAll("PRAGMA foreign_key_check"), []);

  // Anonymizovaná evidence zůstává podle retence.
  const anonymizedTickets = dbAll(
    "SELECT * FROM tickets WHERE message = '[smazáno při výmazu účtu]'",
  );
  assert.equal(anonymizedTickets.length, 2);
  assert.ok(anonymizedTickets.every((t) => t.email === null && t.name === null && t.status === "resolved" && t.resolved_at));
  const anonymizedFeedback = dbAll(
    "SELECT * FROM feedback WHERE text = '[smazáno při výmazu účtu]'",
  );
  assert.equal(anonymizedFeedback.length, 2);
  assert.ok(anonymizedFeedback.every((f) => f.contact === null && f.publish_consent === 0 && f.status === "rejected"));
  const license = dbGet("SELECT holder_name AS n, holder_email AS e, created_by AS by FROM licenses WHERE license_id = 'LIC-P14'");
  assert.deepEqual([license.n, license.e, license.by], ["[smazáno]", null, "deleted-user"]);
  const consent = dbGet(
    "SELECT teacher_user_id AS u, teacher_email AS e, profile_ids_json AS ids, transferred_count AS n FROM org_profile_transfer_consents WHERE legal_basis_reference = 'doklad-1'",
  );
  assert.deepEqual([consent.u, consent.e, consent.ids, consent.n], [null, null, null, 1]);

  // Organizace: B smazaná celá, A zůstává s jiným správcem,
  // C zůstává bez správce + ticket provozovateli bez osoby.
  assert.equal(dbGet("SELECT id FROM organizations WHERE id = ?", orgSoleMember), undefined);
  assert.ok(dbGet("SELECT id FROM organizations WHERE id = ?", orgWithOtherAdmin));
  assert.ok(dbGet("SELECT id FROM organizations WHERE id = ?", orgLeftWithoutAdmin));
  const operatorTicket = dbGet(
    "SELECT message, email, name FROM tickets WHERE category = 'organization'",
  );
  assert.ok(operatorTicket.message.includes(String(orgLeftWithoutAdmin)));
  assert.equal(operatorTicket.email, null);

  // Jiný účet a anonymní/systémová data zůstávají.
  assert.ok(dbGet("SELECT id FROM users WHERE id = ?", otherId));
  assert.ok(dbGet("SELECT id FROM tickets WHERE message = 'Nesouvisející ticket'"));
  assert.ok(dbGet("SELECT id FROM feedback WHERE contact = '606000000'"),
    "podnět jen s telefonem nejde přiřadit k účtu (limitace inventury)");
  assert.equal(dbGet("SELECT COUNT(*) AS n FROM call_log_reports").n, 1);
  assert.equal(dbGet("SELECT COUNT(*) AS n FROM events").n >= 1, true);
  assert.ok(dbGet("SELECT subject_ref AS ref FROM gdpr_audit WHERE action = 'account_delete'"));
});

test("migrace: úklid osiřelých řádků je idempotentní, aktivní data nemaže, FK čisté", () => {
  const orphanPath = join(tmp, "orphan.db");
  const db = new DatabaseSync(orphanPath);
  try {
    db.exec("PRAGMA foreign_keys = OFF");
    // Schéma z živé testovací DB (kopie struktury bez dat).
    const schema = dbAll(
      `SELECT sql FROM sqlite_master
        WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid`,
    );
    for (const row of schema) db.exec(row.sql);
    const run = (sql, ...params) => db.prepare(sql).run(...params);
    run("INSERT INTO users (id, email, password_hash) VALUES (1, 'aktivni@example.cz', 'hash')");
    run("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ('ok', 1, datetime('now', '+1 day'))");
    run("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ('orphan', 999, datetime('now', '+1 day'))");
    run(`INSERT INTO sync_documents (user_id, doc_key, doc_id, payload, version, updated_at, updated_by)
         VALUES (999, 'profiles', 'doc-orphan', '{"records":[]}', 1, datetime('now'), 'dev')`);
    run(`INSERT INTO profile_limit_requests (user_id, requested_count, reason, ticket_id)
         VALUES (999, 9, 'osiřelá žádost', 424242)`);
    run(`INSERT INTO license_requests (user_id, contact_email, organization_name, usage_type)
         VALUES (999, 'osiřely@example.cz', 'Škola', 'school')`);
    run(`INSERT INTO license_requests (user_id, contact_email, organization_name, usage_type)
         VALUES (NULL, 'web@example.cz', 'Webová škola', 'club')`);
    run("INSERT INTO organizations (id, name, usage_type) VALUES (10, 'Prázdná škola', 'school')");
    run("INSERT INTO organizations (id, name, usage_type) VALUES (11, 'Škola s pozvaným', 'school')");
    run(`INSERT INTO organization_members (organization_id, user_id, email, role, status)
         VALUES (11, NULL, 'pozvany@example.cz', 'teacher', 'invited')`);
    run(`INSERT INTO organization_members (organization_id, user_id, email, role, status, invited_by)
         VALUES (11, 999, 'osiřely-ucitel@example.cz', 'teacher', 'active', 999)`);
    run(`INSERT INTO organization_members (organization_id, user_id, email, role, status)
         VALUES (777, 1, 'aktivni@example.cz', 'teacher', 'active')`);
    const thread = run(
      "INSERT INTO volunteer_comms_threads (room_key, title, author_id) VALUES ('spolecna', 'Osiřelé vlákno', 999)");
    const message = run(
      `INSERT INTO volunteer_comms_messages (room_key, thread_id, author_id, body)
       VALUES ('spolecna', ?, 1, 'zpráva v osiřelém vlákně')`, Number(thread.lastInsertRowid));
    run(`INSERT INTO volunteer_comms_reports (message_id, reporter_id, reason)
         VALUES (?, 1, 'hlášení')`, Number(message.lastInsertRowid));
    run(`INSERT INTO org_profile_transfer_consents
           (organization_id, member_id, teacher_user_id, teacher_email, profile_ids_json,
            profile_count, delete_from_teacher, consent_version, status, expires_at)
         VALUES (777, 888, 999, 'osiřely@example.cz', '["x"]', 1, 1, 'v1', 'consumed', datetime('now'))`);

    const first = cleanupOrphanedRows(db);
    assert.ok(Object.values(first).reduce((sum, n) => sum + n, 0) > 0);
    const second = cleanupOrphanedRows(db);
    assert.equal(
      Object.values(second).reduce((sum, n) => sum + n, 0), 0,
      `druhý běh musí být bez změn: ${JSON.stringify(second)}`,
    );
    db.exec("PRAGMA foreign_keys = ON");
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    // Aktivní účet, webová žádost a pozvaný učitel zůstávají.
    assert.ok(db.prepare("SELECT id FROM users WHERE id = 1").get());
    assert.ok(db.prepare("SELECT token_hash AS h FROM sessions WHERE token_hash = 'ok'").get());
    assert.ok(db.prepare("SELECT id FROM license_requests WHERE contact_email = 'web@example.cz'").get());
    assert.ok(db.prepare("SELECT id FROM organization_members WHERE email = 'pozvany@example.cz'").get());
    assert.ok(db.prepare("SELECT id FROM organizations WHERE id = 11").get());
    assert.equal(db.prepare("SELECT id FROM organizations WHERE id = 10").get(), undefined);
    const consent = db.prepare(
      "SELECT teacher_user_id AS u, teacher_email AS e, organization_id AS o, member_id AS m FROM org_profile_transfer_consents",
    ).get();
    assert.deepEqual([consent.u, consent.e, consent.o, consent.m], [null, null, null, null]);
  } finally {
    db.close();
  }
});
