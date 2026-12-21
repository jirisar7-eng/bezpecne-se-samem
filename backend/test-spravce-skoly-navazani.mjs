/**
 * Regrese z retestu P1 (15. 12. 2026): správce školy
 * registrovaný až po schválení školní licence neměl navázanou
 * organizaci — členství vzniklo invited, user_id=NULL, bez
 * pozvánkového tokenu a po registraci a ověření stejného
 * e-mailu se nenavázalo; správu učitelů neviděl a pozvat
 * nemohl. Oprava: po ověření e-mailu účtu se členství správce
 * se stejným e-mailem naváže (jen ověřený e-mail, jen
 * organizace se schválenou žádostí na tentýž e-mail, audit,
 * bez enumerace). Tokenové pozvánky učitelů se automaticky
 * nenavazují nikdy.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { TERMS_VERSION, createEmailVerificationToken, createSession } from "./server/auth.mjs";

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-spravce-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-spravce-0123456789";
process.env.VOLUNTEER_IP_SECRET = "test-volunteer-ip-secret-spravce-0123456789";
process.env.VOLUNTEER_SERVICE_TOKEN = "test-volunteer-service-token-spravce-0123456789";
process.env.CONTROL_BASE_URL = "";

const { createApp } = await import("./server.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
const serviceToken = { "x-volunteer-service-token": "test-volunteer-service-token-spravce-0123456789" };
test.after(() => { server.close(); rmSync(tmp, { recursive: true, force: true }); });

async function req(path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers ?? {}) },
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const post = (path, body, headers) =>
  req(path, { method: "POST", headers, body: JSON.stringify(body) });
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
async function register(email, usageTypes = ["school"]) {
  const r = await post("/api/auth/register", {
    email, password: "heslo-uzivatel-123",
    termsAccepted: true, termsVersion: TERMS_VERSION,
    parentGuardianDeclaration: true, usageTypes,
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body;
}
async function verifyEmail(email) {
  const db = new DatabaseSync(dbPath);
  const userId = db.prepare("SELECT id FROM users WHERE email = ?").get(email).id;
  const token = createEmailVerificationToken(db, userId);
  db.close();
  const v = await post("/api/auth/verify-email", { token });
  assert.equal(v.status, 200, JSON.stringify(v.body));
  return v.body;
}
function sessionFor(email) {
  const db = new DatabaseSync(dbPath);
  const user = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  const token = createSession(db, user.id);
  db.close();
  return { authorization: `Bearer ${token}` };
}
async function login(email) {
  const r = await post("/api/auth/login", { email, password: "heslo-uzivatel-123" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return { authorization: `Bearer ${r.body.token}` };
}
/** Žádost z webu + ověření e-mailu žádosti + schválení (Control cesta). */
async function approvedWebLicense(email, organizationName) {
  const web = await post("/api/license-requests/web", {
    name: "Ředitel", email, organizationName,
    usageType: "school", privacyAccepted: true,
  });
  assert.equal(web.status, 201, JSON.stringify(web.body));
  // Ověřovací token chodí jen e-mailem; test hash v DB nahradí
  // hashem známého tokenu a ověří přes skutečný endpoint
  // (stejný postup jako u pozvánky učitele v jiných testech).
  const hash = createHash("sha256").update("test-license-verify-token").digest("hex");
  dbRun(
    "UPDATE license_requests SET verify_token_hash = ?, verify_token_expires_at = ? WHERE id = ?",
    hash, new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(), web.body.request.id,
  );
  const verified = await post("/api/license-requests/verify", { token: "test-license-verify-token" });
  assert.equal(verified.status, 200, JSON.stringify(verified.body));
  const decide = await post(
    `/api/admin/license-requests/${web.body.request.id}/decide`,
    { decision: "approved" }, serviceToken,
  );
  assert.equal(decide.status, 200, JSON.stringify(decide.body));
  assert.ok(decide.body.organizationId);
  return decide.body;
}

test("celý tok: žádost z webu → ověření → schválení → registrace správce → ověření e-mailu → správa a pozvání učitele", async () => {
  const email = "reditel@zs-navazani.cz";
  const { organizationId } = await approvedWebLicense(email, "ZŠ Navázání");
  // Účet správce při schválení neexistoval: členství čeká.
  const waiting = dbGet(
    "SELECT user_id AS userId, status, role, invite_token_hash AS tokenHash FROM organization_members WHERE organization_id = ?",
    organizationId,
  );
  assert.equal(waiting.status, "invited");
  assert.equal(waiting.role, "admin");
  assert.equal(waiting.userId, null);
  assert.equal(waiting.tokenHash, null);

  await register(email);
  // Před ověřením e-mailu účtu se nic nenaváže: správu
  // učitelů nevidí a pozvat nemůže (registraci mohl založit
  // někdo jiný než majitel schránky).
  const unverifiedAuth = sessionFor(email);
  const orgBefore = await req("/api/organization", { headers: unverifiedAuth });
  assert.equal(orgBefore.body.organization, null);
  const inviteBefore = await post("/api/organization/members",
    { email: "ucitel@zs-navazani.cz" }, unverifiedAuth);
  assert.equal(inviteBefore.status, 403);
  assert.equal(dbGet(
    "SELECT status FROM organization_members WHERE organization_id = ?", organizationId,
  ).status, "invited");

  await verifyEmail(email);
  const member = dbGet(
    "SELECT user_id AS userId, status, joined_at AS joinedAt FROM organization_members WHERE organization_id = ?",
    organizationId,
  );
  assert.equal(member.status, "active");
  assert.ok(member.userId);
  assert.ok(member.joinedAt);
  // Audit navázání existuje a nenese e-mail.
  const audit = dbGet(
    "SELECT actor, detail FROM admin_audit_log WHERE action = 'organization.admin_linked' AND target = ?",
    `organization:${organizationId}`,
  );
  assert.ok(audit, "audit organization.admin_linked");
  assert.ok(!String(audit.detail).includes(email));

  const auth = sessionFor(email);
  const org = await req("/api/organization", { headers: auth });
  assert.equal(org.body.organization.id, organizationId);
  assert.equal(org.body.organization.memberRole, "admin");
  const me = await req("/api/auth/me", { headers: auth });
  assert.ok(me.body.usageTypes.includes("school"));
  assert.equal(me.body.profileLimit, 30);

  // Správce může pozvat učitele a učitel pozvánku přijme.
  const invite = await post("/api/organization/members",
    { email: "ucitel@zs-navazani.cz" }, auth);
  assert.equal(invite.status, 201, JSON.stringify(invite.body));
  await register("ucitel@zs-navazani.cz", ["home"]);
  await verifyEmail("ucitel@zs-navazani.cz");
  // Pozvánka učitele s tokenem se ověřením e-mailu sama
  // nenaváže — přijetí je výslovný krok přes token.
  assert.equal(dbGet(
    "SELECT status FROM organization_members WHERE id = ?", invite.body.member.id,
  ).status, "invited");
  const inviteHash = createHash("sha256").update("test-teacher-invite-token").digest("hex");
  dbRun("UPDATE organization_members SET invite_token_hash = ? WHERE id = ?",
    inviteHash, invite.body.member.id);
  const teacherAuth = sessionFor("ucitel@zs-navazani.cz");
  const accept = await post("/api/organization/invites/accept",
    { token: "test-teacher-invite-token" }, teacherAuth);
  assert.equal(accept.status, 200, JSON.stringify(accept.body));
  assert.equal(accept.body.organization.id, organizationId);
  const orgAfter = await req("/api/organization", { headers: auth });
  assert.equal(orgAfter.body.members.filter((m) => m.status === "active").length, 2);
});

test("cizí ověřený e-mail ani organizace bez schválené žádosti se nenaváže", async () => {
  const email = "reditel@zs-cizi.cz";
  const { organizationId } = await approvedWebLicense(email, "ZŠ Cizí");
  await register("nekdo-jiny@zs-cizi.cz");
  await verifyEmail("nekdo-jiny@zs-cizi.cz");
  assert.equal(dbGet(
    "SELECT status, user_id AS userId FROM organization_members WHERE organization_id = ?",
    organizationId,
  ).status, "invited");

  // Organizace bez schválené žádosti na tentýž e-mail (seed):
  // ani ověřený účet se stejným e-mailem správu nedostane.
  const org = dbRun(
    "INSERT INTO organizations (name, usage_type) VALUES ('ZŠ Bez žádosti', 'school')",
  );
  const seededOrgId = Number(org.lastInsertRowid);
  dbRun(
    `INSERT INTO organization_members (organization_id, email, role, status)
     VALUES (?, 'spravce@bez-zadosti.cz', 'admin', 'invited')`,
    seededOrgId,
  );
  await register("spravce@bez-zadosti.cz");
  await verifyEmail("spravce@bez-zadosti.cz");
  const auth = sessionFor("spravce@bez-zadosti.cz");
  const orgRes = await req("/api/organization", { headers: auth });
  assert.equal(orgRes.body.organization, null);
  assert.equal(dbGet(
    "SELECT status FROM organization_members WHERE organization_id = ?", seededOrgId,
  ).status, "invited");
});

test("schválení při existujícím neověřeném účtu: členství čeká do ověření e-mailu", async () => {
  const email = "reditel@zs-neovereny.cz";
  await register(email, ["home"]);
  const { organizationId } = await approvedWebLicense(email, "ZŠ Neověřený");
  const waiting = dbGet(
    "SELECT status, user_id AS userId FROM organization_members WHERE organization_id = ?",
    organizationId,
  );
  assert.equal(waiting.status, "invited");
  assert.ok(waiting.userId);
  const usageBefore = JSON.parse(
    dbGet("SELECT usage_types AS u FROM users WHERE email = ?", email).u ?? "[]",
  );
  assert.ok(!usageBefore.includes("school"), "limit 30 před ověřením neplatí");
  await verifyEmail(email);
  assert.equal(dbGet(
    "SELECT status FROM organization_members WHERE organization_id = ?", organizationId,
  ).status, "active");
  const auth = sessionFor(email);
  const org = await req("/api/organization", { headers: auth });
  assert.equal(org.body.organization.memberRole, "admin");
});

test("správce zaseknutý před opravou se naváže při přihlášení ověřeného účtu", async () => {
  const email = "reditel@zs-zaseknuty.cz";
  await register(email);
  await verifyEmail(email);
  // Stav jako po schválení před opravou (seed): schválená
  // žádost + organizace + čekající členství správce.
  const org = dbRun(
    "INSERT INTO organizations (name, usage_type) VALUES ('ZŠ Zaseknutá', 'school')",
  );
  const organizationId = Number(org.lastInsertRowid);
  dbRun(
    `INSERT INTO license_requests
       (contact_email, organization_name, usage_type, status, email_verified_at, decided_at, organization_id)
     VALUES (?, 'ZŠ Zaseknutá', 'school', 'approved', datetime('now'), datetime('now'), ?)`,
    email, organizationId,
  );
  dbRun(
    `INSERT INTO organization_members (organization_id, email, role, status)
     VALUES (?, ?, 'admin', 'invited')`,
    organizationId, email,
  );
  const auth = await login(email);
  const orgRes = await req("/api/organization", { headers: auth });
  assert.equal(orgRes.body.organization.id, organizationId);
  assert.equal(orgRes.body.organization.memberRole, "admin");
  // Idempotentní: další přihlášení nic nemění ani neaudituje znovu.
  await login(email);
  assert.equal(dbGet(
    "SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'organization.admin_linked' AND target = ?",
    `organization:${organizationId}`,
  ).n, 1);
});
