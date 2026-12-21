/**
 * Pracovní nástroje dobrovolníků (15. 12. 2026): úkoly,
 * revizní poznámky k podnětům a poznámky/odpovědi k ticketům.
 *
 * Účel: každá role musí mít čím vykonávat svůj úkol, ne jen
 * číst počty. volunteer = vlastní úkoly + školení, reviewer =
 * revizní doporučení k podnětu, editor = rozhodnutí nad
 * revizemi, moderator = odpověď dospělému uživateli přes
 * ticket + interní poznámka + přiřazení, admin = zadávání
 * úkolů a správa (roles/agreements/audit v volunteerAdmin).
 *
 * Safeguarding: žádný soukromý kontakt s dítětem; odpověď
 * ticketu jde jen e-mailem dospělému odesílateli ticketu přes
 * systém, interní poznámky a revize nesmí obsahovat osobní
 * údaje (validace jako interní komunikace). Žádné dětské
 * profily, hovory ani trezor tu nejsou.
 */
import { validateCommsBody } from "./volunteerComms.mjs";

// Oblasti = role dobrovolníků z webu + legacy hodnoty.
export const TASK_AREAS = ["odborna-revize", "pedagogika", "vyvoj", "komunita", "testovani", "preklady", "revize", "podpora", "jine"];
export const TASK_STATUSES = ["open", "in_progress", "done", "cancelled"];
export const REVIEW_RECOMMENDATIONS = ["approve", "reject", "needs_info"];

export function createVolunteerWorkTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS volunteer_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      area TEXT NOT NULL DEFAULT 'jine',
      min_role TEXT NOT NULL DEFAULT 'volunteer',
      assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_by TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open','in_progress','done','cancelled')),
      due_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_volunteer_tasks_assignee
      ON volunteer_tasks(assignee_id, status);
    CREATE TABLE IF NOT EXISTS feedback_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      feedback_id INTEGER NOT NULL REFERENCES feedback(id) ON DELETE CASCADE,
      reviewer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewer_role TEXT NOT NULL,
      recommendation TEXT NOT NULL
        CHECK (recommendation IN ('approve','reject','needs_info')),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_feedback_reviews_feedback
      ON feedback_reviews(feedback_id, id);
    CREATE TABLE IF NOT EXISTS ticket_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      author_role TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('note','reply')),
      body TEXT NOT NULL,
      email_sent INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_ticket_notes_ticket
      ON ticket_notes(ticket_id, id);
  `);
  // Přiřazení ticketu řešiteli (moderator+); idempotentní ALTER.
  try { db.exec("ALTER TABLE tickets ADD COLUMN assigned_to INTEGER"); } catch { /* už existuje */ }
}

const ROLE_RANK = { volunteer: 0, reviewer: 1, editor: 2, moderator: 3, admin: 4 };

function taskView(r) {
  return {
    id: r.id, title: r.title, description: r.description, area: r.area,
    minRole: r.minRole, assigneeId: r.assigneeId ?? null,
    assigneeEmail: r.assigneeEmail ?? null, status: r.status,
    dueAt: r.dueAt ?? null, createdAt: r.createdAt,
    completedAt: r.completedAt ?? null,
  };
}

const TASK_SELECT = `SELECT t.id, t.title, t.description, t.area,
  t.min_role AS minRole, t.assignee_id AS assigneeId,
  u.email AS assigneeEmail, t.status, t.due_at AS dueAt,
  t.created_at AS createdAt, t.completed_at AS completedAt
  FROM volunteer_tasks t LEFT JOIN users u ON u.id = t.assignee_id`;

/**
 * Úkoly viditelné aktérovi (nejmenší přístup): vlastní přiřazené
 * + nepřiřazené otevřené pro jeho roli a nižší. Admin/moderator
 * se tasks.assign vidí všechny (zadává a sleduje práci).
 */
export function listTasks(db, viewer) {
  const rank = ROLE_RANK[viewer.role] ?? 0;
  const seeAll = viewer.permissions?.includes("tasks.assign");
  const rows = db.prepare(`${TASK_SELECT} ORDER BY (t.status IN ('done','cancelled')) ASC, t.id DESC LIMIT 200`).all();
  return rows
    .filter((r) => seeAll || r.assigneeId === viewer.userId ||
      (r.assigneeId === null && r.status === "open" && (ROLE_RANK[r.minRole] ?? 0) <= rank))
    .map(taskView);
}

export function createTask(db, input, createdBy) {
  const title = typeof input?.title === "string" ? input.title.trim() : "";
  if (title.length < 3 || title.length > 160) {
    return { error: { status: 400, code: "invalid_task_title", error: "Název úkolu musí mít 3–160 znaků." } };
  }
  const description = typeof input?.description === "string" ? input.description.trim() : "";
  if (description.length > 2000) {
    return { error: { status: 400, code: "task_description_long", error: "Popis úkolu smí mít nejvýš 2000 znaků." } };
  }
  if (description) {
    const checked = validateCommsBody(description);
    if (checked.error) return { error: checked.error };
  }
  const area = TASK_AREAS.includes(input?.area) ? input.area : "jine";
  const minRole = input?.minRole in ROLE_RANK ? input.minRole : "volunteer";
  let assigneeId = null;
  if (input?.assigneeId != null) {
    assigneeId = Number(input.assigneeId);
    if (!Number.isInteger(assigneeId) || assigneeId <= 0) {
      return { error: { status: 400, code: "invalid_assignee", error: "Neplatný řešitel úkolu." } };
    }
    const role = db.prepare(
      "SELECT role FROM volunteer_roles WHERE user_id = ? AND revoked_at IS NULL ORDER BY id DESC LIMIT 1",
    ).get(assigneeId);
    if (!role) {
      return { error: { status: 409, code: "assignee_not_volunteer", error: "Úkol lze přiřadit jen dobrovolníkovi s aktivní rolí." } };
    }
    if ((ROLE_RANK[role.role] ?? 0) < (ROLE_RANK[minRole] ?? 0)) {
      return { error: { status: 409, code: "assignee_role_low", error: "Řešitel nemá roli potřebnou pro tento úkol." } };
    }
  }
  const dueAt = typeof input?.dueAt === "string" && !Number.isNaN(Date.parse(input.dueAt))
    ? new Date(input.dueAt).toISOString() : null;
  const info = db.prepare(
    `INSERT INTO volunteer_tasks (title, description, area, min_role, assignee_id, created_by, due_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(title, description, area, minRole, assigneeId, String(createdBy), dueAt);
  const row = db.prepare(`${TASK_SELECT} WHERE t.id = ?`).get(Number(info.lastInsertRowid));
  return { task: taskView(row) };
}

/**
 * Změna stavu úkolu: řešitel (převzít nepřiřazený, dokončit
 * vlastní), zadavatel s tasks.assign cokoli. Cizí přiřazený
 * úkol dobrovolník měnit nemůže.
 */
export function setTaskStatus(db, taskId, status, viewer) {
  if (!TASK_STATUSES.includes(status)) {
    return { error: { status: 400, code: "invalid_task_status", error: "Neplatný stav úkolu." } };
  }
  const row = db.prepare(`${TASK_SELECT} WHERE t.id = ?`).get(taskId);
  if (!row) return { error: { status: 404, code: "task_not_found", error: "Úkol nenalezen." } };
  const canAssign = viewer.permissions?.includes("tasks.assign");
  const mine = row.assigneeId === viewer.userId;
  const claimable = row.assigneeId === null && row.status === "open" &&
    (ROLE_RANK[row.minRole] ?? 0) <= (ROLE_RANK[viewer.role] ?? 0);
  if (!canAssign && !mine && !claimable) {
    return { error: { status: 403, code: "permission_denied", error: "Tento úkol není váš; měnit ho může řešitel nebo zadavatel." } };
  }
  if (!canAssign && status === "cancelled") {
    return { error: { status: 403, code: "permission_denied", error: "Úkol ruší jen zadavatel (moderator/admin)." } };
  }
  const assigneeId = claimable && !canAssign ? viewer.userId : row.assigneeId;
  db.prepare(
    `UPDATE volunteer_tasks SET status = ?, assignee_id = ?,
       completed_at = CASE WHEN ? = 'done' THEN datetime('now') ELSE NULL END,
       updated_at = datetime('now') WHERE id = ?`,
  ).run(status, assigneeId, status, taskId);
  return { task: taskView(db.prepare(`${TASK_SELECT} WHERE t.id = ?`).get(taskId)) };
}

/** Revizní poznámka reviewer+ k čekajícímu podnětu, bez osobních údajů. */
export function addFeedbackReview(db, feedbackId, input, reviewer) {
  const feedback = db.prepare("SELECT id, status FROM feedback WHERE id = ?").get(feedbackId);
  if (!feedback) return { error: { status: 404, code: "feedback_not_found", error: "Podnět nenalezen." } };
  if (feedback.status !== "pending") {
    return { error: { status: 409, code: "feedback_decided", error: "Podnět už je vyřízený, revize není potřeba." } };
  }
  if (!REVIEW_RECOMMENDATIONS.includes(input?.recommendation)) {
    return { error: { status: 400, code: "invalid_recommendation", error: "Doporučení musí být approve, reject, nebo needs_info." } };
  }
  const note = typeof input?.note === "string" ? input.note.trim() : "";
  if (note.length > 1000) {
    return { error: { status: 400, code: "review_note_long", error: "Poznámka smí mít nejvýš 1000 znaků." } };
  }
  if (note) {
    const checked = validateCommsBody(note);
    if (checked.error) return { error: checked.error };
  }
  const info = db.prepare(
    `INSERT INTO feedback_reviews (feedback_id, reviewer_id, reviewer_role, recommendation, note)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(feedbackId, reviewer.userId ?? null, reviewer.role, input.recommendation, note);
  return { review: { id: Number(info.lastInsertRowid), feedbackId, recommendation: input.recommendation, note, reviewerRole: reviewer.role } };
}

export function listFeedbackReviews(db, feedbackId) {
  return db.prepare(
    `SELECT id, reviewer_role AS reviewerRole, recommendation, note,
            created_at AS createdAt
       FROM feedback_reviews WHERE feedback_id = ? ORDER BY id ASC`,
  ).all(feedbackId);
}

/** Interní poznámka / záznam odpovědi k ticketu (moderator+). */
export function addTicketNote(db, ticketId, input, author) {
  const ticket = db.prepare("SELECT id, email, status FROM tickets WHERE id = ?").get(ticketId);
  if (!ticket) return { error: { status: 404, code: "ticket_not_found", error: "Ticket nenalezen." } };
  const kind = input?.kind === "reply" ? "reply" : "note";
  const body = typeof input?.body === "string" ? input.body.trim() : "";
  if (body.length < 2 || body.length > 4000) {
    return { error: { status: 400, code: "invalid_ticket_note", error: "Text musí mít 2–4000 znaků." } };
  }
  if (kind === "note") {
    // Interní poznámka nesmí nést osobní údaje (jako comms).
    const checked = validateCommsBody(body);
    if (checked.error) return { error: checked.error };
  }
  if (kind === "reply" && !ticket.email) {
    return { error: { status: 409, code: "ticket_no_email", error: "Ticket nemá e-mail (už vyřízený), odpovědět nelze." } };
  }
  const info = db.prepare(
    `INSERT INTO ticket_notes (ticket_id, author_id, author_role, kind, body, email_sent)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(ticketId, author.userId ?? null, author.role, kind, body, input?.emailSent ? 1 : 0);
  return {
    note: { id: Number(info.lastInsertRowid), ticketId, kind, body, emailSent: Boolean(input?.emailSent), authorRole: author.role },
    ticketEmail: ticket.email,
  };
}

export function listTicketNotes(db, ticketId) {
  return db.prepare(
    `SELECT id, author_role AS authorRole, kind, body,
            email_sent AS emailSent, created_at AS createdAt
       FROM ticket_notes WHERE ticket_id = ? ORDER BY id ASC`,
  ).all(ticketId).map((r) => ({ ...r, emailSent: r.emailSent === 1 }));
}

// ── Obsah: články, novinky, ankety, stránky (15. 12. 2026) ──
// Rozdělení web vs. aplikace: channel web/app, oprávnění
// web.content.* a app.content.* zvlášť. Moderator+ píše
// koncepty, editor+ schvaluje a publikuje, autor si vlastní
// obsah neschválí. Web má vlastní administraci oddělenou od
// aplikace/Controlu (Control /web-admin, role jen pro web =
// jen web.* oprávnění, backend je ověřuje při každé akci).
export const CONTENT_KINDS = ["article", "news", "poll", "page"];
export const CONTENT_CHANNELS = ["web", "app"];
export const CONTENT_STATUSES = ["draft", "in_review", "published", "rejected", "archived"];

export function createContentTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS volunteer_content (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL CHECK (kind IN ('article','news','poll','page')),
      channel TEXT NOT NULL CHECK (channel IN ('web','app')),
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      poll_options_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft','in_review','published','rejected','archived')),
      author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      author_role TEXT NOT NULL,
      decided_by TEXT,
      decision_reason TEXT,
      published_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_volunteer_content_channel
      ON volunteer_content(channel, status, id);
    CREATE TABLE IF NOT EXISTS content_votes (
      content_id INTEGER NOT NULL REFERENCES volunteer_content(id) ON DELETE CASCADE,
      option_idx INTEGER NOT NULL,
      votes INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (content_id, option_idx)
    );
  `);
}

function contentView(r) {
  let pollOptions = [];
  try { pollOptions = JSON.parse(r.pollOptionsJson || "[]"); } catch { pollOptions = []; }
  let tags = [];
  try { tags = JSON.parse(r.tagsJson || "[]"); } catch { tags = []; }
  return {
    id: r.id, kind: r.kind, channel: r.channel, title: r.title, body: r.body,
    excerpt: r.excerpt ?? "", category: r.category ?? "", tags,
    scheduledAt: r.scheduledAt ?? null, featuredMediaId: r.featuredMediaId ?? null, lang: r.lang ?? 'cs',
    pollOptions, status: r.status, authorId: r.authorId ?? null,
    authorRole: r.authorRole, decisionReason: r.decisionReason ?? null,
    publishedAt: r.publishedAt ?? null, createdAt: r.createdAt, updatedAt: r.updatedAt,
  };
}
const CONTENT_SELECT = `SELECT id, kind, channel, title, body,
  excerpt, category, tags_json AS tagsJson, scheduled_at AS scheduledAt,
  featured_media_id AS featuredMediaId, lang,
  poll_options_json AS pollOptionsJson, status, author_id AS authorId,
  author_role AS authorRole, decision_reason AS decisionReason,
  published_at AS publishedAt, created_at AS createdAt, updated_at AS updatedAt
  FROM volunteer_content`;

export function channelPermission(channel, action) {
  return `${channel}.content.${action}`;
}

/** Obsah viditelný aktérovi: jen kanály, na které má oprávnění. */
export function listContent(db, viewer) {
  const channels = CONTENT_CHANNELS.filter((c) =>
    viewer.permissions?.includes(channelPermission(c, "write")) ||
    viewer.permissions?.includes(channelPermission(c, "publish")) ||
    viewer.permissions?.includes("content.read"));
  // content.read samo o sobě kanál neotevírá: čtenář vidí jen
  // kanál, ke kterému má i write/publish, jinak oba jen když
  // má content.review (revizor obsahu obou kanálů).
  const visible = viewer.permissions?.includes("content.review")
    ? CONTENT_CHANNELS
    : channels.filter((c) =>
        viewer.permissions?.includes(channelPermission(c, "write")) ||
        viewer.permissions?.includes(channelPermission(c, "publish")));
  if (!visible.length) return [];
  const rows = db.prepare(
    `${CONTENT_SELECT} WHERE channel IN (${visible.map(() => "?").join(",")})
     ORDER BY (status = 'in_review') DESC, id DESC LIMIT 200`,
  ).all(...visible);
  return rows.map(contentView);
}

export function createContent(db, input, author) {
  const kind = input?.kind;
  const channel = input?.channel;
  if (!CONTENT_KINDS.includes(kind)) {
    return { error: { status: 400, code: "invalid_content_kind", error: "Druh musí být article, news, poll, nebo page." } };
  }
  if (!CONTENT_CHANNELS.includes(channel)) {
    return { error: { status: 400, code: "invalid_content_channel", error: "Kanál musí být web, nebo app." } };
  }
  if (kind === "page" && channel !== "web") {
    return { error: { status: 400, code: "page_web_only", error: "Stránky patří jen na web; v aplikaci použijte článek nebo novinku." } };
  }
  const title = typeof input?.title === "string" ? input.title.trim() : "";
  if (title.length < 3 || title.length > 200) {
    return { error: { status: 400, code: "invalid_content_title", error: "Nadpis musí mít 3–200 znaků." } };
  }
  const body = typeof input?.body === "string" ? input.body.trim() : "";
  if (body.length > 20000) {
    return { error: { status: 400, code: "content_body_long", error: "Text smí mít nejvýš 20000 znaků." } };
  }
  let pollOptions = [];
  if (kind === "poll") {
    pollOptions = Array.isArray(input?.pollOptions)
      ? input.pollOptions.map((o) => String(o).trim()).filter(Boolean).slice(0, 8)
      : [];
    if (pollOptions.length < 2) {
      return { error: { status: 400, code: "poll_options_missing", error: "Anketa potřebuje aspoň 2 možnosti." } };
    }
    if (pollOptions.some((o) => o.length > 120)) {
      return { error: { status: 400, code: "poll_option_long", error: "Možnost ankety smí mít nejvýš 120 znaků." } };
    }
  }
  const category = String(input?.category ?? "").trim().slice(0, 80);
  const tags = Array.isArray(input?.tags)
    ? [...new Set(input.tags.map((t) => String(t).trim().slice(0, 40)).filter(Boolean))].slice(0, 12)
    : [];
  const excerpt = String(input?.excerpt ?? "").trim().slice(0, 500);
  const scheduledAt = typeof input?.scheduledAt === "string" && !Number.isNaN(Date.parse(input.scheduledAt))
    ? new Date(input.scheduledAt).toISOString() : null;
  const lang = input?.lang === "sk" ? "sk" : "cs";
  const featuredMediaId = Number.isInteger(Number(input?.featuredMediaId)) && Number(input?.featuredMediaId) > 0
    ? Number(input.featuredMediaId) : null;
  const info = db.prepare(
    `INSERT INTO volunteer_content
       (kind, channel, title, body, excerpt, category, tags_json, scheduled_at,
        featured_media_id, lang, poll_options_json, author_id, author_role)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(kind, channel, title, body, excerpt, category, JSON.stringify(tags),
    scheduledAt, featuredMediaId, lang, JSON.stringify(pollOptions), author.userId ?? null, author.role);
  const id = Number(info.lastInsertRowid);
  try { snapshotRevision(db, id, author); } catch { /* revize tabulka v izolovaném testu */ }
  return { content: contentView(db.prepare(`${CONTENT_SELECT} WHERE id = ?`).get(id)) };
}

/**
 * Přechody obsahu: submit (autor), publish/reject (schvalovatel
 * s <channel>.content.publish, nikdy autor), archive (autor
 * nebo schvalovatel). Důvod zamítnutí povinný.
 */
export function transitionContent(db, contentId, action, viewer, reason) {
  const row = db.prepare(`${CONTENT_SELECT} WHERE id = ?`).get(contentId);
  if (!row) return { error: { status: 404, code: "content_not_found", error: "Obsah nenalezen." } };
  const item = contentView(row);
  const isAuthor = item.authorId !== null && item.authorId === viewer.userId;
  const canPublish = viewer.permissions?.includes(channelPermission(item.channel, "publish"));
  const canWrite = viewer.permissions?.includes(channelPermission(item.channel, "write"));
  if (action === "submit") {
    if (!isAuthor && !canPublish) {
      return { error: { status: 403, code: "permission_denied", error: "Ke schválení odesílá autor obsahu." } };
    }
    if (!["draft", "rejected"].includes(item.status)) {
      return { error: { status: 409, code: "content_not_draft", error: "Odeslat ke schválení jde jen koncept nebo zamítnutý obsah." } };
    }
    db.prepare("UPDATE volunteer_content SET status = 'in_review', decision_reason = NULL, updated_at = datetime('now') WHERE id = ?").run(contentId);
  } else if (action === "publish" || action === "reject") {
    if (!canPublish) {
      return { error: { status: 403, code: "permission_denied", error: `Na publikaci kanálu ${item.channel} nemáte oprávnění.` } };
    }
    if (isAuthor) {
      return { error: { status: 403, code: "self_content_approval", error: "Vlastní obsah si schválit nemůžete; schvaluje jiný editor/admin." } };
    }
    if (item.status !== "in_review") {
      return { error: { status: 409, code: "content_not_in_review", error: "Publikovat/zamítnout jde jen obsah čekající na schválení." } };
    }
    if (action === "reject") {
      const clean = typeof reason === "string" ? reason.trim() : "";
      if (clean.length < 3) {
        return { error: { status: 400, code: "reject_reason_required", error: "Zamítnutí vyžaduje důvod pro autora." } };
      }
      db.prepare(
        "UPDATE volunteer_content SET status = 'rejected', decided_by = ?, decision_reason = ?, updated_at = datetime('now') WHERE id = ?",
      ).run(`user:${viewer.userId}`, clean.slice(0, 500), contentId);
    } else {
      const when = item.scheduledAt && item.scheduledAt > new Date().toISOString()
        ? item.scheduledAt : new Date().toISOString();
      db.prepare(
        "UPDATE volunteer_content SET status = 'published', decided_by = ?, decision_reason = NULL, published_at = ?, updated_at = datetime('now') WHERE id = ?",
      ).run(`user:${viewer.userId}`, when, contentId);
    }
  } else if (action === "archive") {
    if (!isAuthor && !canPublish && !canWrite) {
      return { error: { status: 403, code: "permission_denied", error: "Archivovat může autor nebo schvalovatel kanálu." } };
    }
    db.prepare("UPDATE volunteer_content SET status = 'archived', updated_at = datetime('now') WHERE id = ?").run(contentId);
  } else {
    return { error: { status: 400, code: "invalid_content_action", error: "Neplatná akce obsahu." } };
  }
  try { snapshotRevision(db, contentId, viewer); } catch { /* izolovaný test */ }
  return { content: contentView(db.prepare(`${CONTENT_SELECT} WHERE id = ?`).get(contentId)) };
}

/** Úprava konceptu/zamítnutého obsahu autorem (revize se ukládá). */
export function editContent(db, contentId, input, editor) {
  const row = db.prepare(`${CONTENT_SELECT} WHERE id = ?`).get(contentId);
  if (!row) return { error: { status: 404, code: "content_not_found", error: "Obsah nenalezen." } };
  const item = contentView(row);
  const isAuthor = item.authorId !== null && item.authorId === editor.userId;
  const canPublish = editor.permissions?.includes(channelPermission(item.channel, "publish"));
  if (!isAuthor && !canPublish) {
    return { error: { status: 403, code: "permission_denied", error: "Upravovat může autor nebo schvalovatel kanálu." } };
  }
  if (!["draft", "rejected"].includes(item.status) && !canPublish) {
    return { error: { status: 409, code: "content_not_editable", error: "Upravovat jde jen koncept nebo zamítnutý obsah." } };
  }
  const title = typeof input?.title === "string" ? input.title.trim() : item.title;
  if (title.length < 3 || title.length > 200) {
    return { error: { status: 400, code: "invalid_content_title", error: "Nadpis musí mít 3–200 znaků." } };
  }
  const body = typeof input?.body === "string" ? input.body.trim() : item.body;
  if (body.length > 20000) {
    return { error: { status: 400, code: "content_body_long", error: "Text smí mít nejvýš 20000 znaků." } };
  }
  const category = typeof input?.category === "string" ? input.category.trim().slice(0, 80) : item.category;
  const tags = Array.isArray(input?.tags)
    ? [...new Set(input.tags.map((t) => String(t).trim().slice(0, 40)).filter(Boolean))].slice(0, 12)
    : item.tags;
  const excerpt = typeof input?.excerpt === "string" ? input.excerpt.trim().slice(0, 500) : item.excerpt;
  const scheduledAt = input?.scheduledAt === null ? null
    : (typeof input?.scheduledAt === "string" && !Number.isNaN(Date.parse(input.scheduledAt))
      ? new Date(input.scheduledAt).toISOString() : item.scheduledAt);
  db.prepare(
    `UPDATE volunteer_content SET title = ?, body = ?, excerpt = ?, category = ?,
       tags_json = ?, scheduled_at = ?, updated_at = datetime('now') WHERE id = ?`,
  ).run(title, body, excerpt, category, JSON.stringify(tags), scheduledAt, contentId);
  try { snapshotRevision(db, contentId, editor); } catch { /* izolovaný test */ }
  return { content: contentView(db.prepare(`${CONTENT_SELECT} WHERE id = ?`).get(contentId)) };
}

/** Veřejný publikovaný obsah kanálu (web/aplikace), bez autora. */
export function listPublishedContent(db, channel, lang = null) {
  if (!CONTENT_CHANNELS.includes(channel)) return [];
  return db.prepare(
    `${CONTENT_SELECT} WHERE channel = ? AND status = 'published'
       AND (published_at IS NULL OR published_at <= strftime('%Y-%m-%dT%H:%M:%fZ','now'))
       ${lang ? "AND lang = ?" : ""}
     ORDER BY published_at DESC, id DESC LIMIT 100`,
  ).all(...(lang ? [channel, lang] : [channel])).map((r) => {
    const item = contentView(r);
    const votes = item.kind === "poll"
      ? db.prepare("SELECT option_idx AS idx, votes FROM content_votes WHERE content_id = ?").all(item.id)
      : [];
    return {
      id: item.id, kind: item.kind, channel: item.channel, title: item.title,
      body: item.body, excerpt: item.excerpt, category: item.category, tags: item.tags,
      featuredMediaId: item.featuredMediaId, lang: item.lang,
      pollOptions: item.pollOptions,
      pollVotes: item.pollOptions.map((_, i) => votes.find((v) => v.idx === i)?.votes ?? 0),
      publishedAt: item.publishedAt,
    };
  });
}

/** Anonymní hlas v anketě: jen souhrnný počet, žádná identita. */
export function voteContent(db, contentId, optionIdx) {
  const row = db.prepare("SELECT id, kind, status, poll_options_json AS opts FROM volunteer_content WHERE id = ?").get(contentId);
  if (!row || row.kind !== "poll" || row.status !== "published") {
    return { error: { status: 404, code: "poll_not_found", error: "Anketa nenalezena nebo není publikovaná." } };
  }
  let options = [];
  try { options = JSON.parse(row.opts || "[]"); } catch { options = []; }
  if (!Number.isInteger(optionIdx) || optionIdx < 0 || optionIdx >= options.length) {
    return { error: { status: 400, code: "invalid_poll_option", error: "Neplatná možnost ankety." } };
  }
  db.prepare(
    `INSERT INTO content_votes (content_id, option_idx, votes) VALUES (?, ?, 1)
     ON CONFLICT(content_id, option_idx) DO UPDATE SET votes = votes + 1`,
  ).run(contentId, optionIdx);
  const votes = db.prepare("SELECT option_idx AS idx, votes FROM content_votes WHERE content_id = ?").all(contentId);
  return { pollVotes: options.map((_, i) => votes.find((v) => v.idx === i)?.votes ?? 0) };
}

// ── Sjednocená administrace jako WordPress (15. 12. 2026) ───
// Editor: kategorie, štítky, perex, plánování, revize, náhled,
// knihovna médií. Bez pluginů; oprávnění web/app zvlášť,
// společné účty, role i audit napříč plochami.
export function createContentCmsTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS content_revisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content_id INTEGER NOT NULL REFERENCES volunteer_content(id) ON DELETE CASCADE,
      editor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      editor_role TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_content_revisions_content
      ON content_revisions(content_id, id);
    CREATE TABLE IF NOT EXISTS content_media (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel TEXT NOT NULL CHECK (channel IN ('web','app')),
      file_name TEXT NOT NULL,
      mime TEXT NOT NULL,
      alt TEXT NOT NULL DEFAULT '',
      size_bytes INTEGER NOT NULL,
      data BLOB NOT NULL,
      uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  for (const col of [
    "category TEXT NOT NULL DEFAULT ''",
    "tags_json TEXT NOT NULL DEFAULT '[]'",
    "excerpt TEXT NOT NULL DEFAULT ''",
    "scheduled_at TEXT",
    "featured_media_id INTEGER",
    "lang TEXT NOT NULL DEFAULT 'cs'",
  ]) {
    try { db.exec(`ALTER TABLE volunteer_content ADD COLUMN ${col}`); } catch { /* existuje */ }
  }
}

function snapshotRevision(db, contentId, editor) {
  const row = db.prepare("SELECT title, body, status FROM volunteer_content WHERE id = ?").get(contentId);
  if (!row) return;
  db.prepare(
    `INSERT INTO content_revisions (content_id, editor_id, editor_role, title, body, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(contentId, editor.userId ?? null, editor.role, row.title, row.body, row.status);
}

export function listContentRevisions(db, contentId) {
  return db.prepare(
    `SELECT id, editor_role AS editorRole, title, status, created_at AS createdAt
       FROM content_revisions WHERE content_id = ? ORDER BY id DESC LIMIT 50`,
  ).all(contentId);
}

const MEDIA_MIMES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
export const MEDIA_MAX_BYTES = 2 * 1024 * 1024;

export function addMedia(db, input, uploader) {
  const channel = input?.channel;
  if (!CONTENT_CHANNELS.includes(channel)) {
    return { error: { status: 400, code: "invalid_content_channel", error: "Kanál musí být web, nebo app." } };
  }
  if (!MEDIA_MIMES.includes(input?.mime)) {
    return { error: { status: 400, code: "invalid_media_type", error: "Média: jen obrázky PNG, JPEG, WebP nebo GIF." } };
  }
  let data;
  try { data = Buffer.from(String(input?.dataBase64 ?? ""), "base64"); } catch { data = Buffer.alloc(0); }
  if (!data.length || data.length > MEDIA_MAX_BYTES) {
    return { error: { status: 400, code: "invalid_media_size", error: "Obrázek musí mít 1 B až 2 MB." } };
  }
  const fileName = String(input?.fileName ?? "obrazek").replace(/[^\w.\- ]/g, "").slice(0, 120) || "obrazek";
  const alt = String(input?.alt ?? "").trim().slice(0, 200);
  const info = db.prepare(
    `INSERT INTO content_media (channel, file_name, mime, alt, size_bytes, data, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(channel, fileName, input.mime, alt, data.length, data, uploader.userId ?? null);
  return { media: { id: Number(info.lastInsertRowid), channel, fileName, mime: input.mime, alt, sizeBytes: data.length, url: `/api/content/media/${Number(info.lastInsertRowid)}` } };
}

export function listMedia(db, viewer) {
  const channels = CONTENT_CHANNELS.filter((c) =>
    viewer.permissions?.includes(channelPermission(c, "write")) ||
    viewer.permissions?.includes(channelPermission(c, "publish")));
  if (!channels.length) return [];
  return db.prepare(
    `SELECT id, channel, file_name AS fileName, mime, alt,
            size_bytes AS sizeBytes, created_at AS createdAt
       FROM content_media WHERE channel IN (${channels.map(() => "?").join(",")})
      ORDER BY id DESC LIMIT 100`,
  ).all(...channels).map((r) => ({ ...r, url: `/api/content/media/${r.id}` }));
}

export function getMedia(db, mediaId) {
  return db.prepare(
    "SELECT id, channel, file_name AS fileName, mime, alt, data FROM content_media WHERE id = ?",
  ).get(mediaId) ?? null;
}
