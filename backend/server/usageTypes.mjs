/**
 * Způsob užívání aplikace a limity dětských profilů
 * (Jiří 14. 12. 2026 21:21–21:22).
 *
 * Při registraci se k účtu a licenci dopíše, jak člověk chce
 * aplikaci užívat: doma / škola / kroužek / jiná organizace /
 * jiné. Výběr je vícenásobný — rodič může být zároveň učitel
 * nebo vedoucí kroužku a nutit ho do jedné škatulky by data
 * zkreslilo; limit profilů pak určuje nejvyšší z vybraných.
 *
 * Licence je zdarma pro všechny způsoby užívání, žádný
 * poplatek. Domácí užívání: zdarma do 5 dětských profilů;
 * školní užívání zdarma do 30 profilů (celá třída pod jedním
 * účtem učitele v jedné aplikaci, rozhodnutí Jiřího 21:23);
 * o víc lze zdarma požádat (žádost přes ticket systém,
 * schvaluje administrátor v Controlu). Kroužek/organizace 30
 * je analogický NÁVRH pro Jiřího (ne schválený). Limity jdou
 * nastavit v Controlu; backend si je čte
 * z Controlu a při výpadku drží poslední známé / výchozí.
 *
 * Grandfathering (návrh): existující účty se nezablokují ani
 * se jim profily nemažou. Účet založený před zavedením limitu
 * bez uvedeného typu užívání si při první synchronizaci
 * profilů nad limit nechá počet zaznamenat jako
 * grandfathered limit; nové profily nad něj už potřebují
 * žádost o navýšení. Doplnění typu užívání v nastavení je
 * dobrovolné a přihlášení neblokuje.
 */

export const USAGE_TYPES = [
  { key: "home", labelCs: "Doma", labelSk: "Doma", defaultProfileLimit: 5 },
  { key: "school", labelCs: "Škola / školka", labelSk: "Škola / škôlka", defaultProfileLimit: 30 },
  { key: "club", labelCs: "Kroužek / volnočasová aktivita", labelSk: "Krúžok / voľnočasová aktivita", defaultProfileLimit: 30 },
  { key: "organization", labelCs: "Jiná organizace", labelSk: "Iná organizácia", defaultProfileLimit: 30 },
  { key: "other", labelCs: "Jiné", labelSk: "Iné", defaultProfileLimit: 5 },
];

export const USAGE_TYPE_KEYS = USAGE_TYPES.map((t) => t.key);

/** Domácí (a jiné) užívání je okamžitě dostupné; škola,
 * kroužek a organizace až po schválení licence
 * administrátorem (Jiří 14. 12. 2026 21:25). Vše zdarma. */
export const APPROVAL_REQUIRED_USAGE_TYPES = ["school", "club", "organization"];
export const IMMEDIATE_USAGE_TYPES = ["home", "other"];

export const DEFAULT_PROFILE_LIMITS = Object.fromEntries(
  USAGE_TYPES.map((t) => [t.key, t.defaultProfileLimit]),
);

/** Normalizace výběru: pole známých klíčů bez duplicit, v pořadí katalogu. */
export function normalizeUsageTypes(value) {
  if (!Array.isArray(value)) return null;
  const set = new Set(value.filter((v) => USAGE_TYPE_KEYS.includes(v)));
  if (set.size !== value.length) return null; // neznámý klíč nebo duplicita
  return USAGE_TYPE_KEYS.filter((k) => set.has(k));
}

export function parseUsageTypes(json) {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json);
    return normalizeUsageTypes(parsed);
  } catch {
    return null;
  }
}

/** Validace limitů z Controlu: známé klíče, celá čísla 1–500. */
export function normalizeProfileLimits(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out = { ...DEFAULT_PROFILE_LIMITS };
  for (const key of USAGE_TYPE_KEYS) {
    if (value[key] === undefined) continue;
    const n = Number(value[key]);
    if (!Number.isInteger(n) || n < 1 || n > 500) return null;
    out[key] = n;
  }
  return out;
}

/**
 * Účinný limit profilů účtu: schválené navýšení (override)
 * má přednost, jinak nejvyšší limit z typů užívání, jinak
 * domácí výchozí; grandfathered počet existujícího účtu
 * limit nikdy nesníží pod už používaný počet.
 */
export function effectiveProfileLimit(user, limits = DEFAULT_PROFILE_LIMITS) {
  const usageTypes = user?.usageTypes ?? parseUsageTypes(user?.usage_types);
  const fromUsage = usageTypes?.length
    ? Math.max(...usageTypes.map((k) => limits[k] ?? DEFAULT_PROFILE_LIMITS[k]))
    : limits.home;
  const override = user?.profileLimitOverride ?? user?.profile_limit_override ?? null;
  const grandfathered =
    user?.profileLimitGrandfathered ?? user?.profile_limit_grandfathered ?? null;
  return Math.max(fromUsage, override ?? 0, grandfathered ?? 0);
}

export function createUsageTables(db) {
  // Sloupce účtu (migrace schématu 9, idempotentní). Existující
  // účty mají usage_types NULL = zatím neuvedeno, neblokuje se.
  const userCols = new Set(
    db.prepare("PRAGMA table_info(users)").all().map((c) => c.name),
  );
  for (const [col, type] of [
    ["usage_types", "TEXT"],
    ["usage_types_updated_at", "TEXT"],
    ["profile_limit_override", "INTEGER"],
    ["profile_limit_grandfathered", "INTEGER"],
  ]) {
    if (!userCols.has(col)) db.exec(`ALTER TABLE users ADD COLUMN ${col} ${type}`);
  }
  // Licence nese způsob užívání jako evidenci (kopie z účtu
  // držitele, nebo výslovně při vydání).
  try {
    const licCols = new Set(
      db.prepare("PRAGMA table_info(licenses)").all().map((c) => c.name),
    );
    if (licCols.size && !licCols.has("usage_types")) {
      db.exec("ALTER TABLE licenses ADD COLUMN usage_types TEXT");
    }
  } catch { /* tabulka licencí v izolovaném testu chybí */ }
  db.exec(`
    CREATE TABLE IF NOT EXISTS profile_limit_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      requested_count INTEGER NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','approved','rejected')),
      ticket_id INTEGER,
      decided_by TEXT,
      decided_at TEXT,
      decision_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_profile_limit_requests_status
      ON profile_limit_requests(status, id);
    CREATE INDEX IF NOT EXISTS idx_profile_limit_requests_user
      ON profile_limit_requests(user_id, id);
    CREATE TABLE IF NOT EXISTS license_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      contact_name TEXT,
      contact_email TEXT NOT NULL,
      organization_name TEXT NOT NULL,
      usage_type TEXT NOT NULL CHECK (usage_type IN ('school','club','organization')),
      note TEXT,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','approved','rejected')),
      ticket_id INTEGER,
      license_id TEXT,
      decided_by TEXT,
      decided_at TEXT,
      decision_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_license_requests_status
      ON license_requests(status, id);
    CREATE INDEX IF NOT EXISTS idx_license_requests_email
      ON license_requests(contact_email, status);
  `);
}

export function getUserUsage(db, userId) {
  const row = db
    .prepare(
      `SELECT usage_types AS usageTypesJson,
              profile_limit_override AS profileLimitOverride,
              profile_limit_grandfathered AS profileLimitGrandfathered,
              created_at AS createdAt
         FROM users WHERE id = ?`,
    )
    .get(userId);
  if (!row) return null;
  return {
    usageTypes: parseUsageTypes(row.usageTypesJson),
    profileLimitOverride: row.profileLimitOverride ?? null,
    profileLimitGrandfathered: row.profileLimitGrandfathered ?? null,
    createdAt: row.createdAt,
  };
}

export function setUserUsageTypes(db, userId, usageTypes) {
  db.prepare(
    "UPDATE users SET usage_types = ?, usage_types_updated_at = datetime('now') WHERE id = ?",
  ).run(JSON.stringify(usageTypes), userId);
  return getUserUsage(db, userId);
}

/**
 * Anonymní souhrny podle typu užívání (jen počty účtů, žádná
 * identifikace; malé počty 1–4 se potlačí prahem k=5).
 */
export function usageTypeSummary(db) {
  const rows = db
    .prepare("SELECT usage_types AS usageTypesJson FROM users WHERE usage_types IS NOT NULL")
    .all();
  const counts = Object.fromEntries(USAGE_TYPE_KEYS.map((k) => [k, 0]));
  let unspecified = db
    .prepare("SELECT COUNT(*) AS n FROM users WHERE usage_types IS NULL")
    .get().n;
  for (const row of rows) {
    for (const key of parseUsageTypes(row.usageTypesJson) ?? []) counts[key] += 1;
  }
  const suppress = (n) =>
    n > 0 && n < 5 ? { count: null, suppressed: true } : { count: n, suppressed: false };
  return {
    byUsageType: Object.fromEntries(
      USAGE_TYPE_KEYS.map((k) => [k, suppress(counts[k])]),
    ),
    unspecified: suppress(Number(unspecified ?? 0)),
  };
}

/**
 * Retence zamítnutých žádostí o licenci: 12 měsíců od
 * rozhodnutí (návrh pro Jiřího), pak se žádost maže.
 * Schválené zůstávají jako evidence licence.
 */
export function purgeRejectedLicenseRequests(db) {
  try {
    return db.prepare(
      `DELETE FROM license_requests
        WHERE status = 'rejected'
          AND decided_at IS NOT NULL
          AND decided_at < datetime('now', '-365 days')`,
    ).run().changes;
  } catch { return 0; }
}

/**
 * Osobní e-mailové domény (návrh seznamu pro Jiřího): žádost
 * o školní/organizační licenci z osobního e-mailu se neodmítá
 * automaticky, ale označí k ručnímu posouzení a administrátor
 * ji smí schválit jen s výslovným potvrzením. Škola se má
 * registrovat školním e-mailem na doméně školy (např.
 * Microsoft 365 / Google Workspace školy — jde jen o e-mail
 * na doméně školy, poskytovatel nic negarantuje). Učitele
 * může správce školy pozvat i na osobní e-mail; účet zůstává
 * spojený se školní licencí.
 */
export const PERSONAL_EMAIL_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "seznam.cz", "email.cz", "post.cz",
  "centrum.cz", "volny.cz", "atlas.cz", "tiscali.cz", "quick.cz",
  "outlook.com", "hotmail.com", "live.com", "msn.com", "yahoo.com",
  "icloud.com", "me.com", "proton.me", "protonmail.com", "azet.sk",
  "zoznam.sk", "pobox.sk", "inmail.sk", "centrum.sk", "post.sk",
]);

export function emailDomain(email) {
  const at = String(email ?? "").lastIndexOf("@");
  return at < 0 ? "" : String(email).slice(at + 1).trim().toLowerCase();
}
export function emailDomainType(email) {
  return PERSONAL_EMAIL_DOMAINS.has(emailDomain(email)) ? "personal" : "organization";
}

export function createOrganizationTables(db) {
  const reqCols = new Set(db.prepare("PRAGMA table_info(license_requests)").all().map((c) => c.name));
  for (const [col, type] of [
    ["email_domain", "TEXT"], ["email_domain_type", "TEXT"],
    ["email_verified_at", "TEXT"], ["verify_token_hash", "TEXT"],
    // P1-5: expirace ověřovacího tokenu licence (7 dní).
    // Existující tokeny bez času se považují za expirované.
    ["verify_token_expires_at", "TEXT"],
    ["organization_id", "INTEGER"],
  ]) {
    if (reqCols.size && !reqCols.has(col)) db.exec(`ALTER TABLE license_requests ADD COLUMN ${col} ${type}`);
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS organizations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      usage_type TEXT NOT NULL CHECK (usage_type IN ('school','club','organization')),
      domain TEXT,
      license_id TEXT,
      max_teachers INTEGER NOT NULL DEFAULT 10,
      profiles_per_teacher INTEGER NOT NULL DEFAULT 30,
      ai_enabled INTEGER NOT NULL DEFAULT 1,
      ai_supervision_required INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS organization_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      email TEXT NOT NULL,
      email_type TEXT NOT NULL DEFAULT 'organization',
      role TEXT NOT NULL DEFAULT 'teacher' CHECK (role IN ('admin','teacher')),
      status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','removed')),
      invite_token_hash TEXT,
      invite_token_expires_at TEXT,
      invited_by INTEGER,
      data_transfer_state TEXT,
      joined_at TEXT,
      removed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_org_members_org ON organization_members(organization_id, status);
    CREATE INDEX IF NOT EXISTS idx_org_members_user ON organization_members(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_org_members_email ON organization_members(email, status);
  `);
  // P1-5: expirace pozvánky učitele (14 dní) i pro existující
  // tabulky; tokeny bez času expirace se považují za expirované.
  const memberCols = new Set(
    db.prepare("PRAGMA table_info(organization_members)").all().map((c) => c.name),
  );
  if (memberCols.size && !memberCols.has("invite_token_expires_at")) {
    db.exec("ALTER TABLE organization_members ADD COLUMN invite_token_expires_at TEXT");
  }
  // P1-3 (audit C-20261214-05): evidence souhlasu učitele
  // s převodem profilů dětí na správce školy. Bez evidovaného
  // souhlasu a doloženého právního základu vůči rodičům se
  // profily nepřevádějí a převod je navíc výchozí vypnutý
  // bránou ORG_PROFILE_TRANSFER_ENABLED (viz níže) do právní
  // revize. Evidence po výmazu účtu učitele zůstává
  // anonymizovaná (teacher_* a profile_ids_json pryč).
  db.exec(`
    CREATE TABLE IF NOT EXISTS org_profile_transfer_consents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER REFERENCES organizations(id) ON DELETE SET NULL,
      member_id INTEGER REFERENCES organization_members(id) ON DELETE SET NULL,
      teacher_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      teacher_email TEXT,
      profile_ids_json TEXT,
      profile_count INTEGER NOT NULL DEFAULT 0,
      include_crisis_card INTEGER NOT NULL DEFAULT 0,
      delete_from_teacher INTEGER NOT NULL DEFAULT 0,
      consent_version TEXT NOT NULL,
      language TEXT,
      status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active','consumed','revoked')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      consumed_at TEXT,
      executed_by TEXT,
      legal_basis_type TEXT,
      legal_basis_reference TEXT,
      transferred_count INTEGER,
      skipped_count INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_org_transfer_consents_org
      ON org_profile_transfer_consents(organization_id, status);
    CREATE INDEX IF NOT EXISTS idx_org_transfer_consents_teacher
      ON org_profile_transfer_consents(teacher_user_id, status);
  `);
}

/** Verze textu souhlasu učitele s převodem profilů (P1-3). */
export const PROFILE_TRANSFER_CONSENT_VERSION = "prevod-profilu-2026-12-14";
/** Platnost souhlasu učitele s převodem: 30 dní, jednorázový. */
export const PROFILE_TRANSFER_CONSENT_TTL_DAYS = 30;

/**
 * Brána převodu profilů (P1-3 krok 1: vypnout). Převod běží
 * jen při výslovném ORG_PROFILE_TRANSFER_ENABLED=1 v serverovém
 * prostředí; výchozí je vypnutý do právní revize právního
 * základu vůči rodičům a rozhodnutí Jiřího. I se zapnutou
 * bránou převod vyžaduje evidovaný souhlas učitele a doložený
 * právní základ u konkrétního převodu.
 */
export function orgProfileTransferEnabled(env = process.env) {
  return env.ORG_PROFILE_TRANSFER_ENABLED === "1";
}

/**
 * Druhy právního základu převodu vůči rodičům/zákonným
 * zástupcům, které správce školy u převodu dokládá odkazem
 * (např. číslo dokumentu školy). Systém platnost základu
 * neposuzuje ani netvrdí — eviduje, kdo co doložil; právní
 * revize je podmínkou zapnutí brány výše.
 *
 * P2-05 (audit GPT 15. 12. 2026): tohle je záměrně JEN
 * evidence (typ + odkaz + kdo/kdy), ne právní posouzení
 * a ne povolení převodu. Validace níže kontroluje jen tvar
 * evidence; zda doložený základ převod skutečně právně
 * kryje, musí posoudit právní revize. Do jejího závěru
 * a výslovného rozhodnutí Jiřího zůstává brána
 * orgProfileTransferEnabled() výchozí vypnutá a převod se
 * nepovoluje ani s formálně platnou evidencí.
 */
export const PROFILE_TRANSFER_LEGAL_BASIS_EVIDENCE_ONLY = true;
export const PROFILE_TRANSFER_LEGAL_BASIS_TYPES = [
  "parental_consent",
  "school_legal_obligation",
  "public_task",
  "legitimate_interests",
  "contract",
  "other_documented",
];

/** Validace doloženého právního základu; vrací {type, reference} nebo {error}. */
export function validateProfileTransferLegalBasis(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { error: "Převod profilů vyžaduje doložený právní základ vůči rodičům (legalBasis.type a legalBasis.reference)." };
  }
  const type = typeof value.type === "string" ? value.type.trim() : "";
  const reference = typeof value.reference === "string" ? value.reference.trim() : "";
  if (!PROFILE_TRANSFER_LEGAL_BASIS_TYPES.includes(type)) {
    return { error: `legalBasis.type musí být jedno z: ${PROFILE_TRANSFER_LEGAL_BASIS_TYPES.join(", ")}.` };
  }
  if (reference.length < 3 || reference.length > 500) {
    return { error: "legalBasis.reference musí být odkaz na doložený právní základ (3–500 znaků), např. číslo dokumentu školy." };
  }
  return { type, reference };
}

/**
 * Minimalizace převáděného profilu (P1-3): bez výslovného
 * souhlasu se zahrnutím krizové karty se převádí jen
 * nezbytné údaje pro trénink (id, jméno, věk, avatar, režim,
 * motiv). Adresa, krizová karta, zdravotní poznámky
 * a kontakty se bez souhlasu nepřenášejí a neznámá pole se
 * nepřenášejí nikdy (allowlist, ne denylist).
 */
const PROFILE_TRANSFER_BASE_FIELDS = [
  "id", "name", "age", "avatar", "audience", "learningMode", "theme", "updatedAt",
];
const PROFILE_TRANSFER_CRISIS_FIELDS = [
  "street", "houseNumber", "city", "placeNote", "access",
  "healthNotes", "healthNotesAllowed", "adultsAtHome", "closeContact",
];
export function minimizeTransferredProfile(record, includeCrisisCard) {
  const fields = includeCrisisCard
    ? [...PROFILE_TRANSFER_BASE_FIELDS, ...PROFILE_TRANSFER_CRISIS_FIELDS]
    : PROFILE_TRANSFER_BASE_FIELDS;
  const out = {};
  for (const field of fields) {
    if (record[field] !== undefined) out[field] = record[field];
  }
  return out;
}

export function getUserOrganization(db, userId) {
  try {
    const row = db.prepare(
      `SELECT o.id, o.name, o.usage_type AS usageType, o.domain,
              o.license_id AS licenseId, o.max_teachers AS maxTeachers,
              o.profiles_per_teacher AS profilesPerTeacher,
              o.ai_enabled AS aiEnabled,
              o.ai_supervision_required AS aiSupervisionRequired,
              m.role AS memberRole, m.email_type AS emailType
         FROM organization_members m
         JOIN organizations o ON o.id = m.organization_id
        WHERE m.user_id = ? AND m.status = 'active'
        ORDER BY o.id LIMIT 1`,
    ).get(userId);
    if (!row) return null;
    return {
      ...row,
      aiEnabled: row.aiEnabled === 1,
      aiSupervisionRequired: row.aiSupervisionRequired === 1,
      totalProfileLimit: row.maxTeachers * row.profilesPerTeacher,
    };
  } catch { return null; }
}

/**
 * Navázání správce školy registrovaného až po schválení licence
 * (retest P1 15. 12. 2026). Při schválení žádosti z webu bez
 * existujícího účtu vznikne členství správce status=invited,
 * user_id=NULL a bez pozvánkového tokenu; dřív se po registraci
 * a ověření stejného e-mailu nikdy nenavázalo a správce neviděl
 * správu učitelů.
 *
 * Bezpečnostní podmínky (všechny musí platit zároveň):
 * - e-mail účtu je ověřený (email_verified_at v DB, ne tvrzení
 *   klienta) — registraci mohl založit někdo jiný než majitel
 *   schránky, proto se před ověřením nic nenavazuje;
 * - členství je role=admin, status=invited, bez pozvánkového
 *   tokenu (tokenové pozvánky učitelů se přijímají výhradně
 *   přes token, nikdy automaticky) a e-mail členství přesně
 *   odpovídá e-mailu účtu;
 * - organizace je navázaná na schválenou žádost o licenci se
 *   stejným kontaktním e-mailem (organization_id žádosti) —
 *   cizí organizace bez schválené žádosti se nenaváže;
 * - účet zatím není aktivním členem téže organizace.
 * Navázání je idempotentní a vrací seznam nově navázaných
 * organizací pro audit volajícího; odpovědi API se nemění,
 * takže zvenku nejde zjistit, zda nějaké členství čekalo
 * (bez enumerace).
 */
export function linkVerifiedOrganizationAdmin(db, userId) {
  const linked = [];
  try {
    const user = db.prepare(
      "SELECT id, email, email_verified_at AS emailVerifiedAt FROM users WHERE id = ?",
    ).get(userId);
    if (!user || !user.emailVerifiedAt) return linked;
    const email = String(user.email).toLowerCase();
    const pending = db.prepare(
      `SELECT m.id AS memberId, m.organization_id AS organizationId,
              o.usage_type AS usageType
         FROM organization_members m
         JOIN organizations o ON o.id = m.organization_id
        WHERE m.email = ? AND m.role = 'admin' AND m.status = 'invited'
          AND m.invite_token_hash IS NULL
          AND (m.user_id IS NULL OR m.user_id = ?)
          AND EXISTS (
            SELECT 1 FROM license_requests r
             WHERE r.organization_id = m.organization_id
               AND r.status = 'approved' AND r.contact_email = m.email
          )
          AND NOT EXISTS (
            SELECT 1 FROM organization_members a
             WHERE a.organization_id = m.organization_id
               AND a.user_id = ? AND a.status = 'active'
          )
        ORDER BY m.id`,
    ).all(email, user.id, user.id);
    for (const member of pending) {
      const updated = db.prepare(
        `UPDATE organization_members
            SET status = 'active', user_id = ?, joined_at = datetime('now'),
                invite_token_hash = NULL, invite_token_expires_at = NULL
          WHERE id = ? AND status = 'invited'
            AND (user_id IS NULL OR user_id = ?)`,
      ).run(user.id, member.memberId, user.id);
      if (updated.changes !== 1) continue;
      const current = getUserUsage(db, user.id)?.usageTypes ?? [];
      const merged = normalizeUsageTypes([...new Set([...current, member.usageType])]) ?? current;
      setUserUsageTypes(db, user.id, merged);
      db.prepare(
        "UPDATE license_requests SET user_id = ? WHERE organization_id = ? AND user_id IS NULL",
      ).run(user.id, member.organizationId);
      linked.push({ organizationId: member.organizationId, usageType: member.usageType });
    }
  } catch { /* navázání nesmí shodit ověření e-mailu ani přihlášení */ }
  return linked;
}
