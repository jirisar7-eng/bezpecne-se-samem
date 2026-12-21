/**
 * Testy administrace dobrovolníků podle RBAC rolí:
 * volunteer/reviewer/editor/moderator/admin, kumulativní
 * oprávnění, podmínka ověřeného e-mailu a aktivní e-smlouvy,
 * okamžité odebrání přístupu, audit bez obsahu, žádná dětská
 * ani kontaktní data bez příslušné role.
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

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-volunteer-admin-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-volunteer";
process.env.VOLUNTEER_IP_SECRET = "test-volunteer-ip-secret";
process.env.VOLUNTEER_SERVICE_TOKEN = "test-volunteer-service-token-0123456789";

const { createApp } = await import("./server.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
const adminToken = { "x-admin-token": "test-admin-token-volunteer" };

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

function dbExec(sql, ...params) {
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

/**
 * Účet přímo v DB + session (registrační endpoint má rate limit
 * 10/min a testuje se jinde; tady se přes HTTP testuje jen
 * administrace dobrovolníků). E-smlouva přes stejný modul jako
 * endpoint accept.
 */
async function register(email, { verified = true, agreement = true } = {}) {
  const db = new DatabaseSync(dbPath);
  const info = db
    .prepare(
      `INSERT INTO users (email, password_hash, email_verified_at, terms_accepted_at, terms_version)
       VALUES (?, ?, ?, datetime('now'), ?)`,
    )
    .run(email, hashPassword("heslo-dobrovolnik-123"), verified ? new Date().toISOString() : null, TERMS_VERSION);
  const userId = Number(info.lastInsertRowid);
  if (agreement && verified) {
    { const a = acceptVolunteerAgreement(db, userId, { language: "cs" });
      decideVolunteerAgreement(db, a.agreement.id, "approved", "test-setup"); }
    // Safeguarding brána: školení podle role + ověření totožnosti
    // (moderator/admin). Samotná brána se testuje v test-safeguarding.mjs.
    for (const module of TRAINING_MODULES) recordVolunteerTraining(db, userId, module, "test");
    recordIdentityVerification(db, userId, "coordinator_video_call", "test");
  }
  const token = createSession(db, userId);
  db.close();
  const auth = { authorization: `Bearer ${token}` };
  return { auth, userId, email };
}

async function grant(userId, role, headers = adminToken) {
  return req(`/api/volunteer-admin/roles/${userId}`, {
    method: "POST",
    headers,
    body: JSON.stringify({ role }),
  });
}

test("bez role ani přihlášení žádný přístup, ani k počtům", async () => {
  assert.equal((await req("/api/volunteer-admin/dashboard")).status, 401);
  assert.equal((await req("/api/volunteer-admin/me")).status, 401);

  const plain = await register("bez-role@example.cz");
  const dash = await req("/api/volunteer-admin/dashboard", { headers: plain.auth });
  assert.equal(dash.status, 403);
  assert.equal(dash.body.code, "no_volunteer_role");
  assert.equal((await req("/api/volunteer-admin/feedback", { headers: plain.auth })).status, 403);
  assert.equal((await req("/api/volunteer-admin/tickets", { headers: plain.auth })).status, 403);
});

test("role nejde udělit bez ověřeného e-mailu ani bez e-smlouvy", async () => {
  const unverified = await register("neovereny@example.cz", { verified: false, agreement: false });
  const r1 = await grant(unverified.userId, "volunteer");
  assert.equal(r1.status, 409);
  assert.equal(r1.body.code, "email_not_verified");

  const noAgreement = await register("bez-smlouvy@example.cz", { agreement: false });
  const r2 = await grant(noAgreement.userId, "volunteer");
  assert.equal(r2.status, 409);
  assert.equal(r2.body.code, "agreement_inactive");

  assert.equal((await grant(999999, "volunteer")).status, 404);
  const ok = await register("platny@example.cz");
  assert.equal((await grant(ok.userId, "superadmin")).status, 400);
});

test("čekající e-smlouva: žádná role ani přístup, po schválení ano", async () => {
  const pendingUser = await register("cekajici@example.cz", { agreement: false });
  const db = new DatabaseSync(dbPath);
  const a = acceptVolunteerAgreement(db, pendingUser.userId, { language: "cs" });
  for (const module of TRAINING_MODULES) recordVolunteerTraining(db, pendingUser.userId, module, "test");
  recordIdentityVerification(db, pendingUser.userId, "coordinator_video_call", "test");
  db.close();
  assert.equal(a.agreement.status, "pending");

  const denied = await grant(pendingUser.userId, "volunteer");
  assert.equal(denied.status, 409);
  assert.equal(denied.body.code, "agreement_inactive");
  const dash = await req("/api/volunteer-admin/dashboard", { headers: pendingUser.auth });
  assert.equal(dash.status, 403);
  assert.equal(dash.body.code, "agreement_inactive");

  // Seznam čekajících a schválení jen admin; dobrovolník bez
  // oprávnění agreements.decide se k němu nedostane.
  const list = await req("/api/volunteer-admin/agreements/pending", { headers: adminToken });
  assert.equal(list.status, 200);
  assert.ok(list.body.pending.some((x) => x.id === a.agreement.id
    && x.email === "cekajici@example.cz" && x.emailVerified === true));
  const approve = await req(
    `/api/volunteer-admin/agreements/${a.agreement.id}/approve`,
    { method: "POST", headers: adminToken, body: "{}" });
  assert.equal(approve.status, 200, JSON.stringify(approve.body));
  assert.equal(approve.body.agreement.active, true);

  assert.equal((await grant(pendingUser.userId, "volunteer")).status, 200);
  const dashOk = await req("/api/volunteer-admin/dashboard", { headers: pendingUser.auth });
  assert.equal(dashOk.status, 200);
  // Nejmenší přístup (15. 12. 2026): volunteer nevidí počty
  // oblastí, na které nemá oprávnění (e-smlouvy, podněty, tickety).
  assert.ok(!("volunteerAgreementsPending" in dashOk.body.counts));
  // Bez oprávnění agreements.decide seznam čekajících nevidí.
  const listDenied = await req("/api/volunteer-admin/agreements/pending",
    { headers: pendingUser.auth });
  assert.equal(listDenied.status, 403);
});

test("matice oprávnění podle role a ochrana kontaktů", async () => {
  // Data: podnět s kontaktem a ticket s e-mailem.
  const fb = await req("/api/feedback", {
    method: "POST",
    body: JSON.stringify({ text: "Podnět od rodiče", contact: "rodic@example.cz", publishConsent: true }),
  });
  assert.equal(fb.status, 201);
  const ticket = await req("/api/tickets", {
    method: "POST",
    body: JSON.stringify({
      name: "Rodič", email: "rodic@example.cz", category: "question", message: "Dotaz rodiče na trénink",
    }),
  });
  assert.equal(ticket.status, 201);

  const volunteer = await register("volunteer@example.cz");
  assert.equal((await grant(volunteer.userId, "volunteer")).status, 200);
  const me = await req("/api/volunteer-admin/me", { headers: volunteer.auth });
  assert.equal(me.body.role, "volunteer");
  assert.deepEqual(me.body.permissions, ["dashboard.read", "comms.read", "comms.write", "tasks.read", "tasks.update", "profile.read"]);
  const dash = await req("/api/volunteer-admin/dashboard", { headers: volunteer.auth });
  assert.equal(dash.status, 200);
  // Nejmenší přístup: volunteer bez feedback.read nevidí ani
  // počet čekajících podnětů.
  assert.ok(!("feedbackPending" in dash.body.counts));
  assert.ok(!("ticketsNew" in dash.body.counts));
  // Volunteer nevidí podněty ani tickety.
  assert.equal((await req("/api/volunteer-admin/feedback", { headers: volunteer.auth })).status, 403);
  assert.equal((await req("/api/volunteer-admin/tickets", { headers: volunteer.auth })).status, 403);

  const reviewer = await register("reviewer@example.cz");
  await grant(reviewer.userId, "reviewer");
  const list = await req("/api/volunteer-admin/feedback", { headers: reviewer.auth });
  assert.equal(list.status, 200);
  assert.ok(list.body.feedback.length >= 1);
  // Kontakt se reviewerovi nikdy neposílá.
  assert.ok(!JSON.stringify(list.body).includes("rodic@example.cz"));
  assert.ok(list.body.feedback.every((f) => !("contact" in f)));
  // Reviewer nesmí rozhodovat ani číst tickety.
  assert.equal(
    (await req(`/api/volunteer-admin/feedback/${fb.body.id}/approve`, { method: "POST", headers: reviewer.auth, body: "{}" })).status,
    403,
  );
  assert.equal((await req("/api/volunteer-admin/tickets", { headers: reviewer.auth })).status, 403);

  const editor = await register("editor@example.cz");
  await grant(editor.userId, "editor");
  assert.equal((await req("/api/volunteer-admin/tickets", { headers: editor.auth })).status, 403);
  const approve = await req(`/api/volunteer-admin/feedback/${fb.body.id}/approve`, {
    method: "POST", headers: editor.auth, body: "{}",
  });
  assert.equal(approve.status, 200);
  // Po rozhodnutí je kontakt smazaný i v DB.
  assert.equal(dbGet("SELECT contact FROM feedback WHERE id = ?", fb.body.id).contact, null);
  // Editor nesmí mazat podněty.
  assert.equal(
    (await req(`/api/volunteer-admin/feedback/${fb.body.id}`, { method: "DELETE", headers: editor.auth })).status,
    403,
  );

  const moderator = await register("moderator@example.cz");
  await grant(moderator.userId, "moderator");
  const tickets = await req("/api/volunteer-admin/tickets", { headers: moderator.auth });
  assert.equal(tickets.status, 200);
  assert.ok(JSON.stringify(tickets.body).includes("rodic@example.cz"));
  const status = await req(`/api/volunteer-admin/tickets/${ticket.body.id}/status`, {
    method: "POST", headers: moderator.auth, body: JSON.stringify({ status: "resolved" }),
  });
  assert.equal(status.status, 200);
  assert.equal(dbGet("SELECT email FROM tickets WHERE id = ?", ticket.body.id).email, null);
  // Moderator nespravuje role ani nečte audit.
  assert.equal((await req("/api/volunteer-admin/roles", { headers: moderator.auth })).status, 403);
  assert.equal((await req("/api/volunteer-admin/audit", { headers: moderator.auth })).status, 403);
  // Dobrovolnické role nedávají systémovou administraci.
  assert.equal((await req("/api/admin/users", { headers: moderator.auth })).status, 403);
  assert.equal((await req("/api/admin/call-log-reports", { headers: moderator.auth })).status, 403);
});

test("admin spravuje role, vlastní roli si změnit nemůže, odebrání platí okamžitě", async () => {
  const admin = await register("vol-admin@example.cz");
  await grant(admin.userId, "admin");
  const roles = await req("/api/volunteer-admin/roles", { headers: admin.auth });
  assert.equal(roles.status, 200);
  assert.ok(roles.body.users.some((u) => u.id === admin.userId && u.volunteerRole === "admin"));

  // Vlastní role: ani změna, ani odebrání.
  assert.equal((await grant(admin.userId, "volunteer", admin.auth)).status, 403);
  assert.equal(
    (await req(`/api/volunteer-admin/roles/${admin.userId}`, { method: "DELETE", headers: admin.auth, body: "{}" })).status,
    403,
  );

  const target = await register("cil@example.cz");
  await grant(target.userId, "editor", admin.auth);
  assert.equal((await req("/api/volunteer-admin/feedback", { headers: target.auth })).status, 200);

  // Změna role dolů platí hned pro další požadavek.
  const downgrade = await grant(target.userId, "volunteer", admin.auth);
  assert.equal(downgrade.body.previousRole, "editor");
  assert.equal((await req("/api/volunteer-admin/feedback", { headers: target.auth })).status, 403);
  assert.equal((await req("/api/volunteer-admin/dashboard", { headers: target.auth })).status, 200);

  // Odebrání role: přístup končí okamžitě, historie zůstává.
  const revoke = await req(`/api/volunteer-admin/roles/${target.userId}`, {
    method: "DELETE", headers: admin.auth, body: JSON.stringify({ reason: "konec spolupráce" }),
  });
  assert.equal(revoke.status, 200);
  assert.equal((await req("/api/volunteer-admin/dashboard", { headers: target.auth })).status, 403);
  const history = dbGet(
    "SELECT COUNT(*) AS n FROM volunteer_roles WHERE user_id = ? AND revoked_at IS NOT NULL",
    target.userId,
  );
  assert.ok(history.n >= 2);
  // Opakované odebrání bez aktivní role je 404.
  assert.equal(
    (await req(`/api/volunteer-admin/roles/${target.userId}`, { method: "DELETE", headers: admin.auth, body: "{}" })).status,
    404,
  );

  // Audit: grant/revoke/decide/tickets.read bez obsahu a kontaktů.
  const audit = await req("/api/volunteer-admin/audit", { headers: admin.auth });
  assert.equal(audit.status, 200);
  const actions = audit.body.audit.map((a) => a.action);
  for (const expected of [
    "volunteer.role.grant",
    "volunteer.role.revoke",
    "volunteer.feedback.approve",
    "volunteer.tickets.read",
    "volunteer.ticket.status",
  ]) {
    assert.ok(actions.includes(expected), `chybí audit ${expected}`);
  }
  assert.ok(!JSON.stringify(audit.body).includes("rodic@example.cz"));
  assert.ok(!JSON.stringify(audit.body).includes("Podnět od rodiče"));
});

test("odvolání e-smlouvy okamžitě pozastaví přístup i s rolí", async () => {
  const user = await register("odvolani@example.cz");
  await grant(user.userId, "moderator");
  assert.equal((await req("/api/volunteer-admin/tickets", { headers: user.auth })).status, 200);
  const revoke = await req("/api/volunteer/agreement/revoke", {
    method: "POST", headers: user.auth, body: "{}",
  });
  assert.equal(revoke.status, 200);
  const after = await req("/api/volunteer-admin/dashboard", { headers: user.auth });
  assert.equal(after.status, 403);
  assert.equal(after.body.code, "agreement_inactive");
});

test("systémový admin má přístup i bez e-smlouvy, /me ukazuje roli", async () => {
  const sys = await register("sys-admin@example.cz", { agreement: false });
  dbExec("UPDATE users SET role = 'admin' WHERE id = ?", sys.userId);
  const me = await req("/api/volunteer-admin/me", { headers: sys.auth });
  assert.equal(me.status, 200);
  assert.equal(me.body.role, "admin");
  assert.equal(me.body.via, "system-admin");

  const vol = await register("me-role@example.cz");
  await grant(vol.userId, "reviewer");
  const authMe = await req("/api/auth/me", { headers: vol.auth });
  assert.equal(authMe.body.volunteerRole, "reviewer");
});

test("servisní token Controlu: jen dobrovolníci, ne účty ani hovory", async () => {
  const svc = {
    "x-volunteer-service-token": "test-volunteer-service-token-0123456789",
    "x-control-admin-email": "admin@control.example.cz",
  };
  const pending = await req("/api/volunteer-admin/agreements/pending", { headers: svc });
  assert.equal(pending.status, 200, JSON.stringify(pending.body));
  const roles = await req("/api/volunteer-admin/roles", { headers: svc });
  assert.equal(roles.status, 200);
  const dash = await req("/api/volunteer-admin/dashboard", { headers: svc });
  assert.equal(dash.status, 200);
  assert.ok("volunteerAgreementsPending" in dash.body.counts);

  // Mimo administraci dobrovolníků token neplatí.
  assert.equal((await req("/api/admin/users", { headers: svc })).status, 401);
  assert.equal((await req("/api/admin/call-log-reports", { headers: svc })).status, 401);
  assert.equal((await req("/api/admin/licenses", { headers: svc })).status, 401);
  // Špatný token neprojde ani k dobrovolníkům.
  const wrong = await req("/api/volunteer-admin/agreements/pending", {
    headers: { "x-volunteer-service-token": "spatny-token-spatny-token-spatny-1234" },
  });
  assert.ok([401, 403].includes(wrong.status));

  // Schválení přes Control se audituje s e-mailem admina Controlu.
  const u = await register("pres-control@example.cz", { agreement: false });
  const db = new DatabaseSync(dbPath);
  const a = acceptVolunteerAgreement(db, u.userId, { language: "cs" });
  db.close();
  const approve = await req(
    `/api/volunteer-admin/agreements/${a.agreement.id}/approve`,
    { method: "POST", headers: svc, body: "{}" });
  assert.equal(approve.status, 200, JSON.stringify(approve.body));
  assert.equal(approve.body.agreement.active, true);
  const db2 = new DatabaseSync(dbPath);
  const auditRow = db2.prepare(
    "SELECT actor, action, target FROM admin_audit_log WHERE action = 'volunteer.agreement.approve' ORDER BY id DESC LIMIT 1",
  ).get();
  db2.close();
  assert.equal(auditRow.actor, "control:admin@control.example.cz");
  assert.equal(auditRow.target, `agreement:${a.agreement.id}`);
});
