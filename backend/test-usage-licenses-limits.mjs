/**
 * Způsob užívání, licence a limity profilů (Jiří 14. 12. 2026
 * 21:21–21:25): při registraci doma/škola/kroužek/organizace/
 * jiné (víc voleb), domácí licence okamžitě (5 profilů zdarma),
 * škola/kroužek/organizace až po schválení (škola 30 = celá
 * třída), žádost z webu i aplikace, navýšení limitu zdarma přes
 * ticket, grandfathering existujících účtů, anonymní souhrny
 * s prahem k=5, GDPR export/mazání.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { TERMS_VERSION, createSession, hashPassword } from "./server/auth.mjs";
import { setConsent } from "./server/sync.mjs";

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-usage-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-usage";
process.env.VOLUNTEER_IP_SECRET = "test-volunteer-ip-secret-usage";
process.env.VOLUNTEER_SERVICE_TOKEN = "test-volunteer-service-token-usage-0123456789";
process.env.CONTROL_BASE_URL = "";

const { createApp, SCHEMA_VERSION } = await import("./server.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
const serviceToken = { "x-volunteer-service-token": "test-volunteer-service-token-usage-0123456789" };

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
async function registerApi(email, usageTypes) {
  const r = await req("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email, password: "heslo-uzivatel-123",
      termsAccepted: true, termsVersion: TERMS_VERSION,
      parentGuardianDeclaration: true, usageTypes,
    }),
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  dbRun("UPDATE users SET email_verified_at = datetime('now') WHERE email = ?", email);
  return r.body;
}
function sessionFor(email) {
  const db = new DatabaseSync(dbPath);
  const user = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  const token = createSession(db, user.id);
  db.close();
  return { authorization: `Bearer ${token}`, userId: user.id };
}
const profileRecords = (n) => ({
  records: Array.from({ length: n }, (_, i) => ({
    id: `SYN-SAM-PROFILE-00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    name: `Dítě ${i + 1}`,
  })),
});

test("schéma 13; registrace doma = okamžitá licence, limit 5", async () => {
  assert.equal(SCHEMA_VERSION, 17); // šablony odpovědí podpory (ticket_reply_templates)
  const body = await registerApi("doma@example.cz", ["home"]);
  assert.deepEqual(body.usageTypes, ["home"]);
  assert.deepEqual(body.pendingLicenseTypes, []);
  const auth = sessionFor("doma@example.cz");
  const me = await req("/api/auth/me", { headers: auth });
  assert.deepEqual(me.body.usageTypes, ["home"]);
  assert.equal(me.body.profileLimit, 5);
  assert.equal(me.body.profileLimits.school, 30);
});

test("škola při registraci = žádost, do schválení limit 5, po schválení 30 + licence", async () => {
  const body = await registerApi("ucitel@example.cz", ["home", "school"]);
  assert.deepEqual(body.usageTypes, ["home"]);
  assert.deepEqual(body.pendingLicenseTypes, ["school"]);
  const auth = sessionFor("ucitel@example.cz");
  let me = await req("/api/auth/me", { headers: auth });
  assert.equal(me.body.profileLimit, 5);
  const mine = await req("/api/license-requests", { headers: auth });
  assert.equal(mine.body.requests[0].status, "pending");
  assert.equal(mine.body.requests[0].usageType, "school");

  const list = await req("/api/admin/license-requests", { headers: serviceToken });
  assert.equal(list.status, 200);
  const request = list.body.requests.find((r) => r.contactEmail === "ucitel@example.cz");
  assert.ok(request);
  const decide = await req(`/api/admin/license-requests/${request.id}/decide`, {
    method: "POST", headers: serviceToken,
    body: JSON.stringify({ decision: "approved" }),
  });
  assert.equal(decide.status, 200, JSON.stringify(decide.body));
  assert.ok(decide.body.licenseId);
  me = await req("/api/auth/me", { headers: auth });
  assert.deepEqual(me.body.usageTypes, ["home", "school"]);
  assert.equal(me.body.profileLimit, 30);
  const license = dbGet("SELECT usage_types AS u, edition, kind FROM licenses WHERE license_id = ?", decide.body.licenseId);
  assert.deepEqual(JSON.parse(license.u), ["school"]);
  assert.equal(license.edition, "GRANTED_PARTNER");
  assert.equal(license.kind, "school");
});

test("žádost z webu bez účtu; po registraci stejného e-mailu se schválená použije", async () => {
  const web = await req("/api/license-requests/web", {
    method: "POST",
    body: JSON.stringify({
      name: "Vedoucí", email: "krouzek@example.cz",
      organizationName: "Kroužek Malých záchranářů", usageType: "club",
      privacyAccepted: true,
    }),
  });
  assert.equal(web.status, 201, JSON.stringify(web.body));
  const dup = await req("/api/license-requests/web", {
    method: "POST",
    body: JSON.stringify({
      email: "krouzek@example.cz", organizationName: "Kroužek",
      usageType: "club", privacyAccepted: true,
    }),
  });
  assert.equal(dup.status, 409);
  // Bez ověření e-mailu schválit nejde.
  const list = await req("/api/admin/license-requests", { headers: serviceToken });
  const request = list.body.requests.find((r) => r.contactEmail === "krouzek@example.cz");
  assert.equal(request.emailDomain, "example.cz");
  assert.equal(request.emailVerifiedAt, null);
  const blocked = await req(`/api/admin/license-requests/${request.id}/decide`, {
    method: "POST", headers: serviceToken,
    body: JSON.stringify({ decision: "approved" }),
  });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.code, "email_not_verified");
  dbRun("UPDATE license_requests SET email_verified_at = datetime('now') WHERE id = ?", request.id);
  const decide = await req(`/api/admin/license-requests/${request.id}/decide`, {
    method: "POST", headers: serviceToken,
    body: JSON.stringify({ decision: "approved" }),
  });
  assert.equal(decide.status, 200);
  await registerApi("krouzek@example.cz", ["home"]);
  // QA FAIL 2: schválená webová licence platí až po ověření
  // e-mailu účtu (registerApi ověřuje jen v DB, proto token).
  const { createEmailVerificationToken } = await import("./server/auth.mjs");
  const vdb = new DatabaseSync(dbPath);
  const vuid = vdb.prepare("SELECT id FROM users WHERE email = 'krouzek@example.cz'").get().id;
  vdb.prepare("UPDATE users SET email_verified_at = NULL WHERE id = ?").run(vuid);
  const vtoken = createEmailVerificationToken(vdb, vuid);
  vdb.close();
  const verified = await req("/api/auth/verify-email", { method: "POST", body: JSON.stringify({ token: vtoken }) });
  assert.equal(verified.status, 200, JSON.stringify(verified.body));
  const auth = sessionFor("krouzek@example.cz");
  const me = await req("/api/auth/me", { headers: auth });
  assert.deepEqual(me.body.usageTypes, ["home", "club"]);
  assert.equal(me.body.profileLimit, 30);
});

test("zamítnutí s důvodem; dobrovolník přes Control identity neschvaluje", async () => {
  const web = await req("/api/license-requests/web", {
    method: "POST",
    body: JSON.stringify({
      email: "org@example.cz", organizationName: "Neznámá organizace",
      usageType: "organization", privacyAccepted: true,
    }),
  });
  assert.equal(web.status, 201);
  const asVolunteer = await req(`/api/admin/license-requests/${web.body.request.id}/decide`, {
    method: "POST",
    headers: { ...serviceToken, "x-volunteer-user-id": "1" },
    body: JSON.stringify({ decision: "approved" }),
  });
  assert.ok([401, 403].includes(asVolunteer.status));
  const noReason = await req(`/api/admin/license-requests/${web.body.request.id}/decide`, {
    method: "POST", headers: serviceToken,
    body: JSON.stringify({ decision: "rejected" }),
  });
  assert.equal(noReason.status, 400);
  const decide = await req(`/api/admin/license-requests/${web.body.request.id}/decide`, {
    method: "POST", headers: serviceToken,
    body: JSON.stringify({ decision: "rejected", reason: "Organizaci se nepodařilo ověřit." }),
  });
  assert.equal(decide.status, 200);
});

test("limit v synchronizaci: 6. profil doma odmítnut, žádost o navýšení zdarma", async () => {
  const auth = sessionFor("doma@example.cz");
  { const db = new DatabaseSync(dbPath); setConsent(db, auth.userId, "sync_storage", true); db.close(); }
  const put = (n, baseVersion) => req("/api/sync/profiles", {
    method: "PUT", headers: auth,
    body: JSON.stringify({ payload: profileRecords(n), baseVersion, deviceId: "SYN-SAM-DEVICE-00000000-0000-4000-8000-000000000001" }),
  });
  const ok5 = await put(5, 0);
  assert.equal(ok5.status, 200, JSON.stringify(ok5.body));
  const over = await put(6, 1);
  assert.equal(over.status, 403);
  assert.equal(over.body.code, "profile_limit_exceeded");
  assert.equal(over.body.profileLimit, 5);

  const request = await req("/api/profile-limit-requests", {
    method: "POST", headers: auth,
    body: JSON.stringify({ requestedCount: 8, reason: "Máme doma šest dětí a dvě v pěstounské péči." }),
  });
  assert.equal(request.status, 201, JSON.stringify(request.body));
  assert.ok(request.body.request.ticketId);
  const list = await req("/api/admin/profile-limit-requests", { headers: serviceToken });
  const row = list.body.requests.find((r) => r.email === "doma@example.cz");
  assert.ok(row);
  const decide = await req(`/api/admin/profile-limit-requests/${row.id}/decide`, {
    method: "POST", headers: serviceToken,
    body: JSON.stringify({ decision: "approved" }),
  });
  assert.equal(decide.status, 200);
  assert.equal(decide.body.profileLimit, 8);
  const ok6 = await put(6, 1);
  assert.equal(ok6.status, 200, JSON.stringify(ok6.body));
});

test("grandfathering: existující účet bez typu se nezablokuje", async () => {
  const db = new DatabaseSync(dbPath);
  const info = db.prepare(
    `INSERT INTO users (email, password_hash, email_verified_at, terms_accepted_at, terms_version)
     VALUES (?, ?, datetime('now'), datetime('now'), ?)`,
  ).run("stary@example.cz", hashPassword("heslo-stary-123"), TERMS_VERSION);
  const userId = Number(info.lastInsertRowid);
  setConsent(db, userId, "sync_storage", true);
  const token = createSession(db, userId);
  db.close();
  const auth = { authorization: `Bearer ${token}` };
  const put = await req("/api/sync/profiles", {
    method: "PUT", headers: auth,
    body: JSON.stringify({ payload: profileRecords(9), baseVersion: 0, deviceId: "SYN-SAM-DEVICE-00000000-0000-4000-8000-000000000002" }),
  });
  assert.equal(put.status, 200, JSON.stringify(put.body));
  const me = await req("/api/auth/me", { headers: auth });
  assert.equal(me.body.usageTypes, null);
  assert.equal(me.body.profileLimit, 9);
});

test("změna typu v nastavení; anonymní souhrny s prahem k=5; GDPR export", async () => {
  const auth = sessionFor("doma@example.cz");
  const change = await req("/api/auth/usage-types", {
    method: "POST", headers: auth,
    body: JSON.stringify({ usageTypes: ["home", "other"] }),
  });
  assert.equal(change.status, 200);
  assert.deepEqual(change.body.usageTypes, ["home", "other"]);
  const bad = await req("/api/auth/usage-types", {
    method: "POST", headers: auth,
    body: JSON.stringify({ usageTypes: ["vesmir"] }),
  });
  assert.equal(bad.status, 400);

  const list = await req("/api/admin/license-requests", { headers: serviceToken });
  const summary = list.body.usageSummary;
  // Malé počty se potlačí, žádná identifikace v souhrnu.
  assert.equal(summary.byUsageType.school.suppressed, true);
  assert.equal(summary.byUsageType.school.count, null);

  const exp = await req("/api/account/export", {
    method: "POST", headers: auth,
    body: JSON.stringify({ password: "heslo-uzivatel-123" }),
  });
  assert.equal(exp.status, 200, JSON.stringify(exp.body).slice(0, 200));
  assert.deepEqual(exp.body.usageTypes, ["home", "other"]);
  assert.equal(exp.body.profileLimitRequests.length, 1);
});

test("škola: více učitelů, pozvánka i na osobní e-mail, AI pravidla školy", async () => {
  const admin = sessionFor("ucitel@example.cz");
  const orgRes = await req("/api/organization", { headers: admin });
  assert.equal(orgRes.body.organization.usageType, "school");
  assert.equal(orgRes.body.organization.maxTeachers, 10);
  assert.equal(orgRes.body.organization.profilesPerTeacher, 30);
  assert.equal(orgRes.body.organization.totalProfileLimit, 300);
  assert.equal(orgRes.body.organization.memberRole, "admin");

  await registerApi("ucitelka.osobni@gmail.com", ["home"]);
  const invite = await req("/api/organization/members", {
    method: "POST", headers: admin,
    body: JSON.stringify({ email: "ucitelka.osobni@gmail.com" }),
  });
  assert.equal(invite.status, 201, JSON.stringify(invite.body));
  assert.equal(invite.body.member.emailType, "personal");
  // Token pozvánky test získá z DB hashe? Ne — simuluje kliknutí
  // přes známý postup: hash v DB nahradíme hashem testovacího tokenu.
  const { createHash } = await import("node:crypto");
  const hash = createHash("sha256").update("test-invite-token").digest("hex");
  dbRun("UPDATE organization_members SET invite_token_hash = ?, invite_token_expires_at = ? WHERE id = ?", hash, new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString(), invite.body.member.id);
  const teacher = sessionFor("ucitelka.osobni@gmail.com");
  const accept = await req("/api/organization/invites/accept", {
    method: "POST", headers: teacher,
    body: JSON.stringify({ token: "test-invite-token" }),
  });
  assert.equal(accept.status, 200, JSON.stringify(accept.body));
  assert.equal(accept.body.organization.name, "(uvedete v nastavení účtu)");
  const me = await req("/api/auth/me", { headers: teacher });
  assert.ok(me.body.usageTypes.includes("school"));
  assert.equal(me.body.profileLimit, 30);
  assert.equal(me.body.organization.emailType, "personal");

  // Škola vypne AI pro třídu: přímé API odmítne.
  const aiOff = await req("/api/organization/ai-settings", {
    method: "POST", headers: admin,
    body: JSON.stringify({ aiEnabled: false, aiSupervisionRequired: true }),
  });
  assert.equal(aiOff.status, 200);
  assert.equal(aiOff.body.organization.aiEnabled, false);
  const chat = await req("/api/ai/chat", {
    method: "POST", headers: teacher,
    body: JSON.stringify({ personaId: "sam", line: "112", language: "cs" }),
  });
  assert.ok([403].includes(chat.status));

  // Odebrání učitele: přístup ke školní licenci zaniká, data se nemažou.
  const remove = await req(`/api/organization/members/${invite.body.member.id}/remove`, {
    method: "POST", headers: admin, body: JSON.stringify({}),
  });
  assert.equal(remove.status, 200);
  assert.equal(remove.body.dataTransferState, "kept_with_teacher");
  const meAfter = await req("/api/auth/me", { headers: teacher });
  assert.equal(meAfter.body.organization, null);
  assert.ok(!meAfter.body.usageTypes.includes("school"));
  assert.equal(meAfter.body.profileLimit, 5);
});

test("osobní e-mail školy = ruční posouzení před schválením", async () => {
  const web = await req("/api/license-requests/web", {
    method: "POST",
    body: JSON.stringify({
      email: "reditel.osobni@seznam.cz", organizationName: "ZŠ Příklad",
      usageType: "school", privacyAccepted: true,
    }),
  });
  assert.equal(web.status, 201);
  dbRun("UPDATE license_requests SET email_verified_at = datetime('now') WHERE id = ?", web.body.request.id);
  const blocked = await req(`/api/admin/license-requests/${web.body.request.id}/decide`, {
    method: "POST", headers: serviceToken,
    body: JSON.stringify({ decision: "approved" }),
  });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.code, "personal_email_review");
  const ok = await req(`/api/admin/license-requests/${web.body.request.id}/decide`, {
    method: "POST", headers: serviceToken,
    body: JSON.stringify({ decision: "approved", confirmPersonalEmail: true, maxTeachers: 10, profilesPerTeacher: 30 }),
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.ok(ok.body.organizationId);
});

test("P1-5: expirace a rotace tokenů licence (7 dní) a pozvánky učitele (14 dní)", async () => {
  const { createHash } = await import("node:crypto");
  const hashOf = (t) => createHash("sha256").update(t).digest("hex");
  const future = (days) => new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();
  const past = () => new Date(Date.now() - 3600 * 1000).toISOString();

  // Žádost o licenci z webu: token má expiraci ~7 dní.
  const web = await req("/api/license-requests/web", {
    method: "POST",
    body: JSON.stringify({
      email: "reditel@zs-priklad.cz", organizationName: "ZŠ Příklad",
      usageType: "school", privacyAccepted: true,
    }),
  });
  assert.equal(web.status, 201, JSON.stringify(web.body));
  const reqId = web.body.request.id;
  const row0 = dbGet("SELECT verify_token_hash AS h, verify_token_expires_at AS exp FROM license_requests WHERE id = ?", reqId);
  assert.ok(row0.h && row0.exp, "token i expirace jsou uložené");
  const daysLeft = (Date.parse(row0.exp) - Date.now()) / (24 * 3600 * 1000);
  assert.ok(daysLeft > 6.9 && daysLeft <= 7, `expirace licence ~7 dní (${daysLeft})`);

  // Expirovaný token neplatí; token bez času (před P1-5) taky ne.
  dbRun("UPDATE license_requests SET verify_token_hash = ?, verify_token_expires_at = ? WHERE id = ?",
    hashOf("stary-token"), past(), reqId);
  const expired = await req("/api/license-requests/verify", {
    method: "POST", body: JSON.stringify({ token: "stary-token" }),
  });
  assert.equal(expired.status, 400);
  assert.equal(expired.body.code, "token_expired");
  dbRun("UPDATE license_requests SET verify_token_expires_at = NULL WHERE id = ?", reqId);
  const noTime = await req("/api/license-requests/verify", {
    method: "POST", body: JSON.stringify({ token: "stary-token" }),
  });
  assert.equal(noTime.status, 400);
  assert.equal(noTime.body.code, "token_expired");

  // P2-08: bez SMTP se e-mail neodešle, token proto NEROTUJE
  // a starý odkaz zůstává (tady expirovaný) v platnosti.
  const resend = await req("/api/license-requests/resend-verification", {
    method: "POST",
    body: JSON.stringify({ email: "reditel@zs-priklad.cz", usageType: "school" }),
  });
  assert.equal(resend.status, 200);
  const row1 = dbGet("SELECT verify_token_hash AS h, verify_token_expires_at AS exp FROM license_requests WHERE id = ?", reqId);
  assert.equal(row1.h, hashOf("stary-token"), "token bez odeslání nerotuje");
  assert.equal(row1.exp, null);
  const oldAfter = await req("/api/license-requests/verify", {
    method: "POST", body: JSON.stringify({ token: "stary-token" }),
  });
  assert.equal(oldAfter.status, 400);
  // Generická odpověď i pro neexistující e-mail (bez enumerace).
  const generic = await req("/api/license-requests/resend-verification", {
    method: "POST", body: JSON.stringify({ email: "nikdo@nikde.cz", usageType: "school" }),
  });
  assert.equal(generic.status, 200);
  assert.equal(generic.body.message, resend.body.message);

  // Platný token ověření projde a token se spotřebuje.
  dbRun("UPDATE license_requests SET verify_token_hash = ?, verify_token_expires_at = ? WHERE id = ?",
    hashOf("novy-token"), future(7), reqId);
  const ok = await req("/api/license-requests/verify", {
    method: "POST", body: JSON.stringify({ token: "novy-token" }),
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const row2 = dbGet("SELECT email_verified_at AS v, verify_token_hash AS h FROM license_requests WHERE id = ?", reqId);
  assert.ok(row2.v && row2.h === null);

  // Pozvánka učitele: expirace ~14 dní, expirovaná neplatí, resend rotuje.
  const admin = sessionFor("ucitel@example.cz");
  await registerApi("ucitel2@zs-priklad.cz", ["home"]);
  const invite = await req("/api/organization/members", {
    method: "POST", headers: admin,
    body: JSON.stringify({ email: "ucitel2@zs-priklad.cz" }),
  });
  assert.equal(invite.status, 201, JSON.stringify(invite.body));
  const memberId = invite.body.member.id;
  const m0 = dbGet("SELECT invite_token_expires_at AS exp FROM organization_members WHERE id = ?", memberId);
  const inviteDays = (Date.parse(m0.exp) - Date.now()) / (24 * 3600 * 1000);
  assert.ok(inviteDays > 13.9 && inviteDays <= 14, `expirace pozvánky ~14 dní (${inviteDays})`);
  dbRun("UPDATE organization_members SET invite_token_hash = ?, invite_token_expires_at = ? WHERE id = ?",
    hashOf("stara-pozvanka"), past(), memberId);
  const teacher2 = sessionFor("ucitel2@zs-priklad.cz");
  const expiredInvite = await req("/api/organization/invites/accept", {
    method: "POST", headers: teacher2, body: JSON.stringify({ token: "stara-pozvanka" }),
  });
  assert.equal(expiredInvite.status, 400);
  assert.equal(expiredInvite.body.code, "invite_expired");
  // Token bez času expirace = expirovaný.
  dbRun("UPDATE organization_members SET invite_token_expires_at = NULL WHERE id = ?", memberId);
  const noTimeInvite = await req("/api/organization/invites/accept", {
    method: "POST", headers: teacher2, body: JSON.stringify({ token: "stara-pozvanka" }),
  });
  assert.equal(noTimeInvite.body.code, "invite_expired");
  // Znovuodeslání jen správce školy; bez SMTP P2-08 nerotuje.
  const forbidden = await req(`/api/organization/members/${memberId}/resend-invite`, {
    method: "POST", headers: teacher2, body: JSON.stringify({}),
  });
  assert.equal(forbidden.status, 403);
  const resendInvite = await req(`/api/organization/members/${memberId}/resend-invite`, {
    method: "POST", headers: admin, body: JSON.stringify({}),
  });
  // P2-08: bez SMTP odeslání selže, odpověď to přizná a token nerotuje.
  assert.equal(resendInvite.status, 502, JSON.stringify(resendInvite.body));
  assert.equal(resendInvite.body.code, "email_send_failed");
  const m1 = dbGet("SELECT invite_token_hash AS h, invite_token_expires_at AS exp FROM organization_members WHERE id = ?", memberId);
  assert.equal(m1.h, hashOf("stara-pozvanka"), "pozvánkový token bez odeslání nerotuje");
  assert.equal(m1.exp, null);
  const oldInvite = await req("/api/organization/invites/accept", {
    method: "POST", headers: teacher2, body: JSON.stringify({ token: "stara-pozvanka" }),
  });
  assert.equal(oldInvite.status, 400);
  // Platná pozvánka přijetí projde.
  dbRun("UPDATE organization_members SET invite_token_hash = ?, invite_token_expires_at = ? WHERE id = ?",
    hashOf("nova-pozvanka"), future(14), memberId);
  const accept = await req("/api/organization/invites/accept", {
    method: "POST", headers: teacher2, body: JSON.stringify({ token: "nova-pozvanka" }),
  });
  assert.equal(accept.status, 200, JSON.stringify(accept.body));
});

test("P1-3: převod profilů jen se souhlasem učitele, právním základem a zapnutou bránou", async () => {
  const { createHash } = await import("node:crypto");
  const hashOf = (t) => createHash("sha256").update(t).digest("hex");
  const admin = sessionFor("ucitel@example.cz");
  const orgRes = await req("/api/organization", { headers: admin });
  const organizationId = orgRes.body.organization.id;
  assert.equal(orgRes.body.profileTransferEnabled, false, "brána výchozí vypnutá");
  const profileId = (n) =>
    `SYN-SAM-PROFILE-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const profile = (n, name) => ({
    id: profileId(n), name, age: 8, avatar: "sam",
    street: "Školní", houseNumber: "1", city: "Příkladov",
    healthNotes: "poznámka", closeContact: "kontakt",
    theme: {}, updatedAt: "2026-12-14T00:00:00.000Z",
  });
  async function addTeacher(email, profiles) {
    await registerApi(email, ["home"]);
    const invite = await req("/api/organization/members", {
      method: "POST", headers: admin, body: JSON.stringify({ email }),
    });
    assert.equal(invite.status, 201, JSON.stringify(invite.body));
    const memberId = invite.body.member.id;
    dbRun(
      "UPDATE organization_members SET invite_token_hash = ?, invite_token_expires_at = ? WHERE id = ?",
      hashOf(`invite-${email}`),
      new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString(),
      memberId,
    );
    const teacher = sessionFor(email);
    const accept = await req("/api/organization/invites/accept", {
      method: "POST", headers: teacher,
      body: JSON.stringify({ token: `invite-${email}` }),
    });
    assert.equal(accept.status, 200, JSON.stringify(accept.body));
    const db = new DatabaseSync(dbPath);
    setConsent(db, teacher.userId, "sync_storage", true);
    db.close();
    const put = await req("/api/sync/profiles", {
      method: "PUT", headers: teacher,
      body: JSON.stringify({
        payload: { records: profiles }, baseVersion: 0,
        deviceId: "SYN-SAM-DEVICE-00000000-0000-4000-8000-0000000000aa",
      }),
    });
    assert.equal(put.status, 200, JSON.stringify(put.body));
    return { teacher, memberId };
  }
  const consent = (teacher, profileIds, extra = {}) => req(
    "/api/organization/profile-transfer-consent",
    {
      method: "POST", headers: teacher,
      body: JSON.stringify({
        organizationId, profileIds, deleteFromTeacher: true,
        consentVersion: "prevod-profilu-2026-12-14", ...extra,
      }),
    },
  );
  const removeWithTransfer = (memberId, extra = {}) => req(
    `/api/organization/members/${memberId}/remove`,
    { method: "POST", headers: admin, body: JSON.stringify({ transfer: true, ...extra }) },
  );
  const legalBasis = { type: "parental_consent", reference: "souhlasy-rodicu-2026-12" };
  const profilesDoc = (userId) => {
    const row = dbGet(
      "SELECT payload FROM sync_documents WHERE user_id = ? AND doc_key = 'profiles'", userId);
    return row ? JSON.parse(row.payload) : null;
  };

  // Správce má jeden vlastní profil.
  {
    const db = new DatabaseSync(dbPath);
    setConsent(db, admin.userId, "sync_storage", true);
    db.close();
    const put = await req("/api/sync/profiles", {
      method: "PUT", headers: admin,
      body: JSON.stringify({
        payload: { records: [profile(900, "Vlastní")] }, baseVersion: 0,
        deviceId: "SYN-SAM-DEVICE-00000000-0000-4000-8000-0000000000ab",
      }),
    });
    assert.equal(put.status, 200, JSON.stringify(put.body));
  }

  const a = await addTeacher("ucitel-a@zs-priklad.cz", [
    profile(1, "Dítě A1"), profile(2, "Dítě A2"), profile(3, "Nevybrané"),
  ]);
  // 1) Brána vypnutá: transfer odmítnut, učitel zůstává, nic se nezkopíruje.
  delete process.env.ORG_PROFILE_TRANSFER_ENABLED;
  const disabled = await removeWithTransfer(a.memberId, { legalBasis });
  assert.equal(disabled.status, 403);
  assert.equal(disabled.body.code, "transfer_disabled");
  assert.equal(dbGet("SELECT status FROM organization_members WHERE id = ?", a.memberId).status, "active");
  assert.equal(profilesDoc(admin.userId).records.length, 1);

  process.env.ORG_PROFILE_TRANSFER_ENABLED = "1";
  try {
    // 2) Bez souhlasu učitele převod neproběhne.
    const noConsent = await removeWithTransfer(a.memberId, { legalBasis });
    assert.equal(noConsent.status, 403);
    assert.equal(noConsent.body.code, "transfer_consent_required");
    assert.equal(profilesDoc(admin.userId).records.length, 1);

    // Souhlas bez odstranění z účtu učitele / na nesynchronizovaný profil nejde.
    const noDelete = await consent(a.teacher, [profileId(1)], { deleteFromTeacher: false });
    assert.equal(noDelete.status, 400);
    assert.equal(noDelete.body.code, "transfer_delete_required");
    const notSynced = await consent(a.teacher, [profileId(777)]);
    assert.equal(notSynced.status, 400);
    assert.equal(notSynced.body.code, "profile_not_synced");

    const granted = await consent(a.teacher, [profileId(1), profileId(2)]);
    assert.equal(granted.status, 201, JSON.stringify(granted.body));
    assert.equal(granted.body.consent.includeCrisisCard, false);

    // 3) Bez doloženého právního základu převod neproběhne.
    const noLegal = await removeWithTransfer(a.memberId);
    assert.equal(noLegal.status, 400);
    assert.equal(noLegal.body.code, "transfer_legal_basis_required");
    assert.equal(dbGet("SELECT status FROM organization_members WHERE id = ?", a.memberId).status, "active");

    // 4) Se souhlasem i základem: minimalizace, tombstony, audit, spotřeba souhlasu.
    const transferred = await removeWithTransfer(a.memberId, { legalBasis });
    assert.equal(transferred.status, 200, JSON.stringify(transferred.body));
    assert.equal(transferred.body.dataTransferState, "transferred_to_admin");
    assert.equal(transferred.body.transferredCount, 2);
    assert.equal(transferred.body.skippedCount, 0);
    const adminRecords = profilesDoc(admin.userId).records;
    assert.equal(adminRecords.length, 3);
    const moved = adminRecords.find((r) => r.id === profileId(1));
    assert.equal(moved.name, "Dítě A1");
    assert.equal(moved.street, undefined, "adresa se bez souhlasu s krizovou kartou nepřenáší");
    assert.equal(moved.healthNotes, undefined);
    assert.equal(moved.closeContact, undefined);
    const teacherRecords = profilesDoc(a.teacher.userId).records;
    assert.ok(teacherRecords.find((r) => r.id === profileId(1)).deletedAt, "tombstone u učitele");
    assert.ok(!teacherRecords.find((r) => r.id === profileId(3)).deletedAt, "nevybraný profil zůstává");
    assert.equal(dbGet("SELECT status FROM organization_members WHERE id = ?", a.memberId).status, "removed");
    const consentRow = dbGet(
      "SELECT status, legal_basis_type AS t, legal_basis_reference AS ref, transferred_count AS n FROM org_profile_transfer_consents WHERE id = ?",
      granted.body.consent.id);
    assert.deepEqual([consentRow.status, consentRow.t, consentRow.ref, consentRow.n],
      ["consumed", "parental_consent", "souhlasy-rodicu-2026-12", 2]);
    assert.ok(dbGet(
      "SELECT id FROM admin_audit_log WHERE action = 'organization.profile_transfer'"));

    // Odebraní členové nejsou vidět učiteli, správci ano.
    const b = await addTeacher("ucitel-b@zs-priklad.cz",
      Array.from({ length: 28 }, (_, i) => profile(100 + i, `Dítě B${i}`)));
    const orgAsTeacher = await req("/api/organization", { headers: b.teacher });
    assert.ok(!orgAsTeacher.body.members.some((m) => m.email === "ucitel-a@zs-priklad.cz"));
    const orgAsAdmin = await req("/api/organization", { headers: admin });
    assert.ok(orgAsAdmin.body.members.some((m) => m.email === "ucitel-a@zs-priklad.cz" && m.status === "removed"));
    assert.equal(orgAsAdmin.body.profileTransferEnabled, true);

    // 5) Překročení limitu správce: odmítnutí jako celek, bez částečného zápisu.
    const bConsent = await consent(b.teacher,
      Array.from({ length: 28 }, (_, i) => profileId(100 + i)));
    assert.equal(bConsent.status, 201, JSON.stringify(bConsent.body));
    const overLimit = await removeWithTransfer(b.memberId, { legalBasis });
    assert.equal(overLimit.status, 403);
    assert.equal(overLimit.body.code, "profile_limit_exceeded");
    assert.equal(dbGet("SELECT status FROM organization_members WHERE id = ?", b.memberId).status, "active");
    assert.equal(dbGet("SELECT status FROM org_profile_transfer_consents WHERE id = ?", bConsent.body.consent.id).status, "active");
    assert.equal(profilesDoc(admin.userId).records.length, 3);

    // 6) Neplatný payload učitele: 422, nic se nezmění.
    const c = await addTeacher("ucitel-c@zs-priklad.cz", [profile(200, "Dítě C")]);
    const cConsent = await consent(c.teacher, [profileId(200)]);
    assert.equal(cConsent.status, 201);
    dbRun(
      "UPDATE sync_documents SET payload = ? WHERE user_id = ? AND doc_key = 'profiles'",
      JSON.stringify({ records: [{ id: "neplatne-id", name: "X" }] }), c.teacher.userId);
    const invalid = await removeWithTransfer(c.memberId, { legalBasis });
    assert.equal(invalid.status, 422);
    assert.equal(invalid.body.code, "transfer_invalid_payload");
    assert.equal(dbGet("SELECT status FROM organization_members WHERE id = ?", c.memberId).status, "active");
    assert.equal(profilesDoc(admin.userId).records.length, 3);
    // Odebrání bez převodu dál funguje.
    const removePlain = await req(`/api/organization/members/${c.memberId}/remove`, {
      method: "POST", headers: admin, body: JSON.stringify({}),
    });
    assert.equal(removePlain.status, 200);
    assert.equal(removePlain.body.dataTransferState, "kept_with_teacher");

    // 7) Odvolaný souhlas převod nepovolí.
    const d = await addTeacher("ucitel-d@zs-priklad.cz", [profile(300, "Dítě D")]);
    const dConsent = await consent(d.teacher, [profileId(300)]);
    assert.equal(dConsent.status, 201);
    const revoke = await req(
      `/api/organization/profile-transfer-consent/${dConsent.body.consent.id}/revoke`,
      { method: "POST", headers: d.teacher, body: JSON.stringify({}) });
    assert.equal(revoke.status, 200);
    const revoked = await removeWithTransfer(d.memberId, { legalBasis });
    assert.equal(revoked.status, 403);
    assert.equal(revoked.body.code, "transfer_consent_required");

    // 8) Krizová karta jen s výslovným souhlasem.
    const e = await addTeacher("ucitel-e@zs-priklad.cz", [profile(400, "Dítě E")]);
    const eConsent = await consent(e.teacher, [profileId(400)], { includeCrisisCard: true });
    assert.equal(eConsent.status, 201);
    const eTransfer = await removeWithTransfer(e.memberId, {
      legalBasis: { type: "school_legal_obligation", reference: "smernice-skoly-1" },
    });
    assert.equal(eTransfer.status, 200, JSON.stringify(eTransfer.body));
    const movedE = profilesDoc(admin.userId).records.find((r) => r.id === profileId(400));
    assert.equal(movedE.street, "Školní");
  } finally {
    delete process.env.ORG_PROFILE_TRANSFER_ENABLED;
  }
});

