/**
 * Testy plnohodnotného Synthesis Controlu (15. 12. 2026):
 * úzký whitelist /api/control-admin/* jen pro administrátora
 * Controlu (servisní token bez identity dobrovolníka) nebo
 * backend admina. Dobrovolník sem nesmí, žádný endpoint na
 * dětské profily/hovory/sync, destruktivní akce jen s confirm,
 * každá mutace i čtení osobních seznamů v auditu bez obsahu,
 * nastavení bez hodnot tajemství.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-control-admin-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-control";
process.env.VOLUNTEER_SERVICE_TOKEN = "test-control-service-token-0123456789abcdef";
process.env.CONTROL_BASE_URL = "";

const { createApp } = await import("./server.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
const service = {
  "x-volunteer-service-token": "test-control-service-token-0123456789abcdef",
  "x-control-admin-email": "admin@example.cz",
};
const adminToken = { "x-admin-token": "test-admin-token-control" };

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

// Seed: admin + rodič + neověřený účet, ticket, podnět.
const now = new Date().toISOString().slice(0, 19).replace("T", " ");
dbRun("INSERT INTO users (email, password_hash, role, email_verified_at, created_at, usage_types) VALUES (?, 'x', 'admin', ?, ?, '[\"home\"]')",
  "admin@example.cz", now, now);
dbRun("INSERT INTO users (email, password_hash, role, email_verified_at, created_at, usage_types) VALUES (?, 'x', 'user', ?, ?, '[\"home\"]')",
  "rodic@example.cz", now, now);
dbRun("INSERT INTO users (email, password_hash, role, email_verified_at, created_at) VALUES (?, 'x', 'user', NULL, ?)",
  "neovereny@example.cz", now);
dbRun("INSERT INTO tickets (name, email, category, message, status) VALUES (?, ?, 'bug', ?, 'new')",
  "Rodič", "rodic@example.cz", "V tréninku nejde odeslat odpověď na adresu.");
dbRun("INSERT INTO feedback (text, contact, publish_consent, status) VALUES (?, ?, 1, 'pending')",
  "Prosím o pomalejší tempo otázek.", "rodic@example.cz");
// Vlákno ticketu (etapa 3): interní poznámka + odeslaná odpověď.
dbRun(`INSERT INTO ticket_notes (ticket_id, author_id, author_role, kind, body, email_sent)
       VALUES (1, 1, 'admin', 'note', 'Interní poznámka k ticketu.', 0),
              (1, 1, 'admin', 'reply', 'Odpověď odeslaná rodiči.', 1)`);

test("RBAC: bez tokenu 401, špatný token 401, dobrovolník s id 403", async () => {
  assert.equal((await req("/api/control-admin/overview")).status, 401);
  assert.equal((await req("/api/control-admin/overview", {
    headers: { "x-volunteer-service-token": "spatny-token-spatny-token-spatny-123456" },
  })).status, 401);
  const vol = await req("/api/control-admin/users", {
    headers: { ...service, "x-volunteer-user-id": "2" },
  });
  assert.equal(vol.status, 403);
  assert.equal(vol.body.code, "permission_denied");
  // Servisní token i backend admin token projdou.
  assert.equal((await req("/api/control-admin/overview", { headers: service })).status, 200);
  assert.equal((await req("/api/control-admin/overview", { headers: adminToken })).status, 200);
});

test("overview: jen počty a verze, žádná osobní data", async () => {
  const { status, body } = await req("/api/control-admin/overview", { headers: service });
  assert.equal(status, 200);
  assert.equal(body.counts.usersTotal, 3);
  assert.equal(body.counts.ticketsNew, 1);
  assert.equal(body.counts.ticketsUnassigned, 1);
  assert.equal(body.counts.feedbackPending, 1);
  assert.equal(body.counts.feedbackApproved, 0);
  assert.equal(body.counts.feedbackRejected, 0);
  assert.ok(body.version);
  const raw = JSON.stringify(body);
  assert.ok(!raw.includes("rodic@example.cz"), "overview nesmí nést e-maily");
  assert.ok(!raw.includes("test-control-service-token"), "overview nesmí nést token");
});

test("users: minimální pole, filtry a hledání, audit čtení", async () => {
  const all = await req("/api/control-admin/users", { headers: service });
  assert.equal(all.status, 200);
  assert.equal(all.body.users.length, 3);
  const rodic = all.body.users.find((u) => u.email === "rodic@example.cz");
  assert.deepEqual(Object.keys(rodic).sort(),
    ["createdAt", "email", "emailVerified", "id", "role", "usageTypes", "volunteerRole"].sort());
  assert.deepEqual(rodic.usageTypes, ["home"]);
  const unverified = await req("/api/control-admin/users?verified=no", { headers: service });
  assert.deepEqual(unverified.body.users.map((u) => u.email), ["neovereny@example.cz"]);
  const search = await req("/api/control-admin/users?q=rodic", { headers: service });
  assert.equal(search.body.users.length, 1);
  const audit = dbGet(
    "SELECT actor, action FROM admin_audit_log WHERE action = 'control.users.read' ORDER BY id DESC LIMIT 1",
  );
  assert.equal(audit.actor, "control:admin@example.cz");
});

test("role: bez confirm 409, neověřený admin 409, poslední admin 409, platná změna + audit", async () => {
  const noConfirm = await req("/api/control-admin/users/2/role", {
    method: "POST", headers: service, body: JSON.stringify({ role: "admin" }),
  });
  assert.equal(noConfirm.status, 409);
  assert.equal(noConfirm.body.code, "confirmation_required");

  const unverified = await req("/api/control-admin/users/3/role", {
    method: "POST", headers: service, body: JSON.stringify({ role: "admin", confirm: true }),
  });
  assert.equal(unverified.status, 409);
  assert.equal(unverified.body.code, "email_not_verified");

  const lastAdmin = await req("/api/control-admin/users/1/role", {
    method: "POST", headers: service, body: JSON.stringify({ role: "user", confirm: true }),
  });
  assert.equal(lastAdmin.status, 409);

  const ok = await req("/api/control-admin/users/2/role", {
    method: "POST", headers: service, body: JSON.stringify({ role: "admin", confirm: true }),
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.role, "admin");
  const audit = dbGet(
    "SELECT actor, detail FROM admin_audit_log WHERE action = 'control.user.role' ORDER BY id DESC LIMIT 1",
  );
  assert.equal(audit.actor, "control:admin@example.cz");
  assert.equal(audit.detail, "admin");
  // Zpět na user (už nejsou poslední admin).
  const back = await req("/api/control-admin/users/2/role", {
    method: "POST", headers: service, body: JSON.stringify({ role: "user", confirm: true }),
  });
  assert.equal(back.status, 200);
});

test("etapa 4: přiřazení ticketu jen oprávněnému dospělému, přehled a audit", async () => {
  // Druhý ticket jen pro přiřazení, ať původní testy běží dál.
  dbRun("INSERT INTO tickets (name, email, category, message, status) VALUES (?, ?, 'question', ?, 'new')",
    "Rodič", "rodic@example.cz", "Dotaz k přiřazení ticketu.");
  const id = dbGet("SELECT MAX(id) AS id FROM tickets").id;

  // Řešitelé: jen systémový admin; rodič bez role ani
  // neověřený účet v seznamu nejsou.
  const assignees = await req("/api/control-admin/ticket-assignees", { headers: service });
  assert.equal(assignees.status, 200);
  assert.deepEqual(assignees.body.assignees.map((a) => a.email), ["admin@example.cz"]);
  assert.equal(assignees.body.assignees[0].volunteerRole, "admin");

  // Nepřehledné id nestačí: rodič (2) i neověřený (3) odmítnuti,
  // stejně i přes dobrovolnickou cestu přiřazení.
  for (const badId of [2, 3, 999]) {
    const bad = await req(`/api/control-admin/tickets/${id}/assign`, {
      method: "POST", headers: service, body: JSON.stringify({ assigneeId: badId }),
    });
    assert.equal(bad.status, 409, `assignee ${badId}`);
    assert.equal(bad.body.code, "assignee_not_eligible");
  }
  const badVolunteer = await req(`/api/volunteer-admin/tickets/${id}/assign`, {
    method: "POST", headers: service, body: JSON.stringify({ assigneeId: 2 }),
  });
  assert.equal(badVolunteer.status, 409);
  assert.equal(badVolunteer.body.code, "assignee_not_eligible");
  assert.equal(dbGet("SELECT assigned_to AS a FROM tickets WHERE id = ?", id).a, null);

  // Platné přiřazení adminovi: nový ticket přejde do řešení,
  // seznam nese e-mail řešitele a filtr nepřiřazených ho skryje.
  const ok = await req(`/api/control-admin/tickets/${id}/assign`, {
    method: "POST", headers: service, body: JSON.stringify({ assigneeId: 1 }),
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.ticket.assignedTo, 1);
  assert.equal(ok.body.ticket.assignedEmail, "admin@example.cz");
  assert.equal(ok.body.ticket.status, "in_progress");
  const unassigned = await req("/api/control-admin/tickets?assigned=unassigned", { headers: service });
  assert.ok(!unassigned.body.tickets.some((t) => t.id === id));
  const assigned = await req("/api/control-admin/tickets?assigned=assigned", { headers: service });
  assert.equal(assigned.body.tickets.find((t) => t.id === id)?.assignedEmail, "admin@example.cz");
  const overview = await req("/api/control-admin/overview", { headers: service });
  assert.equal(overview.body.counts.ticketsUnassigned, 1); // původní ticket

  // Zrušení přiřazení a audit bez kontaktu i obsahu.
  const clear = await req(`/api/control-admin/tickets/${id}/assign`, {
    method: "POST", headers: service, body: JSON.stringify({ assigneeId: null }),
  });
  assert.equal(clear.status, 200);
  assert.equal(clear.body.ticket.assignedTo, null);
  const audit = dbGet(
    "SELECT actor, detail FROM admin_audit_log WHERE action = 'control.ticket.assign' ORDER BY id DESC LIMIT 1",
  );
  assert.equal(audit.actor, "control:admin@example.cz");
  assert.equal(audit.detail, "none");
  const assignAudits = dbGet(
    "SELECT GROUP_CONCAT(COALESCE(detail, '') || COALESCE(target, '')) AS s FROM admin_audit_log WHERE action LIKE 'control.ticket.%'",
  );
  assert.ok(!assignAudits.s.includes("rodic@example.cz"));
  assert.ok(!assignAudits.s.includes("přiřazení ticketu"));

  // Vyřízený ticket přiřadit nejde; úklid testovacího ticketu.
  await req(`/api/control-admin/tickets/${id}/status`, {
    method: "POST", headers: service, body: JSON.stringify({ status: "resolved" }),
  });
  const resolvedAssign = await req(`/api/control-admin/tickets/${id}/assign`, {
    method: "POST", headers: service, body: JSON.stringify({ assigneeId: 1 }),
  });
  assert.equal(resolvedAssign.status, 409);
  assert.equal(resolvedAssign.body.code, "ticket_resolved");
  await req(`/api/control-admin/tickets/${id}`, {
    method: "DELETE", headers: service, body: JSON.stringify({ confirm: true }),
  });
});

test("tickety: seznam vč. filtru, vyřízení smaže e-mail, mazání jen s confirm", async () => {
  const list = await req("/api/control-admin/tickets?status=new", { headers: service });
  assert.equal(list.body.tickets.length, 1);
  const id = list.body.tickets[0].id;
  // Detail ticketu v Controlu nese vlákno (poznámky i odpovědi).
  assert.equal(list.body.tickets[0].notes.length, 2);
  assert.equal(list.body.tickets[0].notes[0].kind, "note");
  assert.equal(list.body.tickets[0].notes[1].kind, "reply");
  assert.equal(list.body.tickets[0].notes[1].emailSent, true);
  assert.ok("assignedTo" in list.body.tickets[0]);

  const noConfirm = await req(`/api/control-admin/tickets/${id}`, {
    method: "DELETE", headers: service, body: JSON.stringify({}),
  });
  assert.equal(noConfirm.status, 409);

  const resolved = await req(`/api/control-admin/tickets/${id}/status`, {
    method: "POST", headers: service, body: JSON.stringify({ status: "resolved" }),
  });
  assert.equal(resolved.status, 200);
  const row = dbGet("SELECT email, status FROM tickets WHERE id = ?", id);
  assert.equal(row.email, null);
  assert.equal(row.status, "resolved");

  const del = await req(`/api/control-admin/tickets/${id}`, {
    method: "DELETE", headers: service, body: JSON.stringify({ confirm: true }),
  });
  assert.equal(del.status, 200);
  const audit = dbGet(
    "SELECT COUNT(*) AS n FROM admin_audit_log WHERE action LIKE 'control.ticket.%'",
  );
  assert.ok(audit.n >= 2);
  // Audit bez obsahu zprávy a bez kontaktu.
  const details = JSON.stringify(dbGet(
    "SELECT GROUP_CONCAT(COALESCE(detail, '') || COALESCE(target, '')) AS s FROM admin_audit_log WHERE action LIKE 'control.%'",
  ));
  assert.ok(!details.includes("rodic@example.cz"));
  assert.ok(!details.includes("tréninku"));
});

test("podněty: kontakt jen u čekajících, schválení smaže kontakt, mazání s confirm", async () => {
  const list = await req("/api/control-admin/feedback?status=pending", { headers: service });
  assert.equal(list.body.feedback.length, 1);
  assert.equal(list.body.feedback[0].contact, "rodic@example.cz");
  const id = list.body.feedback[0].id;

  const approve = await req(`/api/control-admin/feedback/${id}/approve`, {
    method: "POST", headers: service, body: JSON.stringify({}),
  });
  assert.equal(approve.status, 200);
  const after = await req("/api/control-admin/feedback?status=approved", { headers: service });
  assert.equal(after.body.feedback[0].contact, null);

  const noConfirm = await req(`/api/control-admin/feedback/${id}`, {
    method: "DELETE", headers: service, body: JSON.stringify({}),
  });
  assert.equal(noConfirm.status, 409);
  const del = await req(`/api/control-admin/feedback/${id}`, {
    method: "DELETE", headers: service, body: JSON.stringify({ confirm: true }),
  });
  assert.equal(del.status, 200);
});

test("audit a nastavení: filtr, jen bool konfigurace, žádná tajemství", async () => {
  const audit = await req("/api/control-admin/audit?action=control.user", { headers: service });
  assert.equal(audit.status, 200);
  assert.ok(audit.body.audit.length >= 1);
  assert.ok(audit.body.audit.every((a) => a.action.includes("control.user")));

  const settings = await req("/api/control-admin/settings", { headers: service });
  assert.equal(settings.status, 200);
  assert.equal(settings.body.configured.volunteerServiceToken, true);
  assert.equal(settings.body.configured.adminToken, true);
  assert.equal(settings.body.statsSmallCellK, 5);
  const raw = JSON.stringify(settings.body);
  assert.ok(!raw.includes("test-control-service-token"));
  assert.ok(!raw.includes("test-admin-token-control"));
});

test("purge jen s confirm; žádné endpointy na profily/hovory/sync", async () => {
  const noConfirm = await req("/api/control-admin/purge", {
    method: "POST", headers: service, body: JSON.stringify({}),
  });
  assert.equal(noConfirm.status, 409);
  const ok = await req("/api/control-admin/purge", {
    method: "POST", headers: service, body: JSON.stringify({ confirm: true }),
  });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.purged && typeof ok.body.purged === "object");

  for (const path of [
    "/api/control-admin/call-log-reports",
    "/api/control-admin/sync",
    "/api/control-admin/profiles",
    "/api/control-admin/vault",
  ]) {
    assert.equal((await req(path, { headers: service })).status, 404, path);
  }
  // Servisní token dál nedosáhne na requireAdmin endpointy (hovory).
  assert.equal((await req("/api/admin/call-log-reports", { headers: service })).status, 401);
});

test("etapa 7: web-overview read-only seznam stránek a SEO, RBAC a audit", async () => {
  assert.equal((await req("/api/control-admin/web-overview")).status, 401);
  const vol = await req("/api/control-admin/web-overview", {
    headers: { ...service, "x-volunteer-user-id": "2" },
  });
  assert.equal(vol.status, 403);

  const overview = await req("/api/control-admin/web-overview", { headers: service });
  assert.equal(overview.status, 200, JSON.stringify(overview.body).slice(0, 300));
  assert.ok(overview.body.totals.pages >= 70);
  assert.ok(overview.body.totals.pagesCs > 0);
  assert.ok(overview.body.totals.pagesSk > 0);
  assert.ok(overview.body.totals.blocks > 5000);
  assert.ok(overview.body.totals.seoBlocks > 1000);
  assert.ok(overview.body.totals.legalPages > 0);
  assert.ok(overview.body.termsVersion);
  assert.equal(overview.body.seo, null);
  const index = overview.body.pages.find((p) => p.lang === "cs" && p.page === "index");
  assert.ok(index, "index cs v seznamu stránek");
  assert.ok(index.blocks > 0 && index.seoBlocks > 0);
  assert.ok(index.seoTitleStatus);
  assert.ok(index.seoDescriptionStatus);
  const legal = overview.body.pages.find((p) => p.legal);
  assert.ok(legal && legal.legalBlocks > 0);
  // Žádná osobní data v přehledu webu.
  const raw = JSON.stringify(overview.body);
  assert.ok(!raw.includes("rodic@example.cz"));
  assert.ok(!raw.includes("test-control-service-token"));

  const seo = await req("/api/control-admin/web-overview?lang=cs&page=index",
    { headers: service });
  assert.equal(seo.status, 200);
  assert.ok(Array.isArray(seo.body.seo) && seo.body.seo.length > 0);
  const title = seo.body.seo.find((b) => b.selector === "title");
  assert.ok(title && typeof title.value === "string" && title.value.length > 0);
  const description = seo.body.seo.find(
    (b) => b.selector.includes('meta[name="description"]'));
  assert.ok(description);
  assert.ok(seo.body.seo.every((b) => b.lang === "cs" && b.page === "index"));
  // Read-only: zápis přes web-overview neexistuje.
  const post = await req("/api/control-admin/web-overview", {
    method: "POST", headers: service, body: JSON.stringify({}),
  });
  assert.equal(post.status, 404);
  const audit = await req("/api/control-admin/audit?action=control.web.read",
    { headers: service });
  assert.equal(audit.status, 200);
  assert.ok(audit.body.audit.length >= 2);
});
