/**
 * Administrace dobrovolníků podle RBAC rolí.
 *
 * Dobrovolnické role jsou ODDĚLENÉ od systémové role účtu
 * (users.role user/admin v auth.mjs): dobrovolnický "admin"
 * spravuje dobrovolníky, podněty a tickety, ale nedostane se
 * k systémové administraci (účty, přepínače, licence, záznamy
 * hovorů) — ta zůstává jen systémovému adminovi / ADMIN_TOKENu.
 *
 * Role (kumulativní oprávnění, princip nejmenšího přístupu):
 * - volunteer: přehled (jen počty) + interní komunikace
 *                dobrovolníků + vlastní úkoly + vlastní školení
 * - reviewer:  + čtení čekajících podnětů BEZ kontaktu
 * - editor:    + schválení/zamítnutí podnětu
 * - moderator: + mazání podnětu, tickety vč. e-mailu a změna
 *                stavu, moderace interní komunikace
 * - admin:     + správa dobrovolnických rolí a individuálních
 *                oprávnění, schvalování e-smluv, oznámení
 *                dobrovolníkům a čtení audit logu
 *
 * Štítek role (Jiří 14. 12. 2026): po schválení e-smlouvy a
 * udělení role vidí uživatel důstojný štítek podle role
 * v účtu aplikace, na stránce e-smlouvy i v Controlu.
 * Bez schválené e-smlouvy nebo bez role štítek nevznikne.
 *
 * Individuální oprávnění (Jiří 14. 12. 2026): administrátor
 * může konkrétnímu dobrovolníkovi jednotlivé oprávnění
 * z katalogu přidat (grant) nebo odebrat (revoke) nad rámec
 * role; reset vrací výchozí sadu role. Platí okamžitě při
 * každém požadavku. Individuální nastavení NIKDY neobejde
 * safeguarding brány (ověřený e-mail, schválená e-smlouva,
 * školení/ověření pro citlivá oprávnění) a katalog záměrně
 * neobsahuje dětské účty, záznamy hovorů, přepínače ani
 * licence. Správní oprávnění (roles.manage, agreements.decide,
 * audit.read) nelze individuálně přidat ne-adminovi — jinak
 * by šlo obejít správu rolí; odebrat je adminovi individuálně
 * lze.
 *
 * Komunikace (Jiří 14. 12. 2026): oznámení, vlákna a chat
 * v Controlu jsou jen interní komunikace dobrovolníků mezi
 * sebou. Komunikace s uživateli (rodiči) zůstává výhradně
 * přes ticket systém (tickets.read/tickets.status).
 *
 * Podmínky přístupu (kontrolují se při KAŽDÉM požadavku, takže
 * odebrání role i odvolání e-smlouvy platí okamžitě):
 * ověřený e-mail + schválená aktivní e-smlouva v aktuální
 * verzi + aktivní (neodebraná) role + platné školení podle role a u rolí
 * moderator/admin ověření totožnosti (safeguarding.mjs).
 * Žádná role neopravňuje ke kontaktu s dítětem. Bez role není přístup k žádným datům
 * administrace — ani k počtům.
 *
 * Udělení/změna/odebrání role: jen systémový admin, ADMIN_TOKEN
 * nebo dobrovolnický admin. Vlastní roli si session aktér změnit
 * ani odebrat nemůže (pojistka proti zamknutí správy).
 * Všechny mutace i čtení ticketů (osobní údaje) jdou do
 * admin_audit_logu bez obsahu zpráv a bez kontaktů.
 */
import {
  VOLUNTEER_DOC_VERSION,
  getVolunteerAgreement,
  isVolunteerAgreementVersionValid,
} from "./volunteer.mjs";
import { ROLE_SAFEGUARDING_REQUIREMENTS, safeguardingStatus } from "./safeguarding.mjs";

export const VOLUNTEER_ROLES = ["volunteer", "reviewer", "editor", "moderator", "admin"];

/**
 * Katalog oprávnění dobrovolníků. Jen funkce, které backend
 * skutečně umí; žádné dětské účty, záznamy hovorů, přepínače
 * ani licence tu nejsou a individuálně je přidat nejde.
 * safeguarding = školení (a případně ověření totožnosti)
 * nutné pro účinnost oprávnění i při individuálním přidání.
 */
export const VOLUNTEER_PERMISSION_CATALOG = [
  { key: "dashboard.read", labelCs: "Přehled (jen počty)", labelSk: "Prehľad (len počty)", training: ["safeguarding_basics"], identityVerification: false },
  { key: "comms.read", labelCs: "Interní komunikace — čtení", labelSk: "Interná komunikácia — čítanie", training: ["safeguarding_basics"], identityVerification: false },
  { key: "comms.write", labelCs: "Interní komunikace — psaní", labelSk: "Interná komunikácia — písanie", training: ["safeguarding_basics"], identityVerification: false },
  { key: "feedback.read", labelCs: "Podněty rodičů — čtení bez kontaktu", labelSk: "Podnety rodičov — čítanie bez kontaktu", training: ["safeguarding_basics", "gdpr_privacy"], identityVerification: false },
  { key: "feedback.decide", labelCs: "Podněty — schválení/zamítnutí", labelSk: "Podnety — schválenie/zamietnutie", training: ["safeguarding_basics", "gdpr_privacy", "content_review"], identityVerification: false },
  { key: "feedback.delete", labelCs: "Podněty — mazání", labelSk: "Podnety — mazanie", training: ["safeguarding_basics", "gdpr_privacy", "incident_response"], identityVerification: false },
  { key: "tickets.read", labelCs: "Tickety uživatelů — čtení vč. kontaktu", labelSk: "Tickety používateľov — čítanie vrátane kontaktu", training: ["safeguarding_basics", "gdpr_privacy", "incident_response"], identityVerification: true },
  { key: "tickets.status", labelCs: "Tickety — změna stavu", labelSk: "Tickety — zmena stavu", training: ["safeguarding_basics", "gdpr_privacy", "incident_response"], identityVerification: true },
  { key: "comms.moderate", labelCs: "Interní komunikace — moderace", labelSk: "Interná komunikácia — moderácia", training: ["safeguarding_basics", "gdpr_privacy", "incident_response"], identityVerification: true },
  { key: "comms.announce", labelCs: "Oznámení dobrovolníkům", labelSk: "Oznámenia dobrovoľníkom", training: ["safeguarding_basics", "gdpr_privacy", "incident_response"], identityVerification: true },
  { key: "roles.manage", labelCs: "Správa rolí a oprávnění dobrovolníků", labelSk: "Správa rolí a oprávnení dobrovoľníkov", training: ["safeguarding_basics", "gdpr_privacy", "incident_response"], identityVerification: true, adminOnlyGrant: true },
  { key: "agreements.decide", labelCs: "Schvalování e-smluv", labelSk: "Schvaľovanie e-zmlúv", training: ["safeguarding_basics", "gdpr_privacy", "incident_response"], identityVerification: true, adminOnlyGrant: true },
  { key: "tasks.read", labelCs: "Úkoly — moje a volné pro mou roli", labelSk: "Úlohy — moje a voľné pre moju rolu", training: ["safeguarding_basics"], identityVerification: false },
  { key: "tasks.update", labelCs: "Úkoly — převzít a dokončit vlastní", labelSk: "Úlohy — prevziať a dokončiť vlastné", training: ["safeguarding_basics"], identityVerification: false },
  { key: "tasks.assign", labelCs: "Úkoly — zadávat a sledovat všechny", labelSk: "Úlohy — zadávať a sledovať všetky", training: ["safeguarding_basics", "gdpr_privacy", "incident_response"], identityVerification: true },
  { key: "feedback.review", labelCs: "Podněty — revizní poznámka a doporučení", labelSk: "Podnety — revízna poznámka a odporúčanie", training: ["safeguarding_basics", "gdpr_privacy"], identityVerification: false },
  { key: "tickets.reply", labelCs: "Tickety — odpověď dospělému e-mailem přes systém", labelSk: "Tickety — odpoveď dospelému e-mailom cez systém", training: ["safeguarding_basics", "gdpr_privacy", "incident_response"], identityVerification: true },
  { key: "tickets.note", labelCs: "Tickety — interní poznámka a přiřazení", labelSk: "Tickety — interná poznámka a priradenie", training: ["safeguarding_basics", "gdpr_privacy", "incident_response"], identityVerification: true },
  // Šablony odpovědí podpory (16. 12. 2026): použít smí
  // tickets.reply, zakládat/upravovat/archivovat jen vyšší
  // role — výchozí jen admin a individuálně ne-adminovi
  // přidat nelze (adminOnlyGrant), jinak by šlo obejít
  // schvalování textů posílaných rodičům.
  { key: "tickets.templates.manage", labelCs: "Tickety — správa šablon odpovědí podpory", labelSk: "Tickety — správa šablón odpovedí podpory", training: ["safeguarding_basics", "gdpr_privacy", "incident_response"], identityVerification: true, adminOnlyGrant: true },
  { key: "profile.read", labelCs: "Můj stav — e-smlouva, školení a expirace", labelSk: "Môj stav — e-zmluva, školenie a expirácia", training: ["safeguarding_basics"], identityVerification: false },
  { key: "content.read", labelCs: "Obsah — čtení konceptů svého kanálu", labelSk: "Obsah — čítanie konceptov svojho kanála", training: ["safeguarding_basics", "gdpr_privacy"], identityVerification: false },
  { key: "content.review", labelCs: "Obsah — revize článků, novinek a anket", labelSk: "Obsah — revízia článkov, noviniek a ankiet", training: ["safeguarding_basics", "gdpr_privacy", "content_review"], identityVerification: false },
  { key: "web.content.write", labelCs: "Web — psát články, novinky, ankety a stránky", labelSk: "Web — písať články, novinky, ankety a stránky", training: ["safeguarding_basics", "gdpr_privacy", "content_review"], identityVerification: false },
  { key: "app.content.write", labelCs: "Aplikace — psát články, novinky a ankety", labelSk: "Aplikácia — písať články, novinky a ankety", training: ["safeguarding_basics", "gdpr_privacy", "content_review"], identityVerification: false },
  { key: "web.content.publish", labelCs: "Web — schvalovat a publikovat obsah", labelSk: "Web — schvaľovať a publikovať obsah", training: ["safeguarding_basics", "gdpr_privacy", "content_review"], identityVerification: false },
  { key: "app.content.publish", labelCs: "Aplikace — schvalovat a publikovat obsah", labelSk: "Aplikácia — schvaľovať a publikovať obsah", training: ["safeguarding_basics", "gdpr_privacy", "content_review"], identityVerification: false },
  { key: "audit.read", labelCs: "Audit administrace dobrovolníků", labelSk: "Audit administrácie dobrovoľníkov", training: ["safeguarding_basics", "gdpr_privacy", "incident_response"], identityVerification: true, adminOnlyGrant: true },
];

export const VOLUNTEER_PERMISSION_KEYS = VOLUNTEER_PERMISSION_CATALOG.map((p) => p.key);

export function permissionCatalogEntry(key) {
  return VOLUNTEER_PERMISSION_CATALOG.find((p) => p.key === key) ?? null;
}

/** Výchozí sada oprávnění podle role (kumulativní). */
const BASE_WORK = ["dashboard.read", "comms.read", "comms.write", "tasks.read", "tasks.update", "profile.read"];
export const VOLUNTEER_PERMISSIONS = {
  volunteer: [...BASE_WORK],
  reviewer: [...BASE_WORK, "feedback.read", "feedback.review", "content.read", "content.review"],
  editor: [...BASE_WORK, "feedback.read", "feedback.review", "feedback.decide", "content.read", "content.review", "web.content.publish", "app.content.publish"],
  moderator: [
    ...BASE_WORK, "feedback.read", "feedback.review", "feedback.decide", "feedback.delete",
    "tickets.read", "tickets.status", "tickets.reply", "tickets.note",
    "comms.moderate", "tasks.assign", "content.read", "content.review",
    "web.content.write", "app.content.write", "web.content.publish", "app.content.publish",
  ],
  admin: [
    ...BASE_WORK, "feedback.read", "feedback.review", "feedback.decide", "feedback.delete",
    "tickets.read", "tickets.status", "tickets.reply", "tickets.note",
    "comms.moderate", "tasks.assign", "content.read", "content.review",
    "web.content.write", "app.content.write", "web.content.publish", "app.content.publish",
    "comms.announce", "roles.manage", "agreements.decide", "audit.read",
    "tickets.templates.manage",
  ],
};

/** Důstojné štítky rolí CZ+SK (ne dětský odznak). */
export const VOLUNTEER_BADGES = {
  volunteer: { labelCs: "Dobrovolník", labelSk: "Dobrovoľník" },
  reviewer: { labelCs: "Revizor obsahu", labelSk: "Revizor obsahu" },
  editor: { labelCs: "Editor obsahu", labelSk: "Editor obsahu" },
  moderator: { labelCs: "Moderátor", labelSk: "Moderátor" },
  admin: { labelCs: "Administrátor dobrovolníků", labelSk: "Administrátor dobrovoľníkov" },
};

export function badgeForRole(role) {
  return isVolunteerRole(role) ? { role, ...VOLUNTEER_BADGES[role] } : null;
}

/**
 * Štítek účtu: jen schválená aktivní e-smlouva (aktuální nebo
 * grandfathered verze) + aktivní role. Jinak null — štítek
 * nesmí slibovat roli, která neplatí.
 */
export function volunteerBadge(db, userId) {
  const granted = getVolunteerRole(db, userId);
  if (!granted) return null;
  const agreement = getVolunteerAgreement(db, userId);
  if (!agreement?.active || !isVolunteerAgreementVersionValid(agreement)) return null;
  return badgeForRole(granted.role);
}

export function isVolunteerRole(role) {
  return VOLUNTEER_ROLES.includes(role);
}

export function permissionsForRole(role) {
  return isVolunteerRole(role) ? [...VOLUNTEER_PERMISSIONS[role]] : [];
}

export function createVolunteerAdminTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS volunteer_roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('volunteer','reviewer','editor','moderator','admin')),
      granted_by TEXT NOT NULL,
      granted_at TEXT NOT NULL DEFAULT (datetime('now')),
      revoked_by TEXT,
      revoked_at TEXT,
      revoke_reason TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_volunteer_roles_active
      ON volunteer_roles(user_id) WHERE revoked_at IS NULL;
    CREATE INDEX IF NOT EXISTS idx_volunteer_roles_user
      ON volunteer_roles(user_id, id);
    CREATE TABLE IF NOT EXISTS volunteer_permission_overrides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      permission TEXT NOT NULL,
      effect TEXT NOT NULL CHECK (effect IN ('grant','revoke')),
      set_by TEXT NOT NULL,
      set_at TEXT NOT NULL DEFAULT (datetime('now')),
      cleared_by TEXT,
      cleared_at TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_volunteer_perm_overrides_active
      ON volunteer_permission_overrides(user_id, permission)
      WHERE cleared_at IS NULL;
    CREATE INDEX IF NOT EXISTS idx_volunteer_perm_overrides_user
      ON volunteer_permission_overrides(user_id, id);
  `);
}

/** Aktivní individuální výjimky účtu: { permission: 'grant'|'revoke' }. */
export function getPermissionOverrides(db, userId) {
  let rows = [];
  try {
    rows = db
      .prepare(
        `SELECT permission, effect FROM volunteer_permission_overrides
          WHERE user_id = ? AND cleared_at IS NULL ORDER BY permission`,
      )
      .all(userId);
  } catch {
    return {};
  }
  const out = {};
  for (const r of rows) {
    if (VOLUNTEER_PERMISSION_KEYS.includes(r.permission)) out[r.permission] = r.effect;
  }
  return out;
}

/**
 * Splňuje účet safeguarding pro konkrétní oprávnění?
 * Školení se čte přes safeguardingStatus pro umělou roli
 * s požadavky oprávnění — jednodušeji: ověří se moduly
 * a totožnost přímo ze záznamů (fail-closed při chybě).
 */
export function permissionSafeguardingOk(db, userId, permission) {
  const entry = permissionCatalogEntry(permission);
  if (!entry) return false;
  // safeguardingStatus umí jen role; požadavky oprávnění jsou
  // podmnožinou požadavků některé role, proto kontrolujeme
  // přímo záznamy stejným pravidlem (platnost 12 měsíců).
  const nowIso = new Date().toISOString();
  for (const module of entry.training) {
    let row = null;
    try {
      row = db
        .prepare(
          `SELECT expires_at AS expiresAt FROM volunteer_training_records
            WHERE user_id = ? AND module = ? ORDER BY expires_at DESC LIMIT 1`,
        )
        .get(userId, module);
    } catch { row = null; }
    if (!row || row.expiresAt <= nowIso) return false;
  }
  if (entry.identityVerification) {
    let row = null;
    try {
      row = db
        .prepare(
          `SELECT expires_at AS expiresAt FROM volunteer_identity_verifications
            WHERE user_id = ? ORDER BY expires_at DESC LIMIT 1`,
        )
        .get(userId) ?? null;
    } catch { row = null; }
    if (!row || row.expiresAt <= nowIso) return false;
  }
  return true;
}

/**
 * Účinná oprávnění: výchozí sada role + individuální grant
 * − individuální revoke, a nakonec safeguarding filtr —
 * oprávnění bez platného školení/ověření je neúčinné
 * (blocked), i když ho admin individuálně přidal a školení
 * mezitím vypršelo. Pořadí podle katalogu.
 */
export function effectivePermissions(db, userId, role) {
  const base = permissionsForRole(role);
  const overrides = getPermissionOverrides(db, userId);
  const wanted = new Set(base);
  for (const [permission, effect] of Object.entries(overrides)) {
    if (effect === "grant") wanted.add(permission);
    else wanted.delete(permission);
  }
  const permissions = [];
  const blockedPermissions = [];
  for (const key of VOLUNTEER_PERMISSION_KEYS) {
    if (!wanted.has(key)) continue;
    if (permissionSafeguardingOk(db, userId, key)) permissions.push(key);
    else blockedPermissions.push(key);
  }
  return { basePermissions: base, overrides, permissions, blockedPermissions };
}

/**
 * Nastaví individuální výjimku. effect: 'grant' | 'revoke' |
 * null (reset na výchozí sadu role). Cíl musí mít ověřený
 * e-mail, schválenou e-smlouvu a aktivní roli; grant citlivého
 * oprávnění vyžaduje platné školení/ověření už při přidání
 * (a účinnost se dál filtruje při každém požadavku).
 * Historie zůstává (cleared_at), audit dělá volající endpoint
 * bez kontaktů a bez obsahu.
 */
export function setPermissionOverride(db, targetUserId, permission, effect, setBy) {
  const entry = permissionCatalogEntry(permission);
  if (!entry) {
    return { error: { status: 400, code: "invalid_permission", error: "Oprávnění není v katalogu dobrovolnických oprávnění." } };
  }
  if (effect !== "grant" && effect !== "revoke" && effect !== null) {
    return { error: { status: 400, code: "invalid_effect", error: "Efekt musí být grant, revoke, nebo reset (null)." } };
  }
  const target = db
    .prepare("SELECT id, email_verified_at AS emailVerifiedAt FROM users WHERE id = ?")
    .get(targetUserId);
  if (!target) return { error: { status: 404, code: "user_not_found", error: "Účet nenalezen." } };
  const granted = getVolunteerRole(db, target.id);
  if (effect !== null) {
    if (target.emailVerifiedAt === null) {
      return { error: { status: 409, code: "email_not_verified", error: "Individuální oprávnění může mít jen účet s ověřeným e-mailem." } };
    }
    const agreement = getVolunteerAgreement(db, target.id);
    if (!agreement?.active || !isVolunteerAgreementVersionValid(agreement)) {
      return { error: { status: 409, code: "agreement_inactive", error: "Individuální oprávnění může mít jen účet se schválenou aktivní e-smlouvou." } };
    }
    if (!granted) {
      return { error: { status: 409, code: "no_volunteer_role", error: "Nejdřív udělte roli; individuální oprávnění jsou nad rámec role." } };
    }
    if (effect === "grant" && entry.adminOnlyGrant && granted.role !== "admin") {
      return { error: { status: 403, code: "admin_only_permission", error: "Správní oprávnění nelze individuálně přidat ne-adminovi; udělte roli admin." } };
    }
    if (effect === "grant" && !permissionSafeguardingOk(db, target.id, permission)) {
      return { error: { status: 409, code: "training_incomplete", error: "Oprávnění vyžaduje platné školení" + (entry.identityVerification ? " a ověření totožnosti" : "") + " podle katalogu; individuální přidání safeguarding neobejde." } };
    }
  }
  const current = getPermissionOverrides(db, target.id)[permission] ?? null;
  if (current === effect) {
    return { permission, effect, previousEffect: current, changed: false, userId: target.id };
  }
  db.exec("BEGIN");
  try {
    db.prepare(
      `UPDATE volunteer_permission_overrides
          SET cleared_at = datetime('now'), cleared_by = ?
        WHERE user_id = ? AND permission = ? AND cleared_at IS NULL`,
    ).run(String(setBy), target.id, permission);
    if (effect !== null) {
      db.prepare(
        `INSERT INTO volunteer_permission_overrides (user_id, permission, effect, set_by)
         VALUES (?, ?, ?, ?)`,
      ).run(target.id, permission, effect, String(setBy));
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return { permission, effect, previousEffect: current, changed: true, userId: target.id };
}

/** Aktivní (neodebraná) dobrovolnická role účtu, nebo null. */
export function getVolunteerRole(db, userId) {
  const row = db
    .prepare(
      `SELECT id, role, granted_by AS grantedBy, granted_at AS grantedAt
         FROM volunteer_roles
        WHERE user_id = ? AND revoked_at IS NULL
        ORDER BY id DESC LIMIT 1`,
    )
    .get(userId);
  return row && isVolunteerRole(row.role) ? row : null;
}

/**
 * Efektivní přístup do administrace dobrovolníků pro přihlášený
 * účet. Systémový admin (users.role='admin', ověřený) má roli
 * admin i bez dobrovolnické role a e-smlouvy — je to provozovatel.
 * Ostatní: ověřený e-mail + schválená aktivní e-smlouva
 * aktuální verze + aktivní role. Čekající/zamítnutá nestačí. Vrací { role, permissions, via } nebo
 * { error: { status, code, error } }.
 */
export function volunteerAdminAccess(db, user) {
  if (!user) {
    return { error: { status: 401, code: "not_logged_in", error: "Nejste přihlášeni." } };
  }
  if (user.emailVerified !== true) {
    return {
      error: {
        status: 403,
        code: "email_not_verified",
        error: "Administrace dobrovolníků vyžaduje ověřený e-mail účtu.",
      },
    };
  }
  if (user.role === "admin") {
    return {
      role: "admin",
      badge: badgeForRole("admin"),
      permissions: permissionsForRole("admin"),
      basePermissions: permissionsForRole("admin"),
      overrides: {},
      blockedPermissions: [],
      via: "system-admin",
    };
  }
  const agreement = getVolunteerAgreement(db, user.id);
  if (!agreement?.active || !isVolunteerAgreementVersionValid(agreement)) {
    return {
      error: {
        status: 403,
        code: "agreement_inactive",
        error: "Administrace dobrovolníků vyžaduje schválenou aktivní e-smlouvu dobrovolníka v aktuální verzi.",
      },
    };
  }
  const granted = getVolunteerRole(db, user.id);
  if (!granted) {
    return {
      error: {
        status: 403,
        code: "no_volunteer_role",
        error: "Váš účet nemá přidělenou dobrovolnickou roli.",
      },
    };
  }
  const safeguarding = safeguardingStatus(db, user.id, granted.role);
  if (!safeguarding.ok) {
    return {
      error: {
        status: 403,
        code: safeguarding.identityRequired && !safeguarding.identityVerified &&
          safeguarding.missingTraining.length === 0 && safeguarding.expiredTraining.length === 0
          ? "identity_not_verified"
          : "training_incomplete",
        error: "Přístup vyžaduje platné školení podle role" +
          (safeguarding.identityRequired ? " a ověření totožnosti koordinátorem" : "") +
          ". Soukromý kontakt s dítětem je zakázaný pro všechny role.",
        safeguarding,
      },
    };
  }
  const effective = effectivePermissions(db, user.id, granted.role);
  return {
    role: granted.role,
    badge: badgeForRole(granted.role),
    permissions: effective.permissions,
    basePermissions: effective.basePermissions,
    overrides: effective.overrides,
    blockedPermissions: effective.blockedPermissions,
    via: "volunteer-role",
    safeguarding,
  };
}

export function hasPermission(access, permission) {
  return !!access && !access.error && access.permissions.includes(permission);
}

/**
 * Udělí nebo změní dobrovolnickou roli. Cíl musí mít ověřený
 * e-mail a schválenou aktivní e-smlouvu aktuální verze — role
 * bez schválené smlouvy nevznikne. Změna = odebrání starého záznamu + nový záznam,
 * historie zůstává. Vrací { role, previousRole } nebo { error }.
 */
export function grantVolunteerRole(db, targetUserId, role, grantedBy) {
  if (!isVolunteerRole(role)) {
    return {
      error: {
        status: 400,
        code: "invalid_role",
        error: `Role musí být jedna z: ${VOLUNTEER_ROLES.join(", ")}.`,
      },
    };
  }
  const target = db
    .prepare("SELECT id, email, email_verified_at AS emailVerifiedAt FROM users WHERE id = ?")
    .get(targetUserId);
  if (!target) {
    return { error: { status: 404, code: "user_not_found", error: "Účet nenalezen." } };
  }
  if (target.emailVerifiedAt === null) {
    return {
      error: {
        status: 409,
        code: "email_not_verified",
        error: "Dobrovolnickou roli může mít jen účet s ověřeným e-mailem.",
      },
    };
  }
  const agreement = getVolunteerAgreement(db, target.id);
  if (!agreement?.active || !isVolunteerAgreementVersionValid(agreement)) {
    return {
      error: {
        status: 409,
        code: "agreement_inactive",
        error: "Dobrovolnickou roli může mít jen účet se schválenou aktivní e-smlouvou v aktuální verzi.",
      },
    };
  }
  const safeguarding = safeguardingStatus(db, target.id, role);
  if (!safeguarding.ok) {
    return {
      error: {
        status: 409,
        code: safeguarding.identityRequired && !safeguarding.identityVerified &&
          safeguarding.missingTraining.length === 0 && safeguarding.expiredTraining.length === 0
          ? "identity_not_verified"
          : "training_incomplete",
        error: "Roli lze udělit až po platném školení podle role" +
          (safeguarding.identityRequired ? " a ověření totožnosti koordinátorem" : "") + ".",
        safeguarding,
      },
    };
  }
  const current = getVolunteerRole(db, target.id);
  if (current?.role === role) {
    return { role, previousRole: role, changed: false, userId: target.id };
  }
  db.exec("BEGIN");
  try {
    if (current) {
      db.prepare(
        "UPDATE volunteer_roles SET revoked_at = datetime('now'), revoked_by = ?, revoke_reason = 'role_change' WHERE id = ? AND revoked_at IS NULL",
      ).run(String(grantedBy), current.id);
    }
    db.prepare(
      "INSERT INTO volunteer_roles (user_id, role, granted_by) VALUES (?, ?, ?)",
    ).run(target.id, role, String(grantedBy));
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return { role, previousRole: current?.role ?? null, changed: true, userId: target.id };
}

/** Odebere aktivní roli okamžitě (historie zůstává). */
export function revokeVolunteerRole(db, targetUserId, revokedBy, reason = null) {
  const current = getVolunteerRole(db, targetUserId);
  if (!current) return { revoked: false, previousRole: null };
  const cleanReason =
    typeof reason === "string" && reason.trim() ? reason.trim().slice(0, 200) : null;
  db.prepare(
    "UPDATE volunteer_roles SET revoked_at = datetime('now'), revoked_by = ?, revoke_reason = ? WHERE id = ? AND revoked_at IS NULL",
  ).run(String(revokedBy), cleanReason, current.id);
  // Odebrání role ruší i individuální výjimky, aby se po
  // případném novém udělení role samy nevrátily.
  try {
    db.prepare(
      `UPDATE volunteer_permission_overrides
          SET cleared_at = datetime('now'), cleared_by = ?
        WHERE user_id = ? AND cleared_at IS NULL`,
    ).run(String(revokedBy), targetUserId);
  } catch { /* tabulka v izolovaném testu chybí */ }
  return { revoked: true, previousRole: current.role };
}

/**
 * Seznam pro správu rolí (jen admin): účty s aktivní e-smlouvou
 * nebo aktivní rolí. E-maily vidí jen admin — je to správa
 * přístupů, ne dětská data.
 */
export function listVolunteerRoleCandidates(db) {
  const rows = db
    .prepare(
      `SELECT u.id AS id, u.email AS email, u.role AS systemRole,
              u.email_verified_at AS emailVerifiedAt,
              vr.role AS volunteerRole, vr.granted_at AS roleGrantedAt,
              va.doc_version AS agreementVersion, va.accepted_at AS agreementAcceptedAt,
              va.revoked_at AS agreementRevokedAt, va.status AS agreementStatus,
              va.decided_at AS agreementDecidedAt, va.decided_by AS agreementDecidedBy,
              va.decision_reason AS agreementDecisionReason
         FROM users u
         LEFT JOIN volunteer_roles vr
           ON vr.user_id = u.id AND vr.revoked_at IS NULL
         LEFT JOIN volunteer_agreements va
           ON va.id = (SELECT MAX(id) FROM volunteer_agreements WHERE user_id = u.id)
        WHERE vr.id IS NOT NULL OR va.id IS NOT NULL
        ORDER BY u.id ASC`,
    )
    .all();
  return rows.map((r) => ({
    badge: volunteerBadge(db, r.id),
    ...(isVolunteerRole(r.volunteerRole)
      ? (() => {
          const eff = effectivePermissions(db, r.id, r.volunteerRole);
          return {
            basePermissions: eff.basePermissions,
            permissionOverrides: eff.overrides,
            permissions: eff.permissions,
            blockedPermissions: eff.blockedPermissions,
          };
        })()
      : { basePermissions: [], permissionOverrides: getPermissionOverrides(db, r.id), permissions: [], blockedPermissions: [] }),
    safeguarding: safeguardingStatus(
      db, r.id, isVolunteerRole(r.volunteerRole) ? r.volunteerRole : "volunteer"),
    id: r.id,
    email: r.email,
    systemRole: r.systemRole === "admin" ? "admin" : "user",
    emailVerified: r.emailVerifiedAt !== null,
    volunteerRole: isVolunteerRole(r.volunteerRole) ? r.volunteerRole : null,
    roleGrantedAt: r.roleGrantedAt ?? null,
    agreement:
      r.agreementVersion === null
        ? null
        : {
            version: r.agreementVersion,
            status: r.agreementStatus ?? "pending",
            active:
              r.agreementStatus === "approved" &&
              r.agreementRevokedAt === null &&
              isVolunteerAgreementVersionValid({
                version: r.agreementVersion,
                status: r.agreementStatus,
                grandfathered: r.agreementDecidedBy === "migration:grandfathered",
              }),
            acceptedAt: r.agreementAcceptedAt,
            decidedAt: r.agreementDecidedAt ?? null,
            decisionReason: r.agreementDecisionReason ?? null,
          },
  }));
}

export { ROLE_SAFEGUARDING_REQUIREMENTS };
