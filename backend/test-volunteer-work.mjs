/**
 * Pracovní nástroje dobrovolníků (15. 12. 2026): každá role
 * má čím vykonávat svůj úkol — úkoly, revize podnětů, odpověď
 * na ticket, vlastní školení; matice oprávnění na API.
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

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-vol-work-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-work";
process.env.VOLUNTEER_IP_SECRET = "test-volunteer-ip-secret-work-0123456789";
process.env.VOLUNTEER_SERVICE_TOKEN = "test-volunteer-service-token-work-0123456789";
process.env.CONTROL_BASE_URL = "";

const { createApp } = await import("./server.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
const adminToken = { "x-admin-token": "test-admin-token-work" };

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

{
  const db = new DatabaseSync(dbPath);
  db.prepare("INSERT INTO feedback (text, contact, publish_consent, status) VALUES (?, ?, 1, 'pending')")
    .run("Podnět k revizi.", "rodic@example.cz");
  db.prepare("INSERT INTO tickets (name, email, category, message, status) VALUES (?, ?, 'question', ?, 'new')")
    .run("Rodič", "rodic@example.cz", "Dotaz rodiče, prosím o odpověď.");
  db.close();
}

const ROLES = ["volunteer", "reviewer", "editor", "moderator", "admin"];
const users = {};
for (const role of ROLES) {
  users[role] = await register(`${role}@work.example.cz`);
  assert.equal((await grantRole(users[role].userId, role)).status, 200, role);
}

test("každá role: úkoly a vlastní stav školení", async () => {
  for (const role of ROLES) {
    assert.equal((await req("/api/volunteer-admin/tasks", { headers: users[role].auth })).status, 200, role);
    const mine = await req("/api/volunteer-admin/my-status", { headers: users[role].auth });
    assert.equal(mine.status, 200, role);
    assert.equal(mine.body.childContact, "prohibited");
    assert.equal(mine.body.agreement.active, true);
    assert.ok(mine.body.safeguarding.training.safeguarding_basics.valid);
  }
});

test("admin zadá úkol, volunteer ho převezme a dokončí; cizí úkol nemění", async () => {
  const created = await req("/api/volunteer-admin/tasks", {
    method: "POST", headers: users.admin.auth,
    body: JSON.stringify({ title: "Otestovat modul Čísla", area: "testovani", minRole: "volunteer" }),
  });
  assert.equal(created.status, 201);
  const taskId = created.body.task.id;
  // volunteer zadávat nemůže
  assert.equal((await req("/api/volunteer-admin/tasks", {
    method: "POST", headers: users.volunteer.auth,
    body: JSON.stringify({ title: "Vlastní úkol navíc" }),
  })).status, 403);
  const claimed = await req(`/api/volunteer-admin/tasks/${taskId}/status`, {
    method: "POST", headers: users.volunteer.auth, body: JSON.stringify({ status: "in_progress" }),
  });
  assert.equal(claimed.status, 200);
  assert.equal(claimed.body.task.assigneeId, users.volunteer.userId);
  // reviewer cizí přiřazený úkol nedokončí
  assert.equal((await req(`/api/volunteer-admin/tasks/${taskId}/status`, {
    method: "POST", headers: users.reviewer.auth, body: JSON.stringify({ status: "done" }),
  })).status, 403);
  const done = await req(`/api/volunteer-admin/tasks/${taskId}/status`, {
    method: "POST", headers: users.volunteer.auth, body: JSON.stringify({ status: "done" }),
  });
  assert.equal(done.body.task.status, "done");
  // úkol pro moderator+ volunteer nevidí ani nepřevezme
  const modTask = await req("/api/volunteer-admin/tasks", {
    method: "POST", headers: users.moderator.auth,
    body: JSON.stringify({ title: "Moderátorský úkol", minRole: "moderator" }),
  });
  assert.equal(modTask.status, 201);
  const volTasks = await req("/api/volunteer-admin/tasks", { headers: users.volunteer.auth });
  assert.ok(!volTasks.body.tasks.some((t) => t.id === modTask.body.task.id));
});

test("reviewer reviduje podnět, editor vidí revizi a rozhodne; volunteer revizi nesmí", async () => {
  assert.equal((await req("/api/volunteer-admin/feedback/1/review", {
    method: "POST", headers: users.volunteer.auth,
    body: JSON.stringify({ recommendation: "approve", note: "Ok." }),
  })).status, 403);
  const review = await req("/api/volunteer-admin/feedback/1/review", {
    method: "POST", headers: users.reviewer.auth,
    body: JSON.stringify({ recommendation: "approve", note: "Text je srozumitelný a bezpečný." }),
  });
  assert.equal(review.status, 201);
  // osobní údaj v poznámce se odmítne
  assert.equal((await req("/api/volunteer-admin/feedback/1/review", {
    method: "POST", headers: users.reviewer.auth,
    body: JSON.stringify({ recommendation: "approve", note: "Kontakt rodic@example.cz" }),
  })).status, 422);
  const list = await req("/api/volunteer-admin/feedback", { headers: users.editor.auth });
  assert.equal(list.body.feedback[0].reviews.length, 1);
  assert.equal(list.body.feedback[0].reviews[0].recommendation, "approve");
  assert.ok(!("contact" in list.body.feedback[0]) || list.body.feedback[0].contact == null);
});

test("moderator přiřadí ticket, poznámkuje a odpoví; editor tickety nesmí", async () => {
  assert.equal((await req("/api/volunteer-admin/tickets/1/reply", {
    method: "POST", headers: users.editor.auth,
    body: JSON.stringify({ body: "Děkujeme za dotaz." }),
  })).status, 403);
  const assign = await req("/api/volunteer-admin/tickets/1/assign", {
    method: "POST", headers: users.moderator.auth, body: "{}",
  });
  assert.equal(assign.status, 200);
  assert.equal(assign.body.assignedTo, users.moderator.userId);
  const note = await req("/api/volunteer-admin/tickets/1/note", {
    method: "POST", headers: users.moderator.auth,
    body: JSON.stringify({ body: "Ověřit v aplikaci a odpovědět." }),
  });
  assert.equal(note.status, 201);
  const reply = await req("/api/volunteer-admin/tickets/1/reply", {
    method: "POST", headers: users.moderator.auth,
    body: JSON.stringify({ body: "Děkujeme za dotaz, aplikaci najdete na zachranar.tatovacesta.cz." }),
  });
  assert.equal(reply.status, 201);
  assert.equal(reply.body.emailSent, false); // test bez SMTP, poctivě
  const tickets = await req("/api/volunteer-admin/tickets", { headers: users.moderator.auth });
  assert.equal(tickets.body.tickets[0].notes.length, 2);
  assert.equal(tickets.body.tickets[0].assignedTo, users.moderator.userId);
});

test("dashboard počty úkolů jen s oprávněním, žádná dětská data", async () => {
  const dash = await req("/api/volunteer-admin/dashboard", { headers: users.volunteer.auth });
  assert.equal(dash.status, 200);
  assert.ok("tasksMineOpen" in dash.body.counts);
  assert.ok(!("ticketsNew" in dash.body.counts));
});

test("obsah web vs. aplikace: moderator píše, editor publikuje, autor si neschválí", async () => {
  // volunteer obsah psát nesmí
  assert.equal((await req("/api/volunteer-admin/content", {
    method: "POST", headers: users.volunteer.auth,
    body: JSON.stringify({ kind: "news", channel: "web", title: "Novinka od dobrovolníka" }),
  })).status, 403);
  const created = await req("/api/volunteer-admin/content", {
    method: "POST", headers: users.moderator.auth,
    body: JSON.stringify({ kind: "poll", channel: "web", title: "Který modul dál?", pollOptions: ["Čísla", "Příroda"] }),
  });
  assert.equal(created.status, 201);
  const id = created.body.content.id;
  assert.equal(created.body.content.status, "draft");
  // veřejně zatím není
  let pub = await req("/api/content?channel=web");
  assert.ok(!pub.body.content.some((c) => c.id === id));
  await req(`/api/volunteer-admin/content/${id}/submit`, { method: "POST", headers: users.moderator.auth, body: "{}" });
  // autor (moderator má i publish) si sám neschválí
  const self = await req(`/api/volunteer-admin/content/${id}/publish`, { method: "POST", headers: users.moderator.auth, body: "{}" });
  assert.equal(self.status, 403);
  assert.equal(self.body.code, "self_content_approval");
  // editor publikuje
  const published = await req(`/api/volunteer-admin/content/${id}/publish`, { method: "POST", headers: users.editor.auth, body: "{}" });
  assert.equal(published.status, 200);
  assert.equal(published.body.content.status, "published");
  pub = await req("/api/content?channel=web");
  assert.ok(pub.body.content.some((c) => c.id === id));
  // v aplikaci webová anketa není
  const pubApp = await req("/api/content?channel=app");
  assert.ok(!pubApp.body.content.some((c) => c.id === id));
  // anonymní hlas
  const vote = await req(`/api/content/${id}/vote`, { method: "POST", body: JSON.stringify({ optionIdx: 1 }) });
  assert.equal(vote.status, 200);
  assert.deepEqual(vote.body.pollVotes, [0, 1]);
  // stránka jen na web
  assert.equal((await req("/api/volunteer-admin/content", {
    method: "POST", headers: users.moderator.auth,
    body: JSON.stringify({ kind: "page", channel: "app", title: "Stránka v aplikaci" }),
  })).status, 400);
});

test("role jen pro web: odebrání app.* zavře aplikaci, web zůstane", async () => {
  const webOnly = await register("web-only@work.example.cz");
  await grantRole(webOnly.userId, "moderator");
  for (const permission of ["app.content.write", "app.content.publish"]) {
    const r = await req(`/api/volunteer-admin/roles/${webOnly.userId}/permissions`, {
      method: "POST", headers: adminToken,
      body: JSON.stringify({ permission, effect: "revoke" }),
    });
    assert.equal(r.status, 200, permission);
  }
  assert.equal((await req("/api/volunteer-admin/content", {
    method: "POST", headers: webOnly.auth,
    body: JSON.stringify({ kind: "article", channel: "web", title: "Článek jen pro web" }),
  })).status, 201);
  assert.equal((await req("/api/volunteer-admin/content", {
    method: "POST", headers: webOnly.auth,
    body: JSON.stringify({ kind: "article", channel: "app", title: "Článek do aplikace" }),
  })).status, 403);
  const list = await req("/api/volunteer-admin/content", { headers: webOnly.auth });
  assert.ok(list.body.content.every((c) => c.channel === "web"));
});

test("CMS: kategorie, štítky, plánování, revize, náhled, média", async () => {
  const future = new Date(Date.now() + 86400000).toISOString();
  const created = await req("/api/volunteer-admin/content", {
    method: "POST", headers: users.moderator.auth,
    body: JSON.stringify({
      kind: "article", channel: "web", title: "Plánovaný článek",
      body: "Text článku.", excerpt: "Perex", category: "Novinky",
      tags: ["sam", "beta"], scheduledAt: future,
    }),
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.content.category, "Novinky");
  assert.deepEqual(created.body.content.tags, ["sam", "beta"]);
  const id = created.body.content.id;
  const edited = await req(`/api/volunteer-admin/content/${id}`, {
    method: "PATCH", headers: users.moderator.auth,
    body: JSON.stringify({ title: "Plánovaný článek v2" }),
  });
  assert.equal(edited.status, 200);
  const revisions = await req(`/api/volunteer-admin/content/${id}/revisions`, { headers: users.editor.auth });
  assert.ok(revisions.body.revisions.length >= 2);
  const preview = await req(`/api/volunteer-admin/content/${id}/preview`, { headers: users.editor.auth });
  assert.equal(preview.body.preview.title, "Plánovaný článek v2");
  await req(`/api/volunteer-admin/content/${id}/submit`, { method: "POST", headers: users.moderator.auth, body: "{}" });
  const published = await req(`/api/volunteer-admin/content/${id}/publish`, { method: "POST", headers: users.editor.auth, body: "{}" });
  assert.equal(published.body.content.status, "published");
  // naplánováno do budoucna = veřejně ještě není
  const pub = await req("/api/content?channel=web");
  assert.ok(!pub.body.content.some((c) => c.id === id));
  const dash = await req("/api/volunteer-admin/dashboard", { headers: users.editor.auth });
  assert.ok(dash.body.counts.contentScheduled >= 1);
  // média
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString("base64");
  const media = await req("/api/volunteer-admin/media", {
    method: "POST", headers: users.moderator.auth,
    body: JSON.stringify({ channel: "web", fileName: "sam.png", mime: "image/png", alt: "Sam", dataBase64: png }),
  });
  assert.equal(media.status, 201);
  const list = await req("/api/volunteer-admin/media", { headers: users.moderator.auth });
  assert.ok(list.body.media.some((m) => m.id === media.body.media.id));
  const raw = await fetch(`${base}/api/content/media/${media.body.media.id}`);
  assert.equal(raw.status, 200);
  assert.equal(raw.headers.get("content-type"), "image/png");
  // volunteer média nahrávat nesmí
  assert.equal((await req("/api/volunteer-admin/media", {
    method: "POST", headers: users.volunteer.auth,
    body: JSON.stringify({ channel: "web", fileName: "x.png", mime: "image/png", dataBase64: png }),
  })).status, 403);
});

test("dynamický web: SSR novinky a článek CZ+SK, sitemap, escaping", async () => {
  const created = await req("/api/volunteer-admin/content", {
    method: "POST", headers: users.moderator.auth,
    body: JSON.stringify({ kind: "news", channel: "web", lang: "cs",
      title: "Novinka <script>alert(1)</script>", body: "Text novinky.\n\nDruhý odstavec.", excerpt: "Perex novinky" }),
  });
  const id = created.body.content.id;
  await req(`/api/volunteer-admin/content/${id}/submit`, { method: "POST", headers: users.moderator.auth, body: "{}" });
  await req(`/api/volunteer-admin/content/${id}/publish`, { method: "POST", headers: users.editor.auth, body: "{}" });
  const list = await (await fetch(`${base}/novinky`)).text();
  assert.ok(list.includes("Novinka &lt;script&gt;"));
  assert.ok(!list.includes("<script>alert(1)</script>"));
  assert.ok(list.includes(`/clanek/${id}`));
  const article = await (await fetch(`${base}/clanek/${id}`)).text();
  assert.ok(article.includes("Druhý odstavec"));
  assert.ok(article.includes('rel="canonical"'));
  assert.ok(article.includes("application/ld+json"));
  const sk = await (await fetch(`${base}/sk/novinky`)).text();
  assert.ok(!sk.includes(`/clanek/${id}`), "český článek není ve slovenském seznamu");
  const sitemap = await (await fetch(`${base}/sitemap-novinky.xml`)).text();
  assert.ok(sitemap.includes(`/clanek/${id}`));
  assert.equal((await fetch(`${base}/clanek/999999`)).status, 404);
});
