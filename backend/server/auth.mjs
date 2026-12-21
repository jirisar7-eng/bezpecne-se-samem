/**
 * Autentizace rodiče (1.16.0) — účty pro serverovou cestu.
 *
 * Účet zakládá jen rodič (dospělý), e-mail + heslo. Děti zůstávají
 * profily pod účtem, žádný dětský login. Heslo se ukládá jen jako
 * scrypt hash se solí (node:crypto), nikdy jako text. Session je
 * náhodný token (32 bajtů); v databázi je jen jeho SHA-256 otisk,
 * platnost 30 dnů. Reset hesla: token s platností 1 hodina, v DB
 * taky jen otisk. Žádné heslo, token ani klíč se nikdy neloguje.
 *
 * Ověření e-mailu (1.18.17, audit P1-3): registrace e-mailem a
 * heslem zakládá NEOVĚŘENÝ účet (email_verified_at = NULL).
 * Ověřovací token platí 24 hodin, v DB je jen jeho otisk a jde
 * použít jednou. Admin role (ADMIN_EMAILS i ruční povýšení) smí
 * mít jen ověřený účet — neověřený admin se při migraci/startu
 * sníží na usera i tehdy, když je poslední (bezpečnostní odebrání
 * nesmí blokovat ochrana posledního admina; nouzová cesta správy
 * je ADMIN_TOKEN a po ověření e-mailu se admin z ADMIN_EMAILS
 * vrátí automaticky).
 */
import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";

/**
 * Verze podmínek užití, se kterou registrace vyžaduje výslovný
 * souhlas (UCET-027). Musí sedět s klientem (TERMS_VERSION
 * v serverAi.ts) a s textem podmínek; při změně podmínek se
 * zvedne na obou stranách současně.
 */
export const TERMS_VERSION = "podminky-2026-12-15";

export function createAuthTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS consents (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      server_storage INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS reset_tokens (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS email_verification_tokens (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_email_verification_user
      ON email_verification_tokens(user_id);
  `);
  // Migrace RBAC (1.18.15): role účtu. Starší databáze sloupec nemají;
  // všichni existující uživatelé začínají jako 'user', admin se udělí
  // přes ADMIN_EMAILS nebo správu rolí adminem.
  try {
    db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'");
  } catch {
    // Sloupec už existuje — migrace proběhla dřív.
  }
  db.exec("UPDATE users SET role = 'user' WHERE role IS NULL OR role NOT IN ('user', 'admin')");
  // Migrace ověření e-mailu (1.18.17): existující účty začínají jako
  // neověřené (email_verified_at = NULL), dokud vlastnictví schránky
  // neprokážou odkazem z e-mailu nebo přihlášením přes Google.
  // Výjimka: účet už propojený s Google (google_accounts) prošel při
  // propojení ověřením e-mailu u Googlu (email_verified v ID tokenu
  // a shoda adresy), takže se označí za ověřený rovnou.
  try {
    db.exec("ALTER TABLE users ADD COLUMN email_verified_at TEXT");
  } catch {
    // Sloupec už existuje — migrace proběhla dřív.
  }
  const hasGoogleAccounts = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'google_accounts'",
    )
    .get();
  if (hasGoogleAccounts) {
    db.exec(
      `UPDATE users SET email_verified_at = datetime('now')
        WHERE email_verified_at IS NULL
          AND id IN (SELECT user_id FROM google_accounts)`,
    );
  }
  // Migrace souhlasu s podmínkami (UCET-027): čas + verze podmínek,
  // se kterými rodič při registraci výslovně souhlasil. Existující
  // účty zůstávají NULL (souhlas se zpětně nevymýšlí).
  for (const col of ["terms_accepted_at", "terms_version", "parent_guardian_declared_at"]) {
    try {
      db.exec(`ALTER TABLE users ADD COLUMN ${col} TEXT`);
    } catch {
      // Sloupec už existuje — migrace proběhla dřív.
    }
  }
  // Bezpečnostní snížení (1.18.17): neověřený účet nesmí držet roli
  // admin — ani když je poslední. Ochrana posledního admina platí
  // jen pro ruční snížení ověřeného admina správcem, ne pro tohle.
  demoteUnverifiedAdmins(db);
}

/** Sníží všechny neověřené adminy na usera; vrací počet snížených. */
export function demoteUnverifiedAdmins(db) {
  return db
    .prepare(
      "UPDATE users SET role = 'user' WHERE role = 'admin' AND email_verified_at IS NULL",
    )
    .run().changes;
}

/** Role účtů (RBAC, 1.18.15): běžný rodič a administrátor. */
export const ROLES = ["user", "admin"];

export function normalizeRole(role) {
  return role === "admin" ? "admin" : "user";
}

/** Seznam e-mailů prvních adminů z env ADMIN_EMAILS (čárky/středníky/mezery). */
export function parseAdminEmails(value) {
  return String(value ?? "")
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes("@"));
}

/**
 * Povýší OVĚŘENÉ účty z ADMIN_EMAILS na admina (první admin bez
 * zásahu do DB). Neověřený účet se nepovýší nikdy (1.18.17) —
 * registrace na cizí/admin e-mail tak admina nedá. Odebrání
 * e-mailu z env roli samo neruší, to dělá správa rolí adminem
 * (výjimka: neověřený admin se snižuje bezpečnostně, viz výše).
 * Vrací počet povýšených účtů.
 */
export function ensureAdminRoles(db, adminEmails) {
  let promoted = 0;
  const stmt = db.prepare(
    "UPDATE users SET role = 'admin' WHERE email = ? AND role != 'admin' AND email_verified_at IS NOT NULL",
  );
  for (const email of adminEmails) promoted += stmt.run(email).changes;
  return promoted;
}

/** scrypt hash hesla ve tvaru "sůl:hash" (hex). */
export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  try {
    const [salt, hash] = String(stored).split(":");
    if (!salt || !hash) return false;
    const computed = scryptSync(password, salt, 64).toString("hex");
    const a = Buffer.from(computed, "hex");
    const b = Buffer.from(hash, "hex");
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

/** Nová session (30 dnů); vrátí token, který se ukáže jen jednou — klientovi. */
export function createSession(db, userId) {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(
    hashToken(token),
    userId,
    expires,
  );
  return token;
}

/** Uživatel podle Bearer tokenu, nebo null (neplatný / vypršelý). */
export function getSessionUser(db, token) {
  if (!token || typeof token !== "string") return null;
  const row = db
    .prepare(
      `SELECT u.id AS id, u.email AS email, u.role AS role,
              u.email_verified_at AS emailVerifiedAt FROM sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > datetime('now')`,
    )
    .get(hashToken(token));
  return row
    ? {
        id: row.id,
        email: row.email,
        role: normalizeRole(row.role),
        emailVerified: row.emailVerifiedAt !== null,
      }
    : null;
}

export function deleteSession(db, token) {
  if (!token) return;
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
}

function hasTable(db, table) {
  return !!db
    .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table);
}
function hasColumn(db, table, column) {
  if (!hasTable(db, table)) return false;
  return db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
}
function deleteWhereUser(db, table, userId, column = "user_id") {
  if (!hasTable(db, table) || !hasColumn(db, table, column)) return 0;
  return Number(db.prepare(`DELETE FROM ${table} WHERE ${column} = ?`).run(userId).changes);
}

/**
 * Organizace, které by po výmazu účtu zůstaly bez správce,
 * ačkoli v nich zůstávají další členové (P1-4). Endpoint výmazu
 * na to uživatele předem upozorní (409) a pokračuje jen po
 * výslovném potvrzení; organizace bez dalších členů se maže
 * celá a varování nepotřebuje.
 */
export function organizationsLeftWithoutAdmin(db, userId, email) {
  if (!hasTable(db, "organization_members") || !hasTable(db, "organizations")) return [];
  const own = db.prepare(
    `SELECT DISTINCT organization_id AS organizationId FROM organization_members
      WHERE user_id = ? OR lower(email) = lower(?)`,
  ).all(userId, email ?? "");
  const result = [];
  for (const { organizationId } of own) {
    const members = db.prepare(
      `SELECT user_id AS userId, email, role, status FROM organization_members
        WHERE organization_id = ? AND status IN ('active', 'invited')`,
    ).all(organizationId);
    const isOwn = (m) => m.userId === userId || String(m.email).toLowerCase() === String(email ?? "").toLowerCase();
    const ownAdmin = members.some((m) => isOwn(m) && m.role === "admin");
    const otherAdmin = members.some((m) => !isOwn(m) && m.role === "admin");
    const others = members.some((m) => !isOwn(m));
    if (ownAdmin && !otherAdmin && others) {
      const org = db.prepare("SELECT id, name FROM organizations WHERE id = ?").get(organizationId);
      if (org) result.push(org);
    }
  }
  return result;
}

/**
 * Úplný výmaz účtu a jeho serverových dat (P1-4, audit
 * C-20261214-05). Inventura všech tabulek a pravidel je
 * v audit-c20261214-05/INVENTURA-VYMAZ-EXPORT-P1-4.md.
 * Explicitní mazání je druhá vrstva vedle FK kaskád
 * (PRAGMA foreign_keys = ON po úklidu osiřelých řádků);
 * nespoléhá se na to, že kaskády běží.
 *
 * Pravidla podle inventury:
 * - řádky vázané user_id (sessiony, souhlasy, sync, trezor,
 *   passkey/Google/ChatGPT, dobrovolník, žádosti o limit)
 *   se mažou;
 * - žádosti o licenci a členství v organizaci vázané
 *   user_id NEBO e-mailem se mažou; organizace bez dalších
 *   členů se maže celá, organizace s dalšími členy zůstává
 *   (endpoint předem varuje, když by zůstala bez správce);
 * - tickety a podněty (feedback) vázané e-mailem/kontaktem
 *   se anonymizují (jméno, kontakt i text pryč) a zůstane
 *   jen anonymizovaná evidence podle stávající retence
 *   (ticket 12 měsíců po vyřízení, podnět podle retence
 *   zamítnutých) — rozhodnutí k potvrzení Jiřím a právní
 *   revizi, viz inventura;
 * - licence na e-mail účtu se anonymizují (držitel pryč),
 *   evidence vydaných licencí zůstává bez vazby na osobu;
 * - odkazy na účet v actor polích (session:user:<id>,
 *   user:<id>, control:<email>) v záznamech jiných lidí
 *   a v admin auditu se anonymizují na 'deleted-user';
 * - e-mail účtu se odstraní i jako podřetězec z volného
 *   textu cizích ticketů/podnětů/zpráv dobrovolníků;
 * - souhlasy s převodem profilů (P1-3), kde byl účet
 *   učitelem, se anonymizují (bez e-mailu a id profilů),
 *   evidence převodu bez osoby zůstává;
 * - anonymní statistiky, GDPR audit s pseudonymním
 *   otiskem a anonymizovaná evidence výše zůstávají
 *   podle svých retencí;
 * - bezpečnostní stav zámku Safety Core (P1-2:
 *   ai_safety_conversations + ai_safety_cooldowns) se
 *   maže celý, bez anonymizované evidence.
 * Vrací souhrn počtů a organizace bez správce (bez obsahu).
 */
/**
 * Normalizace identifikátoru kontaktu podnětu (P2-07):
 * e-mail malými písmeny; telefon jen číslice, bez mezinárodní
 * předvolby 00420/00421/+420/+421 (národní 9místný tvar),
 * aby „+420 777 123 456" a „777123456" byly tentýž
 * identifikátor. Jiný text se porovnává ořezaný malými
 * písmeny. Prázdný/neplatný identifikátor vrací null.
 */
export function normalizeFeedbackIdentifier(contact) {
  if (typeof contact !== "string") return null;
  const trimmed = contact.trim().toLowerCase();
  if (!trimmed) return null;
  if (trimmed.includes("@")) return trimmed;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length >= 9 && /^[+0-9][0-9\s()/-]*$/.test(trimmed)) {
    let national = digits;
    if (national.startsWith("00")) national = national.slice(2);
    if ((national.startsWith("420") || national.startsWith("421")) &&
        national.length === 12) {
      national = national.slice(3);
    }
    return national.length >= 9 ? `tel:${national}` : null;
  }
  return trimmed;
}

/**
 * Identifikátory anonymních podnětů pro GDPR export/výmaz
 * (P2-07): dvojice {id, contact} — samotný telefon ani
 * samotné id nestačí, musí sedět obojí na tentýž řádek.
 * Nejvýš 20 položek; neplatné se tiše zahazují (export ani
 * výmaz nesmí spadnout na cizím tvaru vstupu).
 */
export function parseFeedbackIdentifiers(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const item of value.slice(0, 20)) {
    const id = Number(item?.id);
    const contact = typeof item?.contact === "string" ? item.contact.trim() : "";
    if (Number.isInteger(id) && id > 0 && contact.length >= 3 && contact.length <= 120 &&
        normalizeFeedbackIdentifier(contact)) {
      out.push({ id, contact });
    }
  }
  return out;
}

/** Sedí identifikátor {id, contact} na řádek podnětu? */
export function feedbackIdentifierMatches(row, identifier) {
  return !!row && Number(row.id) === identifier.id &&
    normalizeFeedbackIdentifier(row.contact) !== null &&
    normalizeFeedbackIdentifier(row.contact) ===
      normalizeFeedbackIdentifier(identifier.contact);
}

export function deleteUserData(db, userId, feedbackIdentifiers = []) {
  const userRow = db.prepare("SELECT email FROM users WHERE id = ?").get(userId);
  const email = userRow?.email ?? null;
  const summary = {
    ticketsAnonymized: 0,
    feedbackAnonymized: 0,
    licenseRequestsDeleted: 0,
    profileLimitRequestsDeleted: 0,
    organizationMembershipsDeleted: 0,
    organizationsDeleted: 0,
    organizationsWithoutAdmin: [],
  };
  if (!userRow) return summary;

  // Tickety navázané přes žádosti účtu (i kdyby e-mail ticketu
  // byl jiný než e-mail účtu) se anonymizují spolu s ostatními.
  const linkedTicketIds = new Set();
  for (const table of ["profile_limit_requests", "license_requests"]) {
    if (hasTable(db, table) && hasColumn(db, table, "ticket_id")) {
      const rows = table === "license_requests"
        ? db.prepare(
            `SELECT ticket_id AS ticketId FROM license_requests
              WHERE (user_id = ? OR lower(contact_email) = lower(?)) AND ticket_id IS NOT NULL`,
          ).all(userId, email)
        : db.prepare(
            `SELECT ticket_id AS ticketId FROM profile_limit_requests
              WHERE user_id = ? AND ticket_id IS NOT NULL`,
          ).all(userId);
      for (const row of rows) linkedTicketIds.add(row.ticketId);
    }
  }

  // Tickety podle e-mailu: anonymizovat kontakt i text,
  // evidenci (kategorie, časy) ponechat do retence
  // 12 měsíců po vyřízení; nevyřízený se vyřízením
  // anonymizace uzavře, ať retence vůbec běží.
  if (hasTable(db, "tickets")) {
    const resolvedCol = hasColumn(db, "tickets", "resolved_at")
      ? ", resolved_at = COALESCE(resolved_at, datetime('now'))"
      : "";
    summary.ticketsAnonymized += Number(db.prepare(
      `UPDATE tickets
          SET name = NULL, email = NULL,
              message = '[smazáno při výmazu účtu]', status = 'resolved'${resolvedCol}
        WHERE lower(email) = lower(?)`,
    ).run(email).changes);
    for (const ticketId of linkedTicketIds) {
      summary.ticketsAnonymized += Number(db.prepare(
        `UPDATE tickets
            SET name = NULL, email = NULL,
                message = '[smazáno při výmazu účtu]', status = 'resolved'${resolvedCol}
          WHERE id = ? AND email IS NOT NULL`,
      ).run(ticketId).changes);
    }
  }
  // Podněty podle kontaktu obsahujícího e-mail účtu:
  // anonymizovat kontakt i text, zrušit souhlas se
  // zveřejněním a uzavřít jako zamítnuté, ať běží retence
  // (čekající podnět by se jinak nikdy nesmazal).
  if (hasTable(db, "feedback")) {
    summary.feedbackAnonymized = Number(db.prepare(
      `UPDATE feedback
          SET contact = NULL, text = '[smazáno při výmazu účtu]',
              publish_consent = 0, status = 'rejected',
              decided_at = COALESCE(decided_at, datetime('now'))
        WHERE contact IS NOT NULL AND instr(lower(contact), lower(?)) > 0`,
    ).run(email).changes);
    // P2-07: telefonní podnět bez e-mailu se k účtu přiřadí
    // jen přes výslovný identifikátor {id, contact} dodaný
    // u výmazu (obojí musí sedět); bez něj zůstává anonymní
    // a maže ho retence pending (viz RETENTION_DAYS).
    for (const identifier of parseFeedbackIdentifiers(feedbackIdentifiers)) {
      const row = db.prepare(
        "SELECT id, contact FROM feedback WHERE id = ?",
      ).get(identifier.id);
      if (!feedbackIdentifierMatches(row, identifier)) continue;
      summary.feedbackAnonymized += Number(db.prepare(
        `UPDATE feedback
            SET contact = NULL, text = '[smazáno při výmazu účtu]',
                publish_consent = 0, status = 'rejected',
                decided_at = COALESCE(decided_at, datetime('now'))
          WHERE id = ? AND contact IS NOT NULL`,
      ).run(identifier.id).changes);
    }
  }
  // E-mail jako podřetězec volného textu cizích záznamů.
  for (const [table, columns] of [
    ["tickets", ["name", "message"]],
    ["feedback", ["text"]],
    ["volunteer_comms_messages", ["body"]],
    ["volunteer_comms_threads", ["title"]],
    ["admin_audit_log", ["detail"]],
    ["license_requests", ["note"]],
    ["profile_limit_requests", ["reason"]],
  ]) {
    if (!hasTable(db, table)) continue;
    for (const column of columns) {
      if (!hasColumn(db, table, column)) continue;
      // P2-06: SQLite replace() je case-sensitive, takže
      // smíšená velikost („JaN@Example.CZ") by přežila.
      // Řádky najde lower() a náhradu dělá JS regex s /gi.
      const rows = db.prepare(
        `SELECT rowid AS _rowid, ${column} AS _value FROM ${table}
          WHERE ${column} IS NOT NULL AND instr(lower(${column}), lower(?)) > 0`,
      ).all(email);
      const pattern = new RegExp(
        email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
      const update = db.prepare(
        `UPDATE ${table} SET ${column} = ? WHERE rowid = ?`);
      for (const row of rows) {
        update.run(String(row._value).replace(pattern, "[smazáno]"), row._rowid);
      }
    }
  }

  summary.profileLimitRequestsDeleted = deleteWhereUser(db, "profile_limit_requests", userId);
  if (hasTable(db, "license_requests")) {
    summary.licenseRequestsDeleted = Number(db.prepare(
      "DELETE FROM license_requests WHERE user_id = ? OR lower(contact_email) = lower(?)",
    ).run(userId, email).changes);
  }

  // Členství v organizacích (user_id nebo e-mail) a osud
  // organizací, kde byl účet členem.
  if (hasTable(db, "organization_members")) {
    summary.organizationsWithoutAdmin = organizationsLeftWithoutAdmin(db, userId, email)
      .map((org) => org.id);
    const orgIds = db.prepare(
      `SELECT DISTINCT organization_id AS organizationId FROM organization_members
        WHERE user_id = ? OR lower(email) = lower(?)`,
    ).all(userId, email).map((row) => row.organizationId);
    summary.organizationMembershipsDeleted = Number(db.prepare(
      "DELETE FROM organization_members WHERE user_id = ? OR lower(email) = lower(?)",
    ).run(userId, email).changes);
    if (hasColumn(db, "organization_members", "invited_by")) {
      db.prepare("UPDATE organization_members SET invited_by = NULL WHERE invited_by = ?")
        .run(userId);
    }
    for (const organizationId of orgIds) {
      const remaining = db.prepare(
        `SELECT COUNT(*) AS n FROM organization_members
          WHERE organization_id = ? AND status IN ('active', 'invited')`,
      ).get(organizationId).n;
      if (Number(remaining) === 0 && hasTable(db, "organizations")) {
        // Organizace bez dalších členů: smazat celou vč.
        // historických členství; evidence převodů profilů
        // zůstává anonymizovaná bez vazby na organizaci.
        db.prepare("DELETE FROM organization_members WHERE organization_id = ?")
          .run(organizationId);
        if (hasTable(db, "license_requests") && hasColumn(db, "license_requests", "organization_id")) {
          db.prepare("UPDATE license_requests SET organization_id = NULL WHERE organization_id = ?")
            .run(organizationId);
        }
        if (hasTable(db, "org_profile_transfer_consents")) {
          db.prepare(
            "UPDATE org_profile_transfer_consents SET organization_id = NULL WHERE organization_id = ?",
          ).run(organizationId);
        }
        summary.organizationsDeleted += Number(
          db.prepare("DELETE FROM organizations WHERE id = ?").run(organizationId).changes,
        );
      }
    }
  }

  // Souhlasy s převodem profilů (P1-3): evidenci převodu
  // ponechat bez osoby učitele a bez id profilů dětí.
  if (hasTable(db, "org_profile_transfer_consents")) {
    db.prepare(
      `UPDATE org_profile_transfer_consents
          SET teacher_user_id = NULL, teacher_email = NULL, profile_ids_json = NULL
        WHERE teacher_user_id = ? OR lower(teacher_email) = lower(?)`,
    ).run(userId, email);
  }

  // Odkazy na účet v actor polích záznamů jiných lidí.
  const actorValues = [`session:user:${userId}`, `user:${userId}`, `control:${email}`, email];
  for (const [table, column] of [
    ["admin_audit_log", "actor"],
    ["admin_audit_log", "target"],
    ["license_requests", "decided_by"],
    ["profile_limit_requests", "decided_by"],
    ["volunteer_agreements", "decided_by"],
    ["volunteer_roles", "granted_by"],
    ["volunteer_roles", "revoked_by"],
    ["volunteer_permission_overrides", "set_by"],
    ["volunteer_permission_overrides", "cleared_by"],
    ["volunteer_training_records", "recorded_by"],
    ["volunteer_identity_verifications", "verified_by"],
    ["volunteer_comms_messages", "hidden_by"],
    ["volunteer_comms_reports", "resolved_by"],
    ["licenses", "created_by"],
    ["feature_flags", "updated_by"],
    ["feature_flag_overrides", "updated_by"],
    ["org_profile_transfer_consents", "executed_by"],
  ]) {
    if (!hasTable(db, table) || !hasColumn(db, table, column)) continue;
    // P2-06: actor varianty s e-mailem („control:Jan@…",
    // holý e-mail) se porovnávají case-insensitive.
    db.prepare(
      `UPDATE ${table} SET ${column} = 'deleted-user'
        WHERE lower(${column}) IN (lower(?), lower(?), lower(?), lower(?))`,
    ).run(...actorValues);
  }

  // Interní komunikace dobrovolníků: vlastní zprávy, vlákna
  // a hlášení se mažou s účtem (ne jen anonymizace autora).
  // Explicitně i kaskáda: hlášení na vlastní zprávy a zprávy
  // ve vlastních vláknech, ať nezůstanou osiřelé bez FK.
  if (hasTable(db, "volunteer_comms_reports") && hasTable(db, "volunteer_comms_messages")) {
    db.prepare(
      `DELETE FROM volunteer_comms_reports
        WHERE message_id IN (SELECT id FROM volunteer_comms_messages WHERE author_id = ?)`,
    ).run(userId);
  }
  if (hasTable(db, "volunteer_comms_messages") && hasTable(db, "volunteer_comms_threads")) {
    db.prepare(
      `DELETE FROM volunteer_comms_messages
        WHERE thread_id IN (SELECT id FROM volunteer_comms_threads WHERE author_id = ?)`,
    ).run(userId);
  }
  deleteWhereUser(db, "volunteer_comms_reports", userId, "reporter_id");
  deleteWhereUser(db, "volunteer_comms_messages", userId, "author_id");
  deleteWhereUser(db, "volunteer_comms_threads", userId, "author_id");

  // Vše vázané user_id: sessiony, souhlasy vč. historie,
  // sync, trezor, passkey/Google/ChatGPT, dobrovolník.
  for (const table of [
    "sessions", "consents", "consent_records", "reset_tokens",
    "email_verification_tokens", "chatgpt_tokens", "oauth_states",
    "sync_documents", "vault_records", "vault_pairing", "vault_meta",
    "passkey_credentials", "passkey_challenges", "google_accounts",
    "google_login_codes", "volunteer_agreements", "volunteer_roles",
    "volunteer_training_records", "volunteer_identity_verifications",
    "volunteer_permission_overrides",
    // P1-2: bezpečnostní stav zámku Safety Core (konverzace
    // i účetní cooldown) se maže s účtem celý.
    "ai_safety_conversations", "ai_safety_cooldowns",
    // Admin override přepínačů účtu (schéma 16) — explicitní
    // DELETE, tabulka nemá FK kaskádu.
    "feature_flag_overrides",
  ]) {
    deleteWhereUser(db, table, userId);
  }

  // Licence vydané na e-mail účtu: držitel se anonymizuje
  // (jméno i e-mail pryč), samotná licence zůstává pro
  // evidenci vydaných licencí bez vazby na osobu.
  if (hasTable(db, "licenses")) {
    db.prepare(
      `UPDATE licenses SET holder_name = '[smazáno]', holder_email = NULL
        WHERE lower(holder_email) = lower(?)`,
    ).run(email);
  }
  db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  return summary;
}

/**
 * Úklid osiřelých řádků před zapnutím FK (P1-4): řádky,
 * jejichž rodičovský účet/organizace/vlákno už neexistuje
 * (např. po starém neúplném výmazu), se smažou nebo
 * anonymizují stejnými pravidly jako při výmazu účtu.
 * Žádosti z webu bez účtu (license_requests.user_id NULL)
 * ani pozvaní učitelé bez účtu (organization_members
 * .user_id NULL) nejsou osiřelí a zůstávají. Idempotentní:
 * druhý běh nic nemaže. Vrací počty podle tabulek.
 */
export function cleanupOrphanedRows(db) {
  const counts = {};
  const run = (key, sql) => {
    counts[key] = Number(db.prepare(sql).run().changes);
  };
  db.exec("BEGIN");
  try {
    // Komunikace dobrovolníků bez autora/vlákna/zprávy.
    // Pořadí vlákna -> zprávy -> hlášení s explicitní
    // kaskádou, ať po jednom běhu nic osiřelého nezůstane.
    if (hasTable(db, "volunteer_comms_messages") && hasTable(db, "volunteer_comms_threads")) {
      run("volunteer_comms_messages_in_orphan_threads",
        `DELETE FROM volunteer_comms_messages
          WHERE thread_id IN (SELECT id FROM volunteer_comms_threads
                               WHERE author_id IS NOT NULL
                                 AND author_id NOT IN (SELECT id FROM users))`);
    }
    if (hasTable(db, "volunteer_comms_threads")) {
      run("volunteer_comms_threads",
        `DELETE FROM volunteer_comms_threads
          WHERE author_id IS NOT NULL AND author_id NOT IN (SELECT id FROM users)`);
    }
    if (hasTable(db, "volunteer_comms_messages")) {
      run("volunteer_comms_messages",
        `DELETE FROM volunteer_comms_messages
          WHERE (author_id IS NOT NULL AND author_id NOT IN (SELECT id FROM users))
             OR (thread_id IS NOT NULL AND thread_id NOT IN (SELECT id FROM volunteer_comms_threads))`);
    }
    if (hasTable(db, "volunteer_comms_reports")) {
      run("volunteer_comms_reports",
        `DELETE FROM volunteer_comms_reports
          WHERE (reporter_id IS NOT NULL AND reporter_id NOT IN (SELECT id FROM users))
             OR message_id NOT IN (SELECT id FROM volunteer_comms_messages)`);
    }
    // Řádky vázané na neexistující účet.
    for (const table of [
      "sessions", "consents", "consent_records", "reset_tokens",
      "email_verification_tokens", "chatgpt_tokens", "oauth_states",
      "sync_documents", "vault_records", "vault_pairing", "vault_meta",
      "passkey_credentials", "google_accounts", "google_login_codes",
      "volunteer_agreements", "volunteer_roles",
      "volunteer_training_records", "volunteer_identity_verifications",
      "volunteer_permission_overrides", "profile_limit_requests",
      "ai_safety_conversations", "ai_safety_cooldowns",
      "feature_flag_overrides",
    ]) {
      if (hasTable(db, table)) {
        run(table, `DELETE FROM ${table} WHERE user_id NOT IN (SELECT id FROM users)`);
      }
    }
    if (hasTable(db, "passkey_challenges")) {
      run("passkey_challenges",
        `DELETE FROM passkey_challenges
          WHERE user_id IS NOT NULL AND user_id NOT IN (SELECT id FROM users)`);
    }
    // Žádosti o licenci po smazaném účtu: kontakt i poznámka
    // jsou osobní údaje bez účtu — smazat jako při výmazu.
    if (hasTable(db, "license_requests")) {
      run("license_requests",
        `DELETE FROM license_requests
          WHERE user_id IS NOT NULL AND user_id NOT IN (SELECT id FROM users)`);
      if (hasColumn(db, "license_requests", "organization_id") && hasTable(db, "organizations")) {
        run("license_requests_organization_null",
          `UPDATE license_requests SET organization_id = NULL
            WHERE organization_id IS NOT NULL
              AND organization_id NOT IN (SELECT id FROM organizations)`);
      }
      if (hasColumn(db, "license_requests", "ticket_id") && hasTable(db, "tickets")) {
        run("license_requests_ticket_null",
          `UPDATE license_requests SET ticket_id = NULL
            WHERE ticket_id IS NOT NULL AND ticket_id NOT IN (SELECT id FROM tickets)`);
      }
    }
    if (hasTable(db, "profile_limit_requests") && hasTable(db, "tickets")) {
      run("profile_limit_requests_ticket_null",
        `UPDATE profile_limit_requests SET ticket_id = NULL
          WHERE ticket_id IS NOT NULL AND ticket_id NOT IN (SELECT id FROM tickets)`);
    }
    // Členství bez organizace nebo po smazaném účtu.
    if (hasTable(db, "organization_members")) {
      run("organization_members",
        `DELETE FROM organization_members
          WHERE organization_id NOT IN (SELECT id FROM organizations)
             OR (user_id IS NOT NULL AND user_id NOT IN (SELECT id FROM users))`);
      if (hasColumn(db, "organization_members", "invited_by")) {
        run("organization_members_invited_by_null",
          `UPDATE organization_members SET invited_by = NULL
            WHERE invited_by IS NOT NULL AND invited_by NOT IN (SELECT id FROM users)`);
      }
      // Organizace, které po úklidu nemají žádné členství.
      if (hasTable(db, "organizations")) {
        const emptyOrgs = db.prepare(
          `SELECT id FROM organizations
            WHERE id NOT IN (SELECT organization_id FROM organization_members)`,
        ).all().map((row) => row.id);
        for (const organizationId of emptyOrgs) {
          if (hasTable(db, "license_requests") && hasColumn(db, "license_requests", "organization_id")) {
            db.prepare("UPDATE license_requests SET organization_id = NULL WHERE organization_id = ?")
              .run(organizationId);
          }
          if (hasTable(db, "org_profile_transfer_consents")) {
            db.prepare(
              "UPDATE org_profile_transfer_consents SET organization_id = NULL WHERE organization_id = ?",
            ).run(organizationId);
          }
        }
        counts.organizations = 0;
        for (const organizationId of emptyOrgs) {
          counts.organizations += Number(
            db.prepare("DELETE FROM organizations WHERE id = ?").run(organizationId).changes,
          );
        }
      }
    }
    // Evidence převodů profilů po smazaném učiteli/organizaci:
    // anonymizovat, evidenci bez osoby ponechat.
    if (hasTable(db, "org_profile_transfer_consents")) {
      run("org_profile_transfer_consents_anonymized",
        `UPDATE org_profile_transfer_consents
            SET teacher_user_id = NULL, teacher_email = NULL, profile_ids_json = NULL
          WHERE teacher_user_id IS NOT NULL
            AND teacher_user_id NOT IN (SELECT id FROM users)`);
      run("org_profile_transfer_consents_organization_null",
        `UPDATE org_profile_transfer_consents SET organization_id = NULL
          WHERE organization_id IS NOT NULL
            AND organization_id NOT IN (SELECT id FROM organizations)`);
      if (hasColumn(db, "org_profile_transfer_consents", "member_id")) {
        run("org_profile_transfer_consents_member_null",
          `UPDATE org_profile_transfer_consents SET member_id = NULL
            WHERE member_id IS NOT NULL
              AND member_id NOT IN (SELECT id FROM organization_members)`);
      }
    }
    db.exec("COMMIT");
  } catch (err) {
    try { db.exec("ROLLBACK"); } catch { /* transakce už skončila */ }
    throw err;
  }
  return counts;
}

/** E-mail jen v základním tvaru (ne plná validace RFC — stačí na účet rodiče). */
export function isValidEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

/**
 * Token pro reset hesla (1 hodina); vrátí token, který se ukáže
 * jen jednou. SEC-065 (1.18.21): nový požadavek ruší všechny
 * předchozí reset tokeny účtu, takže platí vždy jen poslední
 * odeslaný odkaz (stejně jako u ověřovacího tokenu). Po použití
 * endpoint maže všechny tokeny účtu — token je jednorázový.
 */
export function createResetToken(db, userId) {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
  db.prepare("DELETE FROM reset_tokens WHERE user_id = ?").run(userId);
  db.prepare("INSERT INTO reset_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(
    hashToken(token),
    userId,
    expires,
  );
  return token;
}

/** user_id podle reset tokenu, nebo null. */
export function getResetTokenUser(db, token) {
  if (!token || typeof token !== "string") return null;
  const row = db
    .prepare("SELECT user_id AS userId FROM reset_tokens WHERE token_hash = ? AND expires_at > datetime('now')")
    .get(hashToken(token));
  if (!row) {
    // Vypršelý token rovnou uklidit, ať v DB nezůstává použitelný
    // ani po posunu času / obnově zálohy.
    db.prepare(
      "DELETE FROM reset_tokens WHERE token_hash = ? AND expires_at <= datetime('now')",
    ).run(hashToken(token));
    return null;
  }
  return row.userId;
}

export function deleteResetToken(db, token) {
  if (!token) return;
  db.prepare("DELETE FROM reset_tokens WHERE token_hash = ?").run(hashToken(token));
}

/** Platnost ověřovacího odkazu (1.18.17): 24 hodin. */
export const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
/** Nejkratší odstup mezi dvěma ověřovacími e-maily na jeden účet. */
export const EMAIL_VERIFICATION_RESEND_COOLDOWN_MS = 60 * 1000;

/**
 * Nový ověřovací token (24 hodin); předchozí tokeny účtu se ruší,
 * takže platí vždy jen poslední odeslaný odkaz. Vrací token, který
 * se ukáže jen jednou — v e-mailu; v DB je jen jeho otisk.
 */
export function createEmailVerificationToken(db, userId) {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
  db.prepare("DELETE FROM email_verification_tokens WHERE user_id = ?").run(userId);
  db.prepare(
    "INSERT INTO email_verification_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
  ).run(hashToken(token), userId, expires);
  return token;
}

/** Kdy byl pro účet naposledy vytvořený ověřovací token (ms epoch), nebo null. */
export function lastEmailVerificationTokenAt(db, userId) {
  const row = db
    .prepare(
      "SELECT MAX(created_at) AS createdAt FROM email_verification_tokens WHERE user_id = ?",
    )
    .get(userId);
  if (!row?.createdAt) return null;
  const ms = new Date(`${row.createdAt.replace(" ", "T")}Z`).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/** Označí účet jako ověřený (první ověření; opakované čas nepřepisuje). */
export function markEmailVerified(db, userId) {
  db.prepare(
    "UPDATE users SET email_verified_at = datetime('now') WHERE id = ? AND email_verified_at IS NULL",
  ).run(userId);
  db.prepare("DELETE FROM email_verification_tokens WHERE user_id = ?").run(userId);
}

/**
 * Jednorázové spotřebování ověřovacího tokenu: platný token účet
 * ověří a sám se smaže (podruhé neplatí), neplatný/vypršelý vrací
 * null. Vrací { id, email, role } ověřeného účtu.
 */
export function consumeEmailVerificationToken(db, token) {
  if (!token || typeof token !== "string") return null;
  const row = db
    .prepare(
      `SELECT u.id AS id, u.email AS email, u.role AS role
         FROM email_verification_tokens t JOIN users u ON u.id = t.user_id
        WHERE t.token_hash = ? AND t.expires_at > datetime('now')`,
    )
    .get(hashToken(token));
  // Token se maže vždy, i vypršelý — jednorázovost a úklid v jednom.
  db.prepare("DELETE FROM email_verification_tokens WHERE token_hash = ?").run(hashToken(token));
  if (!row) return null;
  markEmailVerified(db, row.id);
  return { id: row.id, email: row.email, role: normalizeRole(row.role) };
}
