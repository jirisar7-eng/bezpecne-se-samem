/**
 * Nejmenší přístup dobrovolníka (Jiří 15. 12. 2026 14:52):
 * „Dobrovolník uvidí v control Pouze to co potřebuje ke své
 * práci.“ Matice rolí volunteer/reviewer/editor/moderator/
 * admin + individuální oprávnění na API úrovni — server musí
 * odmítnout, skrytí v UI nestačí. Žádná role nevidí účty,
 * přepínače, licence, dětské profily ani hovory; ani admin
 * dobrovolníků není administrátor systému.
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

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-least-access-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-least";
process.env.VOLUNTEER_IP_SECRET = "test-volunteer-ip-secret-least";
process.env.VOLUNTEER_SERVICE_TOKEN = "test-volunteer-service-token-least-0123456789";
process.env.CONTROL_BASE_URL = "";

const { createApp } = await import("./server.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
const adminToken = { "x-admin-token": "test-admin-token-least" };
const service = { "x-volunteer-service-token": "test-volunteer-service-token-least-0123456789" };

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

async function register(email) {
  const db = new DatabaseSync(dbPath);
  const info = db.prepare(
    `INSERT INTO users (email, password_hash, email_verified_at, terms_accepted_at, terms_version)
     VALUES (?, ?, datetime('now'), datetime('now'), ?)`,
  ).run(email, hashPassword("heslo-dobrovolnik-123"), TERMS_VERSION);
  const userId = Number(info.lastInsertRowid);
  const a = acceptVolunteerAgreement(db, userId, { language: "cs" });
  decideVolunteerAgreement(db, a.agreement.id, "approved", "test-setup");
  for (const m of TRAINING_MODULES) recordVolunteerTraining(db, userId, m, "test");
  recordIdentityVerification(db, userId, "coordinator_video_call", "test");
  const token = createSession(db, userId);
  db.close();
  return { auth: { authorization: `Bearer ${token}` }, userId, email };
}
const grantRole = (userId, role) =>
  req(`/api/volunteer-admin/roles/${userId}`, { method: "POST", headers: adminToken, body: JSON.stringify({ role }) });

// Seed práce: čekající podnět + otevřený ticket.
{
  const db = new DatabaseSync(dbPath);
  db.prepare("INSERT INTO feedback (text, contact, publish_consent, status) VALUES (?, ?, 1, 'pending')")
    .run("Podnět pro matici rolí.", "rodic@example.cz");
  db.prepare("INSERT INTO tickets (name, email, category, message, status) VALUES (?, ?, 'bug', ?, 'new')")
    .run("Rodič", "rodic@example.cz", "Ticket pro matici rolí, prosím o pomoc.");
  db.close();
}

const ROLES = ["volunteer", "reviewer", "editor", "moderator", "admin"];
const users = {};
for (const role of ROLES) {
  users[role] = await register(`${role}@example.cz`);
  assert.equal((await grantRole(users[role].userId, role)).status, 200, role);
}

// Očekávaná matice: [cesta, metoda, tělo, role s přístupem]
const MATRIX = [
  ["/api/volunteer-admin/dashboard", "GET", null, ROLES],
  ["/api/volunteer-admin/comms/rooms", "GET", null, ROLES],
  ["/api/volunteer-admin/feedback", "GET", null, ["reviewer", "editor", "moderator", "admin"]],
  ["/api/volunteer-admin/tickets", "GET", null, ["moderator", "admin"]],
  ["/api/volunteer-admin/comms/reports", "GET", null, ["moderator", "admin"]],
  ["/api/volunteer-admin/agreements/pending", "GET", null, ["admin"]],
  ["/api/volunteer-admin/roles", "GET", null, ["admin"]],
  ["/api/volunteer-admin/audit", "GET", null, ["admin"]],
];

test("matice rolí: každá role vidí jen svou práci, ostatní 403", async () => {
  for (const [path, method, body, allowed] of MATRIX) {
    for (const role of ROLES) {
      const res = await req(path, { method, headers: users[role].auth, body: body ?? undefined });
      if (allowed.includes(role)) {
        assert.equal(res.status, 200, `${role} ${path}`);
      } else {
        assert.equal(res.status, 403, `${role} ${path} musí být 403, je ${res.status}`);
        assert.equal(res.body.code, "permission_denied", `${role} ${path}`);
      }
    }
  }
});

test("akce podle role: rozhodování/mazání podnětů a stav ticketů", async () => {
  // reviewer podnět jen čte, nerozhoduje ani nemaže.
  assert.equal((await req("/api/volunteer-admin/feedback/1/approve",
    { method: "POST", headers: users.reviewer.auth, body: "{}" })).status, 403);
  assert.equal((await req("/api/volunteer-admin/feedback/1",
    { method: "DELETE", headers: users.editor.auth, body: "{}" })).status, 403);
  // editor rozhoduje (zamítne seed podnět), moderator pak nemaže vyřízený? maže smí.
  assert.equal((await req("/api/volunteer-admin/feedback/1/reject",
    { method: "POST", headers: users.editor.auth, body: "{}" })).status, 200);
  // tickety: editor ani reviewer stav nemění, moderator ano.
  assert.equal((await req("/api/volunteer-admin/tickets/1/status",
    { method: "POST", headers: users.editor.auth, body: JSON.stringify({ status: "in_progress" }) })).status, 403);
  assert.equal((await req("/api/volunteer-admin/tickets/1/status",
    { method: "POST", headers: users.moderator.auth, body: JSON.stringify({ status: "in_progress" }) })).status, 200);
  // oznámení jen admin dobrovolníků.
  assert.equal((await req("/api/volunteer-admin/comms/rooms/oznameni/messages",
    { method: "POST", headers: users.moderator.auth, body: JSON.stringify({ body: "Oznámení moderátora." }) })).status, 403);
  assert.equal((await req("/api/volunteer-admin/comms/rooms/oznameni/messages",
    { method: "POST", headers: users.admin.auth, body: JSON.stringify({ body: "Oznámení administrátora dobrovolníků." }) })).status, 201);
});

test("žádná role nevidí účty, přepínače, licence, profily ani hovory", async () => {
  const forbidden = [
    "/api/admin/users",
    "/api/admin/features",
    "/api/admin/licenses",
    "/api/admin/call-log-reports",
    "/api/admin/organizations",
    "/api/admin/license-requests",
    "/api/control-admin/overview",
    "/api/control-admin/users",
    "/api/control-admin/tickets",
    "/api/control-admin/audit",
    "/api/control-admin/settings",
    "/api/tickets",
    "/api/feedback/pending",
  ];
  for (const role of ROLES) {
    for (const path of forbidden) {
      const res = await req(path, { headers: users[role].auth });
      assert.ok([401, 403].includes(res.status), `${role} ${path} = ${res.status}`);
    }
    // Přes Control proxy (servisní token + id dobrovolníka) totéž.
    const viaControl = await req("/api/control-admin/users", {
      headers: { ...service, "x-volunteer-user-id": String(users[role].userId) },
    });
    assert.equal(viaControl.status, 403, `${role} přes Control`);
    const viaControlTickets = await req("/api/volunteer-admin/tickets", {
      headers: { ...service, "x-volunteer-user-id": String(users[role].userId) },
    });
    assert.equal(viaControlTickets.status,
      ["moderator", "admin"].includes(role) ? 200 : 403, `${role} tickety přes Control`);
  }
});

test("dashboard a /me: jen povolené oblasti a vlastní oprávnění", async () => {
  const dash = await req("/api/volunteer-admin/dashboard", { headers: users.volunteer.auth });
  assert.equal(dash.status, 200);
  assert.deepEqual(Object.keys(dash.body.counts).sort(), ["tasksMineOpen", "tasksUnassignedOpen"],
    "volunteer vidí jen počty vlastních úkolů, ne podnětů/ticketů/smluv");
  const dashReviewer = await req("/api/volunteer-admin/dashboard", { headers: users.reviewer.auth });
  assert.ok("feedbackPending" in dashReviewer.body.counts);
  assert.ok(!("ticketsNew" in dashReviewer.body.counts));
  assert.ok(!("volunteerAgreementsPending" in dashReviewer.body.counts));
  const dashAdmin = await req("/api/volunteer-admin/dashboard", { headers: users.admin.auth });
  assert.ok("ticketsNew" in dashAdmin.body.counts);
  assert.ok("volunteerAgreementsPending" in dashAdmin.body.counts);

  const me = await req("/api/volunteer-admin/me", { headers: users.reviewer.auth });
  assert.deepEqual(me.body.permissions,
    ["dashboard.read", "comms.read", "comms.write", "feedback.read",
     "tasks.read", "tasks.update", "feedback.review", "profile.read",
     "content.read", "content.review"]);
  assert.deepEqual(me.body.permissionCatalog.map((p) => p.key).sort(),
    [...me.body.permissions].sort(), "katalog jen vlastní oprávnění");
  assert.deepEqual(Object.keys(me.body.rolePermissions), ["reviewer"]);
  assert.deepEqual(me.body.roles, ["reviewer"]);
});

test("individuální oprávnění: grant otevře jen danou oblast, revoke zavře", async () => {
  const user = users.volunteer;
  assert.equal((await req("/api/volunteer-admin/feedback", { headers: user.auth })).status, 403);
  const grant = await req(`/api/volunteer-admin/roles/${user.userId}/permissions`, {
    method: "POST", headers: adminToken,
    body: JSON.stringify({ permission: "feedback.read", effect: "grant" }),
  });
  assert.equal(grant.status, 200);
  assert.equal((await req("/api/volunteer-admin/feedback", { headers: user.auth })).status, 200);
  // Grant čtení podnětů neotevře tickety ani rozhodování.
  assert.equal((await req("/api/volunteer-admin/tickets", { headers: user.auth })).status, 403);
  assert.equal((await req("/api/volunteer-admin/feedback/1/approve",
    { method: "POST", headers: user.auth, body: "{}" })).status, 403);
  const revoke = await req(`/api/volunteer-admin/roles/${user.userId}/permissions`, {
    method: "POST", headers: adminToken,
    body: JSON.stringify({ permission: "feedback.read", effect: "reset" }),
  });
  assert.equal(revoke.status, 200);
  assert.equal((await req("/api/volunteer-admin/feedback", { headers: user.auth })).status, 403);
  // Správní oprávnění ani oprávnění mimo katalog přidat nejde.
  for (const perm of ["roles.manage", "agreements.decide", "audit.read",
                      "features.toggle", "licenses.manage", "users.read", "call_logs.read"]) {
    const res = await req(`/api/volunteer-admin/roles/${user.userId}/permissions`, {
      method: "POST", headers: adminToken,
      body: JSON.stringify({ permission: perm, effect: "grant" }),
    });
    assert.ok([400, 403].includes(res.status), `${perm} = ${res.status}`);
  }
});
