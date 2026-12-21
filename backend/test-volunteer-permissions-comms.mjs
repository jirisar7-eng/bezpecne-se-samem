/**
 * Štítek role, individuální oprávnění a interní komunikace
 * dobrovolníků (Jiří 14. 12. 2026): výchozí sada podle role,
 * grant/revoke/reset nad rámec role s okamžitou platností,
 * safeguarding brány se individuálně neobejdou, správní
 * oprávnění nejdou přidat ne-adminovi, přihlášení dobrovolníka
 * do Controlu přes servisní token bez povýšení na admina,
 * oznámení/vlákna/chat jen mezi dobrovolníky (uživatelé =
 * tickety), moderace, nahlášení, detekce osobních údajů,
 * retence a GDPR export/mazání vlastních zpráv.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { TERMS_VERSION, createSession, hashPassword } from "./server/auth.mjs";
import { acceptVolunteerAgreement, decideVolunteerAgreement } from "./server/volunteer.mjs";
import { TRAINING_MODULES, recordIdentityVerification, recordVolunteerTraining } from "./server/safeguarding.mjs";
import { detectPersonalData, purgeOldComms } from "./server/volunteerComms.mjs";

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-volunteer-perms-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-perms";
process.env.VOLUNTEER_IP_SECRET = "test-volunteer-ip-secret-perms";
process.env.VOLUNTEER_SERVICE_TOKEN = "test-volunteer-service-token-perms-0123456789";

const { createApp } = await import("./server.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
const adminToken = { "x-admin-token": "test-admin-token-perms" };
const serviceToken = { "x-volunteer-service-token": "test-volunteer-service-token-perms-0123456789" };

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

async function register(email, { training = true, identity = true } = {}) {
  const db = new DatabaseSync(dbPath);
  const info = db
    .prepare(
      `INSERT INTO users (email, password_hash, email_verified_at, terms_accepted_at, terms_version)
       VALUES (?, ?, datetime('now'), datetime('now'), ?)`,
    )
    .run(email, hashPassword("heslo-dobrovolnik-123"), TERMS_VERSION);
  const userId = Number(info.lastInsertRowid);
  const a = acceptVolunteerAgreement(db, userId, { language: "cs" });
  decideVolunteerAgreement(db, a.agreement.id, "approved", "test-setup");
  if (training) for (const m of TRAINING_MODULES) recordVolunteerTraining(db, userId, m, "test");
  if (identity) recordIdentityVerification(db, userId, "coordinator_video_call", "test");
  const token = createSession(db, userId);
  db.close();
  return { auth: { authorization: `Bearer ${token}` }, userId, email };
}

const grantRole = (userId, role) =>
  req(`/api/volunteer-admin/roles/${userId}`, { method: "POST", headers: adminToken, body: JSON.stringify({ role }) });
const setPerm = (userId, permission, effect, headers = adminToken) =>
  req(`/api/volunteer-admin/roles/${userId}/permissions`, {
    method: "POST", headers, body: JSON.stringify({ permission, effect }),
  });

test("štítek role až po schválené e-smlouvě a roli, v /api/auth/me i e-smlouvě", async () => {
  const user = await register("stitek@example.cz");
  let me = await req("/api/auth/me", { headers: user.auth });
  assert.equal(me.body.volunteerBadge, null);
  assert.deepEqual(me.body.volunteerPermissions, []);

  await grantRole(user.userId, "editor");
  me = await req("/api/auth/me", { headers: user.auth });
  assert.deepEqual(me.body.volunteerBadge, {
    role: "editor", labelCs: "Editor obsahu", labelSk: "Editor obsahu",
  });
  assert.ok(me.body.volunteerPermissions.includes("feedback.decide"));
  assert.ok(me.body.volunteerPermissions.includes("comms.write"));
  assert.ok(!me.body.volunteerPermissions.includes("tickets.read"));

  const agreement = await req("/api/volunteer/agreement", { headers: user.auth });
  assert.equal(agreement.body.volunteerBadge.labelCs, "Editor obsahu");
  assert.equal(agreement.body.volunteerRole, "editor");

  // Odvolání e-smlouvy štítek okamžitě ruší.
  await req("/api/volunteer/agreement/revoke", { method: "POST", headers: user.auth, body: "{}" });
  me = await req("/api/auth/me", { headers: user.auth });
  assert.equal(me.body.volunteerBadge, null);
  assert.deepEqual(me.body.volunteerPermissions, []);
});

test("individuální grant/revoke/reset platí okamžitě, správní oprávnění ne-adminovi nejde", async () => {
  const user = await register("individualni@example.cz");
  await grantRole(user.userId, "volunteer");
  assert.equal((await req("/api/volunteer-admin/feedback", { headers: user.auth })).status, 403);

  const granted = await setPerm(user.userId, "feedback.read", "grant");
  assert.equal(granted.status, 200);
  assert.ok(granted.body.permissions.includes("feedback.read"));
  assert.equal((await req("/api/volunteer-admin/feedback", { headers: user.auth })).status, 200);

  // Správní oprávnění individuálně ne-adminovi přidat nejde.
  const adminOnly = await setPerm(user.userId, "roles.manage", "grant");
  assert.equal(adminOnly.status, 403);
  assert.equal(adminOnly.body.code, "admin_only_permission");
  // Mimo katalog (přepínače/licence/hovory) vůbec neexistuje.
  assert.equal((await setPerm(user.userId, "features.toggle", "grant")).status, 400);
  assert.equal((await setPerm(user.userId, "licenses.manage", "grant")).status, 400);

  // Revoke výchozího oprávnění role + reset.
  assert.equal((await setPerm(user.userId, "comms.write", "revoke")).status, 200);
  const rooms = await req("/api/volunteer-admin/comms/rooms", { headers: user.auth });
  assert.equal(rooms.body.rooms.find((r) => r.key === "spolecna").canWrite, false);
  assert.equal((await setPerm(user.userId, "comms.write", "reset")).status, 200);
  const rooms2 = await req("/api/volunteer-admin/comms/rooms", { headers: user.auth });
  assert.equal(rooms2.body.rooms.find((r) => r.key === "spolecna").canWrite, true);

  // Audit bez kontaktů.
  const audit = await req("/api/volunteer-admin/audit", { headers: adminToken });
  const entry = audit.body.audit.find((a) => a.action === "volunteer.permission.set");
  assert.ok(entry);
  assert.ok(!JSON.stringify(audit.body).includes("individualni@example.cz"));
});

test("individuální grant neobejde safeguarding: bez školení/ověření nevznikne, po vypršení zhasne", async () => {
  // Jen safeguarding_basics, bez GDPR a bez ověření totožnosti.
  const db = new DatabaseSync(dbPath);
  const info = db
    .prepare(
      `INSERT INTO users (email, password_hash, email_verified_at, terms_accepted_at, terms_version)
       VALUES (?, ?, datetime('now'), datetime('now'), ?)`,
    )
    .run("bez-skoleni@example.cz", hashPassword("heslo-dobrovolnik-123"), TERMS_VERSION);
  const userId = Number(info.lastInsertRowid);
  const a = acceptVolunteerAgreement(db, userId, { language: "cs" });
  decideVolunteerAgreement(db, a.agreement.id, "approved", "test-setup");
  recordVolunteerTraining(db, userId, "safeguarding_basics", "test");
  const token = createSession(db, userId);
  db.close();
  const auth = { authorization: `Bearer ${token}` };
  await grantRole(userId, "volunteer");

  const denied = await setPerm(userId, "tickets.read", "grant");
  assert.equal(denied.status, 409);
  assert.equal(denied.body.code, "training_incomplete");
  assert.equal((await req("/api/volunteer-admin/tickets", { headers: auth })).status, 403);

  // Po doplnění školení a ověření grant projde, po vypršení
  // ověření oprávnění samo zhasne (blocked), bez zásahu admina.
  const full = await register("vyprseni@example.cz");
  await grantRole(full.userId, "volunteer");
  assert.equal((await setPerm(full.userId, "tickets.read", "grant")).status, 200);
  assert.equal((await req("/api/volunteer-admin/tickets", { headers: full.auth })).status, 200);
  dbRun(
    "UPDATE volunteer_identity_verifications SET expires_at = datetime('now', '-1 day') WHERE user_id = ?",
    full.userId,
  );
  assert.equal((await req("/api/volunteer-admin/tickets", { headers: full.auth })).status, 403);
  const me = await req("/api/volunteer-admin/me", { headers: full.auth });
  assert.ok(me.body.blockedPermissions.includes("tickets.read"));
  assert.ok(!me.body.permissions.includes("tickets.read"));
});

test("odebrání role ruší individuální výjimky", async () => {
  const user = await register("odebrani@example.cz");
  await grantRole(user.userId, "volunteer");
  await setPerm(user.userId, "feedback.read", "grant");
  await req(`/api/volunteer-admin/roles/${user.userId}`, { method: "DELETE", headers: adminToken, body: "{}" });
  await grantRole(user.userId, "volunteer");
  const me = await req("/api/volunteer-admin/me", { headers: user.auth });
  assert.deepEqual(me.body.permissionOverrides, {});
  assert.ok(!me.body.permissions.includes("feedback.read"));
});

test("přihlášení do Controlu: jen servisní token, bez povýšení, odebrání platí okamžitě", async () => {
  const user = await register("control-login@example.cz");
  await grantRole(user.userId, "reviewer");

  // Bez servisního tokenu endpoint neexistuje pro veřejnost.
  assert.equal((await req("/api/volunteer-admin/control-login", {
    method: "POST", body: JSON.stringify({ email: user.email, password: "heslo-dobrovolnik-123" }),
  })).status, 403);
  // Špatné heslo = generická chyba.
  assert.equal((await req("/api/volunteer-admin/control-login", {
    method: "POST", headers: serviceToken,
    body: JSON.stringify({ email: user.email, password: "spatne-heslo-123" }),
  })).status, 401);

  const login = await req("/api/volunteer-admin/control-login", {
    method: "POST", headers: serviceToken,
    body: JSON.stringify({ email: user.email, password: "heslo-dobrovolnik-123" }),
  });
  assert.equal(login.status, 200);
  assert.equal(login.body.badge.labelCs, "Revizor obsahu");
  assert.ok(login.body.permissions.includes("feedback.read"));
  assert.ok(!login.body.permissions.includes("roles.manage"));

  // Identita z Control session: reviewer vidí podněty, ne role/audit/tickety.
  const asVolunteer = { ...serviceToken, "x-volunteer-user-id": String(user.userId) };
  const me = await req("/api/volunteer-admin/me", { headers: asVolunteer });
  assert.equal(me.body.via, "control-volunteer");
  assert.equal(me.body.role, "reviewer");
  assert.equal((await req("/api/volunteer-admin/feedback", { headers: asVolunteer })).status, 200);
  assert.equal((await req("/api/volunteer-admin/roles", { headers: asVolunteer })).status, 403);
  assert.equal((await req("/api/volunteer-admin/audit", { headers: asVolunteer })).status, 403);
  assert.equal((await req("/api/volunteer-admin/tickets", { headers: asVolunteer })).status, 403);
  // Vlastní roli si přes Control změnit nemůže.
  assert.equal((await req(`/api/volunteer-admin/roles/${user.userId}`, {
    method: "POST", headers: asVolunteer, body: JSON.stringify({ role: "admin" }),
  })).status, 403);

  // Odebrání role = okamžitý konec i pro Control identitu.
  await req(`/api/volunteer-admin/roles/${user.userId}`, { method: "DELETE", headers: adminToken, body: "{}" });
  assert.equal((await req("/api/volunteer-admin/me", { headers: asVolunteer })).status, 403);
});

test("komunikace: místnosti podle role, oznámení podle publika, vlákna a chat", async () => {
  const volunteer = await register("chat-vol@example.cz");
  await grantRole(volunteer.userId, "volunteer");
  const reviewer = await register("chat-rev@example.cz");
  await grantRole(reviewer.userId, "reviewer");
  const moderator = await register("chat-mod@example.cz");
  await grantRole(moderator.userId, "moderator");

  const rooms = await req("/api/volunteer-admin/comms/rooms", { headers: volunteer.auth });
  const keys = rooms.body.rooms.map((r) => r.key);
  assert.ok(keys.includes("oznameni") && keys.includes("spolecna") && keys.includes("preklady"));
  assert.ok(!keys.includes("revize") && !keys.includes("moderace") && !keys.includes("sprava"));
  assert.equal(rooms.body.retentionDays, 365);

  // Oznámení píše jen admin (comms.announce), publikum podle role.
  assert.equal((await req("/api/volunteer-admin/comms/rooms/oznameni/messages", {
    method: "POST", headers: volunteer.auth, body: JSON.stringify({ body: "Ahoj všem" }),
  })).status, 403);
  const ann = await req("/api/volunteer-admin/comms/rooms/oznameni/messages", {
    method: "POST", headers: adminToken,
    body: JSON.stringify({ body: "Oznámení pro revizory a výše", audienceMinRole: "reviewer" }),
  });
  assert.equal(ann.status, 201);
  const volAnn = await req("/api/volunteer-admin/comms/rooms/oznameni/messages", { headers: volunteer.auth });
  assert.ok(!volAnn.body.messages.some((m) => m.body?.includes("revizory")));
  const revAnn = await req("/api/volunteer-admin/comms/rooms/oznameni/messages", { headers: reviewer.auth });
  assert.ok(revAnn.body.messages.some((m) => m.body?.includes("revizory")));

  // Chat ve společné místnosti; autor bez e-mailu.
  const msg = await req("/api/volunteer-admin/comms/rooms/spolecna/messages", {
    method: "POST", headers: volunteer.auth, body: JSON.stringify({ body: "Zdravím tým, testuju chat." }),
  });
  assert.equal(msg.status, 201);
  assert.equal(msg.body.message.authorLabel, `Dobrovolník #${volunteer.userId}`);
  assert.ok(!JSON.stringify(msg.body).includes("chat-vol@example.cz"));

  // Místnost revize volunteer nevidí ani do ní nepíše.
  assert.equal((await req("/api/volunteer-admin/comms/rooms/revize/messages", { headers: volunteer.auth })).status, 404);
  assert.equal((await req("/api/volunteer-admin/comms/rooms/revize/messages", {
    method: "POST", headers: volunteer.auth, body: JSON.stringify({ body: "x" }),
  })).status, 404);

  // Vlákno v oblasti překlady + odpověď.
  const thread = await req("/api/volunteer-admin/comms/rooms/preklady/threads", {
    method: "POST", headers: volunteer.auth,
    body: JSON.stringify({ title: "Slovenský překlad scénáře požár", body: "Prosím o kontrolu termínů." }),
  });
  assert.equal(thread.status, 201);
  const reply = await req(`/api/volunteer-admin/comms/threads/${thread.body.thread.id}/messages`, {
    method: "POST", headers: reviewer.auth, body: JSON.stringify({ body: "Kouknu na to dnes večer." }),
  });
  assert.equal(reply.status, 201);
  const threadMsgs = await req(`/api/volunteer-admin/comms/threads/${thread.body.thread.id}/messages`, { headers: volunteer.auth });
  assert.equal(threadMsgs.body.messages.length, 2);

  // Moderace místnost vidí jen moderator s comms.moderate.
  const modRooms = await req("/api/volunteer-admin/comms/rooms", { headers: moderator.auth });
  assert.ok(modRooms.body.rooms.some((r) => r.key === "moderace"));
});

test("komunikace: osobní údaje se odmítají, nahlášení a moderace fungují, audit bez obsahu", async () => {
  assert.equal(detectPersonalData("pište na nekdo@example.cz"), "email");
  assert.equal(detectPersonalData("volej 777 123 456"), "phone");
  assert.equal(detectPersonalData("scénář 112 a 150 je ok"), null);

  const volunteer = await register("mod-vol@example.cz");
  await grantRole(volunteer.userId, "volunteer");
  const moderator = await register("mod-mod@example.cz");
  await grantRole(moderator.userId, "moderator");

  const pii = await req("/api/volunteer-admin/comms/rooms/spolecna/messages", {
    method: "POST", headers: volunteer.auth,
    body: JSON.stringify({ body: "Rodič mi psal, telefon 777123456" }),
  });
  assert.equal(pii.status, 422);
  assert.equal(pii.body.code, "personal_data_detected");

  const msg = await req("/api/volunteer-admin/comms/rooms/spolecna/messages", {
    method: "POST", headers: volunteer.auth, body: JSON.stringify({ body: "Zpráva k nahlášení XYZ" }),
  });
  const messageId = msg.body.message.id;
  assert.equal((await req(`/api/volunteer-admin/comms/messages/${messageId}/report`, {
    method: "POST", headers: moderator.auth, body: JSON.stringify({ reason: "Nevhodný obsah" }),
  })).status, 200);
  // Volunteer hlášení nevidí, moderator ano vč. obsahu.
  assert.equal((await req("/api/volunteer-admin/comms/reports", { headers: volunteer.auth })).status, 403);
  const reports = await req("/api/volunteer-admin/comms/reports", { headers: moderator.auth });
  assert.ok(reports.body.reports.some((r) => r.message.id === messageId));

  // Skrytí: volunteer obsah nevidí, moderator ano.
  assert.equal((await req(`/api/volunteer-admin/comms/messages/${messageId}/hide`, {
    method: "POST", headers: moderator.auth, body: "{}",
  })).status, 200);
  const list = await req("/api/volunteer-admin/comms/rooms/spolecna/messages", { headers: volunteer.auth });
  const hidden = list.body.messages.find((m) => m.id === messageId);
  assert.equal(hidden.hidden, true);
  assert.equal(hidden.body, null);
  const modList = await req("/api/volunteer-admin/comms/rooms/spolecna/messages", { headers: moderator.auth });
  assert.equal(modList.body.messages.find((m) => m.id === messageId).body, "Zpráva k nahlášení XYZ");

  // Cizí zprávu volunteer nesmaže, vlastní ano.
  const other = await req("/api/volunteer-admin/comms/rooms/spolecna/messages", {
    method: "POST", headers: moderator.auth, body: JSON.stringify({ body: "Zpráva moderátora" }),
  });
  assert.equal((await req(`/api/volunteer-admin/comms/messages/${other.body.message.id}`, {
    method: "DELETE", headers: volunteer.auth,
  })).status, 403);
  assert.equal((await req(`/api/volunteer-admin/comms/messages/${messageId}`, {
    method: "DELETE", headers: volunteer.auth,
  })).status, 200);
  assert.equal(dbGet("SELECT body FROM volunteer_comms_messages WHERE id = ?", messageId).body, "");

  const audit = await req("/api/volunteer-admin/audit", { headers: adminToken });
  assert.ok(audit.body.audit.some((a) => a.action === "volunteer.comms.hide"));
  assert.ok(!JSON.stringify(audit.body).includes("Zpráva k nahlášení"));
});

test("komunikace: revoke comms.write zastaví psaní, čtení zůstává; retence maže staré", async () => {
  const user = await register("revoke-write@example.cz");
  await grantRole(user.userId, "volunteer");
  await setPerm(user.userId, "comms.write", "revoke");
  assert.equal((await req("/api/volunteer-admin/comms/rooms/spolecna/messages", {
    method: "POST", headers: user.auth, body: JSON.stringify({ body: "Nesmím psát" }),
  })).status, 403);
  assert.equal((await req("/api/volunteer-admin/comms/rooms/spolecna/messages", { headers: user.auth })).status, 200);

  dbRun(
    `INSERT INTO volunteer_comms_messages (room_key, author_id, author_role, body, created_at)
     VALUES ('spolecna', ?, 'volunteer', 'stará zpráva', datetime('now', '-400 days'))`,
    user.userId,
  );
  const db = new DatabaseSync(dbPath);
  const purged = purgeOldComms(db);
  db.close();
  assert.ok(purged.messages >= 1);
  assert.equal(dbGet("SELECT COUNT(*) AS n FROM volunteer_comms_messages WHERE body = 'stará zpráva'").n, 0);
});

test("GDPR: export obsahuje vlastní zprávy a oprávnění, smazání účtu je odstraní", async () => {
  const user = await register("gdpr-comms@example.cz");
  await grantRole(user.userId, "volunteer");
  await setPerm(user.userId, "feedback.read", "grant");
  await req("/api/volunteer-admin/comms/rooms/spolecna/messages", {
    method: "POST", headers: user.auth, body: JSON.stringify({ body: "Moje zpráva pro export" }),
  });
  const exported = await req("/api/account/export", {
    method: "POST", headers: user.auth,
    body: JSON.stringify({ password: "heslo-dobrovolnik-123" }),
  });
  assert.equal(exported.status, 200);
  assert.ok(JSON.stringify(exported.body).includes("Moje zpráva pro export"));
  assert.equal(exported.body.volunteerPermissionOverrides["feedback.read"], "grant");
  assert.equal(exported.body.volunteerBadge.labelCs, "Dobrovolník");

  const deleted = await req("/api/account/delete", {
    method: "POST", headers: user.auth,
    body: JSON.stringify({ password: "heslo-dobrovolnik-123", confirmEmail: user.email }),
  });
  assert.equal(deleted.status, 200);
  assert.equal(dbGet("SELECT COUNT(*) AS n FROM volunteer_comms_messages WHERE author_id = ?", user.userId).n, 0);
  assert.equal(dbGet("SELECT COUNT(*) AS n FROM volunteer_permission_overrides WHERE user_id = ?", user.userId).n, 0);
});
