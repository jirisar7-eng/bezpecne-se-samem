/**
 * Interní komunikace dobrovolníků v Controlu (Jiří 14. 12. 2026,
 * varianty 1 a 3): oznámení administrátora, diskuzní vlákna
 * podle oblastí a chat místnosti podle role/oblasti.
 *
 * Hranice (upřesnění Jiřího 14. 12. 2026 21:09): tohle je jen
 * interní komunikace dobrovolníků mezi sebou. Komunikace
 * s uživateli (rodiči) zůstává výhradně přes ticket systém.
 * Žádný kontakt s dětmi ani rodiči přes tento systém.
 *
 * Rozhodnutí návrhu:
 * - Soukromé zprávy mezi dobrovolníky NEJSOU: nešly by
 *   bezpečně moderovat bez čtení soukromé komunikace a hrozil
 *   by přesun kontaktu mimo dohled (safeguarding). Vše je
 *   v místnostech/vláknech viditelných podle oprávnění.
 * - Přílohy NEJSOU: riziko škodlivých souborů, osobních údajů
 *   a fotografií dětí; bez antiviru a revize se nenabízejí.
 *   Odkazy v textu zůstávají prostým textem (UI je nevykreslí
 *   jako HTML).
 * - Retence zpráv 12 měsíců, pak se mažou (purge při startu
 *   a periodicky z purgeExpired). Skrytá zpráva se nemaže
 *   hned (důkaz pro moderaci), ale po retenci zmizí taky.
 * - Autor se ukazuje jako štítek role + číslo účtu, ne e-mail:
 *   dobrovolníci si navzájem nevidí kontakty.
 * - Detekce osobních údajů: zpráva s e-mailem nebo telefonním
 *   číslem se odmítne s vysvětlením (jednoduchá detekce,
 *   nenahrazuje moderaci; adresa se spolehlivě detekovat nedá,
 *   proto upozornění v UI + nahlášení + moderace).
 */

export const COMMS_RETENTION_DAYS = 365;
export const COMMS_MAX_BODY_CHARS = 2000;
export const COMMS_MAX_TITLE_CHARS = 120;

/**
 * Místnosti. minRole = nejnižší role s přístupem (kumulativní
 * pořadí volunteer<reviewer<editor<moderator<admin).
 * kind: announcement (jen oznámení), area (vlákna + chat),
 * chat (jen chat). requiredPermission navíc k comms.read/write.
 */
export const COMMS_ROOMS = [
  { key: "oznameni", kind: "announcement", labelCs: "Oznámení", labelSk: "Oznámenia", minRole: "volunteer" },
  { key: "spolecna", kind: "chat", labelCs: "Společná místnost", labelSk: "Spoločná miestnosť", minRole: "volunteer" },
  { key: "revize", kind: "area", labelCs: "Revize obsahu", labelSk: "Revízia obsahu", minRole: "reviewer" },
  { key: "preklady", kind: "area", labelCs: "Překlady", labelSk: "Preklady", minRole: "volunteer" },
  { key: "testovani", kind: "area", labelCs: "Testování", labelSk: "Testovanie", minRole: "volunteer" },
  { key: "komunita", kind: "area", labelCs: "Komunita a nápady", labelSk: "Komunita a nápady", minRole: "volunteer" },
  { key: "moderace", kind: "chat", labelCs: "Moderace", labelSk: "Moderácia", minRole: "moderator", requiredPermission: "comms.moderate" },
  { key: "sprava", kind: "chat", labelCs: "Správa dobrovolníků", labelSk: "Správa dobrovoľníkov", minRole: "admin", requiredPermission: "roles.manage" },
];

const ROLE_RANK = { volunteer: 0, reviewer: 1, editor: 2, moderator: 3, admin: 4 };

export function commsRoom(key) {
  return COMMS_ROOMS.find((r) => r.key === key) ?? null;
}

/** Vidí aktér místnost? access = volunteerAdminAccess výsledek. */
export function canAccessRoom(access, room) {
  if (!access || access.error || !room) return false;
  if (!access.permissions.includes("comms.read")) return false;
  if ((ROLE_RANK[access.role] ?? -1) < (ROLE_RANK[room.minRole] ?? 99)) return false;
  if (room.requiredPermission && !access.permissions.includes(room.requiredPermission)) return false;
  return true;
}

export function visibleRooms(access) {
  return COMMS_ROOMS.filter((room) => canAccessRoom(access, room)).map((room) => ({
    ...room,
    canWrite:
      room.kind === "announcement"
        ? access.permissions.includes("comms.announce")
        : access.permissions.includes("comms.write"),
  }));
}

export function createCommsTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS volunteer_comms_threads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_key TEXT NOT NULL,
      title TEXT NOT NULL,
      author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_comms_threads_room
      ON volunteer_comms_threads(room_key, id);
    CREATE TABLE IF NOT EXISTS volunteer_comms_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_key TEXT NOT NULL,
      thread_id INTEGER REFERENCES volunteer_comms_threads(id) ON DELETE CASCADE,
      author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      author_role TEXT,
      audience_min_role TEXT,
      body TEXT NOT NULL,
      hidden_at TEXT,
      hidden_by TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_comms_messages_room
      ON volunteer_comms_messages(room_key, thread_id, id);
    CREATE INDEX IF NOT EXISTS idx_comms_messages_created
      ON volunteer_comms_messages(created_at);
    CREATE TABLE IF NOT EXISTS volunteer_comms_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER NOT NULL REFERENCES volunteer_comms_messages(id) ON DELETE CASCADE,
      reporter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reason TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
      resolved_by TEXT,
      resolved_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_comms_reports_status
      ON volunteer_comms_reports(status, id);
  `);
}

/**
 * Jednoduchá detekce osobních údajů v textu: e-mail, české/
 * slovenské telefonní číslo (9 číslic, volitelně +420/+421),
 * rodné číslo tvaru 6/3-4. Vrací typ nálezu, nebo null.
 * Záměrně konzervativní — falešná pozitivita u čísel scénářů
 * (112/150/155/158) nehrozí, ta mají 3 číslice.
 */
export function detectPersonalData(text) {
  const t = String(text ?? "");
  if (/[^\s@]+@[^\s@]+\.[^\s@]{2,}/.test(t)) return "email";
  const digits = t.replace(/[\s().-]/g, "");
  if (/(?:\+420|\+421|00420|00421)?[1-9]\d{8}(?!\d)/.test(digits)) return "phone";
  if (/\b\d{6}\/\d{3,4}\b/.test(t)) return "birth_number";
  return null;
}

export function validateCommsBody(body) {
  if (typeof body !== "string" || !body.trim()) {
    return { error: { status: 400, code: "empty_message", error: "Zpráva nesmí být prázdná." } };
  }
  const clean = body.trim();
  if (clean.length > COMMS_MAX_BODY_CHARS) {
    return { error: { status: 400, code: "message_too_long", error: `Zpráva smí mít nejvýš ${COMMS_MAX_BODY_CHARS} znaků.` } };
  }
  const found = detectPersonalData(clean);
  if (found) {
    return {
      error: {
        status: 422,
        code: "personal_data_detected",
        error: "Zpráva vypadá, že obsahuje osobní údaj (e-mail, telefon nebo rodné číslo). Osobní údaje dětí ani rodičů do interní komunikace nepatří — komunikace s uživateli běží jen přes tickety. Údaj odstraňte a odešlete znovu.",
      },
    };
  }
  return { body: clean };
}

const MESSAGE_COLUMNS =
  "m.id, m.room_key AS roomKey, m.thread_id AS threadId, m.author_id AS authorId, " +
  "m.author_role AS authorRole, m.audience_min_role AS audienceMinRole, m.body, " +
  "m.hidden_at AS hiddenAt, m.deleted_at AS deletedAt, m.created_at AS createdAt";

function messageView(row, viewer) {
  const moderator = viewer?.permissions?.includes("comms.moderate");
  const hidden = row.hiddenAt !== null;
  const deleted = row.deletedAt !== null;
  return {
    id: row.id,
    roomKey: row.roomKey,
    threadId: row.threadId ?? null,
    // Autor bez kontaktu: štítek role + číslo účtu.
    authorLabel: row.authorId === null
      ? "Administrátor"
      : `Dobrovolník #${row.authorId}`,
    authorRole: row.authorRole ?? null,
    mine: viewer?.userId != null && row.authorId === viewer.userId,
    audienceMinRole: row.audienceMinRole ?? null,
    body: deleted ? null : hidden && !moderator ? null : row.body,
    hidden,
    deleted,
    createdAt: row.createdAt,
  };
}

/**
 * Zprávy místnosti (chat/oznámení: threadId null; vlákno:
 * konkrétní threadId). Oznámení s audienceMinRole vidí jen
 * role od dané výše. Nejnovějších 100, chronologicky.
 */
export function listCommsMessages(db, room, viewer, { threadId = null } = {}) {
  const rows = db
    .prepare(
      `SELECT ${MESSAGE_COLUMNS} FROM volunteer_comms_messages m
        WHERE m.room_key = ? AND m.thread_id IS ?
        ORDER BY m.id DESC LIMIT 100`,
    )
    .all(room.key, threadId);
  const rank = ROLE_RANK[viewer.role] ?? -1;
  return rows
    .filter((r) => !r.audienceMinRole || rank >= (ROLE_RANK[r.audienceMinRole] ?? 99))
    .reverse()
    .map((r) => messageView(r, viewer));
}

export function listCommsThreads(db, room) {
  return db
    .prepare(
      `SELECT t.id, t.room_key AS roomKey, t.title, t.author_id AS authorId,
              t.created_at AS createdAt,
              (SELECT COUNT(*) FROM volunteer_comms_messages m
                WHERE m.thread_id = t.id AND m.deleted_at IS NULL) AS messageCount,
              (SELECT MAX(created_at) FROM volunteer_comms_messages m
                WHERE m.thread_id = t.id) AS lastMessageAt
         FROM volunteer_comms_threads t
        WHERE t.room_key = ?
        ORDER BY COALESCE(lastMessageAt, t.created_at) DESC, t.id DESC
        LIMIT 100`,
    )
    .all(room.key)
    .map((t) => ({
      id: t.id,
      roomKey: t.roomKey,
      title: t.title,
      authorLabel: t.authorId === null ? "Administrátor" : `Dobrovolník #${t.authorId}`,
      messageCount: Number(t.messageCount ?? 0),
      createdAt: t.createdAt,
      lastMessageAt: t.lastMessageAt ?? null,
    }));
}

export function getCommsThread(db, threadId) {
  return db
    .prepare(
      `SELECT id, room_key AS roomKey, title, author_id AS authorId, created_at AS createdAt
         FROM volunteer_comms_threads WHERE id = ?`,
    )
    .get(threadId) ?? null;
}

export function createCommsThread(db, room, title, authorId) {
  const clean = typeof title === "string" ? title.trim() : "";
  if (!clean || clean.length > COMMS_MAX_TITLE_CHARS) {
    return { error: { status: 400, code: "invalid_title", error: `Název vlákna musí mít 1–${COMMS_MAX_TITLE_CHARS} znaků.` } };
  }
  const found = detectPersonalData(clean);
  if (found) {
    return { error: { status: 422, code: "personal_data_detected", error: "Název vlákna vypadá, že obsahuje osobní údaj. Odstraňte ho prosím." } };
  }
  const info = db
    .prepare("INSERT INTO volunteer_comms_threads (room_key, title, author_id) VALUES (?, ?, ?)")
    .run(room.key, clean, authorId);
  return { thread: getCommsThread(db, Number(info.lastInsertRowid)) };
}

export function postCommsMessage(db, room, { threadId = null, authorId, authorRole, audienceMinRole = null, body }) {
  const info = db
    .prepare(
      `INSERT INTO volunteer_comms_messages
         (room_key, thread_id, author_id, author_role, audience_min_role, body)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(room.key, threadId, authorId, authorRole, audienceMinRole, body);
  const row = db
    .prepare(`SELECT ${MESSAGE_COLUMNS} FROM volunteer_comms_messages m WHERE m.id = ?`)
    .get(Number(info.lastInsertRowid));
  return messageView(row, { userId: authorId, role: authorRole, permissions: [] });
}

export function getCommsMessage(db, messageId) {
  return db
    .prepare(`SELECT ${MESSAGE_COLUMNS} FROM volunteer_comms_messages m WHERE m.id = ?`)
    .get(messageId) ?? null;
}

/** Skrytí/odkrytí moderátorem (obsah zůstává pro moderaci do retence). */
export function setMessageHidden(db, messageId, hidden, actor) {
  const row = getCommsMessage(db, messageId);
  if (!row) return { error: { status: 404, code: "message_not_found", error: "Zpráva nenalezena." } };
  if (row.deletedAt !== null) return { error: { status: 409, code: "message_deleted", error: "Zpráva už je smazaná." } };
  db.prepare(
    hidden
      ? "UPDATE volunteer_comms_messages SET hidden_at = datetime('now'), hidden_by = ? WHERE id = ?"
      : "UPDATE volunteer_comms_messages SET hidden_at = NULL, hidden_by = NULL WHERE id = ?",
  ).run(...(hidden ? [String(actor), messageId] : [messageId]));
  return { message: getCommsMessage(db, messageId) };
}

/** Smazání obsahu (tombstone bez těla; řádek drží vazby do retence). */
export function deleteCommsMessage(db, messageId) {
  const row = getCommsMessage(db, messageId);
  if (!row) return { error: { status: 404, code: "message_not_found", error: "Zpráva nenalezena." } };
  if (row.deletedAt !== null) return { deleted: false };
  db.prepare(
    "UPDATE volunteer_comms_messages SET body = '', deleted_at = datetime('now') WHERE id = ?",
  ).run(messageId);
  db.prepare(
    "UPDATE volunteer_comms_reports SET status = 'resolved', resolved_at = datetime('now') WHERE message_id = ? AND status = 'open'",
  ).run(messageId);
  return { deleted: true };
}

export function reportCommsMessage(db, messageId, reporterId, reason) {
  const row = getCommsMessage(db, messageId);
  if (!row || row.deletedAt !== null) {
    return { error: { status: 404, code: "message_not_found", error: "Zpráva nenalezena." } };
  }
  const cleanReason = typeof reason === "string" && reason.trim()
    ? reason.trim().slice(0, 300)
    : null;
  if (cleanReason && detectPersonalData(cleanReason)) {
    return { error: { status: 422, code: "personal_data_detected", error: "Důvod nahlášení nesmí obsahovat osobní údaje." } };
  }
  const existing = db
    .prepare(
      "SELECT id FROM volunteer_comms_reports WHERE message_id = ? AND reporter_id IS ? AND status = 'open'",
    )
    .get(messageId, reporterId);
  if (existing) return { reportId: existing.id, created: false };
  const info = db
    .prepare(
      "INSERT INTO volunteer_comms_reports (message_id, reporter_id, reason) VALUES (?, ?, ?)",
    )
    .run(messageId, reporterId, cleanReason);
  return { reportId: Number(info.lastInsertRowid), created: true };
}

/** Otevřená hlášení pro moderátora (obsah zprávy vidí moderátor). */
export function listOpenReports(db, viewer) {
  const rows = db
    .prepare(
      `SELECT r.id AS reportId, r.reason, r.created_at AS reportedAt,
              ${MESSAGE_COLUMNS}
         FROM volunteer_comms_reports r
         JOIN volunteer_comms_messages m ON m.id = r.message_id
        WHERE r.status = 'open'
        ORDER BY r.id ASC LIMIT 100`,
    )
    .all();
  return rows.map((r) => ({
    reportId: r.reportId,
    reason: r.reason ?? null,
    reportedAt: r.reportedAt,
    message: messageView(r, viewer),
  }));
}

export function resolveReport(db, reportId, actor) {
  const result = db
    .prepare(
      "UPDATE volunteer_comms_reports SET status = 'resolved', resolved_by = ?, resolved_at = datetime('now') WHERE id = ? AND status = 'open'",
    )
    .run(String(actor), reportId);
  return { resolved: result.changes > 0 };
}

/** Retence: zprávy a prázdná vlákna starší než 12 měsíců pryč. */
export function purgeOldComms(db, now = new Date(), retentionDays = COMMS_RETENTION_DAYS) {
  const cutoff = new Date(now.getTime() - retentionDays * 86_400_000)
    .toISOString().slice(0, 19).replace("T", " ");
  let messages = 0;
  let threads = 0;
  try {
    messages = db
      .prepare("DELETE FROM volunteer_comms_messages WHERE created_at < ?")
      .run(cutoff).changes;
    threads = db
      .prepare(
        `DELETE FROM volunteer_comms_threads
          WHERE created_at < ?
            AND id NOT IN (SELECT thread_id FROM volunteer_comms_messages WHERE thread_id IS NOT NULL)`,
      )
      .run(cutoff).changes;
  } catch {
    return { messages: 0, threads: 0 };
  }
  return { messages: Number(messages ?? 0), threads: Number(threads ?? 0) };
}

/** Vlastní zprávy pro GDPR export účtu. */
export function exportOwnComms(db, userId) {
  try {
    return db
      .prepare(
        `SELECT id, room_key AS roomKey, thread_id AS threadId, body,
                hidden_at AS hiddenAt, deleted_at AS deletedAt, created_at AS createdAt
           FROM volunteer_comms_messages WHERE author_id = ? ORDER BY id`,
      )
      .all(userId)
      .map((m) => ({ ...m, body: m.deletedAt ? null : m.body }));
  } catch {
    return [];
  }
}
