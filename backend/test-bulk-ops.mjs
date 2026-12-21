/**
 * Hromadné operace v Synthesis Controlu (16. 12. 2026,
 * odložené z etap): výběr více ticketů/podnětů, hromadný
 * stav/přiřazení/rozhodnutí jen podle stejných RBAC
 * oprávnění jako jednotlivé akce, server vyžaduje potvrzení,
 * dávka je atomická (jeden neplatný prvek = nic se nezmění),
 * audit po položkách bez obsahu zpráv a bez kontaktů.
 * Žádné hromadné mazání ani hromadná odpověď e-mailem.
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
import { BULK_MAX_ITEMS, parseBulkRequest } from "./server/bulkOps.mjs";

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-bulk-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-bulk";
process.env.VOLUNTEER_IP_SECRET = "test-ip-secret-bulk-0123456789";
process.env.VOLUNTEER_SERVICE_TOKEN = "test-service-token-bulk-0123456789abcdef";
process.env.CONTROL_BASE_URL = "";

const { createApp } = await import("./server.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
const adminToken = { "x-admin-token": "test-admin-token-bulk" };
const serviceToken = { "x-volunteer-service-token": "test-service-token-bulk-0123456789abcdef" };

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
const post = (path, headers, body) =>
  req(path, { method: "POST", headers, body: JSON.stringify(body) });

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
  post(`/api/volunteer-admin/roles/${userId}`, adminToken, { role });

const ROLES = ["volunteer", "reviewer", "editor", "moderator", "admin"];
const users = {};
for (const role of ROLES) {
  users[role] = await register(`${role}@bulk.example.cz`);
  assert.equal((await grantRole(users[role].userId, role)).status, 200, role);
}
// Druhý moderátor jako cíl přiřazení a neověřený účet bez role.
const moderator2 = await register("moderator2@bulk.example.cz");
assert.equal((await grantRole(moderator2.userId, "moderator")).status, 200);
const plainUser = await register("plain@bulk.example.cz");

function seedTicket(status = "new") {
  const db = new DatabaseSync(dbPath);
  const info = db.prepare(
    "INSERT INTO tickets (name, email, category, message, status) VALUES (?, ?, 'question', ?, ?)",
  ).run("Rodič", "rodic@bulk.example.cz", "Tajný text ticketu, nesmí do auditu.", status);
  db.close();
  return Number(info.lastInsertRowid);
}
function seedFeedback(status = "pending", consent = 1) {
  const db = new DatabaseSync(dbPath);
  const info = db.prepare(
    "INSERT INTO feedback (text, contact, publish_consent, status) VALUES (?, ?, ?, ?)",
  ).run("Tajný text podnětu, nesmí do auditu.", "kontakt@bulk.example.cz", consent, status);
  db.close();
  return Number(info.lastInsertRowid);
}
function ticketRow(id) {
  const db = new DatabaseSync(dbPath);
  const row = db.prepare(
    "SELECT status, email, assigned_to AS assignedTo, resolved_at AS resolvedAt FROM tickets WHERE id = ?",
  ).get(id);
  db.close();
  return row;
}
function feedbackRow(id) {
  const db = new DatabaseSync(dbPath);
  const row = db.prepare("SELECT status, contact FROM feedback WHERE id = ?").get(id);
  db.close();
  return row;
}
function auditRows(action) {
  const db = new DatabaseSync(dbPath);
  const rows = db.prepare(
    "SELECT actor, action, target, detail FROM admin_audit_log WHERE action = ? ORDER BY id",
  ).all(action);
  db.close();
  return rows;
}

test("parseBulkRequest: potvrzení, limit, duplicity, neplatná id", () => {
  assert.equal(BULK_MAX_ITEMS, 50);
  assert.equal(parseBulkRequest({ ids: [1] }).error.code, "confirmation_required");
  assert.equal(parseBulkRequest({ confirm: true, ids: [] }).error.status, 400);
  assert.equal(parseBulkRequest({ confirm: true, ids: "1" }).error.status, 400);
  assert.equal(
    parseBulkRequest({ confirm: true, ids: Array.from({ length: 51 }, (_, i) => i + 1) }).error.code,
    "bulk_too_large");
  assert.equal(parseBulkRequest({ confirm: true, ids: [1, 0] }).error.status, 400);
  assert.equal(parseBulkRequest({ confirm: true, ids: [1, "x"] }).error.status, 400);
  assert.deepEqual(parseBulkRequest({ confirm: true, ids: [3, 3, 1] }).ids, [3, 1]);
});

test("RBAC: hromadné akce jen podle oprávnění jednotlivé akce", async () => {
  const t = seedTicket();
  const f = seedFeedback();
  // volunteer/reviewer nemají tickets.* ani feedback.decide.
  for (const role of ["volunteer", "reviewer"]) {
    assert.equal((await post("/api/volunteer-admin/tickets/bulk-status",
      users[role].auth, { confirm: true, ids: [t], status: "in_progress" })).status, 403, role);
    assert.equal((await post("/api/volunteer-admin/tickets/bulk-assign",
      users[role].auth, { confirm: true, ids: [t] })).status, 403, role);
    assert.equal((await post("/api/volunteer-admin/feedback/bulk-decide",
      users[role].auth, { confirm: true, ids: [f], action: "reject" })).status, 403, role);
  }
  // editor smí rozhodovat podněty, ale ne tickety.
  assert.equal((await post("/api/volunteer-admin/tickets/bulk-status",
    users.editor.auth, { confirm: true, ids: [t], status: "in_progress" })).status, 403);
  assert.equal((await post("/api/volunteer-admin/feedback/bulk-decide",
    users.editor.auth, { confirm: true, ids: [f], action: "reject" })).status, 200);
  // Bez přihlášení nic.
  assert.equal((await post("/api/volunteer-admin/tickets/bulk-status",
    {}, { confirm: true, ids: [t], status: "in_progress" })).status, 401);
  assert.equal(ticketRow(t).status, "new");
});

test("hromadný stav ticketů: potvrzení, atomická dávka, vyřízení maže e-mail, audit bez obsahu", async () => {
  const a = seedTicket();
  const b = seedTicket();
  // Bez potvrzení server odmítá a nic nemění.
  const noConfirm = await post("/api/volunteer-admin/tickets/bulk-status",
    users.moderator.auth, { ids: [a, b], status: "resolved" });
  assert.equal(noConfirm.status, 409);
  assert.equal(noConfirm.body.code, "confirmation_required");
  assert.equal(ticketRow(a).status, "new");
  // Neplatný stav.
  assert.equal((await post("/api/volunteer-admin/tickets/bulk-status",
    users.moderator.auth, { confirm: true, ids: [a], status: "smazat" })).status, 400);
  // Neexistující id odmítne celou dávku, platný ticket se nezmění.
  const mixed = await post("/api/volunteer-admin/tickets/bulk-status",
    users.moderator.auth, { confirm: true, ids: [a, 999999], status: "in_progress" });
  assert.equal(mixed.status, 409);
  assert.equal(mixed.body.code, "bulk_rejected");
  assert.deepEqual(mixed.body.invalidIds, [{ id: 999999, reason: "not_found" }]);
  assert.equal(ticketRow(a).status, "new");
  // Platná dávka vč. duplicity.
  const ok = await post("/api/volunteer-admin/tickets/bulk-status",
    users.moderator.auth, { confirm: true, ids: [a, b, a], status: "resolved" });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body.updatedIds, [a, b]);
  assert.equal(ok.body.count, 2);
  for (const id of [a, b]) {
    const row = ticketRow(id);
    assert.equal(row.status, "resolved");
    assert.equal(row.email, null);
    assert.ok(row.resolvedAt);
  }
  const audit = auditRows("volunteer.ticket.bulk_status");
  assert.equal(audit.length, 2);
  for (const row of audit) {
    assert.match(row.target, /^ticket:\d+$/);
    assert.equal(row.detail, "resolved");
    assert.ok(!JSON.stringify(row).includes("Tajný"));
    assert.ok(!JSON.stringify(row).includes("rodic@bulk"));
  }
});

test("hromadné přiřazení: sobě, jinému jen tasks.assign, neoprávněný řešitel a vyřízený ticket odmítnuty", async () => {
  const a = seedTicket();
  const b = seedTicket("in_progress");
  const resolved = seedTicket("resolved");
  // Moderátor přiřadí sobě (výchozí), nový ticket se posune na v řešení.
  const self = await post("/api/volunteer-admin/tickets/bulk-assign",
    users.moderator.auth, { confirm: true, ids: [a, b] });
  assert.equal(self.status, 200);
  assert.equal(ticketRow(a).assignedTo, users.moderator.userId);
  assert.equal(ticketRow(a).status, "in_progress");
  assert.equal(ticketRow(b).assignedTo, users.moderator.userId);
  // Jinému oprávněnému řešiteli (moderátor má tasks.assign).
  const other = await post("/api/volunteer-admin/tickets/bulk-assign",
    users.moderator.auth, { confirm: true, ids: [a, b], assigneeId: moderator2.userId });
  assert.equal(other.status, 200);
  assert.equal(ticketRow(a).assignedTo, moderator2.userId);
  // Neoprávněný řešitel (účet bez role) — dávka se neprovede.
  const ineligible = await post("/api/volunteer-admin/tickets/bulk-assign",
    users.moderator.auth, { confirm: true, ids: [a], assigneeId: plainUser.userId });
  assert.equal(ineligible.status, 409);
  assert.equal(ineligible.body.code, "assignee_not_eligible");
  assert.equal(ticketRow(a).assignedTo, moderator2.userId);
  // Vyřízený ticket v dávce odmítne celou dávku.
  const withResolved = await post("/api/volunteer-admin/tickets/bulk-assign",
    users.moderator.auth, { confirm: true, ids: [a, resolved], assigneeId: null });
  assert.equal(withResolved.status, 409);
  assert.deepEqual(withResolved.body.invalidIds, [{ id: resolved, reason: "already_resolved" }]);
  assert.equal(ticketRow(a).assignedTo, moderator2.userId);
  // Zrušení přiřazení.
  const unassign = await post("/api/volunteer-admin/tickets/bulk-assign",
    users.moderator.auth, { confirm: true, ids: [a, b], assigneeId: null });
  assert.equal(unassign.status, 200);
  assert.equal(ticketRow(a).assignedTo, null);
  const audit = auditRows("volunteer.ticket.bulk_assign");
  assert.ok(audit.length >= 6);
  for (const row of audit) assert.ok(!JSON.stringify(row).includes("Tajný"));
});

test("hromadné rozhodnutí podnětů: jen čekající, kontakt se maže, atomická dávka", async () => {
  const a = seedFeedback("pending", 1);
  const b = seedFeedback("pending", 0);
  const done = seedFeedback("approved", 1);
  // Už vyřízený v dávce odmítne celek.
  const mixed = await post("/api/volunteer-admin/feedback/bulk-decide",
    users.editor.auth, { confirm: true, ids: [a, done], action: "approve" });
  assert.equal(mixed.status, 409);
  assert.deepEqual(mixed.body.invalidIds, [{ id: done, reason: "not_pending" }]);
  assert.equal(feedbackRow(a).status, "pending");
  assert.ok(feedbackRow(a).contact);
  // Neplatná akce.
  assert.equal((await post("/api/volunteer-admin/feedback/bulk-decide",
    users.editor.auth, { confirm: true, ids: [a], action: "delete" })).status, 400);
  const ok = await post("/api/volunteer-admin/feedback/bulk-decide",
    users.editor.auth, { confirm: true, ids: [a, b], action: "approve" });
  assert.equal(ok.status, 200);
  for (const id of [a, b]) {
    assert.equal(feedbackRow(id).status, "approved");
    assert.equal(feedbackRow(id).contact, null);
  }
  // Veřejně jen schválený se souhlasem, bez kontaktu a bez textu bez souhlasu.
  const pub = await req("/api/feedback");
  const texts = pub.body.feedback.map((f) => f.id);
  assert.ok(texts.includes(a));
  assert.ok(!texts.includes(b));
  const audit = auditRows("volunteer.feedback.bulk_approve");
  assert.equal(audit.length, 2);
  for (const row of audit) {
    assert.ok(!JSON.stringify(row).includes("Tajný"));
    assert.ok(!JSON.stringify(row).includes("kontakt@bulk"));
  }
});

test("Control admin plocha: bulk jen pro admina, dobrovolník odmítnut, audit bez obsahu", async () => {
  const a = seedTicket();
  const b = seedTicket();
  const f = seedFeedback();
  // Dobrovolnická session do control-admin nesmí.
  assert.equal((await post("/api/control-admin/tickets/bulk-status",
    { ...serviceToken, "x-volunteer-user-id": String(users.moderator.userId) },
    { confirm: true, ids: [a], status: "in_progress" })).status, 403);
  assert.equal((await post("/api/control-admin/tickets/bulk-status",
    users.moderator.auth, { confirm: true, ids: [a], status: "in_progress" })).status, 403);
  const status = await post("/api/control-admin/tickets/bulk-status",
    { ...serviceToken, "x-control-admin-email": "spravce@bulk.example.cz" },
    { confirm: true, ids: [a, b], status: "in_progress" });
  assert.equal(status.status, 200);
  const assign = await post("/api/control-admin/tickets/bulk-assign",
    serviceToken, { confirm: true, ids: [a, b], assigneeId: moderator2.userId });
  assert.equal(assign.status, 200);
  assert.equal(ticketRow(a).assignedTo, moderator2.userId);
  const decide = await post("/api/control-admin/feedback/bulk-decide",
    serviceToken, { confirm: true, ids: [f], action: "reject" });
  assert.equal(decide.status, 200);
  assert.equal(feedbackRow(f).status, "rejected");
  assert.equal(feedbackRow(f).contact, null);
  for (const action of ["control.ticket.bulk_status", "control.ticket.bulk_assign", "control.feedback.bulk_reject"]) {
    const audit = auditRows(action);
    assert.ok(audit.length >= 1, action);
    for (const row of audit) {
      assert.ok(!JSON.stringify(row).includes("Tajný"), action);
      assert.ok(!JSON.stringify(row).includes("rodic@bulk"), action);
    }
  }
  assert.equal(auditRows("control.ticket.bulk_status")[0].actor, "control:spravce@bulk.example.cz");
});

test("žádné hromadné mazání ani hromadná odpověď neexistují", async () => {
  const t = seedTicket();
  for (const path of [
    "/api/volunteer-admin/tickets/bulk-delete",
    "/api/volunteer-admin/tickets/bulk-reply",
    "/api/volunteer-admin/feedback/bulk-delete",
    "/api/control-admin/tickets/bulk-delete",
    "/api/control-admin/feedback/bulk-delete",
  ]) {
    const headers = path.includes("control-admin") ? serviceToken : users.admin.auth;
    const res = await post(path, headers, { confirm: true, ids: [t] });
    assert.equal(res.status, 404, path);
  }
  assert.ok(ticketRow(t));
});
