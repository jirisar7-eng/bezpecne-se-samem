/**
 * P2-03 až P2-09 (audit GPT 15. 12. 2026, specifikace
 * SPECIFIKACE-OPRAV-P1-GPT-2026-12-15.md):
 * - P2-03 přesná consentVersion souhlasu s převodem,
 * - P2-04 duplicate tombstone neztratí profil z obou účtů,
 * - P2-05 legal basis jen evidence, převod výchozí vypnutý,
 * - P2-06 anonymizace e-mailu case-insensitive vč. actor,
 * - P2-07 telefonní podnět: retence pending + GDPR podle
 *   identifikátoru {id, contact},
 * - P2-08 rotace tokenu až po potvrzeném odeslání e-mailu
 *   (licence i pozvánky; mock SMTP umí úspěch i selhání),
 * - P2-09 backup REQUIRED_SCHEMA schématu 12 vč. s1_codes,
 *   staré zálohy podle verze s varováním.
 * Jen lokální testovací data, žádné skutečné e-maily.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

// Mock SMTP: failMode odmítne zprávu po DATA (554).
const smtp = { failMode: false, messages: [] };
const smtpServer = net.createServer((socket) => {
  socket.setEncoding("utf8");
  let buffer = "";
  let dataMode = false;
  socket.write("220 mock.local ESMTP\r\n");
  socket.on("data", (chunk) => {
    buffer += chunk;
    for (;;) {
      if (dataMode) {
        const end = buffer.indexOf("\r\n.\r\n");
        if (end === -1) return;
        smtp.messages.push(buffer.slice(0, end));
        buffer = buffer.slice(end + 5);
        dataMode = false;
        socket.write(smtp.failMode ? "554 Odmítnuto\r\n" : "250 OK\r\n");
        continue;
      }
      const nl = buffer.indexOf("\r\n");
      if (nl === -1) return;
      const line = buffer.slice(0, nl);
      buffer = buffer.slice(nl + 2);
      const upper = line.toUpperCase();
      if (upper.startsWith("EHLO") || upper.startsWith("HELO")) {
        socket.write("250-mock.local\r\n250-AUTH PLAIN\r\n250 OK\r\n");
      } else if (upper.startsWith("AUTH PLAIN")) {
        socket.write("235 OK\r\n");
      } else if (upper === "DATA") {
        dataMode = true;
        socket.write("354 End data\r\n");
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

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-p2-0309-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-token-123";
process.env.CONTROL_BASE_URL = "";
delete process.env.ORG_PROFILE_TRANSFER_ENABLED;
process.env.SMTP_HOST = "127.0.0.1";
process.env.SMTP_PORT = String(smtpServer.address().port);
process.env.SMTP_SECURE = "none";
process.env.SMTP_USER = "sam@example.cz";
process.env.SMTP_PASS = "testovaci-heslo-123";
process.env.SMTP_FROM = "sam@example.cz";
process.env.PUBLIC_BASE_URL = "https://example.cz";
process.env.APP_BASE_URL = "https://example.cz";

const { createApp, purgeExpired, RETENTION_DAYS } = await import("./server.mjs");
const { createSession, deleteUserData, hashPassword } =
  await import("./server/auth.mjs");
const {
  orgProfileTransferEnabled,
  validateProfileTransferLegalBasis,
  PROFILE_TRANSFER_CONSENT_VERSION,
  PROFILE_TRANSFER_LEGAL_BASIS_EVIDENCE_ONLY,
} = await import("./server/usageTypes.mjs");
const { REQUIRED_SCHEMA, requiredSchemaForVersion } =
  await import("./scripts/backup.mjs");

const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
const here = dirname(fileURLToPath(import.meta.url));

test.after(() => {
  server.closeAllConnections?.();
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
  return { status: res.status, body };
}
function dbRun(sql, ...params) {
  const db = new DatabaseSync(dbPath);
  const out = db.prepare(sql).run(...params);
  db.close();
  return out;
}
function dbGet(sql, ...params) {
  const db = new DatabaseSync(dbPath);
  const out = db.prepare(sql).get(...params);
  db.close();
  return out;
}
function makeUser(email, { verified = true } = {}) {
  const row = dbRun(
    `INSERT INTO users (email, password_hash, email_verified_at, usage_types)
     VALUES (?, ?, ?, ?)`,
    email, hashPassword("heslo-uzivatel-123"),
    verified ? new Date().toISOString() : null,
    JSON.stringify(["school"]),
  );
  const id = Number(row.lastInsertRowid);
  const db = new DatabaseSync(dbPath);
  const token = createSession(db, id);
  db.close();
  return { id, email, headers: { authorization: `Bearer ${token}` } };
}
const hashOf = (t) => createHash("sha256").update(t).digest("hex");
const profileId = (n) =>
  `SYN-SAM-PROFILE-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const profile = (n, name, extra = {}) => ({
  id: profileId(n), name, age: 8, avatar: "sam",
  updatedAt: "2026-12-14T00:00:00.000Z", ...extra,
});
function setProfiles(userId, records) {
  dbRun(
    `INSERT INTO sync_documents (user_id, doc_key, doc_id, payload, version, updated_at, updated_by)
     VALUES (?, 'profiles', ?, ?, 1, ?, 'test')
     ON CONFLICT(user_id, doc_key) DO UPDATE SET payload = excluded.payload,
       version = sync_documents.version + 1, updated_at = excluded.updated_at`,
    userId, `doc-${userId}`, JSON.stringify({ records }),
    new Date().toISOString(),
  );
}
function getProfiles(userId) {
  const row = dbGet(
    "SELECT payload FROM sync_documents WHERE user_id = ? AND doc_key = 'profiles'",
    userId);
  return row ? JSON.parse(row.payload).records : [];
}

// Organizace: správce + učitel přímo v DB (test převodu).
const admin = makeUser("spravce@zs-priklad.cz");
const teacher = makeUser("ucitel@zs-priklad.cz");
const orgRow = dbRun(
  `INSERT INTO organizations (name, usage_type, domain, max_teachers, profiles_per_teacher)
   VALUES ('ZŠ Příklad', 'school', 'zs-priklad.cz', 10, 30)`);
const organizationId = Number(orgRow.lastInsertRowid);
dbRun(
  `INSERT INTO organization_members (organization_id, user_id, email, email_type, role, status, joined_at)
   VALUES (?, ?, ?, 'organization', 'admin', 'active', datetime('now'))`,
  organizationId, admin.id, admin.email);
const teacherMember = dbRun(
  `INSERT INTO organization_members (organization_id, user_id, email, email_type, role, status, joined_at)
   VALUES (?, ?, ?, 'organization', 'teacher', 'active', datetime('now'))`,
  organizationId, teacher.id, teacher.email);
const teacherMemberId = Number(teacherMember.lastInsertRowid);

test("P2-05: legal basis je jen evidence, brána převodu výchozí vypnutá", () => {
  assert.equal(PROFILE_TRANSFER_LEGAL_BASIS_EVIDENCE_ONLY, true);
  assert.equal(orgProfileTransferEnabled({}), false);
  assert.equal(orgProfileTransferEnabled({ ORG_PROFILE_TRANSFER_ENABLED: "true" }), false);
  assert.equal(orgProfileTransferEnabled({ ORG_PROFILE_TRANSFER_ENABLED: "1" }), true);
  // Validace kontroluje jen tvar evidence, ne právní platnost.
  assert.deepEqual(
    validateProfileTransferLegalBasis({ type: "parental_consent", reference: "dok-1" }),
    { type: "parental_consent", reference: "dok-1" });
  assert.ok(validateProfileTransferLegalBasis(null).error);
  assert.ok(validateProfileTransferLegalBasis({ type: "x", reference: "dok-1" }).error);
});

test("P2-03+P2-04: přesná consentVersion; tombstone duplicita profil neztratí", async () => {
  setProfiles(teacher.id, [
    profile(1, "Dítě Jedna"), profile(2, "Dítě Dva"), profile(3, "Dítě Tři"),
  ]);
  // Správce: p1 jen tombstone, p2 aktivní duplicita, p3 nemá.
  setProfiles(admin.id, [
    { id: profileId(1), updatedAt: "2026-12-13T00:00:00.000Z", deletedAt: "2026-12-13T00:00:00.000Z" },
    profile(2, "Původní Dva"),
  ]);
  const consentBody = (extra) => ({
    method: "POST", headers: teacher.headers,
    body: JSON.stringify({
      organizationId,
      profileIds: [profileId(1), profileId(2), profileId(3)],
      deleteFromTeacher: true, ...extra,
    }),
  });
  // Chybějící verze = odmítnuto (P2-03).
  const missing = await req("/api/organization/profile-transfer-consent", consentBody({}));
  assert.equal(missing.status, 400, JSON.stringify(missing.body));
  assert.equal(missing.body.code, "consent_version_mismatch");
  // Špatná verze = odmítnuto.
  const wrong = await req(
    "/api/organization/profile-transfer-consent",
    consentBody({ consentVersion: "prevod-profilu-2000-01-01" }));
  assert.equal(wrong.status, 400);
  assert.equal(wrong.body.code, "consent_version_mismatch");
  // Přesná verze = přijato.
  const granted = await req(
    "/api/organization/profile-transfer-consent",
    consentBody({ consentVersion: PROFILE_TRANSFER_CONSENT_VERSION }));
  assert.equal(granted.status, 201, JSON.stringify(granted.body));

  const legalBasis = { type: "parental_consent", reference: "souhlasy-2026-12" };
  const remove = () => req(`/api/organization/members/${teacherMemberId}/remove`, {
    method: "POST", headers: admin.headers,
    body: JSON.stringify({ transfer: true, legalBasis }),
  });
  // P2-05: bez zapnuté brány se nepřevádí ani se souhlasem a evidencí.
  delete process.env.ORG_PROFILE_TRANSFER_ENABLED;
  const disabled = await remove();
  assert.equal(disabled.status, 403);
  assert.equal(disabled.body.code, "transfer_disabled");
  assert.equal(getProfiles(teacher.id).filter((r) => !r.deletedAt).length, 3);

  process.env.ORG_PROFILE_TRANSFER_ENABLED = "1";
  try {
    const moved = await remove();
    assert.equal(moved.status, 200, JSON.stringify(moved.body));
    // p1 oživená z tombstone + p3 nová = 2 převedené, p2 duplicita přeskočená.
    assert.equal(moved.body.transferredCount, 2);
    assert.equal(moved.body.skippedCount, 1);
    const adminRecords = getProfiles(admin.id);
    const p1 = adminRecords.find((r) => r.id === profileId(1));
    assert.ok(p1 && !p1.deletedAt, "p1 musí být u správce aktivní, ne tombstone");
    assert.equal(p1.name, "Dítě Jedna");
    assert.equal(adminRecords.find((r) => r.id === profileId(2)).name, "Původní Dva");
    assert.ok(adminRecords.find((r) => r.id === profileId(3))?.name === "Dítě Tři");
    // U učitele tombstony (žádné dvě aktivní kopie), ale aktivní kopie existuje u správce.
    assert.ok(getProfiles(teacher.id).every((r) => r.deletedAt));
    assert.equal(
      dbGet("SELECT status FROM organization_members WHERE id = ?", teacherMemberId).status,
      "removed");
  } finally {
    delete process.env.ORG_PROFILE_TRANSFER_ENABLED;
  }
});

test("P2-04: neplatný payload převod transakčně vrátí (nic se nezmění)", async () => {
  const teacher2 = makeUser("ucitel2@zs-priklad.cz");
  const member2 = dbRun(
    `INSERT INTO organization_members (organization_id, user_id, email, email_type, role, status, joined_at)
     VALUES (?, ?, ?, 'organization', 'teacher', 'active', datetime('now'))`,
    organizationId, teacher2.id, teacher2.email);
  setProfiles(teacher2.id, [profile(10, "Dítě Deset")]);
  const granted = await req("/api/organization/profile-transfer-consent", {
    method: "POST", headers: teacher2.headers,
    body: JSON.stringify({
      organizationId, profileIds: [profileId(10)], deleteFromTeacher: true,
      consentVersion: PROFILE_TRANSFER_CONSENT_VERSION,
    }),
  });
  assert.equal(granted.status, 201, JSON.stringify(granted.body));
  const adminBefore = JSON.stringify(getProfiles(admin.id));
  dbRun("UPDATE sync_documents SET payload = ? WHERE user_id = ? AND doc_key = 'profiles'",
    JSON.stringify({ records: [{ id: "neplatne", name: "X" }] }), teacher2.id);
  process.env.ORG_PROFILE_TRANSFER_ENABLED = "1";
  try {
    const res = await req(`/api/organization/members/${Number(member2.lastInsertRowid)}/remove`, {
      method: "POST", headers: admin.headers,
      body: JSON.stringify({
        transfer: true,
        legalBasis: { type: "parental_consent", reference: "souhlasy-2026-12" },
      }),
    });
    assert.equal(res.status, 422);
    assert.equal(JSON.stringify(getProfiles(admin.id)), adminBefore);
    assert.equal(
      dbGet("SELECT status FROM organization_members WHERE id = ?",
        Number(member2.lastInsertRowid)).status, "active");
    assert.equal(
      dbGet("SELECT status FROM org_profile_transfer_consents WHERE id = ?",
        granted.body.consent.id).status, "active");
  } finally {
    delete process.env.ORG_PROFILE_TRANSFER_ENABLED;
  }
});

test("P2-06: anonymizace e-mailu smíšené velikosti vč. actor variant", () => {
  const victim = makeUser("Jan.Novak@Example.CZ");
  dbRun("INSERT INTO tickets (name, email, category, message) VALUES (?, ?, 'other', ?)",
    "jAn.NoVaK@eXaMpLe.cz", "nekdo@jiny.cz",
    "Kontakt JAN.NOVAK@EXAMPLE.CZ i jan.novak@example.cz.");
  dbRun("INSERT INTO feedback (text, contact, publish_consent, status) VALUES (?, ?, 0, 'pending')",
    "Podnět od JaN.nOvAk@ExAmPlE.cZ prosím.", "+420 777 123 456");
  dbRun("INSERT INTO admin_audit_log (actor, action, target, detail) VALUES (?, 'x', ?, ?)",
    "control:JAN.NOVAK@example.cz", "user:1", "řešil Jan.Novak@EXAMPLE.cz");
  dbRun(`INSERT INTO license_requests
           (contact_email, organization_name, usage_type, decided_by)
         VALUES ('skola@zs.cz', 'ZŠ', 'school', 'jAn.nOvAk@EXAMPLE.CZ')`);
  dbRun("INSERT INTO feature_flags (key, enabled, updated_by) VALUES ('p206', 1, ?)",
    "JAN.novak@Example.cz");
  const db = new DatabaseSync(dbPath);
  try {
    deleteUserData(db, victim.id);
    const dump = [
      db.prepare("SELECT name, message FROM tickets").all(),
      db.prepare("SELECT text, contact FROM feedback").all(),
      db.prepare("SELECT actor, detail FROM admin_audit_log").all(),
      db.prepare("SELECT decided_by AS d FROM license_requests").all(),
      db.prepare("SELECT updated_by AS d FROM feature_flags WHERE key = 'p206'").all(),
    ];
    const text = JSON.stringify(dump).toLowerCase();
    assert.ok(!text.includes("jan.novak@example.cz"),
      `e-mail v žádné velikosti nesmí zůstat: ${text}`);
    assert.equal(
      db.prepare("SELECT actor FROM admin_audit_log WHERE action = 'x'").get().actor,
      "deleted-user");
  } finally {
    db.close();
  }
});

test("P2-07: retence pending podnětu (návrh 12 měsíců) + GDPR podle identifikátoru", async () => {
  assert.equal(RETENTION_DAYS.feedbackPending, 365);
  const old = new Date(Date.now() - 400 * 86400000)
    .toISOString().slice(0, 19).replace("T", " ");
  const oldRow = dbRun(
    "INSERT INTO feedback (text, contact, publish_consent, status, created_at) VALUES (?, ?, 0, 'pending', ?)",
    "Starý telefonní podnět bez e-mailu.", "+420 777 111 222", old);
  const freshRow = dbRun(
    "INSERT INTO feedback (text, contact, publish_consent, status) VALUES (?, ?, 0, 'pending')",
    "Čerstvý telefonní podnět bez e-mailu.", "+420 777 333 444");
  const db = new DatabaseSync(dbPath);
  let purged;
  try { purged = purgeExpired(db); } finally { db.close(); }
  assert.equal(purged.feedbackPending, 1);
  assert.equal(dbGet("SELECT id FROM feedback WHERE id = ?",
    Number(oldRow.lastInsertRowid)), undefined);
  assert.ok(dbGet("SELECT id FROM feedback WHERE id = ?",
    Number(freshRow.lastInsertRowid)));

  // Export/výmaz podle identifikátoru {id, contact}.
  const user = makeUser("gdpr@example.cz");
  const mine = dbRun(
    "INSERT INTO feedback (text, contact, publish_consent, status) VALUES (?, ?, 0, 'pending')",
    "Můj telefonní podnět pro export.", "+420 777 123 456");
  const mineId = Number(mine.lastInsertRowid);
  const other = dbRun(
    "INSERT INTO feedback (text, contact, publish_consent, status) VALUES (?, ?, 0, 'pending')",
    "Cizí telefonní podnět.", "+420 606 999 888");
  const otherId = Number(other.lastInsertRowid);
  const exported = await req("/api/account/export", {
    method: "POST", headers: user.headers,
    body: JSON.stringify({
      password: "heslo-uzivatel-123",
      feedbackIdentifiers: [
        { id: mineId, contact: "777 123 456" },
        { id: otherId, contact: "777 123 456" }, // špatný kontakt = nezařadit
      ],
    }),
  });
  assert.equal(exported.status, 200, JSON.stringify(exported.body).slice(0, 300));
  const exportedIds = exported.body.feedback.map((f) => f.id);
  assert.ok(exportedIds.includes(mineId), "telefonní podnět má být v exportu");
  assert.ok(!exportedIds.includes(otherId), "cizí podnět v exportu být nesmí");

  const deleted = await req("/api/account/delete", {
    method: "POST", headers: user.headers,
    body: JSON.stringify({
      password: "heslo-uzivatel-123",
      confirmEmail: "gdpr@example.cz",
      feedbackIdentifiers: [{ id: mineId, contact: "00420 777123456" }],
    }),
  });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
  const after = dbGet("SELECT contact, text, status FROM feedback WHERE id = ?", mineId);
  assert.equal(after.contact, null);
  assert.equal(after.status, "rejected");
  assert.ok(!after.text.includes("telefonní podnět pro export"));
  // Podnět bez identifikátoru zůstává (anonymní, maže ho retence).
  assert.ok(dbGet("SELECT contact FROM feedback WHERE id = ?", otherId).contact);
});

test("P2-08 licence: rotace až po odeslání, selhání nechá starý token platný", async () => {
  const owner = makeUser("reditel@zs-priklad.cz", { verified: false });
  smtp.failMode = true;
  const web = await req("/api/license-requests/web", {
    method: "POST",
    body: JSON.stringify({
      email: "reditel@zs-priklad.cz", organizationName: "ZŠ Příklad",
      usageType: "school", privacyAccepted: true,
    }),
  });
  assert.equal(web.status, 201, JSON.stringify(web.body));
  assert.equal(web.body.emailSent, false);
  assert.match(web.body.message, /nepodařilo odeslat/);
  const requestId = web.body.request.id;
  // Známý starý token.
  dbRun(`UPDATE license_requests SET verify_token_hash = ?,
           verify_token_expires_at = ? WHERE id = ?`,
    hashOf("stary-licencni-token"),
    new Date(Date.now() + 7 * 86400000).toISOString(), requestId);
  // Veřejný resend při selhání: generická odpověď, token nerotuje.
  const pub = await req("/api/license-requests/resend-verification", {
    method: "POST",
    body: JSON.stringify({ email: "reditel@zs-priklad.cz", usageType: "school" }),
  });
  assert.equal(pub.status, 200);
  assert.doesNotMatch(pub.body.message, /poslali jsme/);
  assert.equal(
    dbGet("SELECT verify_token_hash AS h FROM license_requests WHERE id = ?", requestId).h,
    hashOf("stary-licencni-token"));
  // Přihlášený resend při selhání: 502, token nerotuje.
  const authFail = await req(`/api/license-requests/${requestId}/resend-verification`, {
    method: "POST", headers: owner.headers, body: JSON.stringify({}),
  });
  assert.equal(authFail.status, 502, JSON.stringify(authFail.body));
  assert.equal(authFail.body.code, "email_send_failed");
  assert.equal(
    dbGet("SELECT verify_token_hash AS h FROM license_requests WHERE id = ?", requestId).h,
    hashOf("stary-licencni-token"));
  // Retry po obnovení SMTP: úspěch rotuje, starý token přestane platit.
  smtp.failMode = false;
  const authOk = await req(`/api/license-requests/${requestId}/resend-verification`, {
    method: "POST", headers: owner.headers, body: JSON.stringify({}),
  });
  assert.equal(authOk.status, 200, JSON.stringify(authOk.body));
  assert.notEqual(
    dbGet("SELECT verify_token_hash AS h FROM license_requests WHERE id = ?", requestId).h,
    hashOf("stary-licencni-token"));
  const oldVerify = await req("/api/license-requests/verify", {
    method: "POST", body: JSON.stringify({ token: "stary-licencni-token" }),
  });
  assert.equal(oldVerify.status, 400);
});

test("P2-08 pozvánka: selhání odeslání nerotuje, starý odkaz dál platí", async () => {
  const invitee = makeUser("pozvany@zs-priklad.cz");
  smtp.failMode = true;
  const invite = await req("/api/organization/members", {
    method: "POST", headers: admin.headers,
    body: JSON.stringify({ email: "pozvany@zs-priklad.cz" }),
  });
  assert.equal(invite.status, 201, JSON.stringify(invite.body));
  assert.equal(invite.body.emailSent, false);
  assert.match(invite.body.message, /nepodařilo odeslat/);
  const memberId = invite.body.member.id;
  dbRun(`UPDATE organization_members SET invite_token_hash = ?,
           invite_token_expires_at = ? WHERE id = ?`,
    hashOf("stara-pozvanka"),
    new Date(Date.now() + 14 * 86400000).toISOString(), memberId);
  const resendFail = await req(`/api/organization/members/${memberId}/resend-invite`, {
    method: "POST", headers: admin.headers, body: JSON.stringify({}),
  });
  assert.equal(resendFail.status, 502, JSON.stringify(resendFail.body));
  assert.equal(resendFail.body.code, "email_send_failed");
  assert.equal(
    dbGet("SELECT invite_token_hash AS h FROM organization_members WHERE id = ?", memberId).h,
    hashOf("stara-pozvanka"), "starý token musí zůstat platný");
  // Starý odkaz po selhání resendu skutečně funguje.
  const accept = await req("/api/organization/invites/accept", {
    method: "POST", headers: invitee.headers,
    body: JSON.stringify({ token: "stara-pozvanka" }),
  });
  assert.equal(accept.status, 200, JSON.stringify(accept.body));
  smtp.failMode = false;
});

test("P2-09: REQUIRED_SCHEMA schématu 12 vč. s1_codes; verze rozhoduje", () => {
  assert.ok(REQUIRED_SCHEMA.ai_safety_conversations.includes("s1_codes"));
  assert.ok(REQUIRED_SCHEMA.ai_safety_cooldowns);
  assert.ok(REQUIRED_SCHEMA.org_profile_transfer_consents);
  assert.ok(REQUIRED_SCHEMA.users.includes("email_verified_at"));
  assert.ok(!requiredSchemaForVersion(11)
    .ai_safety_conversations.includes("s1_codes"));
  assert.equal(requiredSchemaForVersion(10).ai_safety_conversations, undefined);
  assert.deepEqual(Object.keys(requiredSchemaForVersion(0)).sort(),
    ["events", "feedback"]);

  const dir = mkdtempSync(join(tmpdir(), "mz-p209-"));
  const buildDb = (path, version, { dropTable = null, dropS1 = false } = {}) => {
    const db = new DatabaseSync(path);
    for (const [table, columns] of Object.entries(REQUIRED_SCHEMA)) {
      if (table === dropTable) continue;
      const cols = dropS1 ? columns.filter((c) => c !== "s1_codes") : columns;
      db.exec(`CREATE TABLE ${table} (${cols.map((c) => `"${c}" TEXT`).join(", ")})`);
    }
    db.exec(`PRAGMA user_version = ${version}`);
    db.close();
  };
  const restore = (source) => spawnSync(
    process.execPath,
    [join(here, "scripts", "backup.mjs"), "--restore", source,
     join(dir, `cil-${Math.random()}.db`)],
    { cwd: dir, env: { ...process.env, DATA_DIR: dir }, encoding: "utf8" });
  try {
    // Úplné schéma 12 projde.
    const full = join(dir, "full12.db");
    buildDb(full, 12);
    assert.equal(restore(full).status, 0);
    // Schéma 12 bez s1_codes se odmítne.
    const noS1 = join(dir, "no-s1.db");
    buildDb(noS1, 12, { dropS1: true });
    const noS1Res = restore(noS1);
    assert.notEqual(noS1Res.status, 0);
    assert.match(noS1Res.stderr, /s1_codes/);
    // Tentýž soubor jako schéma 11 projde (s varováním).
    const v11 = join(dir, "v11.db");
    buildDb(v11, 11, { dropS1: true });
    const v11Res = restore(v11);
    assert.equal(v11Res.status, 0, v11Res.stderr);
    assert.match(v11Res.stdout, /schéma 11/);
    // Schéma 11 bez tabulky bezpečnostního zámku se odmítne.
    const v11Missing = join(dir, "v11-missing.db");
    buildDb(v11Missing, 11, { dropS1: true, dropTable: "ai_safety_cooldowns" });
    const missingRes = restore(v11Missing);
    assert.notEqual(missingRes.status, 0);
    assert.match(missingRes.stderr, /ai_safety_cooldowns/);
    // Stará záloha v0 jen s jádrem projde, ale ne tiše.
    const legacy = join(dir, "legacy.db");
    const db = new DatabaseSync(legacy);
    db.exec(`CREATE TABLE events (id INTEGER PRIMARY KEY, type TEXT,
               scenario_id TEXT, app_version TEXT, created_at TEXT);
             CREATE TABLE feedback (id INTEGER PRIMARY KEY, text TEXT,
               contact TEXT, publish_consent INTEGER, status TEXT,
               created_at TEXT);
             PRAGMA user_version = 0;`);
    db.close();
    const legacyRes = restore(legacy);
    assert.equal(legacyRes.status, 0, legacyRes.stderr);
    assert.match(legacyRes.stdout, /schéma 0/);
    // Záloha hlásící v5 bez tabulek verze 5 se odmítne.
    const fakeV5 = join(dir, "fake-v5.db");
    const db5 = new DatabaseSync(fakeV5);
    db5.exec(`CREATE TABLE events (id INTEGER PRIMARY KEY, type TEXT,
                scenario_id TEXT, app_version TEXT, created_at TEXT);
              CREATE TABLE feedback (id INTEGER PRIMARY KEY, text TEXT,
                contact TEXT, publish_consent INTEGER, status TEXT,
                created_at TEXT);
              PRAGMA user_version = 5;`);
    db5.close();
    assert.notEqual(restore(fakeV5).status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
