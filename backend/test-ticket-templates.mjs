/**
 * Šablony odpovědí podpory (16. 12. 2026): základní CZ+SK
 * šablony, RBAC nejmenší přístup (použití jen tickets.reply,
 * správa jen vyšší role tickets.templates.manage / Control
 * admin), žádné osobní údaje ani neobecné placeholdery,
 * audit mutací i použití bez obsahu zpráv, odpověď dál jen
 * dospělému odesílateli ticketu přes systém.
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
import {
  DEFAULT_TICKET_TEMPLATES,
  renderTicketTemplate,
  validateTicketTemplate,
} from "./server/ticketTemplates.mjs";
import {
  VOLUNTEER_PERMISSIONS,
  permissionCatalogEntry,
} from "./server/volunteerAdmin.mjs";

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-tpl-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-tpl";
process.env.VOLUNTEER_IP_SECRET = "test-ip-secret-tpl-0123456789abcdef";
process.env.VOLUNTEER_SERVICE_TOKEN = "test-service-token-tpl-0123456789abcdef";
process.env.CONTROL_BASE_URL = "";

const { createApp } = await import("./server.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
const adminToken = { "x-admin-token": "test-admin-token-tpl" };
const serviceToken = { "x-volunteer-service-token": "test-service-token-tpl-0123456789abcdef" };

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

let ticketId;
{
  const db = new DatabaseSync(dbPath);
  const info = db.prepare(
    "INSERT INTO tickets (name, email, category, message, status) VALUES (?, ?, 'question', ?, 'new')",
  ).run("Rodič", "rodic@example.cz", "Dotaz rodiče, prosím o odpověď.");
  ticketId = Number(info.lastInsertRowid);
  db.close();
}

const ROLES = ["volunteer", "reviewer", "editor", "moderator", "admin"];
const users = {};
for (const role of ROLES) {
  users[role] = await register(`${role}@tpl.example.cz`);
  assert.equal((await grantRole(users[role].userId, role)).status, 200, role);
}

test("katalog: správa šablon jen admin, individuálně ne-adminovi přidat nelze", () => {
  const entry = permissionCatalogEntry("tickets.templates.manage");
  assert.ok(entry);
  assert.equal(entry.adminOnlyGrant, true);
  assert.equal(entry.identityVerification, true);
  for (const role of ROLES) {
    assert.equal(
      VOLUNTEER_PERMISSIONS[role].includes("tickets.templates.manage"),
      role === "admin", role);
    assert.equal(
      VOLUNTEER_PERMISSIONS[role].includes("tickets.reply"),
      role === "moderator" || role === "admin", role);
  }
});

test("základní šablony CZ+SK: 4 druhy × 2 jazyky, bez osobních údajů a zdravotních tvrzení", async () => {
  assert.equal(DEFAULT_TICKET_TEMPLATES.length, 8);
  const slugs = [...new Set(DEFAULT_TICKET_TEMPLATES.map((t) => t.slug))].sort();
  assert.deepEqual(slugs, ["odborna-revize-ceka", "prijeti-podnetu", "prosba-o-upresneni", "vyreseno"]);
  for (const t of DEFAULT_TICKET_TEMPLATES) {
    assert.ok(!validateTicketTemplate(t).error, `${t.slug}/${t.lang}`);
    assert.ok(t.body.includes("{{cislo_ticketu}}"));
  }
  const res = await req("/api/volunteer-admin/ticket-templates", { headers: users.moderator.auth });
  assert.equal(res.status, 200);
  assert.equal(res.body.canManage, false);
  assert.equal(res.body.templates.length, 8);
  assert.deepEqual(
    [...new Set(res.body.templates.map((t) => t.lang))].sort(), ["cs", "sk"]);
  assert.ok(res.body.templates.every((t) => t.active));
});

test("RBAC čtení/použití: bez tickets.reply šablony nevidí", async () => {
  for (const role of ["volunteer", "reviewer", "editor"]) {
    const res = await req("/api/volunteer-admin/ticket-templates", { headers: users[role].auth });
    assert.equal(res.status, 403, role);
  }
  assert.equal((await req("/api/volunteer-admin/ticket-templates")).status, 401);
  const admin = await req("/api/volunteer-admin/ticket-templates", { headers: users.admin.auth });
  assert.equal(admin.status, 200);
  assert.equal(admin.body.canManage, true);
});

test("RBAC správa: moderator zakládat/upravovat/archivovat nesmí, admin ano", async () => {
  const payload = {
    slug: "testovaci-sablona", lang: "cs", title: "Testovací šablona",
    body: "Dobrý den,\nděkujeme za zprávu (ticket č. {{cislo_ticketu}}).\n\nS pozdravem\ntým {{nazev_aplikace}}",
  };
  for (const role of ["volunteer", "reviewer", "editor", "moderator"]) {
    const res = await req("/api/volunteer-admin/ticket-templates", {
      method: "POST", headers: users[role].auth, body: JSON.stringify(payload),
    });
    assert.equal(res.status, 403, role);
  }
  const created = await req("/api/volunteer-admin/ticket-templates", {
    method: "POST", headers: users.admin.auth, body: JSON.stringify(payload),
  });
  assert.equal(created.status, 201);
  const id = created.body.template.id;

  // Duplicitní slug+lang odmítnut.
  assert.equal((await req("/api/volunteer-admin/ticket-templates", {
    method: "POST", headers: users.admin.auth, body: JSON.stringify(payload),
  })).status, 409);

  // Moderator nesmí upravit ani archivovat.
  assert.equal((await req(`/api/volunteer-admin/ticket-templates/${id}`, {
    method: "PATCH", headers: users.moderator.auth,
    body: JSON.stringify({ title: "Změněný název" }),
  })).status, 403);
  assert.equal((await req(`/api/volunteer-admin/ticket-templates/${id}/archive`, {
    method: "POST", headers: users.moderator.auth, body: "{}",
  })).status, 403);

  const edited = await req(`/api/volunteer-admin/ticket-templates/${id}`, {
    method: "PATCH", headers: users.admin.auth,
    body: JSON.stringify({ title: "Upravená testovací šablona" }),
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.template.title, "Upravená testovací šablona");

  // Archivace: moderator ji přestane vidět, admin ji vidí jako archivovanou.
  assert.equal((await req(`/api/volunteer-admin/ticket-templates/${id}/archive`, {
    method: "POST", headers: users.admin.auth, body: "{}",
  })).status, 200);
  const modList = await req("/api/volunteer-admin/ticket-templates", { headers: users.moderator.auth });
  assert.ok(!modList.body.templates.some((t) => t.id === id));
  const adminList = await req("/api/volunteer-admin/ticket-templates", { headers: users.admin.auth });
  assert.equal(adminList.body.templates.find((t) => t.id === id).active, false);

  // Obnovení.
  assert.equal((await req(`/api/volunteer-admin/ticket-templates/${id}/restore`, {
    method: "POST", headers: users.admin.auth, body: "{}",
  })).status, 200);
  const modList2 = await req("/api/volunteer-admin/ticket-templates", { headers: users.moderator.auth });
  assert.ok(modList2.body.templates.some((t) => t.id === id));
});

test("individuální grant správy šablon ne-adminovi je odmítnut", async () => {
  const res = await req(`/api/volunteer-admin/roles/${users.moderator.userId}/permissions`, {
    method: "POST", headers: adminToken,
    body: JSON.stringify({ permission: "tickets.templates.manage", effect: "grant" }),
  });
  assert.notEqual(res.status, 200);
});

test("validace: osobní údaje a neobecné placeholdery odmítnuty", async () => {
  const bad = [
    { slug: "x-email", lang: "cs", title: "S e-mailem", body: "Dobrý den, napište nám na podporu@example.cz prosím." },
    { slug: "x-telefon", lang: "cs", title: "S telefonem", body: "Dobrý den, zavolejte na 777 000 111 prosím." },
    { slug: "x-placeholder", lang: "cs", title: "Se jménem", body: "Dobrý den {{jmeno_odesilatele}}, děkujeme za zprávu." },
    { slug: "x-dite", lang: "sk", title: "S dieťaťom", body: "Dobrý deň, o dieťati {{meno_dietata}} vám napíšeme." },
    { slug: "Špatný kód", lang: "cs", title: "Špatný kód", body: "Dobrý den, děkujeme za vaši zprávu." },
    { slug: "x-jazyk", lang: "en", title: "Wrong lang", body: "Hello, thank you for your message." },
    { slug: "x-kratka", lang: "cs", title: "Krátká", body: "Ahoj." },
  ];
  for (const payload of bad) {
    const res = await req("/api/volunteer-admin/ticket-templates", {
      method: "POST", headers: users.admin.auth, body: JSON.stringify(payload),
    });
    assert.ok([400, 422].includes(res.status), `${payload.slug}: ${res.status}`);
  }
});

test("render: dosadí jen číslo ticketu a název aplikace", () => {
  const out = renderTicketTemplate(
    "Ticket č. {{cislo_ticketu}}, tým {{nazev_aplikace}}",
    { ticketId: 42, appName: "Bezpečne so Samom" });
  assert.equal(out, "Ticket č. 42, tým Bezpečne so Samom");
});

test("odpověď se šablonou: jen dospělému odesílateli, audit bez obsahu", async () => {
  const list = await req("/api/volunteer-admin/ticket-templates", { headers: users.moderator.auth });
  const tpl = list.body.templates.find((t) => t.slug === "prijeti-podnetu" && t.lang === "cs");
  const body = renderTicketTemplate(tpl.body, { ticketId });
  const res = await req(`/api/volunteer-admin/tickets/${ticketId}/reply`, {
    method: "POST", headers: users.moderator.auth,
    body: JSON.stringify({ body, templateId: tpl.id }),
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.note.kind, "reply");

  // Neexistující/archivovaná šablona odpověď zablokuje.
  const bad = await req(`/api/volunteer-admin/tickets/${ticketId}/reply`, {
    method: "POST", headers: users.moderator.auth,
    body: JSON.stringify({ body: "Dobrý den, děkujeme.", templateId: 999999 }),
  });
  assert.equal(bad.status, 409);

  const db = new DatabaseSync(dbPath, { readOnly: true });
  const audit = db.prepare(
    "SELECT action, target, detail FROM admin_audit_log WHERE action LIKE '%ticket_template%' OR action = 'volunteer.ticket.reply'",
  ).all();
  db.close();
  assert.ok(audit.some((a) => a.action === "volunteer.ticket.reply" &&
    a.detail.includes(`template:${tpl.id}`)));
  assert.ok(audit.some((a) => a.action === "volunteer.ticket_template.create"));
  assert.ok(audit.some((a) => a.action === "volunteer.ticket_template.archive"));
  // Audit nikdy nenese obsah šablony ani odpovědi.
  for (const a of audit) {
    assert.ok(!String(a.detail ?? "").includes("Dobrý den"), a.action);
    assert.ok(!String(a.target ?? "").includes("Dobrý den"), a.action);
  }
});

test("Control admin: správa přes control-admin, dobrovolník tam nemá přístup", async () => {
  const list = await req("/api/control-admin/ticket-templates", { headers: serviceToken });
  assert.equal(list.status, 200);
  assert.equal(list.body.canManage, true);
  assert.ok(list.body.templates.length >= 8);

  const created = await req("/api/control-admin/ticket-templates", {
    method: "POST", headers: serviceToken,
    body: JSON.stringify({
      slug: "control-sablona", lang: "sk", title: "Šablóna z Controlu",
      body: "Dobrý deň,\nďakujeme za správu (ticket č. {{cislo_ticketu}}).\n\nS pozdravom\ntím {{nazev_aplikace}}",
    }),
  });
  assert.equal(created.status, 201);
  const id = created.body.template.id;
  assert.equal((await req(`/api/control-admin/ticket-templates/${id}`, {
    method: "PATCH", headers: serviceToken,
    body: JSON.stringify({ title: "Upravená šablóna z Controlu" }),
  })).status, 200);
  assert.equal((await req(`/api/control-admin/ticket-templates/${id}/archive`, {
    method: "POST", headers: serviceToken, body: "{}",
  })).status, 200);

  // Bez servisního tokenu / s dobrovolnickou session ne.
  assert.equal((await req("/api/control-admin/ticket-templates")).status, 401);
  assert.equal((await req("/api/control-admin/ticket-templates", {
    headers: { ...serviceToken, "x-volunteer-user-id": String(users.admin.userId) },
  })).status, 403);

  const db = new DatabaseSync(dbPath, { readOnly: true });
  const audit = db.prepare(
    "SELECT action, detail FROM admin_audit_log WHERE action LIKE 'control.ticket_template%'",
  ).all();
  db.close();
  assert.deepEqual(audit.map((a) => a.action).sort(), [
    "control.ticket_template.archive",
    "control.ticket_template.create",
    "control.ticket_template.update",
  ]);
  for (const a of audit) assert.ok(!String(a.detail ?? "").includes("Dobrý"));
});
