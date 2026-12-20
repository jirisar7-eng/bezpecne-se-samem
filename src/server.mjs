// Synthesis Control 1.20.0 (QA-001/002: potvrzený stav, verze řádku,
// audit; klasické přihlášení administrátora e-mail + heslo) —
// samostatná univerzální licenční a řídicí služba.
//
// Zásady:
// - Pseudonymní ID instalace (UUID z klienta), žádná osobní data dítěte,
//   žádná poloha. Země jen tehdy, když ji uživatel výslovně zvolí (CZ/SK).
// - Není to anonymní: pseudonymní záznam instalace existuje, dokud ho
//   uživatel nesmaže (DELETE /v1/installations/me) nebo neuplyne retence.
// - COMMUNITY edice zdarma automaticky, univerzální product_id.
// - Bez závislostí: node:http + node:sqlite + node:crypto (Ed25519).
// - IP adresa se používá jen pro rate limit v paměti (hashovaná), nikdy
//   se neukládá do DB ani neloguje.

import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomUUID,
  sign as cryptoSign,
  timingSafeEqual,
  verify as cryptoVerify,
} from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname } from "node:path";
import { ADMIN_HTML, LOGIN_HTML } from "./admin.mjs";
import {
  MAX_MENU_DEPTH,
  MAX_MENU_ITEMS,
  SAM_PRODUCT_ID,
  canAccessProject,
  ensureMenuRedirectTables,
  getAdminProjectAccess,
  isSafeInternalPath,
  isValidProductId,
  listMenuItems,
  menuItemDepth,
  menuItemView,
  menuSubtreeHeight,
  menuTree,
  menuView,
  redirectLoopError,
  redirectView,
  setAdminProjectAccess,
  validateMenuInput,
  validateMenuItemInput,
  validateRedirectInput,
} from "./project-admin.mjs";
import { VOLUNTEER_HTML } from "./volunteer.mjs";
import {
  SYNTHESIS_ID_FEATURES, SYNTHESIS_ID_KEYS, seedPreparedProjects,
} from "./projects-registry.mjs";
import {
  apiKeyView, createApiKeyValue, ensureApiKeyTables, hasScope,
  parseApiKeyCapabilities, parseApiKeyScopes,
  resolveApiKey, validateApiKeyInput, validateCapabilities,
} from "./api-keys.mjs";
import { WEB_ADMIN_HTML } from "./web-admin.mjs";
import { HELP_TOPICS } from "./help.mjs";
import {
  AGENT_SCOPES, agentActor, agentCanAccessProject, agentScopeAllowed,
  agentTokenProjects, agentTokenScopes, agentTokenView,
  createAgentTokenValue, ensureAgentTokenTables, generateAgentName,
  resolveAgentToken, uniqueAgentName, validateAgentTokenInput,
} from "./agent-tokens.mjs";
import {
  approvalView, currentAgentPolicy, ensureAgentPolicyTables,
  evaluateAgentRequest, validateAgentPolicyInput,
} from "./agent-policy.mjs";
import {
  ensureAgentMessageTables, messageView, validateMessageInput,
  volunteerOptedIn,
} from "./agent-messages.mjs";
import {
  MUSE_ARCHIVE_NAME, museManifest, musePageHtml,
} from "./muse-page.mjs";
import { museGuideHtml } from "./muse-guide.mjs";
import {
  ensureDirectoryEntriesForProducts, ensureProjectDirectoryTables,
  getDirectoryEntry, listDirectoryEntries, publicDirectoryCards,
  seedProjectDirectory, validateDirectoryInput,
} from "./project-directory.mjs";
import {
  projectDirectoryEmbedScript, projectDirectoryPageHtml,
} from "./project-directory-page.mjs";
import {
  VOLUNTEER_FORBIDDEN_SCOPES, effectiveOnboardingScopes,
  ensureAgentOnboardingTables, latestOnboardingApproval,
  onboardingApprovalView, onboardingMaxScopes,
  validateOnboardingApprovalInput, volunteerPresetScopes,
} from "./agent-onboarding.mjs";
import {
  normalizeSearchText, volunteerAgreementOf, volunteerDisplayName,
  volunteerEmailOf, volunteerListIneligibilityReasons,
  volunteerMatchesQuery, volunteerRoleOf, volunteerSubjectId,
  volunteerTrainingOf,
} from "./agent-people.mjs";
import {
  DEFAULT_SESSION_TTL_MS,
  DUMMY_PASSWORD_HASH,
  MAX_PASSWORD_LENGTH,
  SESSION_COOKIE,
  clearSessionCookie,
  clearVolunteerSessionCookie,
  countAdminUsers,
  createVolunteerSession,
  deleteExpiredVolunteerSessions,
  deleteVolunteerSession,
  ensureVolunteerSessionTables,
  getVolunteerSession,
  VOLUNTEER_SESSION_COOKIE,
  volunteerSessionCookie,
  createSession,
  csrfTokenForSession,
  csrfTokenValid,
  deleteExpiredSessions,
  deleteSession,
  createAdminInviteToken,
  ensureAdminAuthTables,
  ensureAdminInviteTables,
  getAdminUserByEmail,
  getSession,
  hashPassword,
  inviteTokenHash,
  isValidEmail,
  normalizeEmail,
  parseCookies,
  passwordPolicyError,
  sessionCookie,
  sessionTokenHash,
  verifyPassword,
} from "./auth.mjs";

export const VERSION = "1.20.23";
export const SERVICE = "synthesis-control";

// Statické HTML administrace (admin ~362 kB) se posílá gzipované,
// když to klient přijímá: na mobilu čtvrtina dat. Obsah je
// statický bez tajemství a odpověď dál nese cache-control:
// no-store, takže se nic neukládá do sdílené cache.
const HTML_GZIP = new Map(
  [ADMIN_HTML, LOGIN_HTML, VOLUNTEER_HTML, WEB_ADMIN_HTML]
    .map((html) => [html, gzipSync(html)]),
);

const PLATFORMS = new Set(["web", "android", "ios", "desktop", "unknown"]);
const COUNTRIES = new Set(["CZ", "SK"]);
const PRODUCT_ID_RE = /^[A-Z][A-Z0-9_-]{1,63}$/;
const FEATURE_KEY_RE = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/;
const ENTITLEMENT_RE = /^[a-z0-9][a-z0-9._-]{0,127}$/;
const UUID_RE =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const APP_VERSION_RE = /^[0-9A-Za-z][0-9A-Za-z.+\-_]{0,31}$/;
const MAX_BODY_BYTES = 16 * 1024;
// Editor obsahu: text až 20000 znaků; média: base64 obrázek
// max 2 MB (~2,8 MB JSON). Větší limit jen pro tyhle cesty
// whitelistu, ostatní mutace dál 16 kB.
const MAX_CONTENT_BODY_BYTES = 128 * 1024;
const MAX_LAYOUT_BODY_BYTES = 640 * 1024;
const MAX_MEDIA_BODY_BYTES = 3 * 1024 * 1024;

const SEED_PRODUCT = {
  productId: "BEZPECNE_SE_SAMEM",
  name: "Bezpečně se Samem",
  description: "Bezpečnostní a naučná aplikace pro děti i dospělé: nácvik volání tísňových linek a další moduly.",
  entitlements: ["sam.training.core"],
  features: [
    {
      key: "safetyExit",
      name: "Bezpečnostní východ z tréninku",
      description: "Potvrzení bezpečí před zahájením cvičného hovoru.",
      defaultEnabled: false,
      sensitive: true,
    },
    {
      key: "freeCall",
      name: "Volný hovor",
      description: "Volný cvičný hovor s dispečerem mimo scénáře. Citlivé: generativní AI, výchozí vypnuto do odborné revize a retestu.",
      defaultEnabled: false,
      sensitive: true,
    },
    {
      key: "serverAi",
      name: "Serverová AI",
      description: "AI dispečer přes server. Citlivé: data odcházejí ze zařízení.",
      defaultEnabled: true,
      sensitive: true,
    },
    {
      key: "sync",
      name: "Synchronizace",
      description: "Synchronizace profilů a pokroku mezi zařízeními (se souhlasem).",
      defaultEnabled: true,
      sensitive: false,
    },
    {
      key: "feedback",
      name: "Zpětná vazba",
      description: "Odesílání podnětů a připomínek rodičů.",
      defaultEnabled: true,
      sensitive: false,
    },
    {
      key: "vault",
      name: "Šifrovaný trezor",
      description: "E2E šifrovaný trezor API klíčů a záznamů hovorů. Citlivé: výchozí vypnuto, zapnout až po revizi.",
      defaultEnabled: false,
      sensitive: true,
    },
    {
      key: "extendedSync",
      name: "Rozšířená synchronizace",
      description: "Synchronizace omalovánek a stavu průvodců. Citlivé: výchozí vypnuto.",
      defaultEnabled: false,
      sensitive: true,
    },
    {
      key: "registration",
      name: "Registrace účtu rodiče",
      description: "Zakládání nových účtů rodičů. Citlivé: řídí přístup do služby.",
      defaultEnabled: true,
      sensitive: true,
    },
    {
      key: "sofieChat",
      name: "Chat se Sofií na webu (dospělí)",
      description: "Veřejný chat s AI asistentkou Sofií na prezentačním webu, jen pro dospělé a jen o projektu. Citlivé: výchozí vypnuto; zapnutí vyžaduje i přepínač v backendu (AND), teprve pak se ukáže widget na webu. AI odpovědi navíc vyžadují zapnutou serverovou AI, jinak odpovídá jen připravené FAQ. Konverzace se neukládá.",
      defaultEnabled: false,
      sensitive: true,
    },
    // Klíče Synthesis ID (1.20.19) i pro Sama: backend čte
    // přepínače per projekt a chybějící klíč = vypnuto, bez
    // nich by globální zapnutí u Sama nikdy nenastalo.
    // Citlivé, výchozí vypnuté, jen neomezený administrátor.
    ...SYNTHESIS_ID_FEATURES.map((x) => ({
      key: x.key, name: x.name.cs, description: x.description.cs,
      defaultEnabled: x.defaultEnabled, sensitive: x.sensitive,
    })),
  ],
};

function nowIso() {
  return new Date().toISOString();
}

function b64url(buf) {
  return Buffer.from(buf).toString("base64url");
}

function timingSafeStringEqual(a, b) {
  const ha = createHash("sha256").update(String(a)).digest();
  const hb = createHash("sha256").update(String(b)).digest();
  return timingSafeEqual(ha, hb);
}

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ---------------------------------------------------------------- DB

function openDb(dbPath) {
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS products (
      product_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      entitlements_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS features (
      product_id TEXT NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
      key TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      default_enabled INTEGER NOT NULL DEFAULT 1,
      enabled INTEGER NOT NULL DEFAULT 1,
      sensitive INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (product_id, key)
    );
    CREATE TABLE IF NOT EXISTS installations (
      license_id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(product_id),
      installation_id TEXT NOT NULL,
      edition TEXT NOT NULL DEFAULT 'COMMUNITY',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
      app_version TEXT,
      platform TEXT,
      country TEXT,
      issued_at TEXT NOT NULL,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      UNIQUE (product_id, installation_id)
    );
    CREATE INDEX IF NOT EXISTS idx_installations_product
      ON installations(product_id, last_seen_at);
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      product_id TEXT,
      license_id TEXT,
      feature_key TEXT,
      detail_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  // Migrace 1.19.2 (QA-002): potvrzený stav nese čas změny a
  // verzi řádku pro detekci souběžného administrátora.
  const cols = db.prepare("PRAGMA table_info(features)").all().map((r) => r.name);
  if (!cols.includes("updated_at")) db.exec("ALTER TABLE features ADD COLUMN updated_at TEXT");
  if (!cols.includes("version")) {
    db.exec("ALTER TABLE features ADD COLUMN version INTEGER NOT NULL DEFAULT 1");
  }
  // Etapa 2 (15. 12. 2026): popis a archivace projektu.
  // Archivovaný projekt nejde v Controlu otevřít ani měnit,
  // data (licence, funkce, menu, audit) zůstávají a klientské
  // API se archivací nemění; obnovení je výslovná akce správce.
  const productCols = db.prepare("PRAGMA table_info(products)").all().map((r) => r.name);
  if (!productCols.includes("description")) {
    db.exec("ALTER TABLE products ADD COLUMN description TEXT NOT NULL DEFAULT ''");
  }
  if (!productCols.includes("status")) {
    db.exec("ALTER TABLE products ADD COLUMN status TEXT NOT NULL DEFAULT 'active'");
  }
  if (!productCols.includes("archived_at")) {
    db.exec("ALTER TABLE products ADD COLUMN archived_at TEXT");
  }
  if (!productCols.includes("updated_at")) {
    db.exec("ALTER TABLE products ADD COLUMN updated_at TEXT");
  }
  // Připravené projekty (16. 12. 2026): status 'prepared' =
  // projekt a přepínače existují v administraci, veřejné API ho
  // ale odmítá jako neexistující. activated_at rozlišuje projekt,
  // který už byl veřejně aktivní (obnovení z archivu -> active),
  // od nikdy neaktivovaného (obnovení -> prepared). Existující
  // projekty už veřejně běžely, proto backfill z created_at.
  if (!productCols.includes("activated_at")) {
    db.exec("ALTER TABLE products ADD COLUMN activated_at TEXT");
    db.exec("UPDATE products SET activated_at = created_at WHERE activated_at IS NULL");
  }
  // Migrace 1.20.0: admin účty a serverové session (idempotentní).
  ensureAdminAuthTables(db);
  ensureAdminInviteTables(db);
  ensureVolunteerSessionTables(db);
  // Per-projekt oprávnění admin účtů + menu editor a přesměrování
  // per projekt (15. 12. 2026); idempotentní migrace.
  ensureMenuRedirectTables(db);
  ensureApiKeyTables(db);
  ensureAgentTokenTables(db);
  ensureAgentPolicyTables(db);
  ensureAgentMessageTables(db);
  ensureAgentOnboardingTables(db);
  // Rozcestník projektů (1.20.17): aditivní tabulka karet,
  // idempotentní migrace; návrat kódu ji nechá bez škody být.
  ensureProjectDirectoryTables(db);
  // Typy užívání u instalace licence + limity profilů podle typu
  // (Jiří 14. 12. 2026): doma 5, škola 30 (celá třída),
  // kroužek/organizace 30 jako návrh; nastavitelné v Controlu.
  const instCols = db.prepare("PRAGMA table_info(installations)").all().map((r) => r.name);
  if (!instCols.includes("usage_types")) {
    db.exec("ALTER TABLE installations ADD COLUMN usage_types TEXT");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS profile_limits (
      product_id TEXT NOT NULL,
      usage_type TEXT NOT NULL,
      profile_limit INTEGER NOT NULL,
      updated_at TEXT,
      updated_by TEXT,
      PRIMARY KEY (product_id, usage_type)
    );
  `);
  return db;
}

function seedProduct(db) {
  const existing = db
    .prepare("SELECT product_id FROM products WHERE product_id = ?")
    .get(SEED_PRODUCT.productId);
  if (existing) {
    // Doplnit chybějící seed funkce (starší DB), stav existujících
    // řádků se nikdy nepřepisuje. Backend resolver vyžaduje úplnou
    // odpověď; chybějící klíč by citlivé funkce zavřel.
    const ins = db.prepare(
      `INSERT OR IGNORE INTO features
         (product_id, key, name, description, default_enabled, enabled, sensitive)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const f of SEED_PRODUCT.features) {
      ins.run(
        SEED_PRODUCT.productId, f.key, f.name, f.description,
        f.defaultEnabled ? 1 : 0, f.defaultEnabled ? 1 : 0, f.sensitive ? 1 : 0,
      );
    }
    return;
  }
  db.prepare(
    "INSERT INTO products (product_id, name, description, entitlements_json, created_at, updated_at, activated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(
    SEED_PRODUCT.productId,
    SEED_PRODUCT.name,
    SEED_PRODUCT.description,
    JSON.stringify(SEED_PRODUCT.entitlements),
    nowIso(),
    nowIso(),
    nowIso(),
  );
  const ins = db.prepare(
    `INSERT INTO features
       (product_id, key, name, description, default_enabled, enabled, sensitive)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const f of SEED_PRODUCT.features) {
    ins.run(
      SEED_PRODUCT.productId,
      f.key,
      f.name,
      f.description,
      f.defaultEnabled ? 1 : 0,
      f.defaultEnabled ? 1 : 0,
      f.sensitive ? 1 : 0,
    );
  }
}

// ------------------------------------------------------- podpisový klíč

function loadOrCreateKeys(db, privateKeyPemFromEnv) {
  let privateKey;
  let generated = false;
  if (privateKeyPemFromEnv) {
    // Env proměnná smí obsahovat doslovné "\n" místo skutečných řádků.
    const pem = String(privateKeyPemFromEnv).replace(/\\n/g, "\n");
    privateKey = createPrivateKey(pem);
  } else {
    const row = db
      .prepare("SELECT value FROM meta WHERE key = 'license_private_key_pem'")
      .get();
    if (row) {
      privateKey = createPrivateKey(row.value);
    } else {
      const pair = generateKeyPairSync("ed25519");
      privateKey = pair.privateKey;
      const pem = privateKey.export({ type: "pkcs8", format: "pem" });
      db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)").run(
        "license_private_key_pem",
        pem,
      );
      generated = true;
    }
  }
  if (privateKey.asymmetricKeyType !== "ed25519") {
    throw new Error("CONTROL_LICENSE_PRIVATE_KEY musí být Ed25519 klíč (PEM).");
  }
  const publicKey = createPublicKey(privateKey);
  const publicKeyJwk = publicKey.export({ format: "jwk" });
  return { privateKey, publicKey, publicKeyJwk, generated };
}

// ---------------------------------------------------------------- app

export function createApp(options = {}) {
  const dbPath =
    options.dbPath ?? process.env.CONTROL_DB_PATH ?? "./data/synthesis-control.sqlite";
  const adminToken = options.adminToken ?? process.env.CONTROL_ADMIN_TOKEN ?? null;
  // Sekce Dobrovolníci (14. 12. 2026): Control volá backend
  // Bezpečně se Samem přes interní síť odděleným servisním
  // tokenem platným jen pro /api/volunteer-admin/*. Bez URL
  // nebo tokenu (min. 32 znaků) je sekce vypnutá a UI to řekne.
  // Token jen v serverovém .env, nikdy do Gitu ani chatu.
  const samBackendUrl = String(
    options.samBackendUrl ?? process.env.SAM_BACKEND_URL ?? "",
  ).replace(/\/+$/, "");
  const samVolunteerToken =
    typeof (options.samVolunteerToken ?? process.env.SAM_VOLUNTEER_SERVICE_TOKEN) === "string" &&
    (options.samVolunteerToken ?? process.env.SAM_VOLUNTEER_SERVICE_TOKEN).length >= 32
      ? (options.samVolunteerToken ?? process.env.SAM_VOLUNTEER_SERVICE_TOKEN)
      : null;
  const volunteersConfigured = Boolean(samBackendUrl && samVolunteerToken);
  // Etapa 6 (provoz): stav služeb se čte ze stejných kontrol
  // jako veřejná stránka status.tatovacesta.cz (/check/web,
  // /check/app, /check/api, /check/control, /check/mail).
  // Control je volá serverově (prohlížeč by narazil na CORS),
  // ven jde jen stav/verze/čas kontroly — žádná tajemství ani
  // údaje o serveru. Základ jde přepsat jen pro lokální testy.
  const statusBaseUrlRaw = String(
    options.statusBaseUrl ?? process.env.CONTROL_STATUS_BASE_URL ??
      "https://status.tatovacesta.cz",
  ).replace(/\/+$/, "");
  let statusBaseUrl = null;
  try {
    const parsed = new URL(statusBaseUrlRaw);
    if ((parsed.protocol === "https:" || parsed.protocol === "http:") &&
        !parsed.username && !parsed.password) {
      statusBaseUrl = parsed.origin + parsed.pathname.replace(/\/+$/, "");
    }
  } catch { statusBaseUrl = null; }
  const statusTimeoutMs = Math.min(Math.max(
    Number(options.statusTimeoutMs ?? 10000) || 10000, 250), 30000);
  // CORS jen pro povolené originy produktů (Sam běží na jiném originu
  // než control.tatovacesta.cz), nikdy *. Bez credentials/cookies.
  const corsOrigins = new Set(
    (options.corsOrigins ??
      (process.env.CONTROL_CORS_ORIGINS ?? "https://zachranar.tatovacesta.cz").split(","))
      .map((o) => String(o).trim())
      .filter(Boolean),
  );
  const retentionDays = Number(
    options.retentionDays ?? process.env.CONTROL_RETENTION_DAYS ?? 180,
  );
  const rateLimits = {
    activate: options.rateLimits?.activate ?? 60,
    heartbeat: options.rateLimits?.heartbeat ?? 240,
    agent: options.rateLimits?.agent ?? 120,
    muse: options.rateLimits?.muse ?? 120,
    directory: options.rateLimits?.directory ?? 240,
    windowMs: options.rateLimits?.windowMs ?? 60_000,
  };
  // Přihlášení administrátora: session cookie + CSRF. Secure cookie
  // je výchozí; vypnout ji smí jen lokální vývoj bez HTTPS
  // (CONTROL_COOKIE_SECURE=false), v produkci za Caddy nikdy.
  const cookieSecure =
    options.cookieSecure ??
    (process.env.CONTROL_COOKIE_SECURE === undefined
      ? true
      : process.env.CONTROL_COOKIE_SECURE !== "false");
  const sessionTtlHours = Number(
    options.sessionTtlHours ?? process.env.CONTROL_SESSION_TTL_HOURS ?? 12,
  );
  const sessionTtlMs =
    options.sessionTtlMs ??
    (Number.isFinite(sessionTtlHours) && sessionTtlHours >= 1 && sessionTtlHours <= 168
      ? sessionTtlHours * 3_600_000
      : DEFAULT_SESSION_TTL_MS);
  // Rate limit přihlášení: kombinace účet+IP zamyká nejdřív (útočník
  // z jedné IP nezamkne účet majiteli z jiné IP), k tomu strop na IP
  // a vysoký globální strop na účet proti distribuovanému hádání.
  const loginLimits = {
    accountIpMax: options.loginRateLimit?.accountIpMax ?? 5,
    ipMax: options.loginRateLimit?.ipMax ?? 20,
    accountMax: options.loginRateLimit?.accountMax ?? 50,
    windowMs: options.loginRateLimit?.windowMs ?? 15 * 60_000,
    lockMs: options.loginRateLimit?.lockMs ?? 15 * 60_000,
  };

  const AUDIT_SECRET_KEY_RE =
    /(password|passwd|secret|token|authorization|cookie|private|api[_-]?key|session)/i;
  const AUDIT_SECRET_VALUE_RE = /(?:syn_(?:prod|test|agent)_[A-Za-z0-9_-]{8,}|Bearer\s+\S+)/;

  const db = openDb(dbPath);
  seedProduct(db);
  seedPreparedProjects(db, nowIso, audit);
  // Rozcestník (1.20.17): počáteční karty jen jednou, pak
  // automatický skrytý návrh pro každý produkt bez záznamu.
  // Úpravy administrátora se nikdy nepřepisují.
  for (const entry of seedProjectDirectory(db, nowIso)) {
    audit("directory_entry_created", {
      productId: entry.productId ?? null,
      detail: { actor: "system", slug: entry.slug, seed: true,
        visibility: entry.visibility },
    });
  }
  for (const entry of ensureDirectoryEntriesForProducts(db, nowIso)) {
    audit("directory_entry_created", {
      productId: entry.productId ?? null,
      detail: { actor: "system", slug: entry.slug, auto: true,
        visibility: entry.visibility },
    });
  }
  const keys = loadOrCreateKeys(
    db,
    options.privateKeyPem ?? process.env.CONTROL_LICENSE_PRIVATE_KEY ?? null,
  );
  if (keys.generated) {
    console.warn(
      "[synthesis-control] VAROVÁNÍ: CONTROL_LICENSE_PRIVATE_KEY není nastaven, " +
        "podpisový klíč byl vygenerován a uložen do DB. Zálohuj DB, nebo klíč " +
        "předej přes env (viz README). Privátní klíč se nikam nevypisuje.",
    );
  }

  // Rate limit v paměti; klíčem je hash IP, surová IP se nedrží ani neloguje.
  // Volitelný subject (např. id API klíče projektu) má vlastní
  // bucket: za reverzní proxy sdílejí všichni klienti jednu IP,
  // takže platný klíč nesmí vyčerpat limit ostatních projektů
  // a kompromitovaný klíč je omezený sám o sobě.
  const buckets = new Map();
  const agentBuckets = new Map();
  function rateLimited(kind, req, subject = null) {
    const limit = rateLimits[kind];
    if (!limit || limit <= 0) return false;
    const subjectHash = createHash("sha256")
      .update(subject ?? String(req.socket?.remoteAddress ?? "unknown"))
      .digest("hex");
    const key = `${kind}:${subjectHash}`;
    const now = Date.now();
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + rateLimits.windowMs };
      buckets.set(key, bucket);
      if (buckets.size > 10_000) {
        for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
      }
    }
    bucket.count += 1;
    return bucket.count > limit;
  }

  // Redakce auditu (obrana do hloubky): citlivé klíče i hodnoty
  // ve tvaru Synthesis API klíče se do auditu nedostanou ani
  // omylem a při čtení (seznam i CSV) se čistí znovu, kdyby
  // v DB byl starší řádek. Hesla/tokeny se do auditu nezapisují.
  function sanitizeAuditDetail(value) {
    if (Array.isArray(value)) return value.map(sanitizeAuditDetail);
    if (value && typeof value === "object") {
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        out[k] = AUDIT_SECRET_KEY_RE.test(k) ? "[redacted]" : sanitizeAuditDetail(v);
      }
      return out;
    }
    if (typeof value === "string" && AUDIT_SECRET_VALUE_RE.test(value)) {
      return "[redacted]";
    }
    return value;
  }

  function audit(action, { productId = null, licenseId = null, featureKey = null, detail = {} } = {}) {
    db.prepare(
      `INSERT INTO audit (action, product_id, license_id, feature_key, detail_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(action, productId, licenseId, featureKey,
      JSON.stringify(sanitizeAuditDetail(detail)), nowIso());
  }
  // Aktivní názvy agentů (1.20.20): unikátnost se vynucuje
  // jen při novém vytvoření/schválení. Existující duplicity
  // v DB (tři aktivní „sofie“ z testu 17. 12. 2026) start
  // ani seznam neshodí a tiše se nemění; přehled je jen
  // varovně označí. Rotace téhož tokenu název dědí.
  function activeAgentNameSet({ excludeApprovalSubjectId = null,
    excludeTokenId = null } = {}) {
    const now = nowIso();
    const names = new Set();
    for (const row of db.prepare(
      `SELECT id, name FROM agent_tokens
        WHERE revoked_at IS NULL AND expires_at > ?`).all(now)) {
      if (excludeTokenId !== null &&
          Number(row.id) === Number(excludeTokenId)) continue;
      if (row.name) names.add(row.name);
    }
    for (const row of db.prepare(
      `SELECT subject_id, agent_name FROM agent_onboarding_approvals
        WHERE revoked_at IS NULL AND expires_at > ?
          AND agent_name IS NOT NULL`).all(now)) {
      if (excludeApprovalSubjectId !== null &&
          String(row.subject_id) === String(excludeApprovalSubjectId)) {
        continue;
      }
      names.add(row.agent_name);
    }
    return names;
  }
  const AGENT_NAME_ERROR_MESSAGES = {
    invalid_agent_name:
      "Název agenta musí být slug: malá písmena bez diakritiky, čísla a pomlčky (2–60 znaků).",
    reserved_agent_name:
      "Toto jméno je rezervované pro Sofii a systém; dobrovolnický token ani schválení ho dostat nesmí.",
    agent_name_taken:
      "Aktivní token nebo schválení s tímto názvem agenta už existuje; zvolte jiný název, ať audit identity nezamění.",
  };

  // Audit filtrovaný projektem a oprávněním účtu: omezený admin
  // vidí jen řádky svých projektů a vlastní akce bez projektu
  // (přihlášení, změna hesla); cizí projekty ani jejich audit
  // se mu neukazují. ?productId= zužuje na jeden projekt.
  function auditRows(url, defaultLimit, auth = null) {
    const limitRaw = Number(url.searchParams.get("limit") ?? defaultLimit);
    const limit = Number.isFinite(limitRaw)
      ? Math.min(Math.max(Math.trunc(limitRaw), 1), 1000)
      : defaultLimit;
    const action = (url.searchParams.get("action") ?? "").trim().slice(0, 80);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
    const where = [];
    const params = [];
    const productId = (url.searchParams.get("productId") ?? "").trim();
    // Historie entity v detailu (etapa 3): přesný filtr podle
    // licence / funkce / cíle v detailu, vždy v mezích oprávnění
    // účtu níže (omezený účet cizí projekt nedostane ani takto).
    const licenseId = (url.searchParams.get("licenseId") ?? "").trim().slice(0, 200);
    const featureKey = (url.searchParams.get("featureKey") ?? "").trim().slice(0, 80);
    const target = (url.searchParams.get("target") ?? "").trim().slice(0, 200);
    if (productId) {
      // I přímý filtr cizího projektu omezený účet nedostane.
      if (auth && auth.projectScope === "restricted" &&
          !(auth.projectIds ?? []).includes(productId)) {
        where.push("1 = 0");
      } else {
        where.push("product_id = ?");
        params.push(productId);
      }
    } else if (auth && auth.projectScope === "restricted") {
      const ids = auth.projectIds ?? [];
      const own = auth.email
        ? `(product_id IS NULL AND detail_json LIKE ? ESCAPE '\\')`
        : null;
      const clauses = [];
      if (ids.length) {
        clauses.push(`product_id IN (${ids.map(() => "?").join(", ")})`);
        params.push(...ids);
      }
      if (own) {
        clauses.push(own);
        params.push(`%${auth.email.replace(/[%_\\]/g, "\\$&")}%`);
      }
      where.push(clauses.length ? `(${clauses.join(" OR ")})` : "1 = 0");
    }
    if (licenseId) {
      where.push("license_id = ?");
      params.push(licenseId);
    }
    if (featureKey) {
      where.push("feature_key = ?");
      params.push(featureKey);
    }
    if (target) {
      where.push("detail_json LIKE ? ESCAPE '\\'");
      params.push(`%"target":"${target.replace(/[%_\\"]/g, "\\$&")}"%`);
    }
    if (action) {
      where.push("action LIKE ? ESCAPE '\\'");
      params.push(`%${action.replace(/[%_\\]/g, "\\$&")}%`);
    }
    if (q) {
      where.push("(action LIKE ? ESCAPE '\\' OR detail_json LIKE ? ESCAPE '\\' OR product_id LIKE ? ESCAPE '\\')");
      const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
      params.push(like, like, like);
    }
    const rows = db
      .prepare(
        `SELECT * FROM audit ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
         ORDER BY id DESC LIMIT ?`,
      )
      .all(...params, limit);
    return { rows, action, q, limit, productId: productId || null };
  }
  // CSV buňka bezpečná proti formula injection (OWASP): hodnota
  // začínající =, +, -, @, |, % nebo tabulátorem/CR (i po mezerách)
  // dostane apostrof, aby ji tabulkový procesor nespustil jako vzorec.
  function csvCell(value) {
    let text = value == null ? "" : String(value);
    if (/^[ \t\r\n]*[=+\-@|%]/.test(text) || /^[\t\r]/.test(text)) {
      text = `'${text}`;
    }
    return `"${text.replace(/"/g, '""')}"`;
  }

  // Export statistik Sama do CSV (16. 12. 2026): zdroj je týž
  // anonymní souhrn backendu jako zobrazení statistik
  // (/api/stats/summary, rozpad prahovaný k=5 už na backendu).
  // Control z odpovědi bere jen whitelist polí níže — cokoliv
  // dalšího (osobní údaje, profily, hovory) se do CSV nikdy
  // nedostane, i kdyby to backend někdy omylem poslal. Rozpad se
  // pro jistotu prahuje znovu (malá skupina se sloučí do
  // „ostatní“) a každá buňka 1–4 se v souboru potlačí na „<5“,
  // protože soubor může opustit systém; nula zůstává nula.
  const STATS_EXPORT_K = 5;
  function statsExportCount(value) {
    return Number.isInteger(value) && value >= 0 && value <= 1e12
      ? value
      : null;
  }
  function statsExportLabel(value, max) {
    if (typeof value !== "string") return null;
    const label = value.trim();
    if (!label || label.length > max || /[\u0000-\u001f\u007f]/.test(label)) {
      return null;
    }
    return label;
  }
  // Sloučí řádky s hlavním počtem < k do „ostatní“ (jako backend);
  // duplicitní popisky sečte, „ostatní“ drží vždy na konci.
  function statsExportThreshold(rows, labelKey, primaryKey, numericKeys) {
    const byLabel = new Map();
    for (const row of rows) {
      const existing = byLabel.get(row[labelKey]);
      if (existing) {
        for (const key of numericKeys) existing[key] += row[key];
      } else {
        byLabel.set(row[labelKey], { ...row });
      }
    }
    const kept = [];
    const other = { [labelKey]: "ostatní" };
    for (const key of numericKeys) other[key] = 0;
    let merged = false;
    for (const row of byLabel.values()) {
      if (row[labelKey] !== "ostatní" && row[primaryKey] < STATS_EXPORT_K) {
        merged = true;
        for (const key of numericKeys) other[key] += row[key];
      } else if (row[labelKey] === "ostatní") {
        merged = true;
        for (const key of numericKeys) other[key] += row[key];
      } else {
        kept.push(row);
      }
    }
    if (merged) kept.push(other);
    return kept;
  }
  // Vrací { csv, rows } nebo null při neplatném tvaru souhrnu.
  function buildStatsExportCsv(data, exportDay) {
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const totals = [
      ["navstevy_celkem", data.visits],
      ["treninky_zahajene", data.trainingsStarted],
      ["treninky_dokoncene", data.trainingsCompleted],
      ["stazeni_apk", data.apkDownloads],
    ];
    for (const [, value] of totals) {
      if (statsExportCount(value) === null) return null;
    }
    const uniques = [
      ["unikatni_pripojeni_dnes", data.uniqueToday],
      ["unikatni_pripojeni_7_dni", data.uniqueLast7Days],
    ];
    for (const [, value] of uniques) {
      if (value !== null && value !== undefined &&
          statsExportCount(value) === null) return null;
    }
    if (!Array.isArray(data.byScenario) || data.byScenario.length > 500 ||
        !Array.isArray(data.bySource) || data.bySource.length > 200) {
      return null;
    }
    const scenarios = [];
    for (const row of data.byScenario) {
      const label = statsExportLabel(row?.scenarioId, 80);
      const started = statsExportCount(row?.started);
      const completed = statsExportCount(row?.completed);
      if (!label || started === null || completed === null) return null;
      scenarios.push({ scenarioId: label, started, completed });
    }
    const sources = [];
    for (const row of data.bySource) {
      const label = statsExportLabel(row?.source, 120);
      const visits = statsExportCount(row?.visits);
      if (!label || visits === null) return null;
      sources.push({ source: label, visits });
    }
    const cell = (value) =>
      value > 0 && value < STATS_EXPORT_K ? "<5" : String(value);
    const note = (value) =>
      value > 0 && value < STATS_EXPORT_K
        ? "mala_skupina_pod_prahem_k5"
        : "";
    const lines = [["sekce", "polozka", "metrika", "hodnota", "poznamka"]];
    for (const [metric, value] of totals) {
      lines.push(["souhrn", "", metric, cell(value), note(value)]);
    }
    for (const [metric, value] of uniques) {
      lines.push(value == null
        ? ["souhrn", "", metric, "", "mereni_vypnute"]
        : ["souhrn", "", metric, cell(value), note(value)]);
    }
    for (const row of statsExportThreshold(
      scenarios, "scenarioId", "started", ["started", "completed"])) {
      lines.push(["scenar", row.scenarioId, "zahajeno",
        cell(row.started), note(row.started)]);
      lines.push(["scenar", row.scenarioId, "dokonceno",
        cell(row.completed), note(row.completed)]);
    }
    for (const row of statsExportThreshold(
      sources, "source", "visits", ["visits"])) {
      lines.push(["zdroj", row.source, "navstevy",
        cell(row.visits), note(row.visits)]);
    }
    lines.push(["meta", "", "prah_malych_skupin_k",
      String(STATS_EXPORT_K), ""]);
    lines.push(["meta", "", "datum_exportu", exportDay, ""]);
    return {
      csv: "\uFEFF" +
        lines.map((line) => line.map(csvCell).join(",")).join("\r\n") +
        "\r\n",
      rows: lines.length - 1,
    };
  }
  function pragueDayStamp() {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Prague",
      year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date());
  }

  function cleanupRetention() {
    const cutoff = new Date(Date.now() - retentionDays * 86_400_000).toISOString();
    const res = db
      .prepare("DELETE FROM installations WHERE last_seen_at < ?")
      .run(cutoff);
    deleteExpiredSessions(db);
    deleteExpiredVolunteerSessions(db);
    // Pozvánky: přijaté/zrušené/expirované starší 30 dní pryč
    // (audit o pozvání i přijetí zůstává).
    db.prepare(
      `DELETE FROM admin_invites
        WHERE (accepted_at IS NOT NULL OR revoked_at IS NOT NULL OR expires_at <= ?)
          AND created_at < ?`,
    ).run(nowIso(), new Date(Date.now() - 30 * 86_400_000).toISOString());
    return Number(res.changes ?? 0);
  }

  // Neúspěšná přihlášení v paměti (klíče jsou hash IP a normalizovaný
  // e-mail; surová IP se nedrží ani neloguje, heslo nikdy).
  const loginFailures = new Map(); // klíč -> { times: number[], lockedUntil }
  function ipHashOf(req) {
    return createHash("sha256")
      .update(String(req.socket?.remoteAddress ?? "unknown"))
      .digest("hex");
  }
  function loginKeys(req, email) {
    const ip = ipHashOf(req);
    return [
      { key: `pair:${email}:${ip}`, max: loginLimits.accountIpMax },
      { key: `ip:${ip}`, max: loginLimits.ipMax },
      { key: `account:${email}`, max: loginLimits.accountMax },
    ];
  }
  // Vrací počet sekund do odemčení, nebo 0 když pokus smí proběhnout.
  function loginLockedFor(req, email) {
    const now = Date.now();
    let retryAfter = 0;
    for (const { key } of loginKeys(req, email)) {
      const entry = loginFailures.get(key);
      if (entry && entry.lockedUntil > now) {
        retryAfter = Math.max(retryAfter, Math.ceil((entry.lockedUntil - now) / 1000));
      }
    }
    return retryAfter;
  }
  // Zaznamená neúspěch; vrací true, když tím právě vznikl zámek.
  function recordLoginFailure(req, email) {
    const now = Date.now();
    let lockedNow = false;
    for (const { key, max } of loginKeys(req, email)) {
      let entry = loginFailures.get(key);
      if (!entry) {
        entry = { times: [], lockedUntil: 0 };
        loginFailures.set(key, entry);
      }
      entry.times = entry.times.filter((t) => now - t < loginLimits.windowMs);
      entry.times.push(now);
      if (entry.times.length >= max && entry.lockedUntil <= now) {
        entry.lockedUntil = now + loginLimits.lockMs;
        entry.times = [];
        lockedNow = true;
      }
    }
    if (loginFailures.size > 10_000) {
      for (const [k, v] of loginFailures) {
        if (v.lockedUntil <= now && v.times.every((t) => now - t >= loginLimits.windowMs)) {
          loginFailures.delete(k);
        }
      }
    }
    return lockedNow;
  }
  function clearLoginFailures(req, email) {
    const ip = ipHashOf(req);
    loginFailures.delete(`pair:${email}:${ip}`);
    loginFailures.delete(`account:${email}`);
    // IP záznam zůstává: úspěch jednoho účtu nemaže pokusy na jiné.
  }
  cleanupRetention();
  const retentionTimer = setInterval(() => {
    try {
      cleanupRetention();
    } catch {
      // Retence nesmí shodit službu; příští běh to zkusí znovu.
    }
  }, 86_400_000);
  retentionTimer.unref?.();

  // ---------------------------------------------------------- doména

  function getProduct(productId) {
    const row = db
      .prepare("SELECT * FROM products WHERE product_id = ?")
      .get(productId);
    if (!row) return null;
    return {
      productId: row.product_id,
      name: row.name,
      description: row.description ?? "",
      status: ["archived", "prepared"].includes(row.status) ? row.status : "active",
      activatedAt: row.activated_at ?? null,
      archivedAt: row.archived_at ?? null,
      entitlements: JSON.parse(row.entitlements_json || "[]"),
      createdAt: row.created_at,
      updatedAt: row.updated_at ?? null,
    };
  }

  function listFeatures(productId) {
    return db
      .prepare("SELECT * FROM features WHERE product_id = ? ORDER BY key")
      .all(productId)
      .map((r) => ({
        key: r.key,
        name: r.name,
        description: r.description,
        defaultEnabled: Boolean(r.default_enabled),
        enabled: Boolean(r.enabled),
        sensitive: Boolean(r.sensitive),
        updatedAt: r.updated_at ?? null,
        version: Number(r.version ?? 1),
      }));
  }

  function featuresMap(productId) {
    const map = {};
    for (const f of listFeatures(productId)) map[f.key] = f.enabled;
    return map;
  }

  // Připravený projekt veřejně neexistuje: přepínače, menu,
  // přesměrování, limity ani aktivace instalace se nevydávají,
  // dokud neomezený administrátor projekt výslovně neaktivuje.
  function publicProduct(productId) {
    const product = getProduct(productId);
    return product && product.status !== "prepared" ? product : null;
  }

  // ---- Etapa 6: provoz a lehká diagnostika ----
  // Stejné služby, pořadí a pravidla „běží“ jako stránka
  // status.tatovacesta.cz; APK sdílí kontrolu /check/api
  // s backendem stejně jako tam. Z odpovědí se bere jen
  // whitelist (stav/verze), zbytek se zahazuje.
  const STATUS_SERVICES = [
    { id: "web", name: "Web tatovacesta.cz", check: "web",
      link: "https://tatovacesta.cz/", linkLabel: "tatovacesta.cz",
      ok: (d) => Boolean(d && d.status === "ok"),
      version: (d) => {
        const v = d?.release?.version;
        return typeof v === "string" && v && v !== "0.0.0" ? v : null;
      } },
    { id: "app", name: "Aplikace Bezpečně se Samem", check: "app",
      link: "https://zachranar.tatovacesta.cz/",
      linkLabel: "zachranar.tatovacesta.cz",
      ok: (d) => Boolean(d && typeof d.version === "string" && d.version),
      version: (d) => (typeof d?.version === "string" ? d.version : null) },
    { id: "api", name: "Backend Bezpečně se Samem", check: "api",
      link: "https://zachranar.tatovacesta.cz/api/version",
      linkLabel: "zachranar.tatovacesta.cz/api/version",
      ok: (d) => Boolean(d && typeof d.version === "string" && d.version),
      version: (d) => (typeof d?.version === "string" ? d.version : null) },
    { id: "apk", name: "APK ke stažení", check: "api",
      link: "https://zachranar.tatovacesta.cz/download/bezpecne-se-samem.apk",
      linkLabel: "Stáhnout APK",
      ok: (d) => Boolean(d?.apk?.available),
      version: (d) => (typeof d?.apkVersion === "string" ? d.apkVersion
        : typeof d?.apk?.version === "string" ? d.apk.version : null) },
    { id: "control", name: "Synthesis Control", check: "control",
      link: "https://control.tatovacesta.cz/admin",
      linkLabel: "control.tatovacesta.cz",
      ok: (d) => Boolean(d && d.ok === true),
      version: (d) => (typeof d?.version === "string" ? d.version : null) },
    { id: "mail", name: "Pošta mail.tatovacesta.cz", check: "mail",
      link: "https://mail.tatovacesta.cz/", linkLabel: "mail.tatovacesta.cz",
      json: false, ok: () => true, version: () => null },
  ];
  function safeVersionText(v) {
    return typeof v === "string" && /^[0-9A-Za-z][0-9A-Za-z.+\-_]{0,31}$/.test(v)
      ? v : null;
  }
  // Interní kontroly (17. 12. 2026): z kontejneru Controlu
  // veřejné status.tatovacesta.cz přes hairpin timeoutovalo
  // u všech služeb, ačkoli zvenku běžely. Control zná sám
  // sebe a backend Sama přes docker síť (SAM_BACKEND_URL);
  // veřejná kontrola je až záloha. Výsledek se cachuje.
  let statusCache = { at: 0, services: null };
  const statusCacheMs = Math.min(Math.max(
    Number(options.statusCacheMs ?? 60000) || 60000, 0), 600000);
  async function internalStatusData(svc) {
    if (svc.id === "control") {
      return { ok: true, service: SERVICE, version: VERSION };
    }
    if (["web", "app", "api", "apk"].includes(svc.id) && samBackendUrl) {
      const res = await fetch(`${samBackendUrl}/api/version`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw new Error(`http_${res.status}`);
      const data = await res.json();
      if (!data || typeof data !== "object") throw new Error("bad_json");
      if (svc.id === "web") {
        return { status: "ok",
          release: { version: data.release?.version ?? data.version } };
      }
      return data;
    }
    const mailUrl = process.env.CONTROL_MAIL_INTERNAL_URL;
    if (svc.id === "mail" && mailUrl) {
      const res = await fetch(mailUrl, {
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw new Error(`http_${res.status}`);
      await res.text().catch(() => "");
      return {};
    }
    return null;
  }
  async function checkStatusService(svc, checkedAt) {
    const base = { id: svc.id, name: svc.name, link: svc.link,
      linkLabel: svc.linkLabel, checkedAt };
    try {
      const internal = await internalStatusData(svc);
      // Neočekávaný tvar interní odpovědi není důkaz výpadku:
      // spadnout na veřejnou kontrolu níže.
      if (internal && svc.ok(internal) &&
          (svc.id === "mail" || svc.version(internal))) {
        const good = svc.ok(internal);
        return { ...base, state: good ? "ok" : "down",
          version: good ? safeVersionText(svc.version(internal)) : null,
          detail: good ? "Běží (interní kontrola)." : "Kontrola hlásí potíže." };
      }
    } catch { /* záloha níže přes veřejný status */ }
    if (!statusBaseUrl) {
      return { ...base, state: "unknown", version: null,
        detail: "Zdroj stavu služeb není nastavený." };
    }
    try {
      const res = await fetch(`${statusBaseUrl}/check/${svc.check}`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(statusTimeoutMs),
      });
      if (!res.ok) {
        return { ...base, state: "down", version: null,
          detail: `Kontrola vrátila HTTP ${res.status}.` };
      }
      let data = null;
      if (svc.json === false) {
        await res.text().catch(() => "");
      } else {
        data = await res.json().catch(() => null);
        if (!data || typeof data !== "object") {
          return { ...base, state: "down", version: null,
            detail: "Kontrola nevrátila čitelný stav." };
        }
      }
      const good = svc.ok(data);
      return { ...base, state: good ? "ok" : "down",
        version: good ? safeVersionText(svc.version(data)) : null,
        detail: good ? "Běží." : "Kontrola hlásí potíže." };
    } catch (err) {
      // Síť/timeout není důkaz výpadku služby — poctivě
      // „neověřeno“, bez adres, chybových textů a tajemství.
      const timeout = err?.name === "TimeoutError" || err?.name === "AbortError";
      return { ...base, state: "unknown", version: null,
        detail: timeout
          ? "Kontrola vypršela, stav se nepodařilo ověřit."
          : "Zdroj stavu služeb je nedostupný, stav se nepodařilo ověřit." };
    }
  }
  async function operationsView(auth) {
    const checkedAt = nowIso();
    let services;
    if (statusCache.services &&
        Date.now() - statusCache.at < statusCacheMs) {
      services = statusCache.services;
    } else {
      services = await Promise.all(
        STATUS_SERVICES.map((svc) => checkStatusService(svc, checkedAt)),
      );
      statusCache = { at: Date.now(), services };
    }
    const allowedIds = auth.projectScope === "restricted"
      ? (auth.projectIds ?? []) : null;
    const productRows = db.prepare(
      "SELECT product_id FROM products ORDER BY product_id",
    ).all().filter((r) => !allowedIds || allowedIds.includes(r.product_id));
    const sensitive = [];
    for (const r of productRows) {
      const product = getProduct(r.product_id);
      for (const f of listFeatures(r.product_id)) {
        if (!f.sensitive) continue;
        sensitive.push({
          productId: product.productId, productName: product.name,
          productStatus: product.status, key: f.key, name: f.name,
          enabled: f.enabled, defaultEnabled: f.defaultEnabled,
          aboveDefault: f.enabled !== f.defaultEnabled,
          version: f.version, updatedAt: f.updatedAt,
        });
      }
    }
    // Poslední chyby jen jako druh akce + čas (žádný aktér,
    // e-mail, cíl ani obsah) a jen neomezenému administrátorovi;
    // omezený účet globální bezpečnostní události nevidí.
    const lastErrors = auth.projectScope === "all"
      ? db.prepare(
          `SELECT action, product_id AS productId, created_at AS createdAt
             FROM audit
            WHERE action LIKE '%failed%' OR action LIKE '%locked%'
               OR action LIKE '%error%'
            ORDER BY id DESC LIMIT 10`,
        ).all().map((r) => ({
          action: r.action, productId: r.productId, createdAt: r.createdAt,
        }))
      : [];
    let dbOk = false;
    try { dbOk = db.prepare("SELECT 1 AS ok").get().ok === 1; } catch { dbOk = false; }
    const okCount = services.filter((x) => x.state === "ok").length;
    const downCount = services.filter((x) => x.state === "down").length;
    const unknownCount = services.filter((x) => x.state === "unknown").length;
    return {
      ok: true, checkedAt, serverTime: checkedAt,
      source: "https://status.tatovacesta.cz",
      summary: {
        total: services.length, ok: okCount, down: downCount,
        unknown: unknownCount,
        text: downCount === 0 && unknownCount === 0
          ? "Vše v pořádku – všechny služby běží."
          : downCount > 0
            ? `Některé služby mají potíže (${okCount} z ${services.length} běží).`
            : `Část služeb se nepodařilo ověřit (${okCount} z ${services.length} běží).`,
      },
      services,
      diagnostics: {
        controlVersion: VERSION, service: SERVICE, dbOk,
        projectsAccessible: productRows.length,
        sensitiveTotal: sensitive.length,
        sensitiveAboveDefault: sensitive.filter((x) => x.aboveDefault).length,
        lastErrors,
        lastErrorsVisible: auth.projectScope === "all",
      },
      sensitiveFeatures: sensitive,
    };
  }

  const USAGE_TYPE_KEYS = ["home", "school", "club", "organization", "other"];
  const DEFAULT_PROFILE_LIMITS = { home: 5, school: 30, club: 30, organization: 30, other: 5 };
  function normalizeUsageTypes(value) {
    if (!Array.isArray(value)) return null;
    const set = new Set(value.filter((v) => USAGE_TYPE_KEYS.includes(v)));
    if (set.size !== value.length) return null;
    return USAGE_TYPE_KEYS.filter((k) => set.has(k));
  }
  function parseUsageTypes(json) {
    if (!json) return null;
    try { return normalizeUsageTypes(JSON.parse(json)); } catch { return null; }
  }
  function profileLimits(productId) {
    const rows = db.prepare(
      "SELECT usage_type, profile_limit FROM profile_limits WHERE product_id = ?",
    ).all(productId);
    const out = { ...DEFAULT_PROFILE_LIMITS };
    for (const r of rows) if (USAGE_TYPE_KEYS.includes(r.usage_type)) out[r.usage_type] = r.profile_limit;
    return out;
  }
  function usageSummary(productId) {
    const rows = db.prepare(
      "SELECT usage_types FROM installations WHERE product_id = ? AND usage_types IS NOT NULL",
    ).all(productId);
    const counts = Object.fromEntries(USAGE_TYPE_KEYS.map((k) => [k, 0]));
    for (const r of rows) for (const k of parseUsageTypes(r.usage_types) ?? []) counts[k] += 1;
    // Anonymní souhrny, malé počty 1–4 potlačené (k=5).
    return Object.fromEntries(USAGE_TYPE_KEYS.map((k) => [
      k, counts[k] > 0 && counts[k] < 5
        ? { count: null, suppressed: true }
        : { count: counts[k], suppressed: false },
    ]));
  }

  function licenseView(row, product) {
    return {
      licenseId: row.license_id,
      productId: row.product_id,
      edition: row.edition,
      entitlements: product.entitlements,
      issuedAt: row.issued_at,
      expiresAt: null,
      status: row.status,
      usageTypes: parseUsageTypes(row.usage_types),
    };
  }

  function issueLicenseKey(row, product) {
    const payload = {
      license_id: row.license_id,
      instance_id: row.installation_id,
      product_id: row.product_id,
      edition: row.edition,
      entitlements: product.entitlements,
      issued_at: row.issued_at,
      expires_at: null,
    };
    const payloadB64 = b64url(JSON.stringify(payload));
    const sig = cryptoSign(null, Buffer.from(payloadB64), keys.privateKey);
    return `${payloadB64}.${b64url(sig)}`;
  }

  // Ověří podpis tokenu a vazbu na záznam v DB.
  // Vrací { row, product } nebo { error, status }.
  function verifyBearer(req) {
    const header = req.headers.authorization ?? "";
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) return { error: "missing_token", status: 401 };
    const token = match[1].trim();
    const parts = token.split(".");
    if (parts.length !== 2) return { error: "invalid_token", status: 401 };
    const [payloadB64, sigB64] = parts;
    let valid = false;
    try {
      valid = cryptoVerify(
        null,
        Buffer.from(payloadB64),
        keys.publicKey,
        Buffer.from(sigB64, "base64url"),
      );
    } catch {
      valid = false;
    }
    if (!valid) return { error: "invalid_token", status: 401 };
    let payload;
    try {
      payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    } catch {
      return { error: "invalid_token", status: 401 };
    }
    if (
      !isPlainObject(payload) ||
      typeof payload.license_id !== "string" ||
      typeof payload.instance_id !== "string" ||
      typeof payload.product_id !== "string"
    ) {
      return { error: "invalid_token", status: 401 };
    }
    const row = db
      .prepare("SELECT * FROM installations WHERE license_id = ?")
      .get(payload.license_id);
    if (
      !row ||
      row.installation_id !== payload.instance_id ||
      row.product_id !== payload.product_id
    ) {
      return { error: "unknown_license", status: 401 };
    }
    const product = getProduct(row.product_id);
    if (!product) return { error: "unknown_license", status: 401 };
    return { row, product, payload };
  }

  function touchInstallation(row, body) {
    const sets = ["last_seen_at = ?"];
    const params = [nowIso()];
    if (body.appVersion !== undefined) {
      sets.push("app_version = ?");
      params.push(body.appVersion);
    }
    if (body.platform !== undefined) {
      sets.push("platform = ?");
      params.push(body.platform);
    }
    // Země se mění jen tehdy, když je v požadavku výslovně uvedená
    // (včetně null = uživatel volbu zrušil). Bez volby se nic neukládá.
    if (Object.hasOwn(body, "country")) {
      sets.push("country = ?");
      params.push(body.country);
    }
    if (Object.hasOwn(body, "usageTypes")) {
      sets.push("usage_types = ?");
      params.push(body.usageTypes?.length ? JSON.stringify(body.usageTypes) : null);
    }
    params.push(row.license_id);
    db.prepare(`UPDATE installations SET ${sets.join(", ")} WHERE license_id = ?`).run(
      ...params,
    );
    return db
      .prepare("SELECT * FROM installations WHERE license_id = ?")
      .get(row.license_id);
  }

  // ---------------------------------------------------------- validace

  function validateClientFields(body, { requireAll }) {
    if (!isPlainObject(body)) return "invalid_body";
    if (requireAll || body.appVersion !== undefined) {
      if (typeof body.appVersion !== "string" || !APP_VERSION_RE.test(body.appVersion)) {
        return "invalid_app_version";
      }
    }
    if (requireAll || body.platform !== undefined) {
      if (!PLATFORMS.has(body.platform)) return "invalid_platform";
    }
    if (Object.hasOwn(body, "country") && body.country !== null) {
      if (!COUNTRIES.has(body.country)) return "invalid_country";
    }
    if (Object.hasOwn(body, "usageTypes") && !normalizeUsageTypes(body.usageTypes)) {
      return "invalid_usage_types";
    }
    return null;
  }

  // ---------------------------------------------------------- HTTP

  function corsHeaders(req) {
    const origin = req?.headers?.origin;
    if (typeof origin !== "string" || !corsOrigins.has(origin)) return {};
    return {
      "access-control-allow-origin": origin,
      vary: "Origin",
    };
  }

  function sendJson(res, status, obj, req = null, extraHeaders = {}) {
    const data = JSON.stringify(obj);
    res.writeHead(status, {
      "content-type": "application/json; charset=utf-8",
      "content-length": Buffer.byteLength(data),
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "x-frame-options": "DENY",
      ...corsHeaders(req ?? res._req),
      ...extraHeaders,
    });
    res.end(data);
  }

  function sendHtmlPage(req, res, html, csp) {
    const accept = String(req.headers["accept-encoding"] ?? "");
    const gzipped = /(?:^|,)\s*gzip\s*(?:;|,|$)/.test(accept)
      ? HTML_GZIP.get(html) : null;
    res.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": csp,
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "x-frame-options": "DENY",
      "permissions-policy": "camera=(), microphone=(), geolocation=()",
      vary: "Accept-Encoding",
      ...(gzipped
        ? { "content-encoding": "gzip", "content-length": gzipped.length }
        : { "content-length": Buffer.byteLength(html) }),
    });
    return res.end(gzipped ?? html);
  }

  function fail(res, status, error, extra = {}, extraHeaders = {}) {
    sendJson(res, status, { ok: false, error, ...extra }, null, extraHeaders);
  }

  async function readBody(req, maxBytes = MAX_BODY_BYTES) {
    if (req._bodyOverride !== undefined) return req._bodyOverride;
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > maxBytes) {
        const err = new Error("body_too_large");
        err.status = 413;
        throw err;
      }
      chunks.push(chunk);
    }
    const raw = Buffer.concat(chunks).toString("utf8").trim();
    if (!raw) return {};
    try {
      return JSON.parse(raw);
    } catch {
      const err = new Error("invalid_json");
      err.status = 400;
      throw err;
    }
  }

  // Autentizace administrátora, dvě cesty:
  // 1) session cookie po přihlášení e-mail + heslo (běžná cesta, UI),
  // 2) hlavička x-control-admin-token (nouzový serverový fallback pro
  //    curl ze serveru; v UI se nenabízí). Vlastní hlavička sama o sobě
  //    chrání před CSRF, proto token cesta CSRF token nevyžaduje.
  function authenticateAdmin(req) {
    // Agentní admin dispatch (1.20.14): identita už ověřená
    // agentním tokenem se scopem admin:write v /v1/agent/admin/*.
    if (req._agentAdminAuth) return req._agentAdminAuth;
    const presented = req.headers["x-control-admin-token"];
    if (
      adminToken &&
      typeof presented === "string" &&
      timingSafeStringEqual(presented, adminToken)
    ) {
      // Nouzový token je superadmin všech projektů (serverový
      // fallback); per-projekt omezení platí pro admin účty.
      return {
        kind: "token", email: null, actor: "admin-token",
        projectScope: "all", projectIds: null,
      };
    }
    const cookies = parseCookies(req.headers.cookie);
    const sessionToken = cookies[SESSION_COOKIE];
    if (sessionToken) {
      const found = getSession(db, sessionToken);
      if (found) {
        // Oprávnění se čte při každém požadavku: odebrání
        // projektu platí okamžitě i pro běžící session.
        const access = getAdminProjectAccess(db, found.user.id);
        return {
          kind: "session",
          email: found.user.email,
          actor: found.user.email,
          userId: found.user.id,
          sessionToken,
          expiresAt: found.session.expiresAt,
          projectScope: access.scope,
          projectIds: access.projectIds,
        };
      }
    }
    return null;
  }

  // Obrana do hloubky pro cookie mutace: prohlížeč posílá Origin
  // u POST; cizí origin (nebo Sec-Fetch-Site cross-site) odmítneme
  // ještě před CSRF kontrolou. Klienti bez Origin (curl) procházejí,
  // ty chrání CSRF token / admin token.
  function crossSiteRequest(req) {
    const fetchSite = req.headers["sec-fetch-site"];
    if (typeof fetchSite === "string" && fetchSite !== "same-origin" && fetchSite !== "none") {
      return true;
    }
    const origin = req.headers.origin;
    if (typeof origin === "string" && origin) {
      try {
        return new URL(origin).host !== String(req.headers.host ?? "");
      } catch {
        return true;
      }
    }
    return false;
  }

  // Vrací auth kontext, nebo null (odpověď už odeslaná).
  function requireAdmin(req, res, { mutation = false } = {}) {
    const auth = authenticateAdmin(req);
    if (!auth) {
      if (!adminToken && countAdminUsers(db) === 0) {
        fail(res, 503, "admin_not_configured");
      } else {
        fail(res, 401, "unauthorized");
      }
      return null;
    }
    if (mutation && auth.kind === "session") {
      if (crossSiteRequest(req)) {
        fail(res, 403, "cross_site_forbidden");
        return null;
      }
      if (!csrfTokenValid(auth.sessionToken, req.headers["x-csrf-token"])) {
        fail(res, 403, "csrf_failed");
        return null;
      }
    }
    req._adminAuth = auth;
    return auth;
  }

  // ---- oddělení projektů (15. 12. 2026)
  // Omezený admin účet smí jen své projekty; přepínače, licence
  // i audit se filtrují serverově, ne jen v UI. Obsah a
  // dobrovolníci patří jen projektu Sama (jeho backend); jiný
  // projekt se poctivě odmítne, data Sama se nepodstrčí.
  function authCanAccess(auth, productId) {
    return canAccessProject(
      { scope: auth.projectScope, projectIds: auth.projectIds }, productId,
    );
  }
  function denyProject(res, productId) {
    return fail(res, 403, "project_access_denied", {
      productId,
      message: "K tomuto projektu nemáte oprávnění. Správce Controlu vám může projekt přidat v oprávněních admin účtů.",
    });
  }
  function projectArchived(productId) {
    const p = getProduct(productId);
    return Boolean(p && p.status === "archived");
  }
  // Vrací true, když požadavek smí pokračovat (jinak odpověď odeslaná).
  // Archivovaný projekt (etapa 2) nejde otevřít ani měnit přes
  // žádné projektové admin API; výjimky (detail/členství, historie
  // z auditu, obnovení) si allowArchived řeknou výslovně.
  function requireProjectAccess(res, auth, productId, { allowArchived = false } = {}) {
    if (!authCanAccess(auth, productId)) {
      denyProject(res, productId);
      return false;
    }
    if (!allowArchived && projectArchived(productId)) {
      fail(res, 409, "project_archived", {
        productId,
        message: "Projekt je archivovaný: do ovládání ho nejde otevřít a jeho data nejde měnit. Data zůstávají; neomezený administrátor ho může v detailu projektu obnovit.",
      });
      return false;
    }
    return true;
  }
  // Sekce navázané na backend Sama: ?productId=/?projectId= jiného
  // projektu = poctivé odmítnutí místo tichého podstrčení Sama.
  function samOnlyQueryOk(req, res, url) {
    const asked = url.searchParams.get("productId") ?? url.searchParams.get("projectId");
    if (asked && asked !== SAM_PRODUCT_ID) {
      fail(res, 403, "project_not_supported", {
        productId: asked,
        message: "Obsah a dobrovolníci patří jen projektu Bezpečně se Samem; pro jiný projekt tahle sekce zatím neexistuje a data Sama se pro něj nezobrazují.",
      });
      return false;
    }
    return true;
  }
  function requireSamProject(res, auth, url) {
    return samOnlyQueryOk(null, res, url) &&
      requireProjectAccess(res, auth, SAM_PRODUCT_ID);
  }

  // ---- pozvánky admin účtů (etapa 2) ----
  function inviteView(row) {
    const expired = !row.accepted_at && !row.revoked_at &&
      Date.parse(row.expires_at) <= Date.now();
    return {
      id: Number(row.id),
      email: row.email,
      projectScope: row.project_scope,
      projectIds: JSON.parse(row.project_ids_json || "[]"),
      invitedBy: row.invited_by,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      acceptedAt: row.accepted_at,
      revokedAt: row.revoked_at,
      status: row.accepted_at ? "accepted"
        : row.revoked_at ? "revoked" : expired ? "expired" : "pending",
    };
  }
  function pendingInviteByToken(token) {
    if (typeof token !== "string" || token.length < 20 || token.length > 128) {
      return null;
    }
    const row = db.prepare(
      "SELECT * FROM admin_invites WHERE token_hash = ?",
    ).get(inviteTokenHash(token));
    if (!row || row.accepted_at || row.revoked_at ||
        Date.parse(row.expires_at) <= Date.now()) return null;
    return row;
  }

  async function handle(req, res) {
    const url = new URL(req.url ?? "/", "http://localhost");
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = req.method ?? "GET";
    const seg = path.split("/").filter(Boolean).map((part) => {
      try { return decodeURIComponent(part); } catch { return part; }
    });
    res._req = req;

    // ---- veřejný rozcestník projektů (1.20.17): stránka,
    // JSON API pro libovolný web/portál a vkládací skript.
    // Jen GET, bez session/cookies/osobních dat; seznam se čte
    // z databáze při každém požadavku, takže nový projekt se
    // objeví bez nasazení. Krátká cache + ETag.
    if (path === "/projekty" || path === "/projekty/embed.js" ||
        path === "/v1/public/projects") {
      const directoryHeaders = {
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        "x-frame-options": "DENY",
        "permissions-policy": "camera=(), microphone=(), geolocation=()",
      };
      const publicApiHeaders = {
        ...directoryHeaders,
        // Veřejné čtení pro jakýkoli web (hlavní doména, budoucí
        // portál, další weby): jen GET, bez credentials.
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, OPTIONS",
        "access-control-allow-headers": "content-type",
        "access-control-max-age": "86400",
      };
      if (method === "OPTIONS" && path === "/v1/public/projects") {
        res.writeHead(204, {
          ...publicApiHeaders, "cache-control": "public, max-age=60",
        });
        return res.end();
      }
      if (method !== "GET") {
        return fail(res, 405, "method_not_allowed", {}, {
          ...(path === "/v1/public/projects"
            ? publicApiHeaders : directoryHeaders),
          allow: path === "/v1/public/projects" ? "GET, OPTIONS" : "GET",
        });
      }
      if (rateLimited("directory", req)) {
        return fail(res, 429, "rate_limited", {}, {
          ...(path === "/v1/public/projects"
            ? publicApiHeaders : directoryHeaders),
          "retry-after": "60",
        });
      }
      if (path === "/projekty/embed.js") {
        const script = projectDirectoryEmbedScript();
        const etag = `"${createHash("sha256").update(script).digest("hex")}"`;
        if (req.headers["if-none-match"] === etag) {
          res.writeHead(304, {
            ...directoryHeaders, etag,
            "cache-control": "public, max-age=60",
          });
          return res.end();
        }
        res.writeHead(200, {
          ...directoryHeaders,
          "content-type": "text/javascript; charset=utf-8",
          "content-length": Buffer.byteLength(script),
          "cache-control": "public, max-age=60",
          etag,
          // Skript se vkládá na cizí weby; CORP musí dovolit
          // načtení cross-origin, jinak ho prohlížeč odmítne.
          "cross-origin-resource-policy": "cross-origin",
        });
        return res.end(script);
      }
      const langParam = url.searchParams.get("lang");
      if (langParam !== null && langParam !== "cs" && langParam !== "sk") {
        return fail(res, 400, "invalid_lang", {}, {
          ...(path === "/v1/public/projects"
            ? publicApiHeaders : directoryHeaders),
        });
      }
      const lang = langParam === "sk" ? "sk" : "cs";
      const category = (url.searchParams.get("category") ?? "")
        .trim().slice(0, 60);
      const cards = publicDirectoryCards(db, lang, category);
      if (path === "/v1/public/projects") {
        const payload = {
          ok: true, lang, projects: cards, serverTime: nowIso(),
        };
        // ETag jen z karet a jazyka, ne z času odpovědi.
        const etag = `"${createHash("sha256")
          .update(JSON.stringify({ lang, category, cards }))
          .digest("hex")}"`;
        if (req.headers["if-none-match"] === etag) {
          res.writeHead(304, {
            ...publicApiHeaders, etag,
            "cache-control": "public, max-age=60",
          });
          return res.end();
        }
        return sendJson(res, 200, payload, null, {
          ...publicApiHeaders, etag,
          "cache-control": "public, max-age=60",
        });
      }
      const html = projectDirectoryPageHtml({
        cards, lang, version: VERSION,
      });
      const etag = `"${createHash("sha256").update(html).digest("hex")}"`;
      if (req.headers["if-none-match"] === etag) {
        res.writeHead(304, {
          ...directoryHeaders, etag,
          "cache-control": "public, max-age=60",
        });
        return res.end();
      }
      res.writeHead(200, {
        ...directoryHeaders,
        "content-type": "text/html; charset=utf-8",
        "content-length": Buffer.byteLength(html),
        "cache-control": "public, max-age=60",
        etag,
        "content-security-policy":
          "default-src 'none'; style-src 'unsafe-inline'; " +
          "base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      });
      return res.end(html);
    }

    // CORS preflight pro klientské API z originu produktu.
    if (method === "OPTIONS" && seg[0] === "v1") {
      const origin = req.headers.origin;
      if (typeof origin !== "string" || !corsOrigins.has(origin)) {
        return fail(res, 403, "origin_not_allowed");
      }
      res.writeHead(204, {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
        "access-control-allow-headers": "content-type, authorization",
        "access-control-max-age": "86400",
        vary: "Origin",
        "cache-control": "no-store",
      });
      return res.end();
    }

    // ---- veřejná onboarding stránka /muse (1.20.15):
    // hlavní vstup pro dobrovolníka i jeho Muse. Jen GET,
    // žádné session/cookies, žádná osobní/provozní data,
    // noindex. Archiv se servíruje výhradně z přibaleného
    // souboru pevné cesty (žádný path traversal) a jeho
    // SHA-256 se počítá za běhu, aby seděla i po výměně
    // archivu koordinátorem.
    if (path === "/muse" || path === "/connect" ||
        path.startsWith("/muse/")) {
      const museHeaders = {
        "x-robots-tag": "noindex, nofollow",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        "x-frame-options": "DENY",
        "permissions-policy": "camera=(), microphone=(), geolocation=()",
      };
      if (method !== "GET") {
        return fail(res, 405, "method_not_allowed", {}, {
          ...museHeaders, allow: "GET",
        });
      }
      if (rateLimited("muse", req)) {
        return fail(res, 429, "rate_limited", {}, {
          ...museHeaders, "retry-after": "60",
        });
      }
      let archive = null;
      try {
        archive = readFileSync(new URL(
          `../public/muse/${MUSE_ARCHIVE_NAME}`, import.meta.url));
      } catch { archive = null; }
      const archiveSha256 = archive
        ? createHash("sha256").update(archive).digest("hex") : null;
      const archiveSize = archive ? archive.length : null;
      if (path === "/muse" || path === "/connect") {
        const html = musePageHtml({
          version: VERSION, archiveSha256, archiveSize,
        });
        res.writeHead(200, {
          ...museHeaders,
          "content-type": "text/html; charset=utf-8",
          "content-length": Buffer.byteLength(html),
          "cache-control": "no-cache",
          "content-security-policy":
            "default-src 'none'; script-src 'unsafe-inline'; " +
            "style-src 'unsafe-inline'; base-uri 'none'; " +
            "form-action 'none'; frame-ancestors 'none'",
        });
        return res.end(html);
      }
      if (path === "/muse/navod") {
        const html = museGuideHtml({ version: VERSION });
        res.writeHead(200, {
          ...museHeaders,
          "content-type": "text/html; charset=utf-8",
          "content-length": Buffer.byteLength(html),
          "cache-control": "no-cache",
          "content-security-policy":
            "default-src 'none'; script-src 'unsafe-inline'; " +
            "style-src 'unsafe-inline'; base-uri 'none'; " +
            "form-action 'none'; frame-ancestors 'none'",
        });
        return res.end(html);
      }
      if (path === "/muse/connector.json") {
        return sendJson(res, 200, museManifest({
          version: VERSION, archiveSha256, archiveSize,
        }), null, museHeaders);
      }
      if (path === `/muse/${MUSE_ARCHIVE_NAME}`) {
        if (!archive) {
          return fail(res, 503, "archive_unavailable", {
            message: "Onboarding archiv zatím není přibalený.",
          }, museHeaders);
        }
        res.writeHead(200, {
          ...museHeaders,
          "content-type": "application/gzip",
          "content-length": archive.length,
          "content-disposition":
            `attachment; filename="${MUSE_ARCHIVE_NAME}"`,
          "cache-control": "no-cache",
          "x-archive-sha256": archiveSha256,
        });
        return res.end(archive);
      }
      return fail(res, 404, "not_found", {}, museHeaders);
    }

    // ---- veřejné
    if (method === "GET" && path === "/healthz") {
      return sendJson(res, 200, { ok: true, service: SERVICE, version: VERSION });
    }

    if (method === "GET" && path === "/v1/public-key") {
      return sendJson(res, 200, { ok: true, publicKeyJwk: keys.publicKeyJwk });
    }

    if (method === "GET" && seg.length === 4 && seg[0] === "v1" && seg[1] === "products" && seg[3] === "features") {
      const product = publicProduct(seg[2]);
      if (!product) return fail(res, 404, "unknown_product");
      const feats = listFeatures(product.productId);
      return sendJson(res, 200, {
        ok: true,
        productId: product.productId,
        features: featuresMap(product.productId),
        featuresUpdatedAt: feats.reduce(
          (max, f) => (f.updatedAt && (!max || f.updatedAt > max) ? f.updatedAt : max),
          null,
        ),
        serverTime: nowIso(),
      });
    }

    if (method === "GET" && seg.length === 4 && seg[0] === "v1" && seg[1] === "products" && seg[3] === "profile-limits") {
      const product = publicProduct(seg[2]);
      if (!product) return fail(res, 404, "unknown_product");
      return sendJson(res, 200, {
        ok: true, productId: product.productId,
        profileLimits: profileLimits(product.productId),
        serverTime: nowIso(),
      });
    }

    // Veřejné čtení menu projektu (web si ho vykreslí): jen
    // zapnuté položky jako strom, žádná interní data editoru.
    if (method === "GET" && seg.length === 4 && seg[0] === "v1" &&
        seg[1] === "products" && seg[3] === "menus") {
      const product = publicProduct(seg[2]);
      if (!product) return fail(res, 404, "unknown_product");
      const lang = url.searchParams.get("lang");
      if (lang !== null && !/^[a-z]{2}$/.test(lang)) {
        return fail(res, 400, "invalid_menu_lang");
      }
      const rows = db.prepare(
        `SELECT * FROM menus WHERE product_id = ?
         ${lang ? "AND lang = ?" : ""} ORDER BY lang, key`,
      ).all(...(lang ? [product.productId, lang] : [product.productId]));
      return sendJson(res, 200, {
        ok: true,
        productId: product.productId,
        menus: rows.map((r) => ({
          key: r.key, lang: r.lang, name: r.name,
          items: menuTree(listMenuItems(db, r.id)),
        })),
        serverTime: nowIso(),
      });
    }

    // Veřejné rozlišení přesměrování: web se zeptá na konkrétní
    // cestu, celý seznam pravidel se ven nedává.
    if (method === "GET" && seg.length === 4 && seg[0] === "v1" &&
        seg[1] === "products" && seg[3] === "redirect") {
      const product = publicProduct(seg[2]);
      if (!product) return fail(res, 404, "unknown_product");
      const asked = url.searchParams.get("path") ?? "";
      if (!isSafeInternalPath(asked) || /[?#]/.test(asked)) {
        return fail(res, 400, "invalid_redirect_source");
      }
      const variants = [asked];
      if (asked.length > 1) {
        variants.push(asked.endsWith("/") ? asked.slice(0, -1) : `${asked}/`);
      }
      const lang = url.searchParams.get("lang");
      if (lang !== null && lang !== "all" && !/^[a-z]{2}$/.test(lang)) {
        return fail(res, 400, "invalid_redirect_lang");
      }
      // Jazykové pravidlo má přednost před "all".
      const row = db.prepare(
        `SELECT * FROM redirects
         WHERE product_id = ? AND enabled = 1
           AND source_path IN (${variants.map(() => "?").join(", ")})
           AND (lang = 'all' OR lang = ?)
         ORDER BY CASE WHEN lang = ? THEN 0 ELSE 1 END,
                  CASE WHEN source_path = ? THEN 0 ELSE 1 END LIMIT 1`,
      ).get(product.productId, ...variants, lang ?? "all", lang ?? "all", asked);
      if (!row) return fail(res, 404, "redirect_not_found");
      const view = redirectView(row);
      return sendJson(res, 200, {
        ok: true, productId: product.productId,
        sourcePath: view.sourcePath, targetUrl: view.targetUrl,
        statusCode: view.statusCode, lang: view.lang, serverTime: nowIso(),
      });
    }

    if (method === "POST" && path === "/v1/installations/activate") {
      if (rateLimited("activate", req)) return fail(res, 429, "rate_limited");
      const body = await readBody(req);
      if (!isPlainObject(body)) return fail(res, 400, "invalid_body");
      if (typeof body.productId !== "string" || !PRODUCT_ID_RE.test(body.productId)) {
        return fail(res, 400, "invalid_product_id");
      }
      if (typeof body.installationId !== "string" || !UUID_RE.test(body.installationId)) {
        return fail(res, 400, "invalid_installation_id");
      }
      const fieldError = validateClientFields(body, { requireAll: true });
      if (fieldError) return fail(res, 400, fieldError);
      const product = publicProduct(body.productId);
      if (!product) return fail(res, 404, "unknown_product");

      let row = db
        .prepare(
          "SELECT * FROM installations WHERE product_id = ? AND installation_id = ?",
        )
        .get(body.productId, body.installationId);
      if (row && row.status === "revoked") {
        return fail(res, 403, "installation_revoked", { status: "revoked" });
      }
      if (!row) {
        const ts = nowIso();
        // ID v duchu Synthesis: čitelný prefix typu + UUID instance.
        const licenseId =
          body.productId === "BEZPECNE_SE_SAMEM"
            ? `SYN-SAM-LICENSE-${randomUUID()}`
            : `SYN-${body.productId}-LICENSE-${randomUUID()}`;
        db.prepare(
          `INSERT INTO installations
             (license_id, product_id, installation_id, edition, status,
              app_version, platform, country, issued_at, first_seen_at, last_seen_at, usage_types)
           VALUES (?, ?, ?, 'COMMUNITY', 'active', ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          licenseId,
          body.productId,
          body.installationId,
          body.appVersion,
          body.platform,
          Object.hasOwn(body, "country") ? body.country : null,
          ts,
          ts,
          ts,
          body.usageTypes?.length ? JSON.stringify(body.usageTypes) : null,
        );
        row = db
          .prepare("SELECT * FROM installations WHERE license_id = ?")
          .get(licenseId);
      } else {
        // Idempotentní: stejná licence, jen aktualizace last_seen/version/…
        row = touchInstallation(row, body);
      }
      return sendJson(res, 200, {
        ok: true,
        license: licenseView(row, product),
        licenseKey: issueLicenseKey(row, product),
        publicKeyJwk: keys.publicKeyJwk,
        features: featuresMap(product.productId),
        serverTime: nowIso(),
      });
    }

    if (method === "POST" && path === "/v1/installations/heartbeat") {
      if (rateLimited("heartbeat", req)) return fail(res, 429, "rate_limited");
      const auth = verifyBearer(req);
      if (auth.error) return fail(res, auth.status, auth.error);
      if (auth.row.status === "revoked") {
        return fail(res, 403, "installation_revoked", { status: "revoked" });
      }
      if (auth.product.status === "prepared") {
        return fail(res, 403, "project_not_active");
      }
      const body = await readBody(req);
      const fieldError = validateClientFields(body, { requireAll: false });
      if (fieldError) return fail(res, 400, fieldError);
      const row = touchInstallation(auth.row, body);
      return sendJson(res, 200, {
        ok: true,
        license: licenseView(row, auth.product),
        features: featuresMap(auth.product.productId),
        serverTime: nowIso(),
      });
    }

    if (method === "DELETE" && path === "/v1/installations/me") {
      const auth = verifyBearer(req);
      if (auth.error) return fail(res, auth.status, auth.error);
      // Právo na výmaz platí i pro zneplatněnou instalaci.
      db.prepare("DELETE FROM installations WHERE license_id = ?").run(
        auth.row.license_id,
      );
      return sendJson(res, 200, { ok: true });
    }

    // ---- admin UI: bez platné session přihlašovací formulář,
    // s platnou session administrace přepínačů/licencí.
    if (method === "GET" && path === "/admin") {
      const auth = authenticateAdmin(req);
      return sendHtmlPage(req, res,
        auth?.kind === "session" ? ADMIN_HTML : LOGIN_HTML,
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
        "img-src 'self' data: https:; " +
        "connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    }

    // ---- přihlášení administrátora (žádná veřejná registrace;
    // účet zakládá jen serverové CLI src/create-admin.mjs)
    if (method === "POST" && path === "/v1/admin/login") {
      if (crossSiteRequest(req)) return fail(res, 403, "cross_site_forbidden");
      const body = await readBody(req).catch(() => null);
      const email = normalizeEmail(isPlainObject(body) ? body.email : "");
      const password =
        isPlainObject(body) && typeof body.password === "string" ? body.password : "";
      const retryAfter = loginLockedFor(req, email);
      if (retryAfter > 0) {
        return fail(res, 429, "too_many_attempts", { retryAfter }, {
          "retry-after": String(retryAfter),
        });
      }
      // Generická chyba pro neznámý e-mail i špatné heslo; neznámý
      // účet ověřuje proti dummy hashi (stejný čas, žádný oracle).
      const user =
        isValidEmail(email) && password.length <= MAX_PASSWORD_LENGTH
          ? getAdminUserByEmail(db, email)
          : null;
      const passwordOk =
        password.length > 0 &&
        password.length <= MAX_PASSWORD_LENGTH &&
        (await verifyPassword(password, user?.password_hash ?? DUMMY_PASSWORD_HASH));
      if (!user || !passwordOk) {
        const lockedNow = recordLoginFailure(req, email);
        audit("admin_login_failed", {
          detail: { email: isValidEmail(email) ? email : null },
        });
        if (lockedNow) {
          audit("admin_login_locked", {
            detail: { email: isValidEmail(email) ? email : null },
          });
        }
        return fail(res, 401, "invalid_credentials");
      }
      clearLoginFailures(req, email);
      deleteExpiredSessions(db);
      const session = createSession(db, user.id, sessionTtlMs);
      db.prepare("UPDATE admin_users SET last_login_at = ? WHERE id = ?").run(
        nowIso(),
        user.id,
      );
      audit("admin_login_success", { detail: { email: user.email } });
      const access = getAdminProjectAccess(db, user.id);
      return sendJson(
        res,
        200,
        {
          ok: true,
          email: user.email,
          csrfToken: session.csrfToken,
          expiresAt: session.expiresAt,
          projectScope: access.scope,
          projectIds: access.projectIds,
        },
        null,
        {
          "set-cookie": sessionCookie(session.token, {
            secure: cookieSecure,
            maxAgeSec: sessionTtlMs / 1000,
          }),
        },
      );
    }

    if (method === "POST" && path === "/v1/admin/logout") {
      await readBody(req).catch(() => ({}));
      const auth = authenticateAdmin(req);
      if (auth?.kind === "session") {
        // Odhlášení je mutace: CSRF + same-site jako ostatní.
        if (crossSiteRequest(req)) return fail(res, 403, "cross_site_forbidden");
        if (!csrfTokenValid(auth.sessionToken, req.headers["x-csrf-token"])) {
          return fail(res, 403, "csrf_failed");
        }
        deleteSession(db, auth.sessionToken);
        audit("admin_logout", { detail: { email: auth.email } });
      }
      // Idempotentní: i bez session cookie smažeme.
      return sendJson(res, 200, { ok: true }, null, {
        "set-cookie": clearSessionCookie({ secure: cookieSecure }),
      });
    }

    if (method === "GET" && path === "/v1/admin/session") {
      const auth = authenticateAdmin(req);
      if (!auth) return fail(res, 401, "unauthorized", { authenticated: false });
      return sendJson(res, 200, {
        ok: true,
        authenticated: true,
        via: auth.kind,
        email: auth.email,
        csrfToken:
          auth.kind === "session" ? csrfTokenForSession(auth.sessionToken) : null,
        expiresAt: auth.expiresAt ?? null,
        projectScope: auth.projectScope,
        projectIds: auth.projectIds,
      });
    }

    // ---- přijetí pozvánky admin účtu (etapa 2, veřejné) ----
    // Token je jednorázový, expirovaný/zrušený/použitý vypadá
    // stejně (generická chyba), pokusy zamyká stejný rate limit
    // jako přihlášení. Heslo si pozvaný nastavuje sám; účet
    // vzniká s oprávněními z pozvánky (výchozí: omezený, žádný
    // projekt — projekt pak nevidí ani přes API, dokud mu ho
    // správce nepřidá). Automatické přihlášení není, pozvaný
    // se po přijetí přihlásí e-mailem a svým heslem.
    if (method === "POST" &&
        (path === "/v1/admin/invites/validate" ||
         path === "/v1/admin/invites/accept")) {
      if (crossSiteRequest(req)) return fail(res, 403, "cross_site_forbidden");
      const body = await readBody(req).catch(() => null);
      const retryAfter = loginLockedFor(req, "pozvanka");
      if (retryAfter > 0) {
        return fail(res, 429, "too_many_attempts", { retryAfter }, {
          "retry-after": String(retryAfter),
        });
      }
      const invite = isPlainObject(body)
        ? pendingInviteByToken(body.token) : null;
      if (!invite) {
        recordLoginFailure(req, "pozvanka");
        return fail(res, 400, "invite_invalid_or_expired", {
          message: "Pozvánka není platná (mohla expirovat, být zrušená, nebo už použitá). Požádejte správce o novou.",
        });
      }
      const projectIds = JSON.parse(invite.project_ids_json || "[]");
      if (path === "/v1/admin/invites/validate") {
        return sendJson(res, 200, {
          ok: true,
          email: invite.email,
          projectScope: invite.project_scope,
          projectIds,
          projects: projectIds.map((id) => {
            const p = getProduct(id);
            return { productId: id, name: p ? p.name : id };
          }),
          expiresAt: invite.expires_at,
        });
      }
      const password =
        typeof body.password === "string" ? body.password : "";
      const confirmPassword =
        typeof body.confirmPassword === "string" ? body.confirmPassword : "";
      const policy = passwordPolicyError(password);
      if (policy) {
        return fail(res, 400, policy, {
          message: "Heslo musí mít aspoň 12 znaků.",
        });
      }
      if (confirmPassword !== password) {
        return fail(res, 400, "password_confirmation_mismatch", {
          message: "Heslo a jeho potvrzení se neshodují.",
        });
      }
      const passwordHash = await hashPassword(password);
      const ts = nowIso();
      let userId = null;
      db.exec("BEGIN");
      try {
        // Znovu ověřit uvnitř transakce: pozvánka mezitím mohla
        // být zrušená/použitá a účet mohl vzniknout jinak.
        const fresh = pendingInviteByToken(body.token);
        if (!fresh || getAdminUserByEmail(db, fresh.email)) {
          db.exec("ROLLBACK");
          return fail(res, 400, "invite_invalid_or_expired", {
            message: "Pozvánka není platná (mohla expirovat, být zrušená, nebo už použitá). Požádejte správce o novou.",
          });
        }
        const ins = db.prepare(
          `INSERT INTO admin_users
             (email, password_hash, project_scope, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
        ).run(fresh.email, passwordHash, fresh.project_scope, ts, ts);
        userId = Number(ins.lastInsertRowid);
        if (fresh.project_scope === "restricted") {
          const grant = db.prepare(
            `INSERT OR IGNORE INTO admin_project_access
               (user_id, product_id, granted_by, created_at)
             VALUES (?, ?, ?, ?)`,
          );
          for (const id of projectIds) {
            grant.run(userId, id, fresh.invited_by, ts);
          }
        }
        db.prepare("UPDATE admin_invites SET accepted_at = ? WHERE id = ?")
          .run(ts, fresh.id);
        db.exec("COMMIT");
      } catch (err) {
        try { db.exec("ROLLBACK"); } catch { /* už vráceno */ }
        throw err;
      }
      audit("admin_invite_accepted", {
        detail: {
          email: invite.email, scope: invite.project_scope, projectIds,
        },
      });
      return sendJson(res, 201, {
        ok: true, email: invite.email,
        projectScope: invite.project_scope, projectIds,
      });
    }

    // ---- pracovní plocha dobrovolníka (Jiří 14. 12. 2026)
    // Dobrovolníci dělají vše přes Control, ale vlastní session
    // a jen podle oprávnění z backendu Sama: přehled, úkoly,
    // podněty, tickety (komunikace s uživateli), vlastní
    // stav/školení, interní komunikace a — jen s příslušným
    // oprávněním — správa e-smluv, rolí a audit. Přepínače,
    // licence, dětské profily, hovory ani trezor tu nejsou;
    // admin API
    // dobrovolnická session neotevře. Heslo ověřuje backend
    // Sama přes servisní token, Control ho neukládá ani
    // neloguje; každá akce se na backendu znovu ověřuje podle
    // role a individuálních oprávnění (odebrání platí hned).
    if (method === "GET" && path === "/volunteer") {
      return sendHtmlPage(req, res, VOLUNTEER_HTML,
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
        "img-src 'self' data: https:; " +
        "connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    }

    async function samVolunteerFetch(rest, fetchMethod, body, extraHeaders = {}) {
      const upstream = await fetch(`${samBackendUrl}/api/volunteer-admin/${rest}`, {
        method: fetchMethod,
        headers: {
          "content-type": "application/json",
          "x-volunteer-service-token": samVolunteerToken,
          ...extraHeaders,
        },
        body: fetchMethod === "GET" ? undefined : JSON.stringify(body ?? {}),
        signal: AbortSignal.timeout(10_000),
      });
      const data = await upstream.json().catch(() => null);
      return { status: upstream.status, data };
    }

    function volunteerSessionOf(req) {
      const cookies = parseCookies(req.headers.cookie);
      const token = cookies[VOLUNTEER_SESSION_COOKIE];
      if (!token) return null;
      const found = getVolunteerSession(db, token);
      return found ? { ...found, token } : null;
    }

    if (method === "POST" && path === "/v1/volunteer/login") {
      if (crossSiteRequest(req)) return fail(res, 403, "cross_site_forbidden");
      if (!volunteersConfigured) {
        return fail(res, 503, "volunteers_not_configured", {
          message: "Pracovní plocha dobrovolníka není propojená s backendem Bezpečně se Samem.",
        });
      }
      const body = await readBody(req).catch(() => null);
      const email = normalizeEmail(isPlainObject(body) ? body.email : "");
      const password =
        isPlainObject(body) && typeof body.password === "string" ? body.password : "";
      const retryAfter = loginLockedFor(req, email);
      if (retryAfter > 0) {
        return fail(res, 429, "too_many_attempts", { retryAfter }, {
          "retry-after": String(retryAfter),
        });
      }
      if (!isValidEmail(email) || !password || password.length > MAX_PASSWORD_LENGTH) {
        recordLoginFailure(req, email);
        return fail(res, 401, "invalid_credentials", {
          message: "Přihlášení se nezdařilo. Zkontrolujte e-mail a heslo účtu Bezpečně se Samem.",
        });
      }
      let upstream;
      try {
        upstream = await samVolunteerFetch("control-login", "POST", { email, password });
      } catch {
        return fail(res, 502, "volunteers_backend_unreachable", {
          message: "Backend Bezpečně se Samem není z Controlu dostupný.",
        });
      }
      if (!upstream.data || typeof upstream.data !== "object") {
        return fail(res, 502, "volunteers_backend_bad_response");
      }
      if (upstream.status !== 200 || !upstream.data.ok) {
        if (upstream.status === 401) recordLoginFailure(req, email);
        audit("volunteer_login_failed", { detail: { email } });
        return sendJson(res, upstream.status, {
          ok: false,
          error: upstream.data.code || "invalid_credentials",
          message: upstream.data.error || "Přihlášení se nezdařilo.",
        });
      }
      clearLoginFailures(req, email);
      deleteExpiredVolunteerSessions(db);
      const session = createVolunteerSession(
        db, upstream.data.userId, upstream.data.email, sessionTtlMs,
      );
      audit("volunteer_login_success", {
        detail: { email: upstream.data.email, role: upstream.data.role },
      });
      return sendJson(
        res,
        200,
        {
          ok: true,
          email: upstream.data.email,
          role: upstream.data.role,
          badge: upstream.data.badge,
          permissions: upstream.data.permissions,
          csrfToken: session.csrfToken,
          expiresAt: session.expiresAt,
        },
        null,
        {
          "set-cookie": volunteerSessionCookie(session.token, {
            secure: cookieSecure,
            maxAgeSec: sessionTtlMs / 1000,
          }),
        },
      );
    }

    if (method === "GET" && path === "/v1/volunteer/session") {
      const session = volunteerSessionOf(req);
      if (!session) return fail(res, 401, "unauthorized", { authenticated: false });
      if (!volunteersConfigured) {
        return fail(res, 503, "volunteers_not_configured", {
          message: "Pracovní plocha dobrovolníka není propojená s backendem Bezpečně se Samem.",
        });
      }
      let upstream;
      try {
        upstream = await samVolunteerFetch("me", "GET", null, {
          "x-volunteer-user-id": String(session.samUserId),
        });
      } catch {
        return fail(res, 502, "volunteers_backend_unreachable", {
          message: "Backend Bezpečně se Samem není z Controlu dostupný.",
        });
      }
      if (!upstream.data?.ok) {
        // Role/e-smlouva/školení už neplatí: session končí hned.
        deleteVolunteerSession(db, session.token);
        return sendJson(
          res,
          upstream.status || 403,
          {
            ok: false,
            error: upstream.data?.code || "access_revoked",
            message: upstream.data?.error || "Přístup dobrovolníka už neplatí.",
          },
          null,
          { "set-cookie": clearVolunteerSessionCookie({ secure: cookieSecure }) },
        );
      }
      return sendJson(res, 200, {
        ...upstream.data,
        authenticated: true,
        csrfToken: csrfTokenForSession(session.token, "volunteer"),
        expiresAt: session.expiresAt,
      });
    }

    // Nápověda veřejná v rámci kolektivu (Jiří 16. 12. 2026
    // 23:18): všichni přihlášení členové bez ohledu na roli,
    // nepřihlášeným se nezobrazuje. Témata nejsou vložená do
    // stránky dobrovolníka, načítají se až po ověření session
    // a role upstream. Provozní data dál podléhají RBAC.
    if (method === "GET" && path === "/v1/volunteer/help") {
      const session = volunteerSessionOf(req);
      if (!session) return fail(res, 401, "unauthorized");
      if (!volunteersConfigured) {
        return fail(res, 503, "volunteers_not_configured");
      }
      let upstream;
      try {
        upstream = await samVolunteerFetch("me", "GET", null, {
          "x-volunteer-user-id": String(session.samUserId),
        });
      } catch {
        return fail(res, 502, "volunteers_backend_unreachable");
      }
      if (!upstream.data?.ok) {
        deleteVolunteerSession(db, session.token);
        return fail(res, 403, "access_revoked");
      }
      return sendJson(res, 200, { ok: true, topics: HELP_TOPICS });
    }

    if (method === "POST" && path === "/v1/volunteer/logout") {
      await readBody(req).catch(() => ({}));
      const session = volunteerSessionOf(req);
      if (session) {
        if (crossSiteRequest(req)) return fail(res, 403, "cross_site_forbidden");
        if (!csrfTokenValid(session.token, req.headers["x-csrf-token"], "volunteer")) {
          return fail(res, 403, "csrf_failed");
        }
        deleteVolunteerSession(db, session.token);
        audit("volunteer_logout", { detail: { email: session.email } });
      }
      return sendJson(res, 200, { ok: true }, null, {
        "set-cookie": clearVolunteerSessionCookie({ secure: cookieSecure }),
      });
    }

    // ---- Můj Muse konektor: samoobslužný onboarding
    // dobrovolníka (1.20.15). Token si vydá jen přihlášený
    // dobrovolník po ověření session upstream stejně jako
    // /v1/volunteer/session, výhradně v mezích schválení
    // neomezeného admina a aktuálního RBAC. Hodnota právě
    // jednou jen v odpovědi jemu; admin ji nikdy nevidí.
    // Jeden aktivní samoobslužný token na dobrovolníka;
    // rotace starý zneplatní okamžitě. Zneplatnění vlastního
    // tokenu jde i bez upstream (bezpečná akce), vydání
    // a rotace bez upstream ověření nikdy (fail-closed).
    if (seg[0] === "v1" && seg[1] === "volunteer" &&
        seg[2] === "connector") {
      const session = volunteerSessionOf(req);
      if (!session) return fail(res, 401, "unauthorized");
      const subjectId = String(session.samUserId);
      const denyOnboarding = (status, error, rule, message) => {
        audit("agent_onboarding_denied", {
          productId: SAM_PRODUCT_ID,
          detail: { actor: session.email, subjectId, rule },
        });
        return fail(res, status, error, { rule, message });
      };
      const activeSelfToken = () => db.prepare(
        `SELECT * FROM agent_tokens
          WHERE subject_type = 'volunteer' AND subject_id = ?
            AND self_service = 1 AND revoked_at IS NULL
            AND expires_at > ?
          ORDER BY id DESC LIMIT 1`,
      ).get(subjectId, nowIso()) ?? null;
      const latestSelfToken = () => db.prepare(
        `SELECT * FROM agent_tokens
          WHERE subject_type = 'volunteer' AND subject_id = ?
            AND self_service = 1
          ORDER BY id DESC LIMIT 1`,
      ).get(subjectId) ?? null;
      // Zneplatnění vlastního tokenu: jen session + CSRF,
      // cizí účet přes podvržené ID nikdy.
      if (method === "POST" && path === "/v1/volunteer/connector/token/revoke") {
        if (crossSiteRequest(req)) return fail(res, 403, "cross_site_forbidden");
        if (!csrfTokenValid(session.token, req.headers["x-csrf-token"], "volunteer")) {
          return fail(res, 403, "csrf_failed");
        }
        const body = await readBody(req).catch(() => ({}));
        if (isPlainObject(body) && body.subjectId != null &&
            String(body.subjectId) !== subjectId) {
          return denyOnboarding(403, "foreign_account_forbidden",
            "foreign_account", "Cizí token zneplatnit nejde.");
        }
        const row = activeSelfToken();
        if (!row) {
          return fail(res, 409, "no_active_token", {
            message: "Žádný aktivní samoobslužný token nemáte.",
          });
        }
        db.prepare("UPDATE agent_tokens SET revoked_at = ? WHERE id = ?")
          .run(nowIso(), row.id);
        audit("agent_onboarding_token_revoked", {
          productId: SAM_PRODUCT_ID,
          detail: { actor: session.email, subjectId,
            tokenId: Number(row.id), prefix: row.token_prefix,
            via: "self_service" },
        });
        const updated = db.prepare(
          "SELECT * FROM agent_tokens WHERE id = ?").get(row.id);
        return sendJson(res, 200, {
          ok: true, agentToken: agentTokenView(updated),
        });
      }
      if (!volunteersConfigured) {
        return fail(res, 503, "volunteers_not_configured", {
          message: "Konektor dobrovolníka není propojený s backendem Bezpečně se Samem.",
        });
      }
      // Upstream ověření role/e-smlouvy/školení při každém
      // požadavku, stejně jako /v1/volunteer/session.
      let upstream;
      try {
        upstream = await samVolunteerFetch("me", "GET", null, {
          "x-volunteer-user-id": subjectId,
        });
      } catch {
        return fail(res, 502, "volunteers_backend_unreachable", {
          message: "Backend Bezpečně se Samem není dostupný; token se fail-closed nevydá.",
        });
      }
      if (!upstream.data?.ok) {
        deleteVolunteerSession(db, session.token);
        audit("agent_onboarding_denied", {
          productId: SAM_PRODUCT_ID,
          detail: { actor: session.email, subjectId,
            rule: "volunteer_access_revoked" },
        });
        return sendJson(res, upstream.status || 403, {
          ok: false,
          error: upstream.data?.code || "access_revoked",
          message: upstream.data?.error ||
            "Role, e-smlouva nebo školení už neplatí; token se nevydá.",
        }, null, {
          "set-cookie": clearVolunteerSessionCookie({ secure: cookieSecure }),
        });
      }
      const volunteer = {
        email: typeof upstream.data.email === "string"
          ? upstream.data.email.trim().toLowerCase() : session.email,
        role: upstream.data.role ?? null,
        permissions: Array.isArray(upstream.data.permissions)
          ? upstream.data.permissions : [],
      };
      const approval = latestOnboardingApproval(db, subjectId);
      const approvalView = approval
        ? onboardingApprovalView(approval) : null;
      const presetScopes = volunteerPresetScopes(volunteer.permissions);
      const effectiveScopes = approval
        ? effectiveOnboardingScopes(approval, volunteer.permissions)
        : [];
      if (method === "GET" && path === "/v1/volunteer/connector") {
        const token = latestSelfToken();
        return sendJson(res, 200, {
          ok: true,
          email: volunteer.email,
          role: volunteer.role,
          projectId: SAM_PRODUCT_ID,
          approval: approvalView,
          presetScopes,
          effectiveMaxScopes: approvalView?.status === "active"
            ? effectiveScopes : [],
          agentToken: token ? agentTokenView(token) : null,
          messageOptIn: volunteerOptedIn(db, subjectId),
          csrfToken: csrfTokenForSession(session.token, "volunteer"),
        });
      }
      // Opt-in schránky si dobrovolník zapíná/vypíná sám
      // (souhlas je jeho); bez opt-inu scopes schránky
      // token nedostane a schránka ho odmítne.
      if (method === "POST" &&
          path === "/v1/volunteer/connector/opt-in") {
        if (crossSiteRequest(req)) return fail(res, 403, "cross_site_forbidden");
        if (!csrfTokenValid(session.token, req.headers["x-csrf-token"], "volunteer")) {
          return fail(res, 403, "csrf_failed");
        }
        const optBody = await readBody(req).catch(() => null);
        if (!isPlainObject(optBody) ||
            typeof optBody.optedIn !== "boolean" ||
            optBody.confirm !== true) {
          return fail(res, 400, "invalid_optin");
        }
        db.prepare(
          `INSERT INTO agent_message_optins
             (subject_id, subject_email, opted_in, updated_by, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(subject_id) DO UPDATE SET
             subject_email = excluded.subject_email,
             opted_in = excluded.opted_in,
             updated_by = excluded.updated_by,
             updated_at = excluded.updated_at`,
        ).run(subjectId, volunteer.email,
          optBody.optedIn ? 1 : 0, volunteer.email, nowIso());
        audit("agent_message_optin_updated", {
          productId: SAM_PRODUCT_ID,
          detail: { actor: volunteer.email, subjectId,
            optedIn: optBody.optedIn, via: "self_service" },
        });
        return sendJson(res, 200, {
          ok: true, messageOptIn: optBody.optedIn,
        });
      }
      const isIssue = method === "POST" &&
        path === "/v1/volunteer/connector/token";
      const isRotate = method === "POST" &&
        path === "/v1/volunteer/connector/token/rotate";
      if (!isIssue && !isRotate) return fail(res, 404, "not_found");
      if (crossSiteRequest(req)) return fail(res, 403, "cross_site_forbidden");
      if (!csrfTokenValid(session.token, req.headers["x-csrf-token"], "volunteer")) {
        return fail(res, 403, "csrf_failed");
      }
      const body = await readBody(req).catch(() => null);
      if (!isPlainObject(body)) return fail(res, 400, "invalid_body");
      // Podvržené požadavky: cizí účet, jiný projekt,
      // all-projects, zakázané scopes — server odmítne
      // a zamítnutí audituje bez hodnoty tokenu.
      if ((body.subjectId != null && String(body.subjectId) !== subjectId) ||
          (typeof body.subjectEmail === "string" &&
            body.subjectEmail.trim().toLowerCase() !== volunteer.email)) {
        return denyOnboarding(403, "foreign_account_forbidden",
          "foreign_account", "Token jde vydat jen vlastnímu účtu.");
      }
      if (body.allProjects === true) {
        return denyOnboarding(403, "volunteer_all_projects_forbidden",
          "all_projects", "Dobrovolnický token platí jen pro projekt Bezpečně se Samem.");
      }
      const askedProject = body.productId ?? body.projectId ??
        (Array.isArray(body.projectIds)
          ? (body.projectIds.length === 1 ? body.projectIds[0] : "MULTI")
          : null);
      if (askedProject !== null && askedProject !== SAM_PRODUCT_ID) {
        return denyOnboarding(403, "volunteer_project_not_supported",
          "foreign_project", "Dobrovolnický token platí jen pro projekt Bezpečně se Samem.");
      }
      if (!approval || approvalView.status !== "active") {
        return denyOnboarding(403, "onboarding_not_approved",
          approval ? `approval_${approvalView.status}` : "approval_missing",
          "Bez platného schválení neomezeného administrátora token vydat nejde.");
      }
      if (approval.subject_email !== volunteer.email) {
        return denyOnboarding(403, "onboarding_email_mismatch",
          "email_mismatch",
          "Schválení patří jinému e-mailu, než má váš účet.");
      }
      const current = activeSelfToken();
      if (isIssue && current) {
        return denyOnboarding(409, "token_already_active",
          "one_active_token",
          "Už máte aktivní samoobslužný token; použijte rotaci nebo ho zneplatněte.");
      }
      if (isRotate && !current) {
        return denyOnboarding(409, "no_active_token",
          "rotate_without_token",
          "Není aktivní token k rotaci; nejdřív si token vydejte.");
      }
      const optedIn = volunteerOptedIn(db, subjectId);
      let scopes;
      if (body.scopes === undefined || body.scopes === null) {
        scopes = (isRotate
          ? agentTokenScopes(current)
              .filter((sc) => effectiveScopes.includes(sc))
          : [...effectiveScopes])
          .filter((sc) => optedIn || !sc.startsWith("messages:"));
      } else {
        if (!Array.isArray(body.scopes) || !body.scopes.length ||
            body.scopes.some((sc) => typeof sc !== "string")) {
          return denyOnboarding(400, "invalid_scopes",
            "invalid_scopes", "Scopes musí být neprázdný seznam.");
        }
        scopes = [...new Set(body.scopes)];
        if (scopes.some((sc) => VOLUNTEER_FORBIDDEN_SCOPES.includes(sc))) {
          return denyOnboarding(403, "volunteer_scope_forbidden",
            "forbidden_scope",
            "Scopes licences:read a admin:write dobrovolník nikdy nedostane.");
        }
        if (!optedIn && scopes.some((sc) => sc.startsWith("messages:"))) {
          return denyOnboarding(403, "mailbox_opt_in_required",
            "mailbox_opt_in_required",
            "Scopes schránky jdou vydat jen se zapnutým opt-inem schránky.");
        }
        if (scopes.some((sc) => !effectiveScopes.includes(sc))) {
          return denyOnboarding(403, "scopes_exceed_approval",
            "scopes_exceed_approval",
            "Scopes přesahují schválené maximum nebo vaše aktuální RBAC oprávnění.");
        }
      }
      if (!scopes.length) {
        return denyOnboarding(403, "no_scopes_for_role",
          "no_scopes_for_role",
          "Vaše aktuální role nemá žádné oprávnění pro konektor.");
      }
      const maxDays = Number(approval.max_token_days);
      const expiresDays = body.expiresDays ??
        Math.min(90, maxDays);
      if (!Number.isInteger(expiresDays) || expiresDays < 1 ||
          expiresDays > maxDays) {
        return denyOnboarding(400, "invalid_expiry",
          "expiry_exceeds_approval",
          `Expirace tokenu smí být 1 až ${maxDays} dní podle schválení.`);
      }
      const created = createAgentTokenValue();
      const expiresAt = new Date(
        Date.now() + expiresDays * 86_400_000).toISOString();
      // Název dědí ze schválení; starší schválení bez názvu
      // ho vygeneruje z e-mailu a klienta. Kolize s jiným
      // aktivním názvem řeší přípona, rotace vlastního
      // tokenu se nepočítá jako kolize.
      const selfAgentName = uniqueAgentName(
        approval.agent_name || generateAgentName({
          email: volunteer.email,
          clientLabel: approval.client_label || "Muse",
          taken: new Set(),
        }),
        activeAgentNameSet({
          excludeApprovalSubjectId: subjectId,
          excludeTokenId: current?.id ?? null,
        }));
      // Rotace: starý token se zneplatní okamžitě ve stejné
      // transakci, žádný překryv dvou platných hodnot.
      db.exec("BEGIN");
      try {
        if (isRotate) {
          db.prepare("UPDATE agent_tokens SET revoked_at = ? WHERE id = ?")
            .run(nowIso(), current.id);
        }
        const info = db.prepare(
          `INSERT INTO agent_tokens
             (name, subject_type, subject_id, subject_email,
              token_prefix, token_hash, scopes_json, project_scope,
              project_ids_json, expires_at, created_by, created_at,
              onboarding_approval_id, self_service, client_label)
           VALUES (?, 'volunteer', ?, ?, ?, ?, ?, 'restricted',
              ?, ?, ?, ?, ?, 1, ?)`,
        ).run(selfAgentName, subjectId,
          volunteer.email, created.prefix, created.hash,
          JSON.stringify(scopes), JSON.stringify([SAM_PRODUCT_ID]),
          expiresAt, volunteer.email, nowIso(), approval.id,
          approval.client_label || "Muse");
        db.exec("COMMIT");
        var newRow = db.prepare(
          "SELECT * FROM agent_tokens WHERE id = ?",
        ).get(Number(info.lastInsertRowid));
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
      audit(isRotate
        ? "agent_onboarding_token_rotated"
        : "agent_onboarding_token_issued", {
        productId: SAM_PRODUCT_ID,
        detail: { actor: volunteer.email, subjectId,
          approvalId: Number(approval.id),
          tokenId: Number(newRow.id), prefix: newRow.token_prefix,
          ...(isRotate ? { fromTokenId: Number(current.id),
            fromPrefix: current.token_prefix } : {}),
          scopes, expiresAt, via: "self_service",
          clientLabel: newRow.client_label || "Muse",
          agentName: selfAgentName },
      });
      return sendJson(res, 201, {
        ok: true,
        agentToken: agentTokenView(newRow),
        agentTokenValue: created.value,
        warning: "Hodnota tokenu se ukazuje právě jednou a jen vám. Vložte ji jen na zabezpečené stránce Muse při připojení konektoru, nikdy do chatu, Notionu ani Gitu. Administrátor hodnotu nikdy nevidí.",
      });
    }

    if (seg[0] === "v1" && seg[1] === "volunteer" && seg[2] === "workspace") {
      const session = volunteerSessionOf(req);
      if (!session) return fail(res, 401, "unauthorized");
      // Obsah/dobrovolníci jen projekt Sama, poctivě i při
      // přímém API s cizím productId.
      if (!samOnlyQueryOk(req, res, url)) return;
      if (method !== "GET") {
        if (crossSiteRequest(req)) return fail(res, 403, "cross_site_forbidden");
        if (!csrfTokenValid(session.token, req.headers["x-csrf-token"], "volunteer")) {
          return fail(res, 403, "csrf_failed");
        }
      }
      if (!volunteersConfigured) {
        return fail(res, 503, "volunteers_not_configured", {
          message: "Pracovní plocha dobrovolníka není propojená s backendem Bezpečně se Samem.",
        });
      }
      // Whitelist pracovních nástrojů dobrovolníka (rozšířeno
      // 15. 12. 2026, aby každá role mohla vykonávat svůj úkol:
      // úkoly, vlastní stav/školení, revize podnětů, odpovědi
      // a poznámky k ticketům, obsah pro web/aplikaci
      // (články/novinky/ankety, kanálová oprávnění content.*);
      // šablony odpovědí podpory ticket-templates (16. 12. 2026:
      // čtení/použití jen tickets.reply, správa jen
      // tickets.templates.manage — obojí ověřuje backend),
      // správa e-smluv/rolí/audit jen
      // pro oprávnění agreements.decide/roles.manage/audit.read).
      // Sjednocená administrace (17:45) přidává přesně: úpravu
      // konceptu PATCH content/:id, GET content/:id/revisions
      // a /preview a knihovnu médií GET/POST media. Nic dalšího
      // (žádné pluginy, mazání obsahu ani archivace tudy).
      // Přepínače, licence, účty, dětské profily, hovory ani
      // trezor tu nejsou nikdy. Oprávnění uvnitř whitelistu
      // ověřuje backend podle role a individuálních nastavení
      // při každém požadavku — whitelist sám nic nepovoluje
      // nad rámec oprávnění přihlášeného dobrovolníka.
      const rest = seg.slice(3).join("/");
      const allowed =
        (method === "GET" &&
          ([
            "me", "dashboard", "feedback", "tickets", "ticket-templates", "tasks", "my-status",
            "agreements/pending", "roles", "audit", "content", "media",
            "comms/rooms", "comms/reports",
          ].includes(rest) ||
            /^content\/\d+\/(revisions|preview)$/.test(rest) ||
            /^comms\/rooms\/[a-z]+\/(messages|threads)$/.test(rest) ||
            /^comms\/threads\/\d+\/messages$/.test(rest))) ||
        (method === "POST" &&
          (rest === "tasks" ||
            rest === "content" ||
            rest === "media" ||
            /^content\/\d+\/(submit|publish|reject)$/.test(rest) ||
            /^tasks\/\d+\/status$/.test(rest) ||
            /^feedback\/\d+\/(approve|reject|review)$/.test(rest) ||
            /^tickets\/\d+\/(status|reply|note|assign)$/.test(rest) ||
            // Hromadné operace (16. 12. 2026): stejná RBAC
            // oprávnění jako jednotlivé akce ověřuje backend,
            // dávka je atomická a vyžaduje potvrzení. Žádné
            // hromadné mazání ani hromadná odpověď tu není.
            rest === "tickets/bulk-status" ||
            rest === "tickets/bulk-assign" ||
            rest === "feedback/bulk-decide" ||
            rest === "ticket-templates" ||
            /^ticket-templates\/\d+\/(archive|restore)$/.test(rest) ||
            /^agreements\/\d+\/(approve|reject)$/.test(rest) ||
            /^roles\/\d+$/.test(rest) ||
            /^comms\/rooms\/[a-z]+\/(messages|threads)$/.test(rest) ||
            /^comms\/threads\/\d+\/messages$/.test(rest) ||
            /^comms\/messages\/\d+\/(report|hide|unhide)$/.test(rest) ||
            /^comms\/reports\/\d+\/resolve$/.test(rest))) ||
        (method === "PATCH" &&
          (/^content\/\d+$/.test(rest) || /^ticket-templates\/\d+$/.test(rest))) ||
        (method === "DELETE" &&
          (/^feedback\/\d+$/.test(rest) ||
            /^roles\/\d+$/.test(rest) ||
            /^comms\/messages\/\d+$/.test(rest)));
      if (!allowed) return fail(res, 404, "not_found");
      const query = url.searchParams.toString();
      const bodyLimit = rest === "media" ? MAX_MEDIA_BODY_BYTES
        : rest === "content" || /^content\/\d+$/.test(rest) ? MAX_CONTENT_BODY_BYTES
        : MAX_BODY_BYTES;
      const body = method === "GET" ? null : await readBody(req, bodyLimit).catch(() => null);
      if (method !== "GET" && body === null) return fail(res, 400, "invalid_json");
      let upstream;
      try {
        upstream = await samVolunteerFetch(
          query ? `${rest}?${query}` : rest,
          method,
          body,
          { "x-volunteer-user-id": String(session.samUserId) },
        );
      } catch {
        return fail(res, 502, "volunteers_backend_unreachable", {
          message: "Backend Bezpečně se Samem není z Controlu dostupný.",
        });
      }
      if (!upstream.data || typeof upstream.data !== "object") {
        return fail(res, 502, "volunteers_backend_bad_response");
      }
      if (method !== "GET" && upstream.status < 300 && upstream.data.ok) {
        // Audit v Controlu bez obsahu zpráv a bez kontaktů.
        audit("volunteer_workspace_action", {
          productId: SAM_PRODUCT_ID,
          detail: { email: session.email, method, target: rest },
        });
      }
      return sendJson(res, upstream.status, upstream.data);
    }

    // ---- administrace webu (Jiří 15. 12. 2026 17:42)
    // Oddělená plocha /web-admin jen pro webový obsah, ale
    // propojená se Synthesis Control: společné účty, role,
    // session dobrovolníka i audit; oddělená je jen plocha
    // a oprávnění web vs. aplikace. Proxy pouští výhradně
    // content, web-blocks a web-layout cesty a vynucuje kanál web (seznam
    // filtruje, založení kanál web dosadí/odmítne jiný,
    // přechod ověří, že položka je webová) — kdo má jen app
    // oprávnění, web obsah tudy nevidí ani neovlivní;
    // oprávnění web.*, zákaz vlastního schválení i právní
    // bloky (jen admin, verze podmínek, potvrzení) dál
    // ověřuje backend při každé akci. img-src navíc jen pro
    // náhled obrázkových bloků webu (https/data/relativní
    // adresu UI ověřuje, javascript: nikdy) a frame-src jen
    // pro sandboxovaný náhled živé stránky z pevného originu
    // https://zachranar.tatovacesta.cz (jen vizuální kontrola;
    // klikání v cross-origin iframe se nečte, editace kliknutím
    // běží v náhledu složeném z bloků stránky).
    if (method === "GET" && path === "/web-admin") {
      return sendHtmlPage(req, res, WEB_ADMIN_HTML,
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
        "img-src 'self' data: https:; " +
        "frame-src https://zachranar.tatovacesta.cz; " +
        "connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    }

    if (seg[0] === "v1" && seg[1] === "web-admin" && seg[2] === "workspace") {
      const session = volunteerSessionOf(req);
      if (!session) return fail(res, 401, "unauthorized");
      if (!samOnlyQueryOk(req, res, url)) return;
      if (method !== "GET") {
        if (crossSiteRequest(req)) return fail(res, 403, "cross_site_forbidden");
        if (!csrfTokenValid(session.token, req.headers["x-csrf-token"], "volunteer")) {
          return fail(res, 403, "csrf_failed");
        }
      }
      if (!volunteersConfigured) {
        return fail(res, 503, "volunteers_not_configured", {
          message: "Administrace webu není propojená s backendem Bezpečně se Samem.",
        });
      }
      const restSeg = seg.slice(3);
      const rest = restSeg.join("/");
      const transition = /^content\/(\d+)\/(submit|publish|reject)$/.exec(rest);
      // Sjednocená administrace (17:45): přesně navíc úprava
      // konceptu PATCH content/:id, GET content/:id/revisions
      // a /preview a média GET/POST media — vše jen kanál web.
      // Editovatelnost webu: přesně navíc bloky stránek
      // GET web-blocks (filtry + stránkování), GET
      // web-blocks/preview?lang&page (celá stránka s účinnými
      // hodnotami), PATCH web-blocks/:key (koncept), POST
      // web-blocks/:key/publish a /revert a GET
      // web-blocks/:key/revisions a /preview. Klíč bloku není
      // číslo, ale řetězec page:lang:selector:occurrence
      // (selektor může obsahovat mezery, >, # i :nth-of-type,
      // stránka může obsahovat / u tisk/*) — klient ho posílá
      // jako jeden URL-encoded segment, proxy ho po dekódování
      // ověří a backendu pošle znovu zakódovaný jako právě
      // jeden segment. Žádné další cesty, zakládání/mazání
      // bloků ani průchod na jiné backend cesty; web-blocks
      // v pracovní ploše aplikace nejsou.
      // Puck-style editor (vlastní kód, žádná cizí knihovna):
      // přesně navíc layout stránky GET/PUT web-layout a POST
      // web-layout/publish, POST web-layout/revert a GET
      // web-layout/revisions — vždy jen s ověřeným dotazem
      // lang+page; pořadí existujících bloků a vlastní
      // komponenty (nadpis/text/tlačítko/obrázek/karta/
      // oddělovač/mezera) validuje backend, právní stránku
      // jen admin s potvrzením a verzí podmínek.
      const isWebBlockKey = (key) => {
        if (typeof key !== "string" || key.length < 8 || key.length > 1000) return false;
        if (/[\u0000-\u001f\u007f\\]/.test(key) || key.startsWith("/")) return false;
        const match = /^([^:]+):(cs|sk):(.+):(\d{1,6})$/.exec(key);
        if (!match) return false;
        // Stránková část klíče nesmí být path traversal.
        return !match[1].split("/").some((part) => part === "" || part === "." || part === "..");
      };
      let upstreamRest = rest;
      let webBlockRoute = null; // "list" | "pagePreview" | "key"
      let webLayoutRoute = null; // "root" | "publish" | "revert" | "revisions"
      if (restSeg[0] === "web-layout") {
        if (restSeg.length === 1) {
          webLayoutRoute = "root";
          upstreamRest = "web-layout";
        } else if (
          restSeg.length === 2 &&
          ["publish", "revert", "revisions"].includes(restSeg[1])
        ) {
          webLayoutRoute = restSeg[1];
          upstreamRest = `web-layout/${restSeg[1]}`;
        }
      }
      if (restSeg[0] === "web-blocks") {
        if (restSeg.length === 1) {
          webBlockRoute = "list";
          upstreamRest = "web-blocks";
        } else if (restSeg.length === 2 && restSeg[1] === "preview") {
          webBlockRoute = "pagePreview";
          upstreamRest = "web-blocks/preview";
        } else if (
          (restSeg.length === 2 ||
            (restSeg.length === 3 &&
              ["publish", "revert", "revisions", "preview"].includes(restSeg[2]))) &&
          isWebBlockKey(restSeg[1])
        ) {
          webBlockRoute = "key";
          upstreamRest =
            `web-blocks/${encodeURIComponent(restSeg[1])}` +
            (restSeg[2] ? `/${restSeg[2]}` : "");
        }
      }
      const itemAction =
        /^content\/(\d+)\/(?:submit|publish|reject|revisions|preview)$/.exec(rest) ||
        (method === "PATCH" ? /^content\/(\d+)$/.exec(rest) : null);
      const allowed =
        (method === "GET" &&
          (rest === "content" || rest === "media" ||
            /^content\/\d+\/(revisions|preview)$/.test(rest) ||
            webBlockRoute === "list" || webBlockRoute === "pagePreview" ||
            webLayoutRoute === "root" || webLayoutRoute === "revisions" ||
            (webBlockRoute === "key" &&
              (restSeg[2] === "revisions" || restSeg[2] === "preview")))) ||
        (method === "POST" &&
          (rest === "content" || rest === "media" || transition !== null ||
            webLayoutRoute === "publish" || webLayoutRoute === "revert" ||
            (webBlockRoute === "key" &&
              (restSeg[2] === "publish" || restSeg[2] === "revert")))) ||
        (method === "PUT" && webLayoutRoute === "root") ||
        (method === "PATCH" &&
          (/^content\/\d+$/.test(rest) ||
            (webBlockRoute === "key" && restSeg.length === 2)));
      if (!allowed) return fail(res, 404, "not_found");
      // Dotaz u web-blocks a web-layout: jen známé parametry,
      // každý nejvýš jednou a s ověřeným tvarem; ostatní se
      // zahodí, u akce nad klíčem se dotaz nepřeposílá vůbec
      // (klíč z dotazu nesmí přebít klíč z cesty). Layout má
      // vždy právě lang+page, oba povinné a ověřené.
      let query;
      if (webBlockRoute === "key") {
        query = "";
      } else if (webBlockRoute || webLayoutRoute) {
        const names = webLayoutRoute || webBlockRoute === "pagePreview"
          ? ["lang", "page"]
          : ["lang", "page", "section", "kind", "status", "q", "limit", "offset", "legal"];
        const out = new URLSearchParams();
        let invalidQuery = false;
        for (const name of names) {
          const values = url.searchParams.getAll(name);
          if (!values.length) continue;
          if (values.length > 1) { invalidQuery = true; break; }
          const value = values[0];
          if (name === "lang" && !["cs", "sk"].includes(value)) invalidQuery = true;
          else if (name === "page" &&
              (!/^[a-z0-9][a-z0-9/_-]{0,119}$/.test(value) ||
                value.includes("//") ||
                value.split("/").some((part) => part === "." || part === ".."))) {
            invalidQuery = true;
          } else if (name === "section" && !/^[a-z0-9_-]{1,60}$/i.test(value)) invalidQuery = true;
          else if (name === "kind" &&
              !["text", "link", "image", "nav", "footer", "legal"].includes(value)) {
            invalidQuery = true;
          } else if (name === "status" && !/^[a-z_]{1,30}$/.test(value)) invalidQuery = true;
          else if (name === "q" && value.length > 120) invalidQuery = true;
          else if (name === "legal" && !["0", "1", "true", "false"].includes(value)) invalidQuery = true;
          else if (name === "limit" &&
              (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 1000)) {
            invalidQuery = true;
          } else if (name === "offset" &&
              (!/^\d+$/.test(value) || Number(value) > 100000)) {
            invalidQuery = true;
          }
          if (invalidQuery) break;
          out.set(name, value);
        }
        if (!invalidQuery &&
            (webLayoutRoute || webBlockRoute === "pagePreview") &&
            (!out.get("lang") || !out.get("page"))) {
          invalidQuery = true;
        }
        if (invalidQuery) {
          return fail(res, 400, webLayoutRoute
            ? "invalid_web_layout_query" : "invalid_web_block_query");
        }
        query = out.toString();
      } else {
        query = url.searchParams.toString();
      }
      const bodyLimit = rest === "media" ? MAX_MEDIA_BODY_BYTES
        : rest === "content" || /^content\/\d+$/.test(rest) ||
          (method === "PATCH" && webBlockRoute === "key") ||
          (method === "PUT" && webLayoutRoute === "root") ? MAX_LAYOUT_BODY_BYTES
        : MAX_BODY_BYTES;
      let body = method === "GET" ? null : await readBody(req, bodyLimit).catch(() => null);
      if (method !== "GET" && body === null) return fail(res, 400, "invalid_json");
      if ((method === "POST" && (rest === "content" || rest === "media")) ||
          method === "PATCH") {
        if (!isPlainObject(body)) return fail(res, 400, "invalid_body");
        if (body.channel !== undefined && body.channel !== "web") {
          return fail(res, 403, "channel_not_allowed", {
            message: "Administrace webu spravuje jen kanál web; obsah aplikace patří do pracovní plochy dobrovolníka.",
          });
        }
        if (method === "POST") body = { ...body, channel: "web" };
      }
      if (method === "POST" && webBlockRoute === "key" && !isPlainObject(body)) {
        return fail(res, 400, "invalid_body");
      }
      // Layout: tělo mutace je vždy objekt (koncept layoutu,
      // publikace, revert s revisionId); kanál se nedosazuje
      // ani nepřepisuje, právní potvrzení ověřuje backend.
      if (webLayoutRoute && method !== "GET" && !isPlainObject(body)) {
        return fail(res, 400, "invalid_body");
      }
      const headers = { "x-volunteer-user-id": String(session.samUserId) };
      if (itemAction) {
        // Akce jen nad webovou položkou: app položka se tudy
        // nesmí upravit/odeslat/publikovat/zamítnout ani
        // prozradit náhledem či revizemi.
        let list;
        try {
          list = await samVolunteerFetch("content", "GET", null, headers);
        } catch {
          return fail(res, 502, "volunteers_backend_unreachable", {
            message: "Backend Bezpečně se Samem není z Controlu dostupný.",
          });
        }
        if (!list.data || typeof list.data !== "object") {
          return fail(res, 502, "volunteers_backend_bad_response");
        }
        if (!list.data.ok) return sendJson(res, list.status, list.data);
        const items = list.data.content ?? list.data.items ?? [];
        const item = Array.isArray(items)
          ? items.find((i) => i && Number(i.id) === Number(itemAction[1]))
          : null;
        if (!item || item.channel !== "web") {
          return fail(res, 404, "content_not_found", {
            message: "Webový obsah nenalezen.",
          });
        }
      }
      let upstream;
      try {
        upstream = await samVolunteerFetch(
          query ? `${upstreamRest}?${query}` : upstreamRest, method, body, headers,
        );
      } catch {
        return fail(res, 502, "volunteers_backend_unreachable", {
          message: "Backend Bezpečně se Samem není z Controlu dostupný.",
        });
      }
      if (!upstream.data || typeof upstream.data !== "object") {
        return fail(res, 502, "volunteers_backend_bad_response");
      }
      if (method === "GET" && upstream.data.ok) {
        // Seznam jen webových položek, i kdyby backend vrátil
        // víc; filtr kanálu jen pro content/media seznamy —
        // bloky webu kanál nemají a nesmí se odfiltrovat.
        if (rest === "content" && Array.isArray(upstream.data.content)) {
          upstream.data = {
            ...upstream.data,
            content: upstream.data.content.filter((i) => i && i.channel === "web"),
          };
        }
        if (rest === "content" && Array.isArray(upstream.data.items)) {
          upstream.data = {
            ...upstream.data,
            items: upstream.data.items.filter((i) => i && i.channel === "web"),
          };
        }
        if (rest === "media" && Array.isArray(upstream.data.media)) {
          upstream.data = {
            ...upstream.data,
            media: upstream.data.media.filter((i) => i && i.channel === "web"),
          };
        }
      }
      if (method !== "GET" && upstream.status < 300 && upstream.data.ok) {
        // Společný audit bez obsahu textů: jen akce a cíl.
        audit("web_admin_action", {
          productId: SAM_PRODUCT_ID,
          detail: { email: session.email, method, target: upstreamRest },
        });
      }
      return sendJson(res, upstream.status, upstream.data);
    }

    // ---- Synthesis API klíč projektu (server-to-server) ----
    // Identita projektu/prostředí, ne člověka ani instalace.
    // Fail-closed: neplatný/zneplatněný klíč, chybějící scope
    // i archivovaný projekt = odmítnout. Prepared projekt ani
    // s klíčem není veřejně aktivní (features vrací 404).
    if (seg[0] === "v1" && seg[1] === "project" &&
        (path === "/v1/project/heartbeat" || path === "/v1/project/features")) {
      // Přepracovaný API standard: každá odpověď nese requestId,
      // chyba stabilní machine-readable kód (viz ARCHITEKTURA).
      const requestId = randomUUID();
      // Metoda se vynucuje před autentizací: features je jen
      // čtení (GET), heartbeat jen zápis stavu (POST). Jiná
      // metoda nesmí projít jako čtení ani zápis.
      const allowedMethod = path.endsWith("/heartbeat") ? "POST" : "GET";
      if (method !== allowedMethod) {
        return fail(res, 405, "method_not_allowed", { requestId },
          { allow: allowedMethod });
      }
      const header = req.headers.authorization;
      const bearer = typeof header === "string" && header.startsWith("Bearer ")
        ? header.slice(7).trim() : null;
      const presented = bearer || req.headers["x-synthesis-api-key"];
      const keyRow = resolveApiKey(db, presented);
      // Rate limit: platný klíč má vlastní bucket (za proxy
      // sdílená IP nesmí blokovat ostatní projekty), neplatné
      // a zneplatněné pokusy omezuje bucket podle IP.
      const limited = keyRow && !keyRow.revoked_at
        ? rateLimited("heartbeat", req, `api-key:${keyRow.id}`)
        : rateLimited("heartbeat", req);
      if (limited) {
        return fail(res, 429, "rate_limited", { requestId },
          { "retry-after": String(Math.ceil(rateLimits.windowMs / 1000)) });
      }
      if (!keyRow || keyRow.revoked_at) {
        return fail(res, 401, "api_key_invalid", {
          requestId,
          message: "Synthesis API klíč projektu není platný nebo byl zneplatněn.",
        });
      }
      const product = getProduct(keyRow.product_id);
      if (!product) return fail(res, 401, "api_key_invalid", { requestId });
      if (product.status === "archived") {
        return fail(res, 409, "project_archived", {
          requestId,
          message: "Projekt je archivovaný; API klíč se nepoužívá, dokud ho správce neobnoví.",
        });
      }
      const scope = path.endsWith("/heartbeat") ? "heartbeat" : "features:read";
      if (!hasScope(keyRow, scope)) {
        audit("api_key_scope_denied", {
          productId: product.productId,
          detail: { keyId: Number(keyRow.id), prefix: keyRow.key_prefix, scope },
        });
        return fail(res, 403, "api_key_scope_denied", {
          requestId,
          message: "API klíč projektu nemá potřebné oprávnění (scope).",
        });
      }
      if (path === "/v1/project/features") {
        if (product.status === "prepared") {
          return fail(res, 404, "unknown_product", {
            requestId,
            message: "Připravený projekt není veřejně aktivní ani s API klíčem.",
          });
        }
        db.prepare("UPDATE project_api_keys SET last_used_at = ? WHERE id = ?")
          .run(nowIso(), keyRow.id);
        return sendJson(res, 200, {
          ok: true, requestId, productId: product.productId,
          environment: keyRow.environment, status: product.status,
          features: featuresMap(product.productId),
        });
      }
      const body = await readBody(req);
      if (!isPlainObject(body)) return fail(res, 400, "invalid_body", { requestId });
      const capabilities = validateCapabilities(body.capabilities);
      if (capabilities === null) return fail(res, 400, "invalid_capabilities", { requestId });
      const version = typeof body.version === "string" &&
        APP_VERSION_RE.test(body.version) ? body.version : null;
      db.prepare(
        "UPDATE project_api_keys SET last_used_at = ?, capabilities_json = ? WHERE id = ?",
      ).run(nowIso(), JSON.stringify(capabilities), keyRow.id);
      return sendJson(res, 200, {
        ok: true, requestId, productId: product.productId,
        environment: keyRow.environment, status: product.status,
        publicActive: product.status === "active",
        capabilities, version,
        scopes: JSON.parse(keyRow.scopes_json || "[]"),
      });
    }

    // ---- Agentní API konektoru (1.20.13, Jiří schválil návrh
    // 16. 12. 2026 23:12; politika 23:13). Čtvrtá identita:
    // agent token Sofie / dobrovolníka. Výhradně čtení; zápis
    // politika drží vypnutý a tvrdé zákazy nepřebije souhlas
    // ani tvrzené schválení v požadavku. Každé zamítnutí i
    // citlivé čtení se audituje s pravidlem, rolí a scopem.
    if (seg[0] === "v1" && seg[1] === "agent") {
      const requestId = randomUUID();
      const agentFail = (status, error, extra = {}, headers = {}) =>
        fail(res, status, error, { requestId, ...extra }, headers);
      const policy = currentAgentPolicy(db);
      const header = req.headers.authorization;
      const bearer = typeof header === "string" &&
        header.startsWith("Bearer ") ? header.slice(7).trim() : null;
      const row = resolveAgentToken(db, bearer);
      if (!row || row.revoked_at) {
        // Neplatné/zneplatněné pokusy brzdí bucket podle IP
        // (platný token má vlastní bucket níže a tímhle
        // limitem není dotčený); bez auditu, aby pokusy
        // nezahltily auditní tabulku.
        if (rateLimited("agent", req)) {
          return agentFail(429, "rate_limited", {
            message: "Příliš mnoho neplatných pokusů o agentní přístup.",
          }, { "retry-after": "60" });
        }
        return agentFail(401, "agent_token_invalid", {
          message: "Agentní token není platný nebo byl zneplatněný.",
        });
      }
      if (Date.parse(row.expires_at) <= Date.now()) {
        if (rateLimited("agent", req)) {
          return agentFail(429, "rate_limited", {
            message: "Příliš mnoho pokusů s vypršelým agentním tokenem.",
          }, { "retry-after": "60" });
        }
        audit("agent_request_denied", {
          detail: { actor: agentActor(row), via: "connector",
            tokenId: Number(row.id), agentName: row.name,
            prefix: row.token_prefix, rule: "token_expired",
            policyVersion: policy.version },
        });
        return agentFail(401, "agent_token_expired", {
          message: "Agentní token vypršel; neomezený administrátor musí vydat nový.",
        });
      }
      // Rate limit na token (ne na IP): bucket v paměti.
      const nowMs = Date.now();
      let bucket = agentBuckets.get(row.id);
      if (!bucket || bucket.resetAt <= nowMs) {
        bucket = { count: 0, resetAt: nowMs + rateLimits.windowMs };
        agentBuckets.set(row.id, bucket);
      }
      bucket.count += 1;
      if (rateLimits.agent > 0 && bucket.count > rateLimits.agent) {
        audit("agent_request_denied", {
          detail: { actor: agentActor(row), via: "connector",
            tokenId: Number(row.id), agentName: row.name,
            prefix: row.token_prefix, rule: "rate_limited",
            policyVersion: policy.version },
        });
        const retryAfter = Math.max(1,
          Math.ceil((bucket.resetAt - nowMs) / 1000));
        return agentFail(429, "rate_limited", { retryAfter },
          { "retry-after": String(retryAfter) });
      }
      // Dobrovolník: role/smlouva/školení se ověřují upstream
      // při každém požadavku; nedostupný backend = fail-closed.
      let volunteer = null;
      if (row.subject_type === "volunteer") {
        if (!volunteersConfigured) {
          return agentFail(503, "volunteers_not_configured", {
            message: "Dobrovolnický token nejde ověřit: backend Sama není propojený.",
          });
        }
        let upstream;
        try {
          upstream = await samVolunteerFetch("me", "GET", null, {
            "x-volunteer-user-id": String(row.subject_id),
          });
        } catch {
          return agentFail(502, "volunteers_backend_unreachable", {
            message: "Backend Bezpečně se Samem není dostupný; přístup se fail-closed odmítá.",
          });
        }
        if (!upstream.data?.ok) {
          audit("agent_request_denied", {
            productId: SAM_PRODUCT_ID,
            detail: { actor: agentActor(row), via: "connector",
              tokenId: Number(row.id), agentName: row.name,
              prefix: row.token_prefix, rule: "volunteer_access_revoked",
              policyVersion: policy.version },
          });
          return agentFail(403, "volunteer_access_revoked", {
            message: "Role, e-smlouva nebo školení dobrovolníka už neplatí; token se nepoužije.",
          });
        }
        // Zneplatněné schválení onboardingu samoobslužný
        // token okamžitě vyřadí, i kdyby zneplatnění tokenu
        // při revokaci schválení nějak minulo. Prošlé
        // schválení token neruší: platnost schválení je okno
        // pro vydání/rotaci, token platí do vlastní expirace.
        if (row.onboarding_approval_id != null) {
          const appr = db.prepare(
            "SELECT revoked_at FROM agent_onboarding_approvals WHERE id = ?",
          ).get(row.onboarding_approval_id);
          if (!appr || appr.revoked_at) {
            audit("agent_request_denied", {
              productId: SAM_PRODUCT_ID,
              detail: { actor: agentActor(row), via: "connector",
                tokenId: Number(row.id), agentName: row.name,
                prefix: row.token_prefix,
                rule: "onboarding_approval_revoked",
                policyVersion: policy.version },
            });
            return agentFail(403, "onboarding_approval_revoked", {
              message: "Schválení onboardingu bylo zneplatněné; token se nepoužije.",
            });
          }
        }
        volunteer = {
          email: upstream.data.email ?? row.subject_email,
          role: upstream.data.role ?? null,
          permissions: Array.isArray(upstream.data.permissions)
            ? upstream.data.permissions : [],
        };
      }
      const actor = agentActor(row, volunteer?.email);
      const deny = (status, error, verdict, productId = null) => {
        audit("agent_request_denied", {
          productId,
          detail: { actor, via: "connector",
            tokenId: Number(row.id), agentName: row.name,
            prefix: row.token_prefix,
            rule: verdict.rule, class: verdict.class,
            subjectType: row.subject_type, role: volunteer?.role ?? null,
            policyVersion: policy.version },
        });
        return agentFail(status, error, { message: verdict.reason,
          rule: verdict.rule });
      };

      // ---- Plná administrativní práva Sofie (1.20.14, Jiří
      // 17. 12. 2026 08:06): /v1/agent/admin/* zrcadlí admin
      // API neomezeného admina. Jen agentní subjekt se scopem
      // admin:write (vydává jen neomezený admin); dobrovolník
      // sem nikdy. Citlivý přepínač jen se schvalovacím
      // záznamem v Controlu. Hodnoty klíčů/tokenů se přes API
      // nikdy nevracejí (redakce), dětská data a hromadné
      // exporty zůstávají zakázané, vlastní účet/heslo agent
      // nemění. Mutace vyžadují Idempotency-Key.
      if (seg[2] === "admin") {
        const restSeg = seg.slice(3);
        const restPath = restSeg.join("/");
        const isAdminAgent = row.subject_type === "agent" &&
          agentTokenScopes(row).includes("admin:write");
        if (!isAdminAgent) {
          return deny(403, "agent_policy_denied", {
            rule: "admin_write_scope_missing", class: "write_approval",
            reason: "Plná administrativní práva má jen agentní token se scopem admin:write; dobrovolník nikdy.",
          });
        }
        if (restPath.endsWith(".csv")) {
          return deny(403, "agent_policy_denied", {
            rule: "hard_deny", class: "forbidden",
            reason: "Hromadné exporty přes konektor nejdou.",
          });
        }
        // Správa účtů a rolí (bezpečnostní oprava revize
        // 1.20.19, nález 17. 12. 2026 ~21:15): hard-deny
        // accounts.manage / roles.manage platí i pro
        // admin:write a schvalovací záznam. Nasazená 1.20.17
        // tu blokovala jen account/*, takže přes zrcadlo šlo
        // měnit oprávnění admin účtů, zvát účty a přiřazovat
        // role. Čtení seznamů dál jde, mutace nikdy; druhá
        // pojistka je přímo v admin handlerech níže.
        const accountRoleAction =
          restSeg[0] === "account" ? "accounts.manage"
          : method === "GET" ? null
          : ["admin-accounts", "invites"].includes(restSeg[0])
            ? "accounts.manage"
          : restSeg[0] === "sam" && restSeg[1] === "users"
            ? (restSeg[3] === "role" ? "roles.manage"
              : "accounts.manage")
          : restSeg[0] === "volunteers" && restSeg[1] === "roles"
            ? "roles.manage"
          : restSeg[0] === "volunteers" &&
              ["agreements", "training", "identity"]
                .includes(restSeg[1])
            ? "accounts.manage"
          : null;
        // Správa agentních tokenů (bezpečnostní oprava
        // 1.20.20, nález 17. 12. 2026 22:40): dispatch
        // v 1.20.19 blokoval účty/role, rozcestník, klíče
        // Synthesis ID a .csv, ale ne agent-tokens,
        // agent-policy, agent-approvals, agent-messages,
        // agent-message-optins ani agent-onboarding — token
        // s admin:write si tak přes zrcadlo mohl vytvářet,
        // rotovat a zneplatňovat tokeny (perzistence
        // oprávnění), měnit politiku a vydávat schválení.
        // Nově hard-deny tokens.manage pro všechny mutace
        // správy tokenů i se schvalovacím záznamem a pro
        // čtení seznamu dobrovolníků/detailu osoby (e-maily
        // osob agent nikdy). Čtení seznamu tokenů, politiky
        // a schválení (jen metadata) přes zrcadlo dál jde.
        // Druhá pojistka je přímo v admin handlerech níže.
        const tokenManageAction =
          ["agent-volunteers", "agent-people", "agent-messages",
           "agent-message-optins", "agent-onboarding"]
            .includes(restSeg[0])
            ? "tokens.manage"
          : method === "GET" ? null
          : ["agent-tokens", "agent-policy", "agent-approvals",
             "agent-messages", "agent-message-optins",
             "agent-onboarding"].includes(restSeg[0])
            ? "tokens.manage" : null;
        if (tokenManageAction) {
          const verdict = evaluateAgentRequest({
            policy, tokenRow: row, action: tokenManageAction,
            scope: "admin:write",
          });
          return deny(403, "agent_policy_denied", {
            ...verdict, rule: "hard_deny", class: "forbidden",
            reason: "Správu agentních tokenů, politiky, " +
              "schválení, opt-inů a onboardingu přes konektor " +
              "nejde provádět ani se scopem admin:write a " +
              "schvalovacím záznamem; seznam dobrovolníků " +
              "a detail osoby agent nedostane nikdy. Správu " +
              "tokenů dělá jen člověk v Controlu.",
          });
        }
        if (accountRoleAction) {
          const verdict = evaluateAgentRequest({
            policy, tokenRow: row, action: accountRoleAction,
            scope: "admin:write",
          });
          return deny(403, "agent_policy_denied", {
            ...verdict, rule: "hard_deny", class: "forbidden",
            reason: "Správu účtů a rolí přes konektor nejde " +
              "provádět ani se scopem admin:write a " +
              "schvalovacím záznamem; účty, pozvánky, oprávnění " +
              "a role spravuje jen člověk v Controlu.",
          });
        }
        // Rozcestník projektů (oprava 1.20.23, Jiří
        // 20. 12. 2026): agentní token Sofie se scopem
        // admin:write smí kartu založit, upravit a
        // publikovat. Mazání záznamů dál nejde.
        if (restSeg[0] === "project-directory" && method === "DELETE") {
          return deny(403, "agent_policy_denied", {
            rule: "hard_deny", class: "forbidden",
            reason: "Mazání záznamů rozcestníku přes konektor nejde; kartu lze skrýt.",
          });
        }
        // Alias založení projektu: konektor volá
        // /v1/agent/admin/projects, admin API má products.
        const isProjectCreate = method === "POST" &&
          restSeg.length === 1 &&
          ["projects", "products"].includes(restSeg[0]);
        // Klíče Synthesis ID (1.20.19): agentní token je
        // nemění nikdy, ani se scopem admin:write a ani se
        // schvalovacím záznamem. Zapíná je jen neomezený
        // administrátor přihlášený v Controlu (druhá pojistka
        // je přímo v admin handleru přepínačů).
        if (method === "POST" && restSeg[0] === "products" &&
            restSeg[2] === "features" && restSeg.length === 4 &&
            SYNTHESIS_ID_KEYS.includes(restSeg[3])) {
          return deny(403, "agent_policy_denied", {
            rule: "hard_deny", class: "forbidden",
            reason: "Přepínače Synthesis ID přes konektor měnit " +
              "nejde; zapíná je jen neomezený administrátor v Controlu.",
          });
        }
        const mutation = method !== "GET";
        if (mutation && !policy.rules.adminWriteEnabled) {
          return deny(403, "agent_policy_denied", {
            rule: "admin_write_disabled", class: "write_approval",
            reason: "Admin zápis konektoru je politikou vypnutý.",
          });
        }
        let bodyObj = {};
        if (mutation) {
          try { bodyObj = await readBody(req); }
          catch { return agentFail(400, "invalid_json"); }
          if (!isPlainObject(bodyObj)) bodyObj = {};
        }
        // Citlivý přepínač: schválení musí být záznam v
        // Controlu pro tento token, akci a projekt.
        let approvalRow = null;
        const sensitiveMatch = method === "POST" &&
          restSeg[0] === "products" && restSeg[2] === "features" &&
          restSeg.length === 4;
        if (sensitiveMatch) {
          const feat = db.prepare(
            "SELECT sensitive FROM features WHERE product_id = ? AND key = ?",
          ).get(restSeg[1], restSeg[3]);
          if (feat?.sensitive) {
            const approvalId = Number(req.headers["x-agent-approval-id"]);
            approvalRow = Number.isInteger(approvalId) && approvalId > 0
              ? db.prepare("SELECT * FROM agent_approvals WHERE id = ?")
                .get(approvalId) ?? null : null;
            const verdict = evaluateAgentRequest({
              policy, tokenRow: row,
              action: "features.sensitive_toggle",
              scope: "admin:write", productId: restSeg[1],
              approval: approvalRow,
            });
            if (!verdict.allow) {
              return deny(403, "agent_policy_denied", verdict, restSeg[1]);
            }
            bodyObj = { ...bodyObj, confirm: true };
          }
        }
        // Idempotence mutací.
        let idemKey = null;
        let bodyHash = null;
        if (mutation) {
          idemKey = String(req.headers["idempotency-key"] ?? "");
          if (!/^[A-Za-z0-9._-]{8,128}$/.test(idemKey)) {
            return agentFail(400, "idempotency_key_required", {
              message: "Zápis přes konektor vyžaduje hlavičku Idempotency-Key (8–128 znaků).",
            });
          }
          db.exec(`CREATE TABLE IF NOT EXISTS agent_idempotency (
            token_id INTEGER NOT NULL, idem_key TEXT NOT NULL,
            method TEXT NOT NULL, path TEXT NOT NULL,
            body_hash TEXT NOT NULL, status INTEGER NOT NULL,
            response_json TEXT NOT NULL, created_at TEXT NOT NULL,
            PRIMARY KEY (token_id, idem_key))`);
          bodyHash = createHash("sha256")
            .update(JSON.stringify(bodyObj)).digest("hex");
          const prior = db.prepare(
            "SELECT * FROM agent_idempotency WHERE token_id = ? AND idem_key = ?",
          ).get(row.id, idemKey);
          if (prior) {
            if (prior.method !== method || prior.path !== restPath ||
                prior.body_hash !== bodyHash) {
              return agentFail(409, "idempotency_conflict", {
                message: "Idempotency-Key už byl použitý pro jiný požadavek.",
              });
            }
            return sendJson(res, prior.status,
              JSON.parse(prior.response_json));
          }
        }
        // Vnitřní dispatch na admin handlery s agentní identitou.
        const captured = { status: 500, headers: {}, body: "" };
        const fakeRes = {
          _req: req,
          writeHead(status, headers = {}) {
            captured.status = status; captured.headers = headers;
            return this;
          },
          end(chunk) { if (chunk) captured.body += String(chunk); },
        };
        const origUrl = req.url;
        req.url = `/v1/admin/${isProjectCreate ? "products" : restPath}${url.search}`;
        req._bodyOverride = bodyObj;
        req._agentAdminAuth = {
          kind: "agent", email: null, actor,
          projectScope: row.project_scope === "all" ? "all" : "restricted",
          projectIds: agentTokenProjects(row),
        };
        try { await handle(req, fakeRes); }
        finally {
          req.url = origUrl;
          delete req._bodyOverride;
          delete req._agentAdminAuth;
        }
        let payload = null;
        try { payload = JSON.parse(captured.body || "{}"); }
        catch { payload = { ok: false, error: "invalid_upstream_response" }; }
        // Redakce hodnot tajemství: klíče/tokeny se přes API
        // nikdy nevracejí, ani při vytvoření/rotaci.
        const redact = (v) => {
          if (Array.isArray(v)) return v.map(redact);
          if (v && typeof v === "object") {
            const out = {};
            for (const [k, val] of Object.entries(v)) {
              out[k] = /^(value|token|apiKey|secret|password|csrfToken)$/i.test(k)
                ? "[redacted]" : redact(val);
            }
            return out;
          }
          if (typeof v === "string" &&
              /syn_(agent|prod|test)_[A-Za-z0-9_-]{8,}/.test(v)) {
            return "[redacted]";
          }
          return v;
        };
        payload = redact(payload);
        if (approvalRow && captured.status >= 200 && captured.status < 300) {
          db.prepare(
            "UPDATE agent_approvals SET used_at = ?, status = 'used' WHERE id = ?",
          ).run(nowIso(), approvalRow.id);
        }
        if (mutation) {
          db.prepare(
            `INSERT OR IGNORE INTO agent_idempotency
               (token_id, idem_key, method, path, body_hash, status,
                response_json, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(row.id, idemKey, method, restPath, bodyHash,
            captured.status, JSON.stringify(payload), nowIso());
          audit("agent_admin_write", {
            detail: { actor, via: "connector", tokenId: Number(row.id),
              agentName: row.name, prefix: row.token_prefix,
              method, path: restPath, status: captured.status,
              policyVersion: policy.version },
          });
        }
        db.prepare(
          "UPDATE agent_tokens SET last_used_at = ? WHERE id = ?",
        ).run(nowIso(), row.id);
        return sendJson(res, captured.status,
          { ...payload, requestId });
      }

      // Zápisové pokusy: klasifikace + politika. Tělo požadavku
      // se vůbec nečte jako důkaz schválení; schválení musí
      // existovat jako záznam v Controlu a zápis musí být
      // politikou povolený. V 1.20.13 zápis implementovaný
      // není, takže i platné schválení skončí 501.
      if (method !== "GET" && seg[2] !== "messages") {
        const rest = seg.slice(2).join("/");
        const action = rest.includes("features")
          ? (rest.includes("sensitive")
            ? "features.sensitive_toggle" : "features.toggle")
          : rest.includes("project-directory") ? "directory.publish"
          : rest.includes("publish") ? "content.publish"
          : rest.includes("content") ? "content.draft"
          : rest.includes("support") ? "support.reply"
          : "agent.write";
        const approvalId = Number(req.headers["x-agent-approval-id"]);
        const approval = Number.isInteger(approvalId) && approvalId > 0
          ? db.prepare("SELECT * FROM agent_approvals WHERE id = ?")
            .get(approvalId) ?? null
          : null;
        const productId = seg[2] === "projects" ? seg[3] ?? null : null;
        const verdict = evaluateAgentRequest({
          policy, tokenRow: row, action, productId,
          volunteerPermissions: volunteer?.permissions ?? null,
          approval,
        });
        if (!verdict.allow) {
          return deny(403, "agent_policy_denied", verdict, productId);
        }
        return deny(501, "agent_write_not_implemented", {
          rule: "write_not_implemented", class: verdict.class,
          reason: "Zápisové operace konektoru nejsou v této verzi implementované.",
        }, productId);
      }
      const touch = () => db.prepare(
        "UPDATE agent_tokens SET last_used_at = ? WHERE id = ?",
      ).run(nowIso(), row.id);
      const allowedProjectIds = () => {
        const all = db.prepare(
          "SELECT product_id FROM products ORDER BY product_id",
        ).all().map((r) => r.product_id);
        return all.filter((id) => agentCanAccessProject(row, id));
      };
      const checkScope = (scope, productId = null) => {
        const verdict = evaluateAgentRequest({
          policy, tokenRow: row, action: "agent.read", scope,
          productId,
          volunteerPermissions: volunteer?.permissions ?? null,
        });
        if (!verdict.allow) {
          deny(403, "agent_scope_denied", verdict, productId);
          return false;
        }
        return true;
      };
      const projectOrDeny = (productId, scope) => {
        if (!checkScope(scope, productId)) return null;
        const product = getProduct(productId);
        if (!product) {
          agentFail(404, "unknown_product", {
            message: "Projekt neexistuje.",
          });
          return null;
        }
        return product;
      };
      const capLimit = (raw, fallback, max) => {
        const n = Number(raw ?? fallback);
        return Number.isFinite(n)
          ? Math.min(Math.max(Math.trunc(n), 1), max) : fallback;
      };
      const auditRead = (action, productId, scope) => audit(action, {
        productId,
        detail: { actor, via: "connector", tokenId: Number(row.id),
              agentName: row.name, prefix: row.token_prefix,
          scope, subjectType: row.subject_type,
          role: volunteer?.role ?? null,
          policyVersion: policy.version },
      });

      // Schránka zpráv/úkolů: jediný zápis konektoru v 1.20.13,
      // a to jen interní zpráva konkrétnímu dobrovolníkovi
      // s opt-inem, nebo odpověď dobrovolníka na vlastní
      // zprávu. Zpráva není příkaz k akci mimo politiku.
      if (seg[2] === "messages") {
        if (!policy.rules.messagesEnabled) {
          return deny(403, "agent_policy_denied", {
            rule: "messages_disabled", class: "draft",
            reason: "Schránka zpráv je politikou vypnutá.",
          });
        }
        if (method === "GET" && seg.length === 3) {
          if (!checkScope("messages:read")) return;
          touch();
          const limit = capLimit(url.searchParams.get("limit"), 50,
            policy.rules.maxListLimit);
          let rows;
          if (row.subject_type === "volunteer") {
            // Zpráva roli se doručí jen dobrovolníkovi se
            // zapnutým opt-inem schránky (stejně jako zpráva
            // konkrétnímu člověku); bez opt-inu ji nevidí.
            rows = db.prepare(
              `SELECT * FROM agent_messages
                WHERE (recipient_subject_id = ?
                   OR (recipient_subject_id IS NULL
                       AND recipient_role = ?
                       AND EXISTS (SELECT 1
                                     FROM agent_message_optins o
                                    WHERE o.subject_id = ?
                                      AND o.opted_in = 1)))
                  AND status != 'closed' AND expires_at > ?
                ORDER BY id DESC LIMIT ?`,
            ).all(String(row.subject_id), volunteer?.role ?? "",
              String(row.subject_id), nowIso(), limit);
            const ts = nowIso();
            for (const m of rows) {
              if (m.status === "new") {
                db.prepare(
                  `UPDATE agent_messages
                      SET status = 'delivered', delivered_at = ?
                    WHERE id = ?`,
                ).run(ts, m.id);
                m.status = "delivered"; m.delivered_at = ts;
                audit("agent_message_delivered", {
                  productId: m.product_id,
                  detail: { actor, via: "connector",
                    tokenId: Number(row.id), agentName: row.name,
                    prefix: row.token_prefix, messageId: Number(m.id),
                    policyVersion: policy.version },
                });
              }
            }
          } else {
            rows = db.prepare(
              `SELECT * FROM agent_messages WHERE sender_token_id = ?
                ORDER BY id DESC LIMIT ?`,
            ).all(row.id, limit);
          }
          return sendJson(res, 200, {
            ok: true, requestId, messages: rows.map(messageView),
          });
        }
        const body = await readBody(req).catch(() => null);
        if (!isPlainObject(body)) {
          return agentFail(400, "invalid_body");
        }
        if (method === "POST" && seg.length === 3) {
          // Zakládat smí jen agentní subjekt (Sofie) se scopem
          // messages:write; dobrovolník odpovídá na vlastní.
          if (row.subject_type === "volunteer") {
            return deny(403, "agent_policy_denied", {
              rule: "volunteer_message_create_forbidden", class: "draft",
              reason: "Dobrovolník přes konektor zprávy nezakládá, jen odpovídá na vlastní.",
            });
          }
          const productId = typeof body.productId === "string"
            ? body.productId : SAM_PRODUCT_ID;
          if (!checkScope("messages:write", productId)) return;
          if (!getProduct(productId)) {
            return agentFail(404, "unknown_product");
          }
          // Schránka patří dobrovolníkům Sama (jejich RBAC
          // žije v jeho backendu); zpráva pro jiný projekt by
          // příjemci šla vidět v seznamu, ale ne potvrdit.
          if (productId !== SAM_PRODUCT_ID) {
            return deny(403, "agent_policy_denied", {
              rule: "message_project_not_supported", class: "draft",
              reason: "Schránka zpráv existuje jen pro projekt Bezpečně se Samem.",
            }, productId);
          }
          const input = validateMessageInput(body);
          if (input.error) return agentFail(400, input.error);
          if (input.body.length > policy.rules.messageMaxLength) {
            return agentFail(400, "message_too_long");
          }
          let recipientEmail = null;
          if (input.recipientSubjectId) {
            if (!volunteerOptedIn(db, input.recipientSubjectId)) {
              return deny(403, "agent_policy_denied", {
                rule: "recipient_not_opted_in", class: "draft",
                reason: "Dobrovolník nemá zapnutý opt-in schránky zpráv.",
              }, productId);
            }
            const optin = db.prepare(
              "SELECT subject_email FROM agent_message_optins WHERE subject_id = ?",
            ).get(input.recipientSubjectId);
            recipientEmail = optin?.subject_email ?? null;
          }
          touch();
          const expiresAt = new Date(
            Date.now() + input.expiresDays * 86_400_000).toISOString();
          const info = db.prepare(
            `INSERT INTO agent_messages
               (sender_token_id, sender_actor, recipient_subject_id,
                recipient_email, recipient_role, product_id, subject,
                body, priority, status, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)`,
          ).run(row.id, actor, input.recipientSubjectId, recipientEmail,
            input.recipientRole, productId, input.subject, input.body,
            input.priority, expiresAt, nowIso());
          const created = db.prepare(
            "SELECT * FROM agent_messages WHERE id = ?",
          ).get(Number(info.lastInsertRowid));
          audit("agent_message_sent", {
            productId,
            detail: { actor, via: "connector",
              tokenId: Number(row.id), agentName: row.name,
              prefix: row.token_prefix, messageId: Number(created.id),
              recipientSubjectId: input.recipientSubjectId,
              recipientRole: input.recipientRole,
              priority: input.priority,
              policyVersion: policy.version },
          });
          return sendJson(res, 201, {
            ok: true, requestId, message: messageView(created),
          });
        }
        if (method === "POST" && seg.length === 5 &&
            ["read", "reply", "close"].includes(seg[4])) {
          const id = Number(seg[3]);
          const msg = Number.isInteger(id)
            ? db.prepare("SELECT * FROM agent_messages WHERE id = ?")
              .get(id) : null;
          if (!msg) return agentFail(404, "unknown_message");
          const isRecipient = row.subject_type === "volunteer" &&
            (String(msg.recipient_subject_id) === String(row.subject_id) ||
             (!msg.recipient_subject_id && msg.recipient_role &&
              msg.recipient_role === volunteer?.role &&
              volunteerOptedIn(db, row.subject_id)));
          const isSender = Number(msg.sender_token_id) === Number(row.id);
          if (seg[4] === "read") {
            if (!isRecipient) {
              return deny(403, "agent_policy_denied", {
                rule: "message_not_recipient", class: "read",
                reason: "Zprávu smí potvrdit jen její příjemce.",
              }, msg.product_id);
            }
            if (!checkScope("messages:read", msg.product_id)) return;
            if (msg.status === "closed" ||
                Date.parse(msg.expires_at) <= Date.now()) {
              return agentFail(409, "message_closed_or_expired");
            }
            touch();
            db.prepare(
              `UPDATE agent_messages
                  SET status = CASE WHEN status IN ('new','delivered')
                        THEN 'read' ELSE status END,
                      read_at = COALESCE(read_at, ?)
                WHERE id = ?`,
            ).run(nowIso(), msg.id);
            audit("agent_message_read", {
              productId: msg.product_id,
              detail: { actor, via: "connector",
                tokenId: Number(row.id), agentName: row.name,
                prefix: row.token_prefix, messageId: Number(msg.id),
                policyVersion: policy.version },
            });
          } else if (seg[4] === "reply") {
            if (!isRecipient) {
              return deny(403, "agent_policy_denied", {
                rule: "message_not_recipient", class: "draft",
                reason: "Odpovědět smí jen příjemce zprávy.",
              }, msg.product_id);
            }
            if (!checkScope("messages:write", msg.product_id)) return;
            const reply = typeof body.body === "string"
              ? body.body.trim() : "";
            if (!reply || reply.length > policy.rules.messageMaxLength) {
              return agentFail(400, "invalid_message_body");
            }
            if (msg.status === "closed" ||
                Date.parse(msg.expires_at) <= Date.now()) {
              return agentFail(409, "message_closed_or_expired");
            }
            // Odpověď se nepřepisuje: druhá odpověď by tiše
            // změnila záznam, který už odesílatel mohl číst.
            if (msg.status === "answered") {
              return agentFail(409, "message_already_answered");
            }
            touch();
            db.prepare(
              `UPDATE agent_messages
                  SET status = 'answered', answered_at = ?,
                      read_at = COALESCE(read_at, ?),
                      reply_body = ?, reply_actor = ?
                WHERE id = ?`,
            ).run(nowIso(), nowIso(), reply, actor, msg.id);
            audit("agent_message_answered", {
              productId: msg.product_id,
              detail: { actor, via: "connector",
                tokenId: Number(row.id), agentName: row.name,
                prefix: row.token_prefix, messageId: Number(msg.id),
                policyVersion: policy.version },
            });
          } else {
            if (!isSender && !isRecipient) {
              return deny(403, "agent_policy_denied", {
                rule: "message_not_party", class: "draft",
                reason: "Zprávu smí uzavřít jen odesílatel nebo příjemce.",
              }, msg.product_id);
            }
            if (!checkScope("messages:write", msg.product_id)) return;
            if (msg.status === "closed") {
              return agentFail(409, "message_already_closed");
            }
            touch();
            db.prepare(
              `UPDATE agent_messages
                  SET status = 'closed', closed_at = ? WHERE id = ?`,
            ).run(nowIso(), msg.id);
            audit("agent_message_closed", {
              productId: msg.product_id,
              detail: { actor, via: "connector",
                tokenId: Number(row.id), agentName: row.name,
                prefix: row.token_prefix, messageId: Number(msg.id),
                policyVersion: policy.version },
            });
          }
          const updated = db.prepare(
            "SELECT * FROM agent_messages WHERE id = ?",
          ).get(msg.id);
          return sendJson(res, 200, {
            ok: true, requestId, message: messageView(updated),
          });
        }
        return agentFail(404, "not_found");
      }
      if (path === "/v1/agent/me") {
        touch();
        return sendJson(res, 200, {
          ok: true, requestId,
          subjectType: row.subject_type,
          name: row.name,
          // Srozumitelná identita (1.20.20): roleLabel česky
          // pro cizí Muse, tokenId+prefix rozliší audit.
          // Pole role zůstává zpětně kompatibilní: dobrovolník
          // skutečnou roli, agent null (není dobrovolník).
          roleLabel: row.subject_type === "volunteer"
            ? `dobrovolník: ${volunteer?.role ?? "bez role"}`
            : "agent Sofie",
          tokenId: Number(row.id),
          prefix: row.token_prefix,
          clientLabel: row.client_label || "Muse",
          email: volunteer?.email ?? row.subject_email,
          role: volunteer?.role ?? null,
          scopes: agentTokenScopes(row),
          projectScope: row.project_scope,
          projectIds: allowedProjectIds(),
          expiresAt: row.expires_at,
          policyVersion: policy.version,
          writeEnabled: policy.rules.writeEnabled ||
            (row.subject_type === "agent" &&
             agentTokenScopes(row).includes("admin:write") &&
             policy.rules.adminWriteEnabled),
          adminWrite: row.subject_type === "agent" &&
            agentTokenScopes(row).includes("admin:write") &&
            policy.rules.adminWriteEnabled,
        });
      }
      if (path === "/v1/agent/operations") {
        if (!checkScope("control:read")) return;
        touch();
        const view = await operationsView({
          projectScope: row.project_scope === "all" &&
            row.subject_type !== "volunteer" ? "all" : "restricted",
          projectIds: allowedProjectIds(),
        });
        if (row.subject_type === "volunteer") {
          // Dobrovolník přepínače přes konektor nečte (viz
          // features endpoint); operations mu proto nesmí
          // prozradit ani stav citlivých přepínačů.
          view.sensitiveFeatures = [];
          view.diagnostics = { ...view.diagnostics,
            sensitiveTotal: null, sensitiveAboveDefault: null,
            sensitiveFeaturesVisible: false };
        }
        return sendJson(res, 200, { ...view, requestId });
      }
      if (path === "/v1/agent/overview") {
        if (!checkScope("control:read")) return;
        touch();
        const ids = allowedProjectIds();
        const cutoff30 = new Date(Date.now() - 30 * 86_400_000)
          .toISOString();
        const byProduct = ids.map((id) => {
          const p = getProduct(id);
          const counts = db.prepare(
            `SELECT COUNT(*) AS total,
                    SUM(CASE WHEN last_seen_at >= ? AND status = 'active'
                             THEN 1 ELSE 0 END) AS active30,
                    SUM(CASE WHEN status = 'revoked' THEN 1 ELSE 0 END)
                      AS revoked
               FROM installations WHERE product_id = ?`,
          ).get(cutoff30, id);
          const keys = db.prepare(
            `SELECT COUNT(*) AS active, MAX(last_used_at) AS lastUsed
               FROM project_api_keys
              WHERE product_id = ? AND revoked_at IS NULL`,
          ).get(id);
          return {
            productId: id, name: p.name, status: p.status,
            installationsTotal: Number(counts.total ?? 0),
            installationsActive30d: Number(counts.active30 ?? 0),
            revoked: Number(counts.revoked ?? 0),
            // Metadata projektových API klíčů dobrovolník
            // přes konektor nevidí (správa klíčů je tvrdě
            // zakázaná, čtení jejich stavu není jeho role).
            apiKeysActive: row.subject_type === "volunteer"
              ? null : Number(keys.active ?? 0),
            apiKeyLastUsedAt: row.subject_type === "volunteer"
              ? null : keys.lastUsed ?? null,
          };
        });
        return sendJson(res, 200, {
          ok: true, requestId, service: SERVICE, version: VERSION,
          projects: byProduct,
          installationsTotal: byProduct.reduce(
            (a, b) => a + b.installationsTotal, 0),
          installationsActive30d: byProduct.reduce(
            (a, b) => a + b.installationsActive30d, 0),
          serverTime: nowIso(),
        });
      }
      if (path === "/v1/agent/projects") {
        if (!checkScope("control:read")) return;
        touch();
        return sendJson(res, 200, {
          ok: true, requestId,
          projects: allowedProjectIds().map((id) => getProduct(id)),
        });
      }
      if (path === "/v1/agent/audit") {
        const productId = (url.searchParams.get("productId") ?? "").trim()
          || null;
        if (!checkScope("audit:read", productId)) return;
        touch();
        const limit = capLimit(url.searchParams.get("limit"), 50,
          policy.rules.maxAuditLimit);
        const ids = allowedProjectIds();
        let rows;
        if (productId) {
          rows = db.prepare(
            "SELECT * FROM audit WHERE product_id = ? ORDER BY id DESC LIMIT ?",
          ).all(productId, limit);
        } else if (ids.length) {
          rows = db.prepare(
            `SELECT * FROM audit WHERE product_id IN (${ids.map(() => "?").join(", ")})
              ORDER BY id DESC LIMIT ?`,
          ).all(...ids, limit);
        } else {
          rows = [];
        }
        auditRead("agent_audit_read", productId, "audit:read");
        return sendJson(res, 200, {
          ok: true, requestId,
          audit: rows.map((r) => ({
            id: Number(r.id), action: r.action,
            productId: r.product_id, featureKey: r.feature_key,
            detail: sanitizeAuditDetail(
              JSON.parse(r.detail_json || "{}")),
            createdAt: r.created_at,
          })),
        });
      }
      if (path === "/v1/agent/help" ||
          (seg[2] === "help" && seg.length === 4)) {
        if (!checkScope("help:read")) return;
        touch();
        if (seg.length === 4) {
          const topic = HELP_TOPICS.find((t) => t.id === seg[3]);
          if (!topic) return agentFail(404, "unknown_help_topic");
          return sendJson(res, 200, { ok: true, requestId, topic });
        }
        return sendJson(res, 200, {
          ok: true, requestId,
          topics: HELP_TOPICS.map((t) => ({
            id: t.id, title: t.title, summary: t.summary,
          })),
        });
      }
      if (seg[2] === "projects" && seg.length >= 4) {
        const productId = seg[3];
        if (seg.length === 4) {
          const product = projectOrDeny(productId, "control:read");
          if (!product) return;
          touch();
          return sendJson(res, 200, { ok: true, requestId, project: product });
        }
        if (seg.length === 5 && seg[4] === "features") {
          // Přepínače jen čtení a jen agentní subjekt; dobrovolník
          // je přes konektor nečte (nejmenší přístup).
          if (row.subject_type === "volunteer") {
            return deny(403, "agent_policy_denied", {
              rule: "volunteer_features_forbidden", class: "read",
              reason: "Dobrovolník přepínače přes konektor nečte.",
            }, productId);
          }
          const product = projectOrDeny(productId, "control:read");
          if (!product) return;
          touch();
          return sendJson(res, 200, {
            ok: true, requestId, productId, status: product.status,
            features: listFeatures(productId),
          });
        }
        if (seg.length === 6 && seg[4] === "licences" &&
            seg[5] === "summary") {
          const product = projectOrDeny(productId, "licences:read");
          if (!product) return;
          touch();
          const cutoff30 = new Date(Date.now() - 30 * 86_400_000)
            .toISOString();
          const agg = (col) => db.prepare(
            `SELECT ${col} AS k, COUNT(*) AS c FROM installations
              WHERE product_id = ? GROUP BY ${col}`,
          ).all(productId).map((r) => ({
            key: r.k ?? "unknown", count: Number(r.c),
          }));
          const totals = db.prepare(
            `SELECT COUNT(*) AS total,
                    SUM(CASE WHEN last_seen_at >= ? AND status = 'active'
                             THEN 1 ELSE 0 END) AS active30,
                    SUM(CASE WHEN status = 'revoked' THEN 1 ELSE 0 END)
                      AS revoked
               FROM installations WHERE product_id = ?`,
          ).get(cutoff30, productId);
          auditRead("agent_licences_read", productId, "licences:read");
          return sendJson(res, 200, {
            ok: true, requestId, productId, status: product.status,
            entitlements: product.entitlements,
            installationsTotal: Number(totals.total ?? 0),
            installationsActive30d: Number(totals.active30 ?? 0),
            revoked: Number(totals.revoked ?? 0),
            byEdition: agg("edition"),
            byStatus: agg("status"),
            byPlatform: agg("platform"),
            byCountry: agg("country"),
            usageTypes: usageSummary(productId),
          });
        }
        if (seg.length === 6 && seg[4] === "support" &&
            seg[5] === "tickets") {
          // Nejdřív scope/projekt tokenu, teprve pak podpora
          // projektu: jinak by odpověď prozradila typ projektu
          // i tokenu, který na něj nemá právo.
          if (!checkScope("support:read", productId)) return;
          if (productId !== SAM_PRODUCT_ID) {
            return agentFail(403, "project_not_supported", {
              message: "Podpora přes konektor existuje jen pro projekt Bezpečně se Samem.",
            });
          }
          if (!volunteersConfigured) {
            return agentFail(503, "volunteers_not_configured");
          }
          touch();
          let upstream;
          try {
            upstream = row.subject_type === "volunteer"
              ? await samVolunteerFetch("tickets", "GET", null, {
                  "x-volunteer-user-id": String(row.subject_id),
                })
              : await (async () => {
                  const r = await fetch(
                    `${samBackendUrl}/api/control-admin/tickets`,
                    { headers: {
                        "content-type": "application/json",
                        "x-volunteer-service-token": samVolunteerToken,
                      },
                      signal: AbortSignal.timeout(10_000) });
                  return { status: r.status,
                    data: await r.json().catch(() => null) };
                })();
          } catch {
            return agentFail(502, "sam_backend_unreachable");
          }
          if (!upstream.data?.ok) {
            return agentFail(upstream.status || 502,
              upstream.data?.code || "sam_backend_bad_response");
          }
          const statusFilter = (url.searchParams.get("status") ?? "")
            .trim();
          const limit = capLimit(url.searchParams.get("limit"), 50,
            policy.rules.maxListLimit);
          // Minimalizace: jen metadata. Jméno, e-mail, tělo
          // zprávy ani poznámky konektor nikdy nevrací, dokud
          // politika supportBodies výslovně nepovolí (a ani pak
          // ne kontakty).
          const tickets = (upstream.data.tickets ?? [])
            .filter((t) => !statusFilter || t.status === statusFilter)
            .slice(0, limit)
            .map((t) => ({
              id: t.id, status: t.status,
              category: t.category ?? null,
              assignedTo: t.assignedTo ?? null,
              createdAt: t.createdAt ?? null,
              ...(policy.rules.supportBodies &&
                  row.subject_type !== "volunteer"
                ? { message: typeof t.message === "string"
                    ? t.message.slice(0, 2000) : null }
                : {}),
            }));
          auditRead("agent_support_read", productId, "support:read");
          return sendJson(res, 200, {
            ok: true, requestId, productId, tickets,
            bodiesIncluded: Boolean(policy.rules.supportBodies &&
              row.subject_type !== "volunteer"),
          });
        }
        if (seg.length === 5 && seg[4] === "content") {
          if (!checkScope("content:read", productId)) return;
          if (productId !== SAM_PRODUCT_ID) {
            return agentFail(403, "project_not_supported", {
              message: "Obsah přes konektor existuje jen pro projekt Bezpečně se Samem.",
            });
          }
          if (!volunteersConfigured) {
            return agentFail(503, "volunteers_not_configured");
          }
          touch();
          let upstream;
          try {
            upstream = await samVolunteerFetch("content", "GET", null,
              row.subject_type === "volunteer"
                ? { "x-volunteer-user-id": String(row.subject_id) }
                : {});
          } catch {
            return agentFail(502, "sam_backend_unreachable");
          }
          if (!upstream.data?.ok) {
            return agentFail(upstream.status || 502,
              upstream.data?.code || "sam_backend_bad_response");
          }
          const statusFilter = (url.searchParams.get("status") ?? "")
            .trim();
          const limit = capLimit(url.searchParams.get("limit"), 50,
            policy.rules.maxListLimit);
          const items = (upstream.data.content ?? [])
            .filter((c) => !statusFilter || c.status === statusFilter)
            .slice(0, limit)
            .map((c) => ({
              id: c.id, title: c.title ?? null,
              status: c.status ?? null, channel: c.channel ?? null,
              kind: c.kind ?? null, lang: c.lang ?? null,
              updatedAt: c.updatedAt ?? c.updated_at ?? null,
              createdAt: c.createdAt ?? c.created_at ?? null,
            }));
          auditRead("agent_content_read", productId, "content:read");
          return sendJson(res, 200, {
            ok: true, requestId, productId, items,
          });
        }
      }
      return agentFail(404, "not_found");
    }

    // ---- admin API
    if (seg[0] === "v1" && seg[1] === "admin") {
      const auth = requireAdmin(req, res, { mutation: method !== "GET" });
      if (!auth) return;
      // Druhá pojistka hard-deny správy účtů a rolí (revize
      // 1.20.19): agentní identita ze zrcadla konektoru
      // mutace účtů/rolí nedostane ani přímo v handlerech,
      // kdyby dispatch cestu nějak pustil. Člověk v Controlu
      // (session) a nouzový serverový token beze změny.
      const agentAccountRoleDeny = () => fail(
        res, 403, "agent_policy_denied", {
          rule: "hard_deny",
          message: "Správu účtů a rolí přes konektor nejde " +
            "provádět ani se scopem admin:write a schvalovacím " +
            "záznamem; spravuje jen člověk v Controlu.",
        });

      // ---- Rozcestník projektů (1.20.17): interní seznam všech
      // karet včetně skrytých a archivovaných. Upravovat,
      // zakládat, mazat a měnit viditelnost smí jen neomezený
      // administrátor (člověk); omezený účet vidí jen záznamy
      // svých projektů a veřejné ruční záznamy a nic nemění.
      // Agentní token mutaci nedostane ani přes zrcadlo výše,
      // tady je druhá pojistka pro přímou cestu.
      if (seg[2] === "project-directory") {
        const canEdit = auth.kind === "agent" ||
          auth.projectScope === "all";
        if (method === "GET" && seg.length === 3) {
          // Automatika i tady: produkt založený jinou cestou
          // (seed, import) má v interním seznamu svůj návrh.
          for (const entry of ensureDirectoryEntriesForProducts(db, nowIso)) {
            audit("directory_entry_created", {
              productId: entry.productId ?? null,
              detail: { actor: "system", slug: entry.slug,
                auto: true, visibility: entry.visibility },
            });
          }
          const all = listDirectoryEntries(db);
          const entries = auth.projectScope === "all" ? all
            : all.filter((entry) => entry.productId
              ? (auth.projectIds ?? []).includes(entry.productId)
              : entry.visibility === "public");
          return sendJson(res, 200, {
            ok: true, entries, canEdit,
            projectScope: auth.projectScope,
            publicUrl: "/projekty",
            publicApiUrl: "/v1/public/projects",
            embedUrl: "/projekty/embed.js",
            serverTime: nowIso(),
          });
        }
        if (method !== "GET" && (!canEdit ||
            (auth.kind === "agent" && method === "DELETE"))) {
          return fail(res, 403, "directory_unlimited_only", {
            message: "Rozcestník projektů upravuje a publikuje jen " +
              "neomezený administrátor nebo agentní token Sofie " +
              "se scopem admin:write; mazání přes konektor nejde.",
          });
        }
        if (method === "POST" && seg.length === 3) {
          const body = await readBody(req).catch(() => null);
          if (!isPlainObject(body)) return fail(res, 400, "invalid_body");
          // Ruční záznam je bez produktu; propojený záznam vzniká
          // automaticky se založením projektu a mazat nejde.
          if (body.productId !== undefined && body.productId !== null &&
              body.productId !== "") {
            return fail(res, 400, "directory_product_link_auto", {
              message: "Záznam propojený na projekt vzniká " +
                "automaticky se založením projektu; ručně se " +
                "zakládají jen záznamy bez produktu.",
            });
          }
          const input = validateDirectoryInput(body);
          if (input.error) return fail(res, 400, input.error);
          if (getDirectoryEntry(db, input.values.slug)) {
            return fail(res, 409, "directory_slug_exists");
          }
          const ts = nowIso();
          db.prepare(
            `INSERT INTO project_directory_entries
               (slug, product_id, name_cs, name_sk, description_cs,
                description_sk, url, category, icon, accent,
                sort_order, visibility, badge, health_url,
                version_url, created_at, updated_at)
             VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(
            input.values.slug, input.values.name_cs,
            input.values.name_sk, input.values.description_cs,
            input.values.description_sk, input.values.url,
            input.values.category, input.values.icon,
            input.values.accent, input.values.sort_order,
            input.values.visibility, input.values.badge,
            input.values.health_url ?? "",
            input.values.version_url ?? "", ts, ts,
          );
          audit("directory_entry_created", {
            detail: { actor: auth.actor, slug: input.values.slug,
              manual: true, visibility: input.values.visibility },
          });
          return sendJson(res, 201, {
            ok: true, entry: getDirectoryEntry(db, input.values.slug),
          });
        }
        if ((method === "PATCH" || method === "DELETE") &&
            seg.length === 4) {
          const existing = getDirectoryEntry(db, seg[3]);
          if (!existing) {
            return fail(res, 404, "directory_entry_not_found");
          }
          const body = await readBody(req).catch(() => null);
          if (!isPlainObject(body)) return fail(res, 400, "invalid_body");
          if (method === "DELETE") {
            if (existing.productId) {
              return fail(res, 409, "directory_linked_entry", {
                message: "Záznam propojený na projekt smazat nejde " +
                  "(automatika by ho založila znovu); skryjte ho.",
              });
            }
            if (body.confirm !== true) {
              return fail(res, 409, "confirmation_required", {
                message: "Smazání záznamu rozcestníku vyžaduje potvrzení.",
              });
            }
            db.prepare(
              "DELETE FROM project_directory_entries WHERE slug = ?",
            ).run(existing.slug);
            audit("directory_entry_deleted", {
              detail: { actor: auth.actor, slug: existing.slug,
                manual: true },
            });
            return sendJson(res, 200, {
              ok: true, deleted: existing.slug,
            });
          }
          if (Object.hasOwn(body, "slug") && body.slug !== existing.slug) {
            return fail(res, 400, "directory_slug_immutable");
          }
          if (Object.hasOwn(body, "productId") &&
              (body.productId ?? null) !== existing.productId) {
            return fail(res, 400, "directory_product_link_auto");
          }
          const input = validateDirectoryInput(body, {
            partial: true, existing,
          });
          if (input.error) return fail(res, 400, input.error);
          const sets = [];
          const params = [];
          for (const [column, value] of Object.entries(input.values)) {
            if (column === "slug") continue;
            sets.push(`${column} = ?`);
            params.push(value);
          }
          if (!sets.length) return fail(res, 400, "nothing_to_update");
          sets.push("updated_at = ?");
          params.push(nowIso(), existing.slug);
          db.prepare(
            `UPDATE project_directory_entries SET ${sets.join(", ")}
              WHERE slug = ?`,
          ).run(...params);
          const entry = getDirectoryEntry(db, existing.slug);
          audit("directory_entry_updated", {
            productId: entry.productId,
            detail: { actor: auth.actor, slug: entry.slug,
              fields: Object.keys(input.values)
                .filter((k) => k !== "slug"),
              visibility: entry.visibility },
          });
          return sendJson(res, 200, { ok: true, entry });
        }
        return fail(res, 404, "not_found");
      }

      // ---- Agentní tokeny, politika a schválení (1.20.13).
      // Spravuje jen neomezený administrátor přihlášený
      // session; nouzový admin token ani omezený účet ne.
      // Hodnota tokenu právě jednou, v DB jen hash, audit
      // bez hodnoty. Politika se verzuje a může mít budoucí
      // účinnost; tvrdé zákazy politikou vypnout nejdou.
      if (seg[2] === "agent-tokens" || seg[2] === "agent-policy" ||
          seg[2] === "agent-approvals" || seg[2] === "agent-messages" ||
          seg[2] === "agent-message-optins" ||
          seg[2] === "agent-onboarding" ||
          seg[2] === "agent-volunteers" ||
          seg[2] === "agent-people") {
        // Picker dobrovolníků, detail osoby a odeslání zprávy
        // z administrace (1.20.20) smí jen neomezený admin
        // přihlášený session. Agentní token Sofie ani nouzový
        // token seznam osob ani detail nedostanou a zprávu
        // jménem admina nepošlou; zamítnutí se audituje.
        const sessionOnlyPeople =
          seg[2] === "agent-volunteers" || seg[2] === "agent-people" ||
          seg[2] === "agent-messages" ||
          seg[2] === "agent-message-optins";
        if (sessionOnlyPeople &&
            (auth.kind !== "session" || auth.projectScope !== "all")) {
          audit("agent_people_denied", {
            productId: SAM_PRODUCT_ID,
            detail: { actor: auth.email ?? auth.actor ?? auth.kind,
              rule: "people_unlimited_session_only",
              target: seg[2], method },
          });
          return fail(res, 403, "people_unlimited_only", {
            message: "Seznam dobrovolníků, detail osoby a odeslání zprávy z administrace smí jen neomezený administrátor přihlášený e-mailem a heslem.",
          });
        }
        // Druhá pojistka správy tokenů (1.20.20): mutace
        // agent-tokens/agent-policy/agent-approvals/
        // agent-messages/agent-message-optins/
        // agent-onboarding smí jen neomezený admin session.
        // Agentní subjekt ze zrcadla ani nouzový token ne;
        // čtení seznamů (metadata) agentovi dál jde, seznam
        // osob a detail nikdy (brána výše).
        if (method !== "GET" &&
            (auth.kind !== "session" || auth.projectScope !== "all")) {
          audit("agent_token_management_denied", {
            productId: SAM_PRODUCT_ID,
            detail: { actor: auth.email ?? auth.actor ?? auth.kind,
              rule: "tokens_manage_unlimited_session_only",
              target: seg[2], method },
          });
          return fail(res, 403, "tokens_manage_unlimited_only", {
            message: "Správu agentních tokenů, politiky, schválení a opt-inů smí jen neomezený administrátor přihlášený e-mailem a heslem; agentní ani nouzový token ne.",
          });
        }
        if ((auth.kind !== "session" && auth.kind !== "agent") || auth.projectScope !== "all") {
          return fail(res, 403, "agent_tokens_unlimited_only", {
            message: "Agentní tokeny, politiku a schválení spravuje jen neomezený administrátor přihlášený e-mailem a heslem.",
          });
        }
        if (seg[2] === "agent-policy") {
          if (method === "GET" && seg.length === 3) {
            const versions = db.prepare(
              "SELECT version, effective_at, created_by, created_at FROM agent_policy_versions ORDER BY version DESC LIMIT 20",
            ).all().map((r) => ({
              version: Number(r.version), effectiveAt: r.effective_at,
              createdBy: r.created_by, createdAt: r.created_at,
            }));
            return sendJson(res, 200, {
              ok: true, policy: currentAgentPolicy(db), versions,
            });
          }
          if (method === "PUT" && seg.length === 3) {
            const body = await readBody(req);
            if (!isPlainObject(body)) return fail(res, 400, "invalid_body");
            if (body.confirm !== true) {
              return fail(res, 409, "confirm_required", {
                message: "Změna politiky agentních tokenů vyžaduje výslovné potvrzení.",
              });
            }
            const input = validateAgentPolicyInput(body);
            if (input.error) return fail(res, 400, input.error);
            const current = currentAgentPolicy(db);
            const rules = { ...current.rules, ...input.rules };
            const effectiveAt = input.effectiveAt ?? nowIso();
            const info = db.prepare(
              `INSERT INTO agent_policy_versions
                 (rules_json, effective_at, created_by, created_at)
               VALUES (?, ?, ?, ?)`,
            ).run(JSON.stringify(rules), effectiveAt, auth.email, nowIso());
            audit("agent_policy_updated", {
              detail: { actor: auth.email,
                version: Number(info.lastInsertRowid),
                effectiveAt, rules },
            });
            return sendJson(res, 200, {
              ok: true, policy: currentAgentPolicy(db),
              savedVersion: Number(info.lastInsertRowid),
              effectiveAt,
            });
          }
          return fail(res, 404, "not_found");
        }
        if (seg[2] === "agent-approvals") {
          if (method === "GET" && seg.length === 3) {
            const rows = db.prepare(
              "SELECT * FROM agent_approvals ORDER BY id DESC LIMIT 100",
            ).all();
            return sendJson(res, 200, {
              ok: true, approvals: rows.map(approvalView),
            });
          }
          const body = await readBody(req);
          if (!isPlainObject(body)) return fail(res, 400, "invalid_body");
          if (method === "POST" && seg.length === 3) {
            if (body.confirm !== true) {
              return fail(res, 409, "confirm_required");
            }
            const action = typeof body.action === "string"
              ? body.action.trim() : "";
            if (!/^[a-z][a-z0-9_.-]{2,80}$/.test(action)) {
              return fail(res, 400, "invalid_action");
            }
            const tokenId0 = Number(body.tokenId);
            const token0 = Number.isInteger(tokenId0)
              ? db.prepare("SELECT * FROM agent_tokens WHERE id = ?")
                .get(tokenId0) : null;
            const verdict = evaluateAgentRequest({
              policy: currentAgentPolicy(db),
              tokenRow: token0 ?? { id: body.tokenId,
                subject_type: "agent", project_scope: "all",
                project_ids_json: "[]", scopes_json: "[]" },
              action,
            });
            // Citlivý přepínač smí schválit jen záznam pro
            // admin token Sofie (1.20.14); ostatní tvrdé
            // zákazy schválit nejdou.
            if (verdict.class === "forbidden" &&
                !(action === "features.sensitive_toggle" &&
                  token0?.subject_type === "agent" &&
                  agentTokenScopes(token0).includes("admin:write"))) {
              return fail(res, 403, "hard_deny", {
                message: "Tvrdě zakázanou akci nejde schválit ani záznamem v Controlu.",
              });
            }
            const tokenId = Number(body.tokenId);
            const token = Number.isInteger(tokenId)
              ? db.prepare("SELECT * FROM agent_tokens WHERE id = ?")
                .get(tokenId) : null;
            if (!token || token.revoked_at) {
              return fail(res, 404, "unknown_agent_token");
            }
            if (Date.parse(token.expires_at) <= Date.now()) {
              return fail(res, 409, "agent_token_expired");
            }
            const productId = body.productId ?? null;
            if (productId !== null &&
                (!PRODUCT_ID_RE.test(productId) ||
                 !getProduct(productId))) {
              return fail(res, 400, "invalid_product");
            }
            // Schválení nesmí rozšířit token na projekt,
            // který token sám nemá povolený.
            if (productId !== null &&
                !agentCanAccessProject(token, productId)) {
              return fail(res, 403, "project_outside_token");
            }
            const hours = body.expiresHours ?? 24;
            if (!Number.isInteger(hours) || hours < 1 || hours > 24 * 30) {
              return fail(res, 400, "invalid_expiry");
            }
            const expiresAt = new Date(
              Date.now() + hours * 3_600_000).toISOString();
            const range = isPlainObject(body.range) ? body.range : {};
            // Rozsah je záznam v DB i UI: omezená velikost
            // a žádná tajemství pod citlivými klíči.
            if (JSON.stringify(range).length > 2000 ||
                Object.keys(range).some((k) =>
                  /(password|secret|token|authorization|cookie|private|api[_-]?key)/i
                    .test(k))) {
              return fail(res, 400, "invalid_range");
            }
            const info = db.prepare(
              `INSERT INTO agent_approvals
                 (token_id, action, product_id, range_json,
                  expires_at, issued_by, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
            ).run(tokenId, action, productId, JSON.stringify(range),
              expiresAt, auth.email, nowIso());
            const row = db.prepare(
              "SELECT * FROM agent_approvals WHERE id = ?",
            ).get(Number(info.lastInsertRowid));
            audit("agent_approval_issued", {
              productId,
              detail: { actor: auth.email, approvalId: Number(row.id),
                tokenId, action, expiresAt },
            });
            return sendJson(res, 201, {
              ok: true, approval: approvalView(row),
            });
          }
          if (method === "POST" && seg.length === 5 &&
              seg[4] === "revoke") {
            if (body.confirm !== true) {
              return fail(res, 409, "confirm_required");
            }
            const id = Number(seg[3]);
            const row = Number.isInteger(id)
              ? db.prepare("SELECT * FROM agent_approvals WHERE id = ?")
                .get(id) : null;
            if (!row) return fail(res, 404, "unknown_approval");
            db.prepare(
              "UPDATE agent_approvals SET revoked_at = ? WHERE id = ?",
            ).run(nowIso(), row.id);
            audit("agent_approval_revoked", {
              productId: row.product_id,
              detail: { actor: auth.email, approvalId: Number(row.id) },
            });
            const updated = db.prepare(
              "SELECT * FROM agent_approvals WHERE id = ?",
            ).get(row.id);
            return sendJson(res, 200, {
              ok: true, approval: approvalView(updated),
            });
          }
          return fail(res, 404, "not_found");
        }

        if (seg[2] === "agent-messages" && method === "GET" &&
            seg.length === 3) {
          const rows = db.prepare(
            "SELECT * FROM agent_messages ORDER BY id DESC LIMIT 100",
          ).all();
          return sendJson(res, 200, {
            ok: true, messages: rows.map(messageView),
          });
        }
        // ---- Picker dobrovolníků (1.20.20): výběr ze seznamu
        // místo ručního ID, e-mail se doplní sám. Jen
        // neomezený admin session (brána výše). Hledání bez
        // diakritiky a stránkování serverově nad upstream
        // seznamem rolí; způsobilost a preset scopes pro
        // vrácenou stránku (max 25) ověří upstream "me"
        // přesně jako schválení onboardingu. Bez backendu
        // fail-closed 503. Audit čtení bez e-mailů i dotazu.
        if (seg[2] === "agent-volunteers") {
          if (method !== "GET" || seg.length !== 3) {
            return fail(res, 404, "not_found");
          }
          if (!volunteersConfigured) {
            return fail(res, 503, "volunteers_not_configured", {
              message: "Seznam dobrovolníků nejde načíst: backend Bezpečně se Samem není propojený, způsobilost nejde ověřit.",
            });
          }
          const query = String(url.searchParams.get("q") ?? "")
            .slice(0, 120);
          const limitRaw = Number(url.searchParams.get("limit") ?? 25);
          const limit = Number.isFinite(limitRaw)
            ? Math.min(Math.max(Math.trunc(limitRaw), 1), 25) : 25;
          const offsetRaw = Number(url.searchParams.get("offset") ?? 0);
          const offset = Number.isFinite(offsetRaw)
            ? Math.max(Math.trunc(offsetRaw), 0) : 0;
          let upstream;
          try {
            upstream = await samVolunteerFetch("roles", "GET");
          } catch {
            return fail(res, 502, "volunteers_backend_unreachable", {
              message: "Backend Bezpečně se Samem není dostupný; seznam dobrovolníků se fail-closed nenačte.",
            });
          }
          const users = Array.isArray(upstream.data?.users)
            ? upstream.data.users : null;
          if (!upstream.data?.ok || !users) {
            return fail(res, 502, "volunteers_backend_bad_response", {
              message: "Backend Bezpečně se Samem nevrátil seznam dobrovolníků.",
            });
          }
          const normalizedQuery = normalizeSearchText(query);
          const matched = users
            .filter((u) => u && typeof u === "object" &&
              volunteerSubjectId(u))
            .filter((u) => volunteerMatchesQuery(u, normalizedQuery))
            .sort((a, b) => String(
              volunteerDisplayName(a) || volunteerEmailOf(a) || "")
              .localeCompare(String(
                volunteerDisplayName(b) || volunteerEmailOf(b) || ""),
                "cs"));
          const page = matched.slice(offset, offset + limit);
          const nowMs = Date.now();
          const takenNames = activeAgentNameSet();
          const volunteers = new Array(page.length);
          let cursor = 0;
          const verifyOne = async () => {
            while (cursor < page.length) {
              const index = cursor++;
              const user = page[index];
              const subjectId = volunteerSubjectId(user);
              const email = volunteerEmailOf(user);
              const listReasons =
                volunteerListIneligibilityReasons(user);
              let presetScopes = [];
              let verifiedUpstream = false;
              let meRole = null;
              const reasons = [...listReasons];
              try {
                const me = await samVolunteerFetch("me", "GET", null, {
                  "x-volunteer-user-id": subjectId,
                });
                const meEmail = typeof me.data?.email === "string"
                  ? me.data.email.trim().toLowerCase() : null;
                if (me.data?.ok && meEmail && meEmail === email) {
                  verifiedUpstream = true;
                  meRole = typeof me.data.role === "string"
                    ? me.data.role : null;
                  presetScopes = volunteerPresetScopes(
                    Array.isArray(me.data.permissions)
                      ? me.data.permissions : []);
                  // Upstream "me" je autorita způsobilosti:
                  // prošel-li, důvody ze seznamu (role,
                  // e-smlouva) už neplatí.
                  reasons.length = 0;
                  if (!presetScopes.length) {
                    reasons.push(
                      "Role nemá žádné oprávnění pro konektor (prázdný preset).");
                  }
                } else if (me.data?.ok) {
                  reasons.push(
                    "E-mail v seznamu nesedí s ověřeným účtem.");
                } else {
                  reasons.push(
                    "Upstream ověření role, e-smlouvy a školení neprošlo.");
                }
              } catch {
                reasons.push(
                  "Upstream ověření způsobilosti není dostupné.");
              }
              const approvalRow = latestOnboardingApproval(
                db, subjectId);
              const tokenRows = db.prepare(
                `SELECT revoked_at, expires_at FROM agent_tokens
                  WHERE subject_type = 'volunteer' AND subject_id = ?`,
              ).all(subjectId);
              volunteers[index] = {
                id: subjectId,
                subjectId,
                name: volunteerDisplayName(user),
                email,
                emailVerified: typeof user.emailVerified === "boolean"
                  ? user.emailVerified : null,
                role: meRole || volunteerRoleOf(user),
                agreement: volunteerAgreementOf(user),
                training: volunteerTrainingOf(user),
                messageOptIn: volunteerOptedIn(db, subjectId),
                approval: approvalRow ? {
                  id: Number(approvalRow.id),
                  status: onboardingApprovalView(approvalRow, nowMs)
                    .status,
                  clientLabel: approvalRow.client_label || "Muse",
                  expiresAt: approvalRow.expires_at,
                } : null,
                tokens: {
                  total: tokenRows.length,
                  active: tokenRows.filter((t) => !t.revoked_at &&
                    Date.parse(t.expires_at) > nowMs).length,
                },
                suggestedAgentName: (() => {
                  const suggested = generateAgentName({
                    displayName: volunteerDisplayName(user),
                    email, clientLabel: "Muse",
                    taken: takenNames,
                  });
                  takenNames.add(suggested);
                  return suggested;
                })(),
                eligible: verifiedUpstream && !reasons.length,
                ineligibilityReasons: [...new Set(reasons)],
                presetScopes,
                verifiedUpstream,
              };
            }
          };
          await Promise.all(Array.from(
            { length: Math.min(5, page.length) }, verifyOne));
          audit("agent_volunteers_listed", {
            productId: SAM_PRODUCT_ID,
            detail: { actor: auth.email, count: volunteers.length,
              total: matched.length, queryLength: query.length,
              limit, offset },
          });
          return sendJson(res, 200, {
            ok: true, volunteers, total: matched.length,
            limit, offset,
          });
        }
        // ---- Detail osoby (1.20.20): schválení, tokeny,
        // opt-in, zprávy (jen metadata) a audit historie
        // osoby. Jen neomezený admin session (brána výše).
        if (seg[2] === "agent-people") {
          if (method !== "GET" || seg.length !== 4 ||
              !/^\d{1,18}$/.test(seg[3])) {
            return fail(res, 404, "unknown_person");
          }
          const subjectId = seg[3];
          const approvals = db.prepare(
            `SELECT * FROM agent_onboarding_approvals
              WHERE subject_id = ? ORDER BY id DESC LIMIT 20`,
          ).all(subjectId);
          const tokens = db.prepare(
            `SELECT * FROM agent_tokens
              WHERE subject_type = 'volunteer' AND subject_id = ?
              ORDER BY id DESC LIMIT 50`,
          ).all(subjectId);
          const optinRow = db.prepare(
            "SELECT * FROM agent_message_optins WHERE subject_id = ?",
          ).get(subjectId) ?? null;
          const messageRows = db.prepare(
            `SELECT * FROM agent_messages
              WHERE recipient_subject_id = ?
              ORDER BY id DESC LIMIT 50`,
          ).all(subjectId);
          // Základní údaje ze seznamu rolí, když je backend
          // propojený; bez něj detail ukáže lokální záznamy
          // a poctivě řekne, že upstream údaje chybí.
          let upstreamPerson = null;
          let upstreamNote = null;
          if (volunteersConfigured) {
            try {
              const roles = await samVolunteerFetch("roles", "GET");
              const found = Array.isArray(roles.data?.users)
                ? roles.data.users.find(
                    (u) => volunteerSubjectId(u) === subjectId)
                : null;
              if (found) {
                upstreamPerson = {
                  name: volunteerDisplayName(found),
                  email: volunteerEmailOf(found),
                  emailVerified:
                    typeof found.emailVerified === "boolean"
                      ? found.emailVerified : null,
                  role: volunteerRoleOf(found),
                  agreement: volunteerAgreementOf(found),
                  training: volunteerTrainingOf(found),
                };
              }
            } catch {
              upstreamNote =
                "Backend Bezpečně se Samem není dostupný; údaje o roli, e-smlouvě a školení nejsou ověřené.";
            }
          } else {
            upstreamNote =
              "Backend Bezpečně se Samem není propojený; údaje o roli, e-smlouvě a školení nejsou ověřené.";
          }
          if (!approvals.length && !tokens.length && !optinRow &&
              !messageRows.length && !upstreamPerson) {
            return fail(res, 404, "unknown_person", {
              message: "Osoba nemá v Controlu žádné záznamy konektoru a v seznamu dobrovolníků není.",
            });
          }
          const email = upstreamPerson?.email ||
            approvals[0]?.subject_email || tokens[0]?.subject_email ||
            optinRow?.subject_email || null;
          const latestApproval = approvals[0] ?? null;
          const selfTokens = tokens.filter((t) => t.self_service);
          const firstUsed = tokens
            .map((t) => t.last_used_at).filter(Boolean).sort()[0] ??
            null;
          const approvalIds = new Set(
            approvals.map((a) => Number(a.id)));
          const tokenIds = new Set(tokens.map((t) => Number(t.id)));
          const auditHistory = db.prepare(
            `SELECT * FROM audit WHERE action LIKE 'agent_%'
              ORDER BY id DESC LIMIT 1000`,
          ).all().filter((row) => {
            let detail;
            try { detail = JSON.parse(row.detail_json || "{}"); }
            catch { return false; }
            return String(detail.subjectId ?? "") === subjectId ||
              String(detail.recipientSubjectId ?? "") === subjectId ||
              approvalIds.has(Number(detail.approvalId)) ||
              tokenIds.has(Number(detail.tokenId)) ||
              tokenIds.has(Number(detail.fromTokenId));
          }).slice(0, 100).map((row) => {
            let detail = {};
            try { detail = JSON.parse(row.detail_json || "{}"); }
            catch { detail = {}; }
            const clean = sanitizeAuditDetail(detail);
            // Historie bez těl zpráv a bez tajemství.
            delete clean.body;
            delete clean.replyBody;
            return {
              id: Number(row.id), action: row.action,
              productId: row.product_id, createdAt: row.created_at,
              detail: clean,
            };
          });
          audit("agent_person_detail_viewed", {
            productId: SAM_PRODUCT_ID,
            detail: { actor: auth.email, subjectId },
          });
          return sendJson(res, 200, {
            ok: true,
            person: {
              subjectId, email,
              name: upstreamPerson?.name ?? null,
              role: upstreamPerson?.role ??
                latestApproval?.role_at_approval ?? null,
              emailVerified: upstreamPerson?.emailVerified ?? null,
              agreement: upstreamPerson?.agreement ?? null,
              training: upstreamPerson?.training ?? null,
              upstreamNote,
              messageOptIn: Boolean(optinRow?.opted_in),
              optInUpdatedAt: optinRow?.updated_at ?? null,
              onboarding: {
                approved: Boolean(latestApproval &&
                  onboardingApprovalView(latestApproval).status ===
                    "active"),
                approvalStatus: latestApproval
                  ? onboardingApprovalView(latestApproval).status
                  : null,
                tokenIssued: selfTokens.length > 0,
                firstUsedAt: firstUsed,
              },
            },
            approvals: approvals.map(
              (a) => onboardingApprovalView(a)),
            tokens: tokens.map((t) => agentTokenView(t)),
            messages: messageRows.map((m) => ({
              id: Number(m.id), subject: m.subject,
              status: m.status === "closed" ? "closed"
                : Date.parse(m.expires_at) <= Date.now()
                  ? "expired" : m.status,
              priority: m.priority, senderActor: m.sender_actor,
              productId: m.product_id, createdAt: m.created_at,
              expiresAt: m.expires_at, deliveredAt: m.delivered_at,
              readAt: m.read_at, answeredAt: m.answered_at,
              closedAt: m.closed_at,
            })),
            audit: auditHistory,
          });
        }
        // ---- Odeslání zprávy z detailu osoby (1.20.20):
        // jen neomezený admin session (brána výše), jen
        // dobrovolníkovi s opt-inem, limity jako existující
        // schránka, audit bez předmětu i těla zprávy.
        if (seg[2] === "agent-messages" && method === "POST" &&
            seg.length === 3) {
          const msgBody = await readBody(req).catch(() => null);
          if (!isPlainObject(msgBody)) {
            return fail(res, 400, "invalid_body");
          }
          if (msgBody.confirm !== true) {
            return fail(res, 409, "confirm_required", {
              message: "Odeslání zprávy do schránky dobrovolníka vyžaduje výslovné potvrzení.",
            });
          }
          const input = validateMessageInput({
            subject: msgBody.subject, body: msgBody.body,
            priority: msgBody.priority,
            recipientSubjectId: msgBody.recipientSubjectId ??
              msgBody.subjectId,
            expiresDays: msgBody.expiresDays,
          });
          if (input.error) return fail(res, 400, input.error);
          if (!input.recipientSubjectId) {
            return fail(res, 400, "recipient_required", {
              message: "Zpráva z detailu osoby patří konkrétnímu dobrovolníkovi, ne roli.",
            });
          }
          if (!volunteerOptedIn(db, input.recipientSubjectId)) {
            audit("agent_message_denied", {
              productId: SAM_PRODUCT_ID,
              detail: { actor: auth.email,
                subjectId: input.recipientSubjectId,
                rule: "recipient_not_opted_in", via: "admin_detail" },
            });
            return fail(res, 403, "recipient_not_opted_in", {
              message: "Dobrovolník nemá zapnutý opt-in schránky zpráv; zprávu mu poslat nejde.",
            });
          }
          const optin = db.prepare(
            "SELECT subject_email FROM agent_message_optins WHERE subject_id = ?",
          ).get(input.recipientSubjectId);
          const expiresAt = new Date(
            Date.now() + input.expiresDays * 86_400_000).toISOString();
          const info = db.prepare(
            `INSERT INTO agent_messages
               (sender_token_id, sender_actor, recipient_subject_id,
                recipient_email, recipient_role, product_id, subject,
                body, priority, status, expires_at, created_at)
             VALUES (NULL, ?, ?, ?, NULL, ?, ?, ?, ?, 'new', ?, ?)`,
          ).run(auth.email, input.recipientSubjectId,
            optin?.subject_email ?? null, SAM_PRODUCT_ID,
            input.subject, input.body, input.priority,
            expiresAt, nowIso());
          const created = db.prepare(
            "SELECT * FROM agent_messages WHERE id = ?",
          ).get(Number(info.lastInsertRowid));
          audit("agent_message_sent", {
            productId: SAM_PRODUCT_ID,
            detail: { actor: auth.email, via: "admin_detail",
              messageId: Number(created.id),
              subjectId: input.recipientSubjectId,
              recipientSubjectId: input.recipientSubjectId,
              priority: input.priority },
          });
          return sendJson(res, 201, {
            ok: true, message: messageView(created),
          });
        }
        if (seg[2] === "agent-message-optins") {
          if (method === "GET" && seg.length === 3) {
            const rows = db.prepare(
              "SELECT * FROM agent_message_optins ORDER BY subject_id",
            ).all().map((r) => ({
              subjectId: r.subject_id, subjectEmail: r.subject_email,
              optedIn: Boolean(r.opted_in), updatedBy: r.updated_by,
              updatedAt: r.updated_at,
            }));
            return sendJson(res, 200, { ok: true, optins: rows });
          }
          if (method === "POST" && seg.length === 3) {
            const optBody = await readBody(req);
            if (!isPlainObject(optBody)) {
              return fail(res, 400, "invalid_body");
            }
            const subjectId = optBody.subjectId == null
              ? "" : String(optBody.subjectId).trim();
            if (!/^\d{1,18}$/.test(subjectId) ||
                typeof optBody.optedIn !== "boolean") {
              return fail(res, 400, "invalid_optin");
            }
            const email = typeof optBody.subjectEmail === "string" &&
                optBody.subjectEmail.trim()
              ? optBody.subjectEmail.trim().toLowerCase() : null;
            if (email !== null &&
                (email.length > 254 ||
                 !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
              return fail(res, 400, "invalid_subject_email");
            }
            db.prepare(
              `INSERT INTO agent_message_optins
                 (subject_id, subject_email, opted_in, updated_by,
                  updated_at)
               VALUES (?, ?, ?, ?, ?)
               ON CONFLICT(subject_id) DO UPDATE SET
                 subject_email = COALESCE(excluded.subject_email,
                   agent_message_optins.subject_email),
                 opted_in = excluded.opted_in,
                 updated_by = excluded.updated_by,
                 updated_at = excluded.updated_at`,
            ).run(subjectId, email, optBody.optedIn ? 1 : 0,
              auth.email, nowIso());
            audit("agent_message_optin_updated", {
              productId: SAM_PRODUCT_ID,
              detail: { actor: auth.email, subjectId,
                optedIn: optBody.optedIn },
            });
            return sendJson(res, 200, { ok: true, subjectId,
              optedIn: optBody.optedIn });
          }
          return fail(res, 404, "not_found");
        }
        // ---- Onboarding dobrovolníků (1.20.15): schválení
        // vydává jen neomezený admin přihlášený session —
        // agentní token Sofie ani nouzový token ne, aby si
        // konektor nemohl schvalovat další přístupy sám.
        // Admin vidí jen metadata tokenů, hodnotu nikdy.
        if (seg[2] === "agent-onboarding") {
          if (auth.kind !== "session" || auth.projectScope !== "all") {
            audit("agent_onboarding_denied", {
              productId: SAM_PRODUCT_ID,
              detail: { actor: auth.email ?? auth.actor ?? auth.kind,
                rule: "onboarding_unlimited_session_only" },
            });
            return fail(res, 403, "onboarding_unlimited_only", {
              message: "Onboarding dobrovolníků schvaluje jen neomezený administrátor přihlášený e-mailem a heslem.",
            });
          }
          const approvalWithTokens = (row) => ({
            ...onboardingApprovalView(row),
            tokens: db.prepare(
              `SELECT * FROM agent_tokens
                WHERE subject_type = 'volunteer' AND subject_id = ?
                  AND self_service = 1
                ORDER BY id DESC LIMIT 5`,
            ).all(row.subject_id).map((t) => agentTokenView(t)),
          });
          if (method === "GET" && seg.length === 3) {
            const rows = db.prepare(
              "SELECT * FROM agent_onboarding_approvals ORDER BY id DESC LIMIT 100",
            ).all();
            return sendJson(res, 200, {
              ok: true,
              approvals: rows.map(approvalWithTokens),
              volunteerScopes: AGENT_SCOPES.filter(
                (sc) => !VOLUNTEER_FORBIDDEN_SCOPES.includes(sc)),
            });
          }
          const onbBody = await readBody(req).catch(() => null);
          if (!isPlainObject(onbBody)) return fail(res, 400, "invalid_body");
          if (method === "POST" && seg.length === 3) {
            // Účet, role a oprávnění se ověří upstream ještě
            // před schválením; bez backendu fail-closed.
            const subjectId0 = onbBody.subjectId == null
              ? "" : String(onbBody.subjectId).trim();
            if (!volunteersConfigured) {
              return fail(res, 503, "volunteers_not_configured", {
                message: "Onboarding nejde schválit: backend Sama není propojený, účet nejde ověřit.",
              });
            }
            let upstream;
            try {
              upstream = await samVolunteerFetch("me", "GET", null, {
                "x-volunteer-user-id": subjectId0,
              });
            } catch {
              return fail(res, 502, "volunteers_backend_unreachable");
            }
            const upstreamEmail = typeof upstream.data?.email === "string"
              ? upstream.data.email.trim().toLowerCase() : null;
            const askedEmail = typeof onbBody.subjectEmail === "string"
              ? onbBody.subjectEmail.trim().toLowerCase() : "";
            if (!upstream.data?.ok || upstreamEmail !== askedEmail) {
              audit("agent_onboarding_denied", {
                productId: SAM_PRODUCT_ID,
                detail: { actor: auth.email, subjectId: subjectId0,
                  rule: "volunteer_not_verified" },
              });
              return fail(res, 400, "volunteer_not_verified", {
                message: "Účet dobrovolníka se nepodařilo ověřit: ID a e-mail musí patřit aktivnímu dobrovolníkovi s rolí, e-smlouvou a školením.",
              });
            }
            const permissions = Array.isArray(upstream.data.permissions)
              ? upstream.data.permissions : [];
            const presetScopes = volunteerPresetScopes(permissions);
            const input = validateOnboardingApprovalInput(onbBody, {
              presetScopes, samProductId: SAM_PRODUCT_ID,
            });
            if (input.error) {
              audit("agent_onboarding_denied", {
                productId: SAM_PRODUCT_ID,
                detail: { actor: auth.email, subjectId: subjectId0,
                  rule: input.error },
              });
              return fail(res,
                input.error === "confirm_required" ? 409 : 400,
                input.error,
                AGENT_NAME_ERROR_MESSAGES[input.error]
                  ? { message: AGENT_NAME_ERROR_MESSAGES[input.error] }
                  : {});
            }
            const takenNames = activeAgentNameSet({
              excludeApprovalSubjectId: input.subjectId,
            });
            const agentName = input.agentName || generateAgentName({
              displayName: volunteerDisplayName(upstream.data),
              email: input.subjectEmail,
              clientLabel: input.clientLabel,
              taken: takenNames,
            });
            if (input.agentName && takenNames.has(agentName)) {
              audit("agent_onboarding_denied", {
                productId: SAM_PRODUCT_ID,
                detail: { actor: auth.email,
                  subjectId: input.subjectId,
                  rule: "agent_name_taken", agentName },
              });
              return fail(res, 409, "agent_name_taken", {
                message: AGENT_NAME_ERROR_MESSAGES.agent_name_taken,
              });
            }
            const expiresAt = new Date(
              Date.now() + input.approvalDays * 86_400_000).toISOString();
            // Jedno aktivní schválení na dobrovolníka: nové
            // nahrazuje předchozí (staré se zneplatní, token
            // vydaný pod ním se zneplatní také).
            db.exec("BEGIN");
            try {
              const prior = db.prepare(
                `SELECT * FROM agent_onboarding_approvals
                  WHERE subject_id = ? AND revoked_at IS NULL
                    AND expires_at > ?`,
              ).all(input.subjectId, nowIso());
              for (const old of prior) {
                db.prepare(
                  `UPDATE agent_onboarding_approvals
                      SET revoked_at = ?, revoked_by = ? WHERE id = ?`,
                ).run(nowIso(), auth.email, old.id);
                db.prepare(
                  `UPDATE agent_tokens SET revoked_at = ?
                    WHERE onboarding_approval_id = ?
                      AND revoked_at IS NULL`,
                ).run(nowIso(), old.id);
              }
              var info = db.prepare(
                `INSERT INTO agent_onboarding_approvals
                   (subject_id, subject_email, role_at_approval,
                    max_scopes_json, project_id, max_token_days,
                    expires_at, issued_by, created_at, client_label,
                    agent_name)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              ).run(input.subjectId, input.subjectEmail,
                upstream.data.role ?? null,
                JSON.stringify(input.maxScopes), SAM_PRODUCT_ID,
                input.maxTokenDays, expiresAt, auth.email, nowIso(),
                input.clientLabel, agentName);
              db.exec("COMMIT");
            } catch (err) {
              db.exec("ROLLBACK");
              throw err;
            }
            const row = db.prepare(
              "SELECT * FROM agent_onboarding_approvals WHERE id = ?",
            ).get(Number(info.lastInsertRowid));
            audit("agent_onboarding_approved", {
              productId: SAM_PRODUCT_ID,
              detail: { actor: auth.email,
                approvalId: Number(row.id),
                subjectId: input.subjectId,
                subjectEmail: input.subjectEmail,
                role: upstream.data.role ?? null,
                maxScopes: input.maxScopes,
                maxTokenDays: input.maxTokenDays, expiresAt,
                clientLabel: input.clientLabel, agentName },
            });
            return sendJson(res, 201, {
              ok: true, approval: approvalWithTokens(row),
              presetScopes,
            });
          }
          if (method === "POST" && seg.length === 5 &&
              seg[4] === "revoke") {
            if (onbBody.confirm !== true) {
              return fail(res, 409, "confirm_required");
            }
            const id = Number(seg[3]);
            const row = Number.isInteger(id)
              ? db.prepare(
                  "SELECT * FROM agent_onboarding_approvals WHERE id = ?",
                ).get(id) : null;
            if (!row) return fail(res, 404, "unknown_onboarding_approval");
            if (row.revoked_at) {
              return fail(res, 409, "onboarding_already_revoked");
            }
            // Zneplatnění schválení okamžitě zneplatní i
            // samoobslužný token vydaný pod ním.
            db.exec("BEGIN");
            try {
              db.prepare(
                `UPDATE agent_onboarding_approvals
                    SET revoked_at = ?, revoked_by = ? WHERE id = ?`,
              ).run(nowIso(), auth.email, row.id);
              var revokedTokens = db.prepare(
                `UPDATE agent_tokens SET revoked_at = ?
                  WHERE onboarding_approval_id = ?
                    AND revoked_at IS NULL`,
              ).run(nowIso(), row.id);
              db.exec("COMMIT");
            } catch (err) {
              db.exec("ROLLBACK");
              throw err;
            }
            audit("agent_onboarding_revoked", {
              productId: SAM_PRODUCT_ID,
              detail: { actor: auth.email, approvalId: Number(row.id),
                subjectId: row.subject_id,
                subjectEmail: row.subject_email,
                revokedTokens: Number(revokedTokens.changes ?? 0) },
            });
            const updated = db.prepare(
              "SELECT * FROM agent_onboarding_approvals WHERE id = ?",
            ).get(row.id);
            return sendJson(res, 200, {
              ok: true, approval: approvalWithTokens(updated),
            });
          }
          return fail(res, 404, "not_found");
        }
        // agent-tokens
        if (method === "GET" && seg.length === 3) {
          const rows = db.prepare(
            "SELECT * FROM agent_tokens ORDER BY id DESC",
          ).all();
          const activeNameCounts = new Map();
          for (const r of rows) {
            const view = agentTokenView(r);
            if (view.status === "active" && r.name) {
              activeNameCounts.set(r.name,
                (activeNameCounts.get(r.name) ?? 0) + 1);
            }
          }
          return sendJson(res, 200, {
            ok: true, agentTokens: rows.map((r) => agentTokenView(r)),
            scopes: AGENT_SCOPES,
            duplicateActiveNames: [...activeNameCounts.entries()]
              .filter(([, count]) => count > 1)
              .map(([name, count]) => ({ name, count })),
          });
        }
        const body = await readBody(req);
        if (!isPlainObject(body)) return fail(res, 400, "invalid_body");
        if (method === "POST" && seg.length === 3) {
          const input = validateAgentTokenInput(body, {
            samProductId: SAM_PRODUCT_ID,
          });
          if (input.error) {
            return fail(res, 400, input.error,
              AGENT_NAME_ERROR_MESSAGES[input.error]
                ? { message: AGENT_NAME_ERROR_MESSAGES[input.error] }
                : {});
          }
          for (const pid of input.projectIds) {
            if (!getProduct(pid)) {
              return fail(res, 400, "unknown_product", { productId: pid });
            }
          }
          if (input.subjectType === "volunteer") {
            // Token se váže na konkrétního člověka: překlep
            // v ID/e-mailu by ho vydal někomu jinému. Účet se
            // proto ověří upstream ještě před vydáním a bez
            // propojení backendu se dobrovolnický token
            // nevydává (fail-closed).
            if (!volunteersConfigured) {
              return fail(res, 503, "volunteers_not_configured", {
                message: "Dobrovolnický token nejde vydat: backend Sama není propojený, účet nejde ověřit.",
              });
            }
            let upstream;
            try {
              upstream = await samVolunteerFetch("me", "GET", null, {
                "x-volunteer-user-id": String(input.subjectId),
              });
            } catch {
              return fail(res, 502, "volunteers_backend_unreachable");
            }
            const upstreamEmail = typeof upstream.data?.email === "string"
              ? upstream.data.email.trim().toLowerCase() : null;
            if (!upstream.data?.ok ||
                upstreamEmail !== input.subjectEmail) {
              return fail(res, 400, "volunteer_not_verified", {
                message: "Účet dobrovolníka se nepodařilo ověřit: ID a e-mail musí patřit aktivnímu dobrovolníkovi.",
              });
            }
            input.volunteerDisplayName =
              volunteerDisplayName(upstream.data);
          }
          const takenNames = activeAgentNameSet();
          const agentName = input.name || (input.subjectType === "agent"
            ? (input.clientLabel === "Muse" ? "sofie"
              : generateAgentName({ displayName: "sofie",
                  clientLabel: input.clientLabel, taken: takenNames }))
            : generateAgentName({
                displayName: input.volunteerDisplayName,
                email: input.subjectEmail,
                clientLabel: input.clientLabel, taken: takenNames,
              }));
          if (takenNames.has(agentName)) {
            audit("agent_token_denied", {
              detail: { actor: auth.email, rule: "agent_name_taken",
                agentName, subjectType: input.subjectType,
                subjectId: input.subjectId },
            });
            return fail(res, 409, "agent_name_taken", {
              message: AGENT_NAME_ERROR_MESSAGES.agent_name_taken,
            });
          }
          const created = createAgentTokenValue();
          const expiresAt = new Date(
            Date.now() + input.expiresDays * 86_400_000).toISOString();
          // Transakční pojistka unikátnosti názvu: kontrola
          // a vložení v jedné transakci. Částečný unikátní
          // index by spadl na historických duplicitách
          // a rozbil rotaci (starý token zůstává aktivní),
          // proto se nepoužívá.
          db.exec("BEGIN IMMEDIATE");
          try {
            if (activeAgentNameSet().has(agentName)) {
              db.exec("ROLLBACK");
              audit("agent_token_denied", {
                detail: { actor: auth.email,
                  rule: "agent_name_taken", agentName,
                  subjectType: input.subjectType,
                  subjectId: input.subjectId },
              });
              return fail(res, 409, "agent_name_taken", {
                message: AGENT_NAME_ERROR_MESSAGES.agent_name_taken,
              });
            }
            var info = db.prepare(
            `INSERT INTO agent_tokens
               (name, subject_type, subject_id, subject_email,
                token_prefix, token_hash, scopes_json, project_scope,
                project_ids_json, expires_at, created_by, created_at,
                client_label)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(agentName, input.subjectType, input.subjectId,
            input.subjectEmail, created.prefix, created.hash,
            JSON.stringify(input.scopes), input.projectScope,
            JSON.stringify(input.projectIds), expiresAt,
            auth.email, nowIso(), input.clientLabel);
            db.exec("COMMIT");
          } catch (err) {
            try { db.exec("ROLLBACK"); } catch { /* už uzavřená */ }
            throw err;
          }
          const row = db.prepare(
            "SELECT * FROM agent_tokens WHERE id = ?",
          ).get(Number(info.lastInsertRowid));
          audit("agent_token_created", {
            detail: { actor: auth.email, tokenId: Number(row.id),
              prefix: row.token_prefix, name: agentName,
              agentName,
              subjectType: input.subjectType,
              subjectId: input.subjectId,
              subjectEmail: input.subjectEmail,
              clientLabel: input.clientLabel,
              scopes: input.scopes, projectScope: input.projectScope,
              projectIds: input.projectIds, expiresAt },
          });
          return sendJson(res, 201, {
            ok: true, agentToken: agentTokenView(row),
            agentTokenValue: created.value,
            warning: "Hodnota tokenu se ukazuje právě jednou. Vložte ji jen do bezpečného připojovacího odkazu Muse, nikdy do chatu, Notionu ani Gitu.",
          });
        }
        if (method === "POST" && seg.length === 5 &&
            ["revoke", "rotate"].includes(seg[4])) {
          const id = Number(seg[3]);
          const row = Number.isInteger(id)
            ? db.prepare("SELECT * FROM agent_tokens WHERE id = ?")
              .get(id) : null;
          if (!row) return fail(res, 404, "unknown_agent_token");
          if (body.confirm !== true) {
            return fail(res, 409, "confirm_required", {
              message: "Rotace i zneplatnění agentního tokenu vyžadují výslovné potvrzení.",
            });
          }
          if (seg[4] === "revoke") {
            if (row.revoked_at) {
              return fail(res, 409, "agent_token_already_revoked");
            }
            db.prepare(
              "UPDATE agent_tokens SET revoked_at = ? WHERE id = ?",
            ).run(nowIso(), row.id);
            audit("agent_token_revoked", {
              detail: { actor: auth.email, tokenId: Number(row.id),
                prefix: row.token_prefix, name: row.name,
                subjectId: row.subject_id,
                clientLabel: row.client_label || "Muse" },
            });
            const updated = db.prepare(
              "SELECT * FROM agent_tokens WHERE id = ?",
            ).get(row.id);
            return sendJson(res, 200, {
              ok: true, agentToken: agentTokenView(updated),
            });
          }
          // Zneplatněný ani vypršelý token rotace neoživí:
          // nový přístup se vydává vědomě jako nový token
          // s čerstvým posouzením scopes, projektů a subjektu.
          if (row.revoked_at) {
            return fail(res, 409, "agent_token_already_revoked");
          }
          if (Date.parse(row.expires_at) <= Date.now()) {
            return fail(res, 409, "agent_token_expired");
          }
          // Rotace bez výpadku: nový token se stejným subjektem,
          // scopes a projekty, čerstvá expirace; starý platí do
          // výslovného zneplatnění po přepojení konektoru.
          // Scopes/projekty se kopírují jen přes whitelist.
          const created = createAgentTokenValue();
          const spanMs = Math.min(Math.max(
            Date.parse(row.expires_at) - Date.parse(row.created_at),
            86_400_000), 365 * 86_400_000);
          const expiresAt = new Date(Date.now() + spanMs).toISOString();
          const info = db.prepare(
            `INSERT INTO agent_tokens
               (name, subject_type, subject_id, subject_email,
                token_prefix, token_hash, scopes_json, project_scope,
                project_ids_json, expires_at, created_by, created_at,
                client_label)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(row.name, row.subject_type, row.subject_id,
            row.subject_email, created.prefix, created.hash,
            JSON.stringify(agentTokenScopes(row)), row.project_scope,
            JSON.stringify(agentTokenProjects(row)),
            expiresAt, auth.email, nowIso(),
            row.client_label || "Muse");
          const fresh = db.prepare(
            "SELECT * FROM agent_tokens WHERE id = ?",
          ).get(Number(info.lastInsertRowid));
          audit("agent_token_rotated", {
            detail: { actor: auth.email, fromTokenId: Number(row.id),
              tokenId: Number(fresh.id), prefix: fresh.token_prefix,
              name: row.name, subjectId: row.subject_id,
              clientLabel: row.client_label || "Muse" },
          });
          return sendJson(res, 201, {
            ok: true, agentToken: agentTokenView(fresh),
            agentTokenValue: created.value,
            warning: "Nový token se ukazuje právě jednou. Po přepojení konektoru starý token zneplatněte.",
          });
        }
        return fail(res, 404, "not_found");
      }

      // ---- Účet administrátora (15. 12. 2026): změna hesla,
      // seznam vlastních session a odhlášení ostatních session.
      // Jen pro session přihlášeného administrátora — nouzový
      // x-control-admin-token tu nestačí (nemá vlastní účet ani
      // heslo). Mutace už prošly CSRF + same-site kontrolou
      // v requireAdmin výše. Heslo se nikdy neloguje ani
      // nezapisuje do auditu; tokeny session se nevracejí.
      if (seg[2] === "account") {
        if (auth.kind !== "session") {
          return fail(res, 403, "session_required", {
            message: "Účet administrátora je dostupný jen po přihlášení e-mailem a heslem, ne přes nouzový admin token.",
          });
        }
        const currentHash = sessionTokenHash(auth.sessionToken);
        if (method === "GET" && path === "/v1/admin/account/sessions") {
          deleteExpiredSessions(db);
          const rows = db
            .prepare(
              `SELECT token_hash, created_at, last_seen_at, expires_at
               FROM admin_sessions WHERE user_id = ?
               ORDER BY created_at DESC`,
            )
            .all(auth.userId);
          return sendJson(res, 200, {
            ok: true,
            email: auth.email,
            sessions: rows.map((r) => ({
              createdAt: r.created_at,
              lastSeenAt: r.last_seen_at,
              expiresAt: r.expires_at,
              current: r.token_hash === currentHash,
            })),
          });
        }
        if (method === "POST" && path === "/v1/admin/account/sessions/revoke-others") {
          await readBody(req).catch(() => ({}));
          const resDel = db
            .prepare("DELETE FROM admin_sessions WHERE user_id = ? AND token_hash != ?")
            .run(auth.userId, currentHash);
          const revoked = Number(resDel.changes ?? 0);
          audit("admin_sessions_revoked_others", {
            detail: { email: auth.email, revoked },
          });
          return sendJson(res, 200, { ok: true, revoked });
        }
        if (method === "POST" && path === "/v1/admin/account/password") {
          const body = await readBody(req).catch(() => null);
          if (!isPlainObject(body)) return fail(res, 400, "invalid_body");
          const currentPassword =
            typeof body.currentPassword === "string" ? body.currentPassword : "";
          const newPassword =
            typeof body.newPassword === "string" ? body.newPassword : "";
          const confirmPassword =
            typeof body.confirmPassword === "string" ? body.confirmPassword : "";
          if (!currentPassword || currentPassword.length > MAX_PASSWORD_LENGTH) {
            return fail(res, 400, "invalid_current_password");
          }
          const policy = passwordPolicyError(newPassword);
          if (policy) {
            return fail(res, 400, policy, {
              message: "Nové heslo musí mít aspoň 12 znaků.",
            });
          }
          if (confirmPassword !== newPassword) {
            return fail(res, 400, "password_confirmation_mismatch", {
              message: "Nové heslo a jeho potvrzení se neshodují.",
            });
          }
          if (newPassword === currentPassword) {
            return fail(res, 400, "password_unchanged", {
              message: "Nové heslo musí být jiné než současné.",
            });
          }
          const retryAfter = loginLockedFor(req, auth.email);
          if (retryAfter > 0) {
            return fail(res, 429, "too_many_attempts", { retryAfter }, {
              "retry-after": String(retryAfter),
            });
          }
          const user = db
            .prepare("SELECT * FROM admin_users WHERE id = ?")
            .get(auth.userId);
          const currentOk = user
            ? await verifyPassword(currentPassword, user.password_hash)
            : false;
          if (!currentOk) {
            recordLoginFailure(req, auth.email);
            audit("admin_password_change_failed", { detail: { email: auth.email } });
            return fail(res, 401, "invalid_current_password", {
              message: "Současné heslo není správné.",
            });
          }
          clearLoginFailures(req, auth.email);
          const passwordHash = await hashPassword(newPassword);
          db.prepare(
            "UPDATE admin_users SET password_hash = ?, updated_at = ? WHERE id = ?",
          ).run(passwordHash, nowIso(), auth.userId);
          // Ostatní session končí hned; aktuální zůstává, aby
          // administrátor nemusel znovu přihlašovat právě tady.
          const resDel = db
            .prepare("DELETE FROM admin_sessions WHERE user_id = ? AND token_hash != ?")
            .run(auth.userId, currentHash);
          const revoked = Number(resDel.changes ?? 0);
          audit("admin_password_changed", {
            detail: { email: auth.email, revokedOthers: revoked },
          });
          return sendJson(res, 200, { ok: true, revokedOtherSessions: revoked });
        }
        return fail(res, 404, "not_found");
      }

      // ---- Oprávnění admin účtů per projekt (15. 12. 2026)
      // Spravuje jen účet se scope "all" (nebo nouzový token).
      // Omezený účet seznam účtů ani cizí oprávnění nevidí a
      // vlastní oprávnění si rozšířit nemůže. Poslední
      // neomezený účet nejde omezit (záchrana pak jen CLI).
      if (seg[2] === "admin-accounts") {
        if (auth.kind === "agent" && method !== "GET") {
          return agentAccountRoleDeny();
        }
        if (auth.projectScope !== "all") {
          return fail(res, 403, "project_access_denied", {
            message: "Oprávnění admin účtů spravuje jen neomezený administrátor.",
          });
        }
        if (method === "GET" && seg.length === 3) {
          const users = db.prepare(
            `SELECT id, email, project_scope, created_at, last_login_at
             FROM admin_users ORDER BY email`,
          ).all();
          return sendJson(res, 200, {
            ok: true,
            // Přehled rolí a oprávnění (etapa 2): pravdivý popis
            // modelů, které Control skutečně vynucuje. Role
            // dobrovolníků a účty uživatelů drží backend Sama,
            // tady se jen vysvětlují, nevytvářejí.
            roles: [
              {
                key: "admin_all", label: "Neomezený administrátor Controlu",
                description: "Všechny projekty, zakládání/úprava/archivace projektů, pozvánky a oprávnění admin účtů. Spravuje jen jiný neomezený administrátor; poslední neomezený nejde omezit.",
              },
              {
                key: "admin_restricted", label: "Omezený administrátor Controlu",
                description: "Jen přidělené projekty (server vynucuje při každém požadavku). Bez přiděleného projektu nevidí žádný projekt ani přes API. Nemůže zakládat projekty, zvát účty ani měnit oprávnění.",
              },
              {
                key: "volunteer", label: "Dobrovolník (projekt Bezpečně se Samem)",
                description: "Není administrátor Controlu. Pracovní plocha dobrovolníka jen podle role a individuálních oprávnění z backendu Sama; přepínače, licence ani admin účty nevidí. Žádná role neopravňuje ke kontaktu s dítětem.",
              },
              {
                key: "sam_user", label: "Uživatel Bezpečně se Samem",
                description: "Účet rodiče/dospělého v aplikaci; do Controlu nemá přístup. Dětské profily, hovory ani trezor se v Controlu nezobrazují.",
              },
            ],
            accounts: users.map((u) => {
              const access = getAdminProjectAccess(db, u.id);
              return {
                id: Number(u.id), email: u.email,
                projectScope: access.scope, projectIds: access.projectIds,
                createdAt: u.created_at, lastLoginAt: u.last_login_at,
              };
            }),
          });
        }
        if (method === "PUT" && seg.length === 5 && seg[4] === "project-access") {
          const targetId = Number(seg[3]);
          if (!Number.isInteger(targetId) || targetId < 1) {
            return fail(res, 404, "unknown_admin_account");
          }
          const body = await readBody(req).catch(() => null);
          if (!isPlainObject(body) ||
              !["all", "restricted"].includes(body.scope)) {
            return fail(res, 400, "invalid_project_scope");
          }
          const productIds = body.productIds ?? [];
          if (!Array.isArray(productIds) || productIds.length > 100 ||
              productIds.some((id) => !isValidProductId(id))) {
            return fail(res, 400, "invalid_product_ids");
          }
          const uniqueIds = [...new Set(productIds)];
          for (const id of uniqueIds) {
            if (!getProduct(id)) return fail(res, 400, "unknown_product", { productId: id });
          }
          const target = db.prepare("SELECT * FROM admin_users WHERE id = ?").get(targetId);
          if (!target) return fail(res, 404, "unknown_admin_account");
          if (auth.kind === "session" && auth.userId === targetId) {
            return fail(res, 403, "cannot_change_own_project_access", {
              message: "Vlastní oprávnění si změnit nemůžete; požádejte jiného neomezeného administrátora.",
            });
          }
          if (body.scope === "restricted" && target.project_scope !== "restricted") {
            const unrestricted = db.prepare(
              "SELECT COUNT(*) AS c FROM admin_users WHERE project_scope != 'restricted'",
            ).get().c;
            if (Number(unrestricted) <= 1) {
              return fail(res, 409, "last_unrestricted_admin", {
                message: "Poslední neomezený administrátor nejde omezit; nejdřív založte další neomezený účet.",
              });
            }
          }
          const access = setAdminProjectAccess(
            db, targetId, body.scope, uniqueIds, auth.actor,
          );
          audit("admin_project_access_updated", {
            detail: {
              actor: auth.actor, email: target.email,
              scope: access.scope, productIds: access.projectIds,
            },
          });
          return sendJson(res, 200, {
            ok: true,
            account: {
              id: targetId, email: target.email,
              projectScope: access.scope, projectIds: access.projectIds,
            },
          });
        }
        return fail(res, 404, "not_found");
      }


      // ---- Pozvánky admin účtů (etapa 2): místo CLI na serveru.
      // Vytváří/ruší jen neomezený administrátor přihlášený
      // session (nouzový token pozvánku nevytvoří). Token se
      // vrací právě jednou v odpovědi; v DB je jen hash, do
      // auditu se token ani hash nezapisuje. Výchozí oprávnění
      // pozvaného je omezené bez projektu (nejmenší přístup).
      if (seg[2] === "invites") {
        if (auth.kind === "agent" && method !== "GET") {
          return agentAccountRoleDeny();
        }
        if (auth.projectScope !== "all" || (auth.kind !== "session" && auth.kind !== "agent")) {
          return fail(res, 403, "project_access_denied", {
            message: "Pozvánky spravuje jen neomezený administrátor přihlášený e-mailem a heslem.",
          });
        }
        if (method === "GET" && seg.length === 3) {
          const rows = db.prepare(
            "SELECT * FROM admin_invites ORDER BY created_at DESC, id DESC LIMIT 200",
          ).all();
          return sendJson(res, 200, {
            ok: true, invites: rows.map(inviteView),
          });
        }
        if (method === "POST" && seg.length === 3) {
          const body = await readBody(req).catch(() => null);
          if (!isPlainObject(body)) return fail(res, 400, "invalid_body");
          const email = normalizeEmail(body.email);
          if (!isValidEmail(email)) return fail(res, 400, "invalid_email");
          const scope = body.scope ?? "restricted";
          if (!["all", "restricted"].includes(scope)) {
            return fail(res, 400, "invalid_project_scope");
          }
          if (scope === "all" && body.confirm !== true) {
            return fail(res, 409, "confirmation_required", {
              message: "Pozvání neomezeného administrátora vyžaduje výslovné potvrzení.",
            });
          }
          const productIds = body.productIds ?? [];
          if (!Array.isArray(productIds) || productIds.length > 100 ||
              productIds.some((id) => !isValidProductId(id))) {
            return fail(res, 400, "invalid_product_ids");
          }
          const uniqueIds = [...new Set(productIds)];
          for (const id of uniqueIds) {
            if (!getProduct(id)) {
              return fail(res, 400, "unknown_product", { productId: id });
            }
          }
          const hours = body.expiresInHours ?? 72;
          if (!Number.isInteger(hours) || hours < 1 || hours > 168) {
            return fail(res, 400, "invalid_expiry", {
              message: "Platnost pozvánky musí být 1–168 hodin.",
            });
          }
          if (getAdminUserByEmail(db, email)) {
            return fail(res, 409, "account_exists", {
              message: "Účet s tímto e-mailem už existuje; oprávnění mu změňte v admin účtech.",
            });
          }
          const { token, tokenHash } = createAdminInviteToken();
          const ts = nowIso();
          const expiresAt = new Date(Date.now() + hours * 3_600_000).toISOString();
          // Nová pozvánka na stejný e-mail nahrazuje starou:
          // starý odkaz přestává platit okamžitě.
          db.prepare(
            `INSERT INTO admin_invites
               (email, token_hash, project_scope, project_ids_json,
                invited_by, created_at, expires_at, accepted_at, revoked_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL)
             ON CONFLICT(email) DO UPDATE SET
               token_hash = excluded.token_hash,
               project_scope = excluded.project_scope,
               project_ids_json = excluded.project_ids_json,
               invited_by = excluded.invited_by,
               created_at = excluded.created_at,
               expires_at = excluded.expires_at,
               accepted_at = NULL, revoked_at = NULL`,
          ).run(email, tokenHash, scope,
            JSON.stringify(scope === "all" ? [] : uniqueIds),
            auth.actor, ts, expiresAt);
          const row = db.prepare(
            "SELECT * FROM admin_invites WHERE email = ?",
          ).get(email);
          audit("admin_invite_created", {
            detail: {
              actor: auth.actor, email, scope,
              projectIds: scope === "all" ? [] : uniqueIds, expiresAt,
            },
          });
          return sendJson(res, 201, {
            ok: true,
            invite: inviteView(row),
            // Právě jednou: UI z toho složí odkaz s fragmentem
            // a ukáže ho správci k předání důvěryhodnou cestou.
            inviteToken: token,
            invitePath: `admin#pozvanka=${token}`,
          });
        }
        if (method === "POST" && seg.length === 5 && seg[4] === "revoke") {
          await readBody(req).catch(() => ({}));
          const id = Number(seg[3]);
          const row = Number.isInteger(id)
            ? db.prepare("SELECT * FROM admin_invites WHERE id = ?").get(id)
            : null;
          if (!row) return fail(res, 404, "unknown_invite");
          if (inviteView(row).status !== "pending") {
            return fail(res, 409, "invite_not_pending", {
              message: "Zrušit jde jen čekající pozvánku.",
            });
          }
          db.prepare("UPDATE admin_invites SET revoked_at = ? WHERE id = ?")
            .run(nowIso(), row.id);
          audit("admin_invite_revoked", {
            detail: { actor: auth.actor, email: row.email },
          });
          const updated = db.prepare(
            "SELECT * FROM admin_invites WHERE id = ?",
          ).get(row.id);
          return sendJson(res, 200, { ok: true, invite: inviteView(updated) });
        }
        return fail(res, 404, "not_found");
      }

      // ---- Synthesis API klíče projektu (16. 12. 2026).
      // Seznam vidí člen projektu (jen prefix/scopes/stav),
      // vytváří/rotuje/zneplatňuje jen neomezený administrátor
      // přihlášený session. Hodnota se vrací právě jednou při
      // vytvoření/rotaci, v DB je jen hash; audit bez hodnoty.
      if (seg[2] === "projects" && seg.length >= 5 && seg[4] === "api-keys") {
        const productId = seg[3];
        const product = getProduct(productId);
        if (method === "GET" && seg.length === 5) {
          if (!requireProjectAccess(res, auth, productId, { allowArchived: true })) return;
          if (!product) return fail(res, 404, "unknown_product");
          const rows = db.prepare(
            "SELECT * FROM project_api_keys WHERE product_id = ? ORDER BY id DESC",
          ).all(productId);
          return sendJson(res, 200, { ok: true, apiKeys: rows.map(apiKeyView) });
        }
        if (!requireProjectAccess(res, auth, productId)) return;
        if (!product) return fail(res, 404, "unknown_product");
        if ((auth.kind !== "session" && auth.kind !== "agent") || auth.projectScope !== "all") {
          return fail(res, 403, "api_keys_unlimited_only", {
            message: "Synthesis API klíče projektu spravuje jen neomezený administrátor přihlášený e-mailem a heslem.",
          });
        }
        const body = await readBody(req);
        if (!isPlainObject(body)) return fail(res, 400, "invalid_body");
        if (method === "POST" && seg.length === 5) {
          const input = validateApiKeyInput(body);
          if (input.error) return fail(res, 400, input.error);
          const created = createApiKeyValue(input.environment);
          const info = db.prepare(
            `INSERT INTO project_api_keys
               (product_id, environment, name, key_prefix, key_hash,
                scopes_json, created_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(productId, input.environment, input.name, created.prefix,
            created.hash, JSON.stringify(input.scopes), auth.email, nowIso());
          const row = db.prepare(
            "SELECT * FROM project_api_keys WHERE id = ?",
          ).get(Number(info.lastInsertRowid));
          audit("api_key_created", {
            productId,
            detail: { keyId: Number(row.id), prefix: row.key_prefix,
              environment: input.environment, scopes: input.scopes,
              actor: auth.email },
          });
          return sendJson(res, 201, {
            ok: true, apiKey: apiKeyView(row), apiKeyValue: created.value,
            warning: "Hodnota klíče se ukazuje právě jednou. Vložte ji jen do serverového prostředí projektu, nikdy do APK, webového bundlu, chatu, Notionu ani Gitu.",
          });
        }
        if (method === "POST" && seg.length === 7 &&
            ["revoke", "rotate"].includes(seg[6])) {
          const keyId = Number(seg[5]);
          const row = Number.isInteger(keyId) ? db.prepare(
            "SELECT * FROM project_api_keys WHERE id = ? AND product_id = ?",
          ).get(keyId, productId) : null;
          if (!row) return fail(res, 404, "unknown_api_key");
          if (body.confirm !== true) {
            return fail(res, 409, "confirm_required", {
              message: "Rotace i zneplatnění API klíče vyžadují výslovné potvrzení.",
            });
          }
          if (seg[6] === "revoke") {
            if (row.revoked_at) return fail(res, 409, "api_key_already_revoked");
            db.prepare(
              "UPDATE project_api_keys SET revoked_at = ? WHERE id = ?",
            ).run(nowIso(), row.id);
            audit("api_key_revoked", {
              productId,
              detail: { keyId: Number(row.id), prefix: row.key_prefix,
                actor: auth.email },
            });
            const updated = db.prepare(
              "SELECT * FROM project_api_keys WHERE id = ?",
            ).get(row.id);
            return sendJson(res, 200, { ok: true, apiKey: apiKeyView(updated) });
          }
          // Zneplatněný klíč nejde rotovat: rotace by obešla
          // zneplatnění a znovu vytvořila platný klíč se
          // stejnými scopes. Nový klíč zakládá admin vědomě.
          if (row.revoked_at) {
            return fail(res, 409, "api_key_already_revoked", {
              message: "Zneplatněný API klíč nelze rotovat. Vytvořte nový klíč výslovně.",
            });
          }
          // Rotace bez výpadku: nový klíč se stejným prostředím
          // a scopes, starý zůstává platný do výslovného
          // zneplatnění po nasazení nového do prostředí projektu.
          // Uložené scopes/capabilities se kopírují jen přes
          // whitelist (poškozený řádek nic navíc nepřenese).
          const created = createApiKeyValue(row.environment);
          const info = db.prepare(
            `INSERT INTO project_api_keys
               (product_id, environment, name, key_prefix, key_hash,
                scopes_json, capabilities_json, created_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(productId, row.environment, row.name, created.prefix,
            created.hash, JSON.stringify(parseApiKeyScopes(row)),
            JSON.stringify(parseApiKeyCapabilities(row)),
            auth.email, nowIso());
          const fresh = db.prepare(
            "SELECT * FROM project_api_keys WHERE id = ?",
          ).get(Number(info.lastInsertRowid));
          audit("api_key_rotated", {
            productId,
            detail: { fromKeyId: Number(row.id), keyId: Number(fresh.id),
              prefix: fresh.key_prefix, actor: auth.email },
          });
          return sendJson(res, 201, {
            ok: true, apiKey: apiKeyView(fresh), apiKeyValue: created.value,
            warning: "Nový klíč se ukazuje právě jednou. Po vložení do serverového prostředí projektu starý klíč zneplatněte.",
          });
        }
        return fail(res, 404, "not_found");
      }

      // ---- Detail, úprava, archivace a členství projektu (etapa 2).
      // Úprava/archivace/obnovení jen neomezený administrátor;
      // detail a členství vidí i omezený člen projektu, ale
      // e-maily ostatních členů jen neomezený (nejmenší přístup).
      // Archivovaný projekt: detail/členství/historie čitelné,
      // otevření do ovládání a mutace odmítá requireProjectAccess.
      if (seg[2] === "projects" && seg.length >= 4 &&
          !["menus", "redirects"].includes(seg[4])) {
        const productId = seg[3];
        if (method === "GET" && seg.length === 4) {
          if (!requireProjectAccess(res, auth, productId, { allowArchived: true })) return;
          const product = getProduct(productId);
          if (!product) return fail(res, 404, "unknown_product");
          return sendJson(res, 200, {
            ok: true,
            product: { ...product, features: listFeatures(productId) },
          });
        }
        if (method === "GET" && seg.length === 5 && seg[4] === "members") {
          if (!requireProjectAccess(res, auth, productId, { allowArchived: true })) return;
          const product = getProduct(productId);
          if (!product) return fail(res, 404, "unknown_product");
          const users = db.prepare(
            `SELECT id, email, project_scope, created_at, last_login_at
             FROM admin_users ORDER BY email`,
          ).all();
          const members = users
            .map((u) => ({ user: u, access: getAdminProjectAccess(db, u.id) }))
            .filter(({ access }) =>
              access.scope === "all" ||
              (access.projectIds ?? []).includes(productId));
          const pendingInvites = db.prepare(
            "SELECT * FROM admin_invites WHERE accepted_at IS NULL AND revoked_at IS NULL",
          ).all().map(inviteView)
            .filter((i) => i.status === "pending" &&
              (i.projectScope === "all" || i.projectIds.includes(productId)));
          if (auth.projectScope !== "all") {
            return sendJson(res, 200, {
              ok: true, productId, restrictedView: true,
              memberCount: members.length,
              pendingInviteCount: pendingInvites.length,
              own: { email: auth.email, projectScope: auth.projectScope },
            });
          }
          return sendJson(res, 200, {
            ok: true, productId, restrictedView: false,
            members: members.map(({ user, access }) => ({
              id: Number(user.id), email: user.email,
              projectScope: access.scope,
              projectIds: access.projectIds,
              lastLoginAt: user.last_login_at,
            })),
            pendingInvites,
          });
        }
        if ((method === "PATCH" && seg.length === 4) ||
            (method === "POST" && seg.length === 5 &&
             ["archive", "restore", "activate"].includes(seg[4]))) {
          if (auth.projectScope !== "all") {
            return fail(res, 403, "project_access_denied", {
              message: "Projekt upravuje, archivuje a obnovuje jen neomezený administrátor.",
            });
          }
          const product = getProduct(productId);
          if (!product) return fail(res, 404, "unknown_product");
          const body = await readBody(req).catch(() => null);
          if (!isPlainObject(body)) return fail(res, 400, "invalid_body");
          if (method === "PATCH") {
            const hasName = Object.hasOwn(body, "name");
            const hasDescription = Object.hasOwn(body, "description");
            if (!hasName && !hasDescription) {
              return fail(res, 400, "nothing_to_update");
            }
            if (hasName && (typeof body.name !== "string" ||
                !body.name.trim() || body.name.length > 120)) {
              return fail(res, 400, "invalid_name");
            }
            if (hasDescription && (typeof body.description !== "string" ||
                body.description.length > 500)) {
              return fail(res, 400, "invalid_description", {
                message: "Popis projektu smí mít nejvýš 500 znaků.",
              });
            }
            const name = hasName ? body.name.trim() : product.name;
            const description = hasDescription
              ? body.description.trim() : product.description;
            db.prepare(
              "UPDATE products SET name = ?, description = ?, updated_at = ? WHERE product_id = ?",
            ).run(name, description, nowIso(), productId);
            audit("product_updated", {
              productId,
              detail: {
                actor: auth.actor,
                fields: [hasName && "name", hasDescription && "description"]
                  .filter(Boolean),
                name,
              },
            });
            return sendJson(res, 200, {
              ok: true,
              product: {
                ...getProduct(productId),
                features: listFeatures(productId),
              },
            });
          }
          if (seg[4] === "activate") {
            // Aktivace připraveného projektu = veřejné spuštění:
            // jen neomezený administrátor a výslovné potvrzení,
            // jinak 409 a nic se nemění.
            if (body.confirm !== true) {
              return fail(res, 409, "confirmation_required", {
                message: "Aktivace projektu vyžaduje výslovné potvrzení.",
              });
            }
            if (product.status !== "prepared") {
              return fail(res, 409, "project_not_prepared");
            }
            const ts = nowIso();
            db.prepare(
              `UPDATE products SET status = 'active', activated_at = ?, updated_at = ?
               WHERE product_id = ?`,
            ).run(ts, ts, productId);
            audit("product_activated", {
              productId, detail: { actor: auth.actor },
            });
            return sendJson(res, 200, {
              ok: true,
              product: {
                ...getProduct(productId),
                features: listFeatures(productId),
              },
            });
          }
          const archive = seg[4] === "archive";
          if (archive && body.confirm !== true) {
            return fail(res, 409, "confirmation_required", {
              message: "Archivace projektu vyžaduje výslovné potvrzení.",
            });
          }
          if (archive && product.status === "archived") {
            return fail(res, 409, "project_already_archived");
          }
          if (!archive && product.status !== "archived") {
            return fail(res, 409, "project_not_archived");
          }
          const ts = nowIso();
          db.prepare(
            `UPDATE products SET status = ?, archived_at = ?, updated_at = ?
             WHERE product_id = ?`,
          ).run(
            archive ? "archived" : (product.activatedAt ? "active" : "prepared"),
            archive ? ts : null, ts, productId);
          audit(archive ? "product_archived" : "product_restored", {
            productId, detail: { actor: auth.actor },
          });
          return sendJson(res, 200, {
            ok: true,
            product: {
              ...getProduct(productId),
              features: listFeatures(productId),
            },
          });
        }
        return fail(res, 404, "not_found");
      }

      // Etapa 6: jednotný provozní přehled (stav služeb jako
      // status.tatovacesta.cz + lehká diagnostika bez osobních
      // údajů, tajemství a údajů o serveru). Jen administrátor;
      // citlivé přepínače a počty jen z projektů účtu.
      if (method === "GET" && path === "/v1/admin/operations") {
        return sendJson(res, 200, await operationsView(auth));
      }

      if (method === "GET" && path === "/v1/admin/overview") {
        const cutoff30 = new Date(Date.now() - 30 * 86_400_000).toISOString();
        // Přehled jen projektů, na které má účet oprávnění;
        // počty cizích projektů se omezenému účtu neprozradí.
        const allowedIds = auth.projectScope === "restricted"
          ? (auth.projectIds ?? []) : null;
        const inClause = allowedIds
          ? (allowedIds.length
              ? `product_id IN (${allowedIds.map(() => "?").join(", ")})`
              : "1 = 0")
          : null;
        const productsCount = allowedIds
          ? db.prepare(`SELECT COUNT(*) AS c FROM products WHERE ${inClause}`)
              .get(...allowedIds).c
          : db.prepare("SELECT COUNT(*) AS c FROM products").get().c;
        const total = allowedIds
          ? db.prepare(`SELECT COUNT(*) AS c FROM installations WHERE ${inClause}`)
              .get(...allowedIds).c
          : db.prepare("SELECT COUNT(*) AS c FROM installations").get().c;
        const active30 = allowedIds
          ? db.prepare(
              `SELECT COUNT(*) AS c FROM installations
               WHERE ${inClause} AND last_seen_at >= ? AND status = 'active'`,
            ).get(...allowedIds, cutoff30).c
          : db.prepare(
              "SELECT COUNT(*) AS c FROM installations WHERE last_seen_at >= ? AND status = 'active'",
            ).get(cutoff30).c;
        const byProduct = db
          .prepare(
            `SELECT p.product_id AS productId, p.name AS name,
                    p.status AS status,
                    COUNT(i.license_id) AS installationsTotal,
                    SUM(CASE WHEN i.last_seen_at >= ? AND i.status = 'active'
                             THEN 1 ELSE 0 END) AS installationsActive30d,
                    SUM(CASE WHEN i.status = 'revoked' THEN 1 ELSE 0 END) AS revoked,
                    (SELECT COUNT(*) FROM project_api_keys k
                      WHERE k.product_id = p.product_id AND k.revoked_at IS NULL)
                      AS apiKeysActive,
                    (SELECT MAX(k.last_used_at) FROM project_api_keys k
                      WHERE k.product_id = p.product_id AND k.revoked_at IS NULL)
                      AS apiKeyLastUsedAt,
                    (SELECT COUNT(*) FROM project_api_keys k
                      WHERE k.product_id = p.product_id AND k.revoked_at IS NULL
                        AND k.last_used_at IS NULL AND k.created_at < ?)
                      AS apiKeysUnused
             FROM products p
             LEFT JOIN installations i ON i.product_id = p.product_id
             ${allowedIds ? `WHERE ${inClause.replaceAll("product_id", "p.product_id")}` : ""}
             GROUP BY p.product_id ORDER BY p.product_id`,
          )
          .all(cutoff30, cutoff30, ...(allowedIds ?? []))
          .map((r) => ({
            productId: r.productId,
            name: r.name,
            status: ["archived", "prepared"].includes(r.status) ? r.status : "active",
            installationsTotal: Number(r.installationsTotal ?? 0),
            installationsActive30d: Number(r.installationsActive30d ?? 0),
            revoked: Number(r.revoked ?? 0),
            apiKeysActive: Number(r.apiKeysActive ?? 0),
            apiKeyLastUsedAt: r.apiKeyLastUsedAt ?? null,
            apiKeysUnused: Number(r.apiKeysUnused ?? 0),
          }));
        const overview = {
          products: Number(productsCount),
          installationsTotal: Number(total),
          installationsActive30d: Number(active30),
          byProduct,
        };
        return sendJson(res, 200, {
          ok: true,
          service: SERVICE,
          version: VERSION,
          controlVersion: VERSION,
          // Jednotná administrace všech projektů Synthesis:
          // projekty = produkty Controlu, funkce se řídí podle
          // vybraného projektu (přepínače/licence per produkt,
          // sekce Sama jen pro BEZPECNE_SE_SAMEM).
          projects: byProduct,
          // Backend Sama se ukazuje jen účtu s projektem Sama.
          services: [
            { key: "control", label: "Synthesis Control", status: "ok", version: VERSION },
            ...(authCanAccess(auth, SAM_PRODUCT_ID) ? [{
              key: "sam-backend",
              label: "Backend Bezpečně se Samem",
              status: volunteersConfigured ? "configured" : "not_configured",
              version: null,
            }] : []),
          ],
          volunteersConfigured:
            volunteersConfigured && authCanAccess(auth, SAM_PRODUCT_ID),
          samConfigured:
            volunteersConfigured && authCanAccess(auth, SAM_PRODUCT_ID),
          projectScope: auth.projectScope,
          projectIds: auth.projectIds,
          overview,
          productsCount: overview.products,
          installationsTotal: overview.installationsTotal,
          installationsActive30d: overview.installationsActive30d,
          byProduct,
          serverTime: nowIso(),
        });
      }

      if (method === "GET" && path === "/v1/admin/products") {
        const products = db
          .prepare("SELECT product_id FROM products ORDER BY product_id")
          .all()
          .filter((r) => authCanAccess(auth, r.product_id))
          .map((r) => {
            const p = getProduct(r.product_id);
            const counts = db
              .prepare(
                `SELECT COUNT(*) AS total,
                        SUM(CASE WHEN status = 'revoked' THEN 1 ELSE 0 END) AS revoked
                 FROM installations WHERE product_id = ?`,
              )
              .get(p.productId);
            return {
              ...p,
              features: listFeatures(p.productId),
              installationsTotal: Number(counts.total ?? 0),
              revoked: Number(counts.revoked ?? 0),
            };
          });
        return sendJson(res, 200, { ok: true, products, serverTime: nowIso() });
      }

      if (method === "POST" && path === "/v1/admin/products") {
        // Nový projekt zakládá neomezený administrátor nebo
        // agentní token Sofie admin:write (1.20.23); agentní
        // založení je vždy prepared a přepínače false.
        // Omezený účet si projekt ani oprávnění nevytvoří.
        if (auth.kind !== "agent" && auth.projectScope !== "all") {
          return fail(res, 403, "project_access_denied", {
            message: "Nový projekt může založit jen neomezený administrátor.",
          });
        }
        const body = await readBody(req);
        if (!isPlainObject(body)) return fail(res, 400, "invalid_body");
        if (typeof body.productId !== "string" || !PRODUCT_ID_RE.test(body.productId)) {
          return fail(res, 400, "invalid_product_id");
        }
        if (typeof body.name !== "string" || !body.name.trim() || body.name.length > 120) {
          return fail(res, 400, "invalid_name");
        }
        const description = body.description ?? "";
        if (typeof description !== "string" || description.length > 500) {
          return fail(res, 400, "invalid_description", {
            message: "Popis projektu smí mít nejvýš 500 znaků.",
          });
        }
        const entitlements = body.entitlements ?? [];
        if (
          !Array.isArray(entitlements) ||
          entitlements.some((e) => typeof e !== "string" || !ENTITLEMENT_RE.test(e))
        ) {
          return fail(res, 400, "invalid_entitlements");
        }
        const features = body.features ?? [];
        if (!Array.isArray(features) || features.length > 100) {
          return fail(res, 400, "invalid_features");
        }
        const seenKeys = new Set();
        for (const f of features) {
          if (
            !isPlainObject(f) ||
            typeof f.key !== "string" ||
            !FEATURE_KEY_RE.test(f.key) ||
            seenKeys.has(f.key) ||
            typeof f.name !== "string" ||
            !f.name.trim() ||
            f.name.length > 120 ||
            (f.description !== undefined &&
              (typeof f.description !== "string" || f.description.length > 500)) ||
            (f.defaultEnabled !== undefined && typeof f.defaultEnabled !== "boolean") ||
            (f.sensitive !== undefined && typeof f.sensitive !== "boolean")
          ) {
            return fail(res, 400, "invalid_features");
          }
          seenKeys.add(f.key);
        }
        if (getProduct(body.productId)) return fail(res, 409, "product_exists");

        db.exec("BEGIN");
        try {
          if (auth.kind === "agent") {
            db.prepare(
              "INSERT INTO products (product_id, name, description, entitlements_json, created_at, updated_at, status, activated_at) VALUES (?, ?, ?, ?, ?, ?, 'prepared', NULL)",
            ).run(body.productId, body.name.trim(), description.trim(),
              JSON.stringify(entitlements), nowIso(), nowIso());
          } else {
            db.prepare(
              "INSERT INTO products (product_id, name, description, entitlements_json, created_at, updated_at, activated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ).run(body.productId, body.name.trim(), description.trim(),
              JSON.stringify(entitlements), nowIso(), nowIso(), nowIso());
          }
          const ins = db.prepare(
            `INSERT INTO features
               (product_id, key, name, description, default_enabled, enabled, sensitive)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          );
          for (const f of features) {
            const def = auth.kind === "agent" ? false
              : f.defaultEnabled ?? true;
            ins.run(
              body.productId,
              f.key,
              f.name.trim(),
              f.description ?? "",
              def ? 1 : 0,
              def ? 1 : 0,
              f.sensitive ? 1 : 0,
            );
          }
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
        audit("product_created", {
          productId: body.productId,
          detail: { features: features.map((f) => f.key), actor: auth.actor },
        });
        // Rozcestník (1.20.17): nový projekt dostane hned skrytý
        // návrh karty, bez restartu a bez nového nasazení.
        // Veřejně se ukáže až po doplnění odkazu a zapnutí
        // viditelnosti v sekci Rozcestník projektů.
        let directoryEntry = null;
        for (const entry of ensureDirectoryEntriesForProducts(db, nowIso)) {
          audit("directory_entry_created", {
            productId: entry.productId ?? null,
            detail: { actor: auth.actor, slug: entry.slug,
              auto: true, visibility: entry.visibility },
          });
          if (entry.productId === body.productId) {
            directoryEntry = getDirectoryEntry(db, entry.slug);
          }
        }
        const product = getProduct(body.productId);
        return sendJson(res, 201, {
          ok: true,
          product: { ...product, features: listFeatures(product.productId) },
          directoryEntry,
        });
      }

      if (method === "GET" && path === "/v1/admin/installations") {
        const productId = url.searchParams.get("productId");
        const activeDaysRaw = url.searchParams.get("activeDays");
        const q = url.searchParams.get("q");
        const limitRaw = Number(url.searchParams.get("limit") ?? 500);
        const limit = Number.isFinite(limitRaw)
          ? Math.min(Math.max(Math.trunc(limitRaw), 1), 1000)
          : 500;
        const where = [];
        const params = [];
        if (productId) {
          if (!requireProjectAccess(res, auth, productId)) return;
          where.push("product_id = ?");
          params.push(productId);
        } else if (auth.projectScope === "restricted") {
          const ids = auth.projectIds ?? [];
          where.push(ids.length
            ? `product_id IN (${ids.map(() => "?").join(", ")})`
            : "1 = 0");
          params.push(...ids);
        }
        if (!productId) {
          // Archivovaný projekt nejde otevřít ani přes smíšený
          // seznam instalací; data zůstávají a po obnovení se
          // zase ukážou.
          where.push(
            "product_id NOT IN (SELECT product_id FROM products WHERE status = 'archived')");
        }
        if (activeDaysRaw !== null && activeDaysRaw !== "") {
          const days = Number(activeDaysRaw);
          if (!Number.isFinite(days) || days < 1 || days > 3650) {
            return fail(res, 400, "invalid_active_days");
          }
          where.push("last_seen_at >= ?");
          params.push(new Date(Date.now() - days * 86_400_000).toISOString());
        }
        if (q) {
          where.push(
            "(license_id LIKE ? OR product_id LIKE ? OR app_version LIKE ? OR platform LIKE ? OR country LIKE ?)",
          );
          const like = `%${q}%`;
          params.push(like, like, like, like, like);
        }
        const rows = db
          .prepare(
            `SELECT license_id, product_id, edition, status, app_version, platform,
                    country, first_seen_at, last_seen_at, usage_types
             FROM installations
             ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
             ORDER BY last_seen_at DESC LIMIT ?`,
          )
          .all(...params, limit);
        // Nikdy token, installation_id ani IP — jen pseudonymní přehled.
        const installations = rows.map((r) => ({
          licenseId: r.license_id,
          productId: r.product_id,
          edition: r.edition,
          status: r.status,
          appVersion: r.app_version,
          platform: r.platform,
          country: r.country,
          usageTypes: parseUsageTypes(r.usage_types),
          firstSeenAt: r.first_seen_at,
          lastSeenAt: r.last_seen_at,
        }));
        // Souhrn/limity jen pro projekt, na který má účet právo;
        // bez výběru se Sam nepodstrčí účtu bez projektu Sama.
        const summaryCandidate = productId ??
          (authCanAccess(auth, SAM_PRODUCT_ID)
            ? SAM_PRODUCT_ID
            : (auth.projectIds?.[0] ?? null));
        const summaryProduct = summaryCandidate &&
            !projectArchived(summaryCandidate)
          ? summaryCandidate : null;
        return sendJson(res, 200, {
          ok: true, installations, count: installations.length,
          usageSummary: summaryProduct ? usageSummary(summaryProduct) : null,
          profileLimits: summaryProduct ? profileLimits(summaryProduct) : null,
        });
      }

      if (
        method === "POST" &&
        seg.length === 5 &&
        seg[2] === "installations" &&
        (seg[4] === "revoke" || seg[4] === "restore")
      ) {
        await readBody(req).catch(() => ({}));
        const row = db
          .prepare("SELECT * FROM installations WHERE license_id = ?")
          .get(seg[3]);
        // Licence cizího projektu vypadá jako neexistující.
        if (!row || !authCanAccess(auth, row.product_id)) {
          return fail(res, 404, "unknown_license");
        }
        if (projectArchived(row.product_id)) {
          return fail(res, 409, "project_archived", {
            productId: row.product_id,
            message: "Projekt je archivovaný; licence v něm nejdou měnit, dokud ho správce neobnoví.",
          });
        }
        const status = seg[4] === "revoke" ? "revoked" : "active";
        db.prepare("UPDATE installations SET status = ? WHERE license_id = ?").run(
          status,
          row.license_id,
        );
        audit(seg[4] === "revoke" ? "installation_revoked" : "installation_restored", {
          productId: row.product_id,
          licenseId: row.license_id,
          detail: { actor: auth.actor },
        });
        const updated = db
          .prepare("SELECT * FROM installations WHERE license_id = ?")
          .get(row.license_id);
        return sendJson(res, 200, {
          ok: true,
          license: licenseView(updated, getProduct(row.product_id)),
        });
      }

      if (
        method === "POST" &&
        seg.length === 6 &&
        seg[2] === "products" &&
        seg[4] === "features"
      ) {
        const body = await readBody(req);
        if (!isPlainObject(body) || typeof body.enabled !== "boolean") {
          return fail(res, 400, "invalid_enabled");
        }
        if (!requireProjectAccess(res, auth, seg[3])) return;
        // Klíče Synthesis ID (1.20.19): mění jen neomezený
        // administrátor přihlášený v Controlu. Agentní token
        // (i admin:write) a omezený admin účet ne, ani
        // s potvrzením. Platí pro zapnutí i vypnutí.
        if (SYNTHESIS_ID_KEYS.includes(seg[5]) &&
            (auth.kind === "agent" || auth.projectScope !== "all")) {
          return fail(res, 403, "synthesis_id_unlimited_only", {
            message: "Přepínače Synthesis ID mění jen neomezený " +
              "administrátor přihlášený v Controlu.",
          });
        }
        const product = getProduct(seg[3]);
        if (!product) return fail(res, 404, "unknown_product");
        const feature = db
          .prepare("SELECT * FROM features WHERE product_id = ? AND key = ?")
          .get(seg[3], seg[5]);
        if (!feature) return fail(res, 404, "unknown_feature");
        if (
          body.expectedVersion !== undefined &&
          (!Number.isInteger(body.expectedVersion) || body.expectedVersion < 1)
        ) {
          return fail(res, 400, "invalid_expected_version");
        }
        if (
          body.expectedEnabled !== undefined &&
          typeof body.expectedEnabled !== "boolean"
        ) {
          return fail(res, 400, "invalid_expected_enabled");
        }
        // Souběžný admin (QA-002): zastaralý očekávaný stav/verze
        // = konflikt s potvrzeným stavem, žádný tichý přepis.
        const currentVersion = Number(feature.version ?? 1);
        if (
          (body.expectedVersion !== undefined && body.expectedVersion !== currentVersion) ||
          (body.expectedEnabled !== undefined &&
            body.expectedEnabled !== Boolean(feature.enabled))
        ) {
          return fail(res, 409, "feature_conflict", {
            productId: seg[3],
            features: featuresMap(seg[3]),
            feature: listFeatures(seg[3]).find((f) => f.key === seg[5]),
            serverTime: nowIso(),
          });
        }
        if (feature.sensitive && body.confirm !== true) {
          return fail(res, 409, "confirmation_required", { sensitive: true });
        }
        const from = Boolean(feature.enabled);
        const ts = nowIso();
        db.prepare(
          "UPDATE features SET enabled = ?, updated_at = ?, version = version + 1 WHERE product_id = ? AND key = ?",
        ).run(body.enabled ? 1 : 0, ts, seg[3], seg[5]);
        audit("feature_toggled", {
          productId: seg[3],
          featureKey: seg[5],
          detail: {
            from, to: body.enabled, enabled: body.enabled,
            sensitive: Boolean(feature.sensitive), version: currentVersion + 1,
            actor: auth.actor,
          },
        });
        return sendJson(res, 200, {
          ok: true,
          productId: seg[3],
          features: featuresMap(seg[3]),
          feature: listFeatures(seg[3]).find((f) => f.key === seg[5]),
          serverTime: ts,
        });
      }


      // ---- Licence Sama: limity profilů + žádosti (proxy)
      // Domácí licence okamžitě (5 profilů), škola/kroužek/
      // organizace po schválení; žádosti drží backend Sama,
      // Control je jen administrátorské UI přes servisní token.
      if (path === "/v1/admin/profile-limits" && (method === "GET" || method === "POST")) {
        if (!requireSamProject(res, auth, url)) return;
        if (method === "GET") {
          return sendJson(res, 200, {
            ok: true,
            profileLimits: profileLimits("BEZPECNE_SE_SAMEM"),
            usageSummary: usageSummary("BEZPECNE_SE_SAMEM"),
          });
        }
        const body = await readBody(req).catch(() => null);
        const limits = body?.profileLimits;
        if (!limits || typeof limits !== "object" || Array.isArray(limits)) {
          return fail(res, 400, "invalid_profile_limits");
        }
        for (const key of USAGE_TYPE_KEYS) {
          if (limits[key] === undefined) continue;
          const n = Number(limits[key]);
          if (!Number.isInteger(n) || n < 1 || n > 500) {
            return fail(res, 400, "invalid_profile_limits");
          }
          db.prepare(
            `INSERT INTO profile_limits (product_id, usage_type, profile_limit, updated_at, updated_by)
             VALUES ('BEZPECNE_SE_SAMEM', ?, ?, ?, ?)
             ON CONFLICT(product_id, usage_type) DO UPDATE SET
               profile_limit = excluded.profile_limit,
               updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
          ).run(key, n, nowIso(), auth.actor);
        }
        audit("profile_limits_updated", {
          productId: SAM_PRODUCT_ID, detail: { actor: auth.actor, limits },
        });
        return sendJson(res, 200, { ok: true, profileLimits: profileLimits("BEZPECNE_SE_SAMEM") });
      }

      if (seg[2] === "sam-licenses") {
        if (!requireSamProject(res, auth, url)) return;
        if (!volunteersConfigured) {
          return fail(res, 503, "sam_backend_not_configured", {
            message: "Sekce Licence není propojená s backendem Bezpečně se Samem.",
          });
        }
        const rest = seg.slice(3).join("/");
        const allowed =
          (method === "GET" &&
            ["license-requests", "profile-limit-requests", "organizations"].includes(rest)) ||
          (method === "POST" &&
            /^(license-requests|profile-limit-requests)\/\d+\/decide$/.test(rest));
        if (!allowed) return fail(res, 404, "not_found");
        const body = method === "GET" ? null : await readBody(req).catch(() => null);
        if (method !== "GET" && body === null) return fail(res, 400, "invalid_json");
        let upstream;
        try {
          upstream = await fetch(`${samBackendUrl}/api/admin/${rest}`, {
            method,
            headers: {
              "content-type": "application/json",
              "x-volunteer-service-token": samVolunteerToken,
              ...(auth.email ? { "x-control-admin-email": auth.email } : {}),
            },
            body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
            signal: AbortSignal.timeout(10_000),
          });
        } catch {
          return fail(res, 502, "sam_backend_unreachable");
        }
        const data = await upstream.json().catch(() => null);
        if (!data || typeof data !== "object") return fail(res, 502, "sam_backend_bad_response");
        if (method !== "GET" && upstream.ok && data.ok) {
          audit("sam_license_admin_action", {
            productId: SAM_PRODUCT_ID,
            detail: { actor: auth.actor, method, target: rest },
          });
        }
        return sendJson(res, upstream.status, data);
      }

      // ---- Plnohodnotný Control: sekce Sama (15. 12. 2026)
      // Whitelist proxy na úzký backend /api/control-admin/*
      // (přehled, účty RBAC, tickety a šablony odpovědí podpory
      // vč. administrátorského
      // přiřazení oprávněnému řešiteli, podněty, audit, nastavení,
      // read-only přehled webu se seznamem stránek a SEO prvky,
      // purge) + veřejné čtení zdraví/verze/statistik/účinných
      // přepínačů. Servisní token jde jen na control-admin cesty,
      // nikdy do UI ani na veřejné endpointy. Žádná cesta na
      // dětské profily, hovory, sync ani trezor tu není.
      if (seg[2] === "sam") {
        if (!requireSamProject(res, auth, url)) return;
        const rest = seg.slice(3).join("/");
        if (auth.kind === "agent" && method !== "GET" &&
            (rest === "users" || rest.startsWith("users/"))) {
          return agentAccountRoleDeny();
        }
        // Export statistik do CSV (16. 12. 2026): stejné RBAC
        // jako zobrazení statistik výše (admin session/token +
        // oprávnění k projektu Sama, requireSamProject), zdroj
        // je veřejný anonymní souhrn backendu bez servisního
        // tokenu a bez předávání query. Do CSV jde jen whitelist
        // souhrnů s prahem k=5 (buildStatsExportCsv); export se
        // audituje bez obsahu — jen aktér, počet řádků a práh.
        if (method === "GET" && rest === "stats.csv") {
          if (!samBackendUrl) {
            return fail(res, 503, "sam_backend_not_configured", {
              message:
                "Sekce není propojená s backendem Bezpečně se Samem (na serveru chybí SAM_BACKEND_URL).",
            });
          }
          let upstream;
          try {
            upstream = await fetch(`${samBackendUrl}/api/stats/summary`, {
              method: "GET",
              headers: { "content-type": "application/json" },
              signal: AbortSignal.timeout(10_000),
            });
          } catch {
            return fail(res, 502, "sam_backend_unreachable", {
              message: "Backend Bezpečně se Samem není z Controlu dostupný.",
            });
          }
          const data = upstream.ok
            ? await upstream.json().catch(() => null)
            : null;
          const stamp = pragueDayStamp();
          const built = data ? buildStatsExportCsv(data, stamp) : null;
          if (!built) return fail(res, 502, "sam_backend_bad_response");
          audit("sam_stats_exported", {
            productId: SAM_PRODUCT_ID,
            detail: {
              actor: auth.actor, rows: built.rows,
              format: "csv", thresholdK: STATS_EXPORT_K,
            },
          });
          res.writeHead(200, {
            "content-type": "text/csv; charset=utf-8",
            "content-length": Buffer.byteLength(built.csv),
            "content-disposition":
              `attachment; filename="bezpecne-se-samem-statistiky-${stamp}.csv"`,
            "cache-control": "no-store",
            "x-content-type-options": "nosniff",
            "referrer-policy": "no-referrer",
            "x-frame-options": "DENY",
          });
          return res.end(built.csv);
        }
        const publicPaths = {
          health: "api/health",
          version: "api/version",
          stats: "api/stats/summary",
          features: "api/features",
        };
        const isPublic = method === "GET" && Object.hasOwn(publicPaths, rest);
        const allowedAdmin =
          (method === "GET" &&
            ["overview", "users", "tickets", "ticket-assignees", "ticket-templates", "feedback", "audit", "settings", "web-overview"].includes(rest)) ||
          (method === "POST" &&
            (/^users\/\d+\/role$/.test(rest) ||
              /^tickets\/\d+\/(status|assign)$/.test(rest) ||
              // Hromadné operace (16. 12. 2026): atomická
              // dávka s potvrzením, audit bez obsahu; žádné
              // hromadné mazání ani hromadná odpověď.
              rest === "tickets/bulk-status" ||
              rest === "tickets/bulk-assign" ||
              rest === "feedback/bulk-decide" ||
              rest === "ticket-templates" ||
              /^ticket-templates\/\d+\/(archive|restore)$/.test(rest) ||
              /^feedback\/\d+\/(approve|reject)$/.test(rest) ||
              rest === "purge")) ||
          (method === "PATCH" && /^ticket-templates\/\d+$/.test(rest)) ||
          (method === "DELETE" && /^(tickets|feedback)\/\d+$/.test(rest));
        if (!isPublic && !allowedAdmin) return fail(res, 404, "not_found");
        if (!samBackendUrl || (!isPublic && !samVolunteerToken)) {
          return fail(res, 503, "sam_backend_not_configured", {
            message:
              "Sekce není propojená s backendem Bezpečně se Samem (na serveru chybí SAM_BACKEND_URL nebo SAM_VOLUNTEER_SERVICE_TOKEN).",
          });
        }
        const body = method === "GET" ? null : await readBody(req).catch(() => null);
        if (method !== "GET" && body === null) return fail(res, 400, "invalid_json");
        const query = url.searchParams.toString();
        const upstreamPath = isPublic ? publicPaths[rest] : `api/control-admin/${rest}`;
        let upstream;
        try {
          upstream = await fetch(
            `${samBackendUrl}/${upstreamPath}${query ? `?${query}` : ""}`,
            {
              method,
              headers: {
                "content-type": "application/json",
                ...(isPublic
                  ? {}
                  : {
                      "x-volunteer-service-token": samVolunteerToken,
                      ...(auth.email ? { "x-control-admin-email": auth.email } : {}),
                    }),
              },
              body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
              signal: AbortSignal.timeout(10_000),
            },
          );
        } catch {
          return fail(res, 502, "sam_backend_unreachable", {
            message: "Backend Bezpečně se Samem není z Controlu dostupný.",
          });
        }
        const data = await upstream.json().catch(() => null);
        if (!data || typeof data !== "object") {
          return fail(res, 502, "sam_backend_bad_response");
        }
        // Veřejné endpointy backendu (stats/version) ok:true
        // nenesou; proxy ho doplní, ať UI pozná úspěch.
        if (isPublic && upstream.ok && data.ok === undefined) data.ok = true;
        if (method !== "GET" && upstream.ok && data.ok) {
          // Audit v Controlu bez obsahu zpráv a bez kontaktů.
          audit("sam_admin_action", {
            productId: SAM_PRODUCT_ID,
            detail: { actor: auth.actor, method, target: rest },
          });
        }
        return sendJson(res, upstream.status, data);
      }

      // ---- Dobrovolníci (proxy na backend Bezpečně se Samem)
      // Whitelist cest sekce Dobrovolníci; účty/tickety/podněty
      // jdou jen přes úzký /api/control-admin/* výše, hovory,
      // profily ani sync Control nevolá nikdy.
      // Admin autentizace Controlu (session+CSRF / admin token)
      // už proběhla v requireAdmin výše.
      if (seg[2] === "volunteers") {
        if (!requireSamProject(res, auth, url)) return;
        if (!volunteersConfigured) {
          return fail(res, 503, "volunteers_not_configured", {
            message:
              "Sekce Dobrovolníci není propojená: na serveru chybí SAM_BACKEND_URL nebo SAM_VOLUNTEER_SERVICE_TOKEN.",
          });
        }
        const rest = seg.slice(3).join("/");
        if (auth.kind === "agent" && method !== "GET" &&
            /^(roles|agreements|training|identity)(\/|$)/.test(rest)) {
          return agentAccountRoleDeny();
        }
        const allowed =
          (method === "GET" &&
            (["dashboard", "agreements/pending", "roles", "audit", "comms/rooms", "comms/reports"].includes(rest) ||
              /^comms\/rooms\/[a-z]+\/messages$/.test(rest))) ||
          (method === "POST" &&
            (/^agreements\/\d+\/(approve|reject)$/.test(rest) ||
              /^roles\/\d+$/.test(rest) ||
              /^roles\/\d+\/permissions$/.test(rest) ||
              /^training\/\d+$/.test(rest) ||
              /^identity\/\d+$/.test(rest) ||
              /^comms\/rooms\/[a-z]+\/messages$/.test(rest) ||
              /^comms\/messages\/\d+\/(hide|unhide)$/.test(rest) ||
              /^comms\/reports\/\d+\/resolve$/.test(rest))) ||
          (method === "DELETE" &&
            (/^roles\/\d+$/.test(rest) || /^comms\/messages\/\d+$/.test(rest)));
        if (!allowed) return fail(res, 404, "not_found");
        const body = method === "GET" ? null : await readBody(req).catch(() => null);
        if (method !== "GET" && body === null) return fail(res, 400, "invalid_json");
        let upstream;
        try {
          upstream = await fetch(`${samBackendUrl}/api/volunteer-admin/${rest}`, {
            method,
            headers: {
              "content-type": "application/json",
              "x-volunteer-service-token": samVolunteerToken,
              ...(auth.email ? { "x-control-admin-email": auth.email } : {}),
            },
            body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
            signal: AbortSignal.timeout(10_000),
          });
        } catch {
          return fail(res, 502, "volunteers_backend_unreachable", {
            message: "Backend Bezpečně se Samem není z Controlu dostupný.",
          });
        }
        const data = await upstream.json().catch(() => null);
        if (!data || typeof data !== "object") {
          return fail(res, 502, "volunteers_backend_bad_response");
        }
        if (method !== "GET" && upstream.ok && data.ok) {
          // Audit v Controlu bez důvodu zamítnutí a bez kontaktů:
          // jen akce, cíl a přihlášený administrátor.
          audit("volunteer_admin_action", {
            productId: SAM_PRODUCT_ID,
            detail: { actor: auth.actor, method, target: rest },
          });
        }
        return sendJson(res, upstream.status, data);
      }

      // ---- Menu editor a přesměrování per projekt (15. 12. 2026)
      // Data/API pro editor menu webu projektu a správu
      // přesměrování. Jen projekt, na který má účet oprávnění;
      // mutace prošly session+CSRF (nebo nouzovým tokenem)
      // v requireAdmin výše a každá se audituje s productId.
      // Veřejné čtení: GET /v1/products/:id/menus a /redirect.
      if (seg[2] === "projects" && seg.length >= 5 &&
          (seg[4] === "menus" || seg[4] === "redirects")) {
        const productId = seg[3];
        if (!requireProjectAccess(res, auth, productId)) return;
        if (!getProduct(productId)) return fail(res, 404, "unknown_product");
        const readJsonBody = async () => {
          const body = await readBody(req).catch(() => null);
          return isPlainObject(body) ? body : null;
        };

        if (seg[4] === "menus") {
          const menuRow = (id) => {
            const row = db.prepare("SELECT * FROM menus WHERE id = ?").get(id);
            return row && row.product_id === productId ? row : null;
          };
          // Seznam / založení menu.
          if (seg.length === 5 && method === "GET") {
            const lang = url.searchParams.get("lang");
            if (lang !== null && !/^[a-z]{2}$/.test(lang)) {
              return fail(res, 400, "invalid_menu_lang");
            }
            const rows = db.prepare(
              `SELECT * FROM menus WHERE product_id = ?
               ${lang ? "AND lang = ?" : ""} ORDER BY lang, key`,
            ).all(...(lang ? [productId, lang] : [productId]));
            return sendJson(res, 200, {
              ok: true, productId, menus: rows.map((r) => menuView(db, r)),
            });
          }
          if (seg.length === 5 && method === "POST") {
            const body = await readJsonBody();
            if (!body) return fail(res, 400, "invalid_body");
            const { value, error } = validateMenuInput(body);
            if (error) return fail(res, 400, error);
            const exists = db.prepare(
              "SELECT id FROM menus WHERE product_id = ? AND key = ? AND lang = ?",
            ).get(productId, value.key, value.lang);
            if (exists) return fail(res, 409, "menu_exists");
            const ts = nowIso();
            const inserted = db.prepare(
              `INSERT INTO menus (product_id, key, lang, name, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?)`,
            ).run(productId, value.key, value.lang, value.name, ts, ts);
            const row = menuRow(Number(inserted.lastInsertRowid));
            audit("menu_created", {
              productId,
              detail: { actor: auth.actor, menuId: row.id, key: row.key, lang: row.lang },
            });
            return sendJson(res, 201, { ok: true, menu: menuView(db, row) });
          }
          const menuId = Number(seg[5]);
          if (!Number.isInteger(menuId) || menuId < 1) {
            return fail(res, 404, "menu_not_found");
          }
          const menu = menuRow(menuId);
          if (!menu) return fail(res, 404, "menu_not_found");

          if (seg.length === 6 && method === "GET") {
            return sendJson(res, 200, { ok: true, menu: menuView(db, menu) });
          }
          if (seg.length === 6 && method === "PATCH") {
            const body = await readJsonBody();
            if (!body) return fail(res, 400, "invalid_body");
            if (body.key !== undefined && body.key !== menu.key) {
              return fail(res, 400, "menu_key_immutable", {
                message: "Klíč menu nejde změnit; založte nové menu a položky přesuňte.",
              });
            }
            const { value, error } = validateMenuInput(
              { name: body.name, lang: body.lang }, { partial: true },
            );
            if (error) return fail(res, 400, error);
            const lang = value.lang ?? menu.lang;
            const clash = db.prepare(
              `SELECT id FROM menus
               WHERE product_id = ? AND key = ? AND lang = ? AND id != ?`,
            ).get(productId, menu.key, lang, menuId);
            if (clash) return fail(res, 409, "menu_exists");
            db.prepare(
              "UPDATE menus SET name = ?, lang = ?, updated_at = ? WHERE id = ?",
            ).run(value.name ?? menu.name, lang, nowIso(), menuId);
            audit("menu_updated", {
              productId,
              detail: { actor: auth.actor, menuId, key: menu.key, lang },
            });
            return sendJson(res, 200, { ok: true, menu: menuView(db, menuRow(menuId)) });
          }
          if (seg.length === 6 && method === "DELETE") {
            db.prepare("DELETE FROM menus WHERE id = ?").run(menuId);
            audit("menu_deleted", {
              productId,
              detail: { actor: auth.actor, menuId, key: menu.key, lang: menu.lang },
            });
            return sendJson(res, 200, { ok: true, deleted: menuId });
          }

          // Položky menu.
          if (seg.length >= 7 && seg[6] === "items") {
            const itemRow = (id) => {
              const row = db.prepare("SELECT * FROM menu_items WHERE id = ?").get(id);
              return row && Number(row.menu_id) === menuId ? row : null;
            };
            const parentError = (parentId, itemId = null) => {
              if (parentId == null) return null;
              const parent = itemRow(parentId);
              if (!parent) return "invalid_menu_item_parent";
              // Cyklus: rodič nesmí být potomek přesouvané položky.
              let current = parentId;
              const seen = new Set();
              while (current != null && !seen.has(current)) {
                if (itemId != null && current === itemId) return "menu_item_cycle";
                seen.add(current);
                current = db.prepare(
                  "SELECT parent_id FROM menu_items WHERE id = ?",
                ).get(current)?.parent_id ?? null;
              }
              const height = itemId != null ? menuSubtreeHeight(db, itemId) : 1;
              if (menuItemDepth(db, parentId) + height > MAX_MENU_DEPTH) {
                return "menu_item_too_deep";
              }
              return null;
            };
            if (seg.length === 7 && method === "POST") {
              const body = await readJsonBody();
              if (!body) return fail(res, 400, "invalid_body");
              const { value, error } = validateMenuItemInput(body);
              if (error) return fail(res, 400, error);
              const pErr = parentError(value.parentId);
              if (pErr) return fail(res, 400, pErr);
              const count = db.prepare(
                "SELECT COUNT(*) AS c FROM menu_items WHERE menu_id = ?",
              ).get(menuId).c;
              if (Number(count) >= MAX_MENU_ITEMS) {
                return fail(res, 409, "menu_items_limit");
              }
              const sortOrder = value.sortOrder ?? Number(db.prepare(
                `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next
                 FROM menu_items WHERE menu_id = ? AND parent_id IS ?`,
              ).get(menuId, value.parentId).next);
              const ts = nowIso();
              const inserted = db.prepare(
                `INSERT INTO menu_items
                   (menu_id, parent_id, label, url, target, sort_order, enabled,
                    created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              ).run(
                menuId, value.parentId, value.label, value.url, value.target,
                sortOrder, value.enabled ? 1 : 0, ts, ts,
              );
              const row = itemRow(Number(inserted.lastInsertRowid));
              audit("menu_item_created", {
                productId,
                detail: { actor: auth.actor, menuId, itemId: row.id },
              });
              return sendJson(res, 201, { ok: true, item: menuItemView(row) });
            }
            if (seg.length === 8 && seg[7] === "order" && method === "PUT") {
              const body = await readJsonBody();
              if (!body || !Array.isArray(body.itemIds) ||
                  body.itemIds.some((id) => !Number.isInteger(id) || id < 1)) {
                return fail(res, 400, "invalid_menu_item_order");
              }
              const current = listMenuItems(db, menuId).map((i) => i.id);
              const asked = [...new Set(body.itemIds)];
              if (asked.length !== current.length ||
                  asked.some((id) => !current.includes(id))) {
                return fail(res, 400, "invalid_menu_item_order", {
                  message: "Pořadí musí obsahovat právě všechny položky menu, každou jednou.",
                });
              }
              db.exec("BEGIN");
              try {
                const upd = db.prepare(
                  "UPDATE menu_items SET sort_order = ?, updated_at = ? WHERE id = ?",
                );
                const ts = nowIso();
                asked.forEach((id, index) => upd.run(index, ts, id));
                db.exec("COMMIT");
              } catch (err) {
                db.exec("ROLLBACK");
                throw err;
              }
              audit("menu_items_reordered", {
                productId,
                detail: { actor: auth.actor, menuId, items: asked.length },
              });
              return sendJson(res, 200, { ok: true, menu: menuView(db, menuRow(menuId)) });
            }
            const itemId = Number(seg[7]);
            if (seg.length === 8 && Number.isInteger(itemId) && itemId >= 1) {
              const item = itemRow(itemId);
              if (!item) return fail(res, 404, "menu_item_not_found");
              if (method === "PATCH") {
                const body = await readJsonBody();
                if (!body) return fail(res, 400, "invalid_body");
                const { value, error } = validateMenuItemInput(body, { partial: true });
                if (error) return fail(res, 400, error);
                if (value.parentId !== undefined) {
                  const pErr = parentError(value.parentId, itemId);
                  if (pErr) return fail(res, 400, pErr);
                }
                const merged = {
                  parentId: value.parentId !== undefined ? value.parentId : item.parent_id,
                  label: value.label ?? item.label,
                  url: value.url ?? item.url,
                  target: value.target ?? item.target,
                  sortOrder: value.sortOrder ?? Number(item.sort_order),
                  enabled: value.enabled !== undefined ? value.enabled : Boolean(item.enabled),
                };
                db.prepare(
                  `UPDATE menu_items SET parent_id = ?, label = ?, url = ?,
                     target = ?, sort_order = ?, enabled = ?, updated_at = ?
                   WHERE id = ?`,
                ).run(
                  merged.parentId, merged.label, merged.url, merged.target,
                  merged.sortOrder, merged.enabled ? 1 : 0, nowIso(), itemId,
                );
                audit("menu_item_updated", {
                  productId,
                  detail: { actor: auth.actor, menuId, itemId },
                });
                return sendJson(res, 200, { ok: true, item: menuItemView(itemRow(itemId)) });
              }
              if (method === "DELETE") {
                const children = db.prepare(
                  "SELECT COUNT(*) AS c FROM menu_items WHERE parent_id = ?",
                ).get(itemId).c;
                if (Number(children) > 0) {
                  return fail(res, 409, "menu_item_has_children", {
                    message: "Položka má podpoložky; nejdřív je přesuňte nebo smažte.",
                  });
                }
                db.prepare("DELETE FROM menu_items WHERE id = ?").run(itemId);
                audit("menu_item_deleted", {
                  productId,
                  detail: { actor: auth.actor, menuId, itemId },
                });
                return sendJson(res, 200, { ok: true, deleted: itemId });
              }
            }
            return fail(res, 404, "not_found");
          }
          return fail(res, 404, "not_found");
        }

        // Přesměrování projektu.
        const redirectRow = (id) => {
          const row = db.prepare("SELECT * FROM redirects WHERE id = ?").get(id);
          return row && row.product_id === productId ? row : null;
        };
        if (seg.length === 5 && method === "GET") {
          const rows = db.prepare(
            "SELECT * FROM redirects WHERE product_id = ? ORDER BY source_path",
          ).all(productId);
          return sendJson(res, 200, {
            ok: true, productId, redirects: rows.map(redirectView),
          });
        }
        if (seg.length === 5 && method === "POST") {
          const body = await readJsonBody();
          if (!body) return fail(res, 400, "invalid_body");
          const { value, error } = validateRedirectInput(body);
          if (error) return fail(res, 400, error);
          const exists = db.prepare(
            `SELECT id FROM redirects
             WHERE product_id = ? AND source_path = ? AND lang = ?`,
          ).get(productId, value.sourcePath, value.lang);
          if (exists) return fail(res, 409, "redirect_exists");
          const loop = redirectLoopError(
            db, productId, value.sourcePath, value.targetUrl, null, value.lang,
          );
          if (loop) return fail(res, 400, loop);
          const ts = nowIso();
          const inserted = db.prepare(
            `INSERT INTO redirects
               (product_id, source_path, target_url, status_code, enabled, lang, note,
                created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(
            productId, value.sourcePath, value.targetUrl, value.statusCode,
            value.enabled ? 1 : 0, value.lang, value.note, ts, ts,
          );
          const row = redirectRow(Number(inserted.lastInsertRowid));
          audit("redirect_created", {
            productId,
            detail: {
              actor: auth.actor, redirectId: row.id,
              sourcePath: row.source_path, statusCode: Number(row.status_code),
            },
          });
          return sendJson(res, 201, { ok: true, redirect: redirectView(row) });
        }
        const redirectId = Number(seg[5]);
        if (seg.length === 6 && Number.isInteger(redirectId) && redirectId >= 1) {
          const row = redirectRow(redirectId);
          if (!row) return fail(res, 404, "redirect_not_found");
          if (method === "PATCH") {
            const body = await readJsonBody();
            if (!body) return fail(res, 400, "invalid_body");
            const { value, error } = validateRedirectInput(body, { partial: true });
            if (error) return fail(res, 400, error);
            const merged = {
              sourcePath: value.sourcePath ?? row.source_path,
              targetUrl: value.targetUrl ?? row.target_url,
              statusCode: value.statusCode ?? Number(row.status_code),
              enabled: value.enabled !== undefined ? value.enabled : Boolean(row.enabled),
              lang: value.lang ?? row.lang ?? "all",
              note: value.note ?? row.note ?? "",
            };
            const clash = db.prepare(
              `SELECT id FROM redirects
               WHERE product_id = ? AND source_path = ? AND lang = ? AND id != ?`,
            ).get(productId, merged.sourcePath, merged.lang, redirectId);
            if (clash) return fail(res, 409, "redirect_exists");
            const loop = redirectLoopError(
              db, productId, merged.sourcePath, merged.targetUrl, redirectId, merged.lang,
            );
            if (loop) return fail(res, 400, loop);
            db.prepare(
              `UPDATE redirects SET source_path = ?, target_url = ?,
                 status_code = ?, enabled = ?, lang = ?, note = ?, updated_at = ?
               WHERE id = ?`,
            ).run(
              merged.sourcePath, merged.targetUrl, merged.statusCode,
              merged.enabled ? 1 : 0, merged.lang, merged.note, nowIso(), redirectId,
            );
            audit("redirect_updated", {
              productId,
              detail: {
                actor: auth.actor, redirectId,
                sourcePath: merged.sourcePath, statusCode: merged.statusCode,
                enabled: merged.enabled,
              },
            });
            return sendJson(res, 200, {
              ok: true, redirect: redirectView(redirectRow(redirectId)),
            });
          }
          if (method === "DELETE") {
            db.prepare("DELETE FROM redirects WHERE id = ?").run(redirectId);
            audit("redirect_deleted", {
              productId,
              detail: {
                actor: auth.actor, redirectId, sourcePath: row.source_path,
              },
            });
            return sendJson(res, 200, { ok: true, deleted: redirectId });
          }
        }
        return fail(res, 404, "not_found");
      }

      // Export auditu Controlu do CSV podle aktivního filtru
      // (action/q jako seznam, výchozí limit 1000). Bez tajemství:
      // detail prochází redakcí citlivých klíčů a buňky jsou
      // chráněné proti CSV formula injection. Export se audituje.
      if (method === "GET" && path === "/v1/admin/audit.csv") {
        const askedProject = (url.searchParams.get("productId") ?? "").trim();
        if (askedProject && !requireProjectAccess(res, auth, askedProject, { allowArchived: true })) return;
        const { rows, action, q, productId } = auditRows(url, 1000, auth);
        const lines = [
          ["id", "created_at", "action", "product_id", "license_id", "feature_key", "detail"]
            .map(csvCell).join(","),
        ];
        for (const r of rows) {
          let detail = {};
          try { detail = JSON.parse(r.detail_json || "{}"); } catch { detail = {}; }
          lines.push([
            r.id, r.created_at, r.action, r.product_id, r.license_id, r.feature_key,
            JSON.stringify(sanitizeAuditDetail(detail)),
          ].map(csvCell).join(","));
        }
        audit("admin_audit_exported", {
          productId,
          detail: { actor: auth.actor, rows: rows.length, action: action || null, q: q || null },
        });
        const csv = "\uFEFF" + lines.join("\r\n") + "\r\n";
        const stamp = nowIso().slice(0, 10);
        res.writeHead(200, {
          "content-type": "text/csv; charset=utf-8",
          "content-length": Buffer.byteLength(csv),
          "content-disposition": `attachment; filename="synthesis-control-audit-${stamp}.csv"`,
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
          "referrer-policy": "no-referrer",
          "x-frame-options": "DENY",
        });
        return res.end(csv);
      }

      if (method === "GET" && path === "/v1/admin/audit") {
        // Filtr akce/hledání pro sekci Bezpečnost a audit;
        // detail se hledá jen jako text, nic se nemění.
        const askedProject = (url.searchParams.get("productId") ?? "").trim();
        if (askedProject && !requireProjectAccess(res, auth, askedProject, { allowArchived: true })) return;
        const { rows } = auditRows(url, 200, auth);
        return sendJson(res, 200, {
          ok: true,
          audit: rows.map((r) => ({
            id: Number(r.id),
            action: r.action,
            productId: r.product_id,
            licenseId: r.license_id,
            featureKey: r.feature_key,
            detail: sanitizeAuditDetail((() => {
              try { return JSON.parse(r.detail_json || "{}"); }
              catch { return {}; }
            })()),
            createdAt: r.created_at,
          })),
        });
      }

      return fail(res, 404, "not_found");
    }

    return fail(res, 404, "not_found");
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((err) => {
      if (err && typeof err.status === "number") {
        return fail(res, err.status, err.message);
      }
      console.error("[synthesis-control] interní chyba:", err?.message ?? err);
      if (!res.headersSent) fail(res, 500, "internal_error");
      else res.end();
    });
  });

  return {
    server,
    db,
    publicKeyJwk: keys.publicKeyJwk,
    cleanupRetention,
    close() {
      clearInterval(retentionTimer);
      return new Promise((resolve) => {
        server.close(() => {
          try {
            db.close();
          } catch {
            // už zavřeno
          }
          resolve();
        });
        // Testy a shutdown nesmí viset na keep-alive spojeních.
        server.closeAllConnections?.();
      });
    },
  };
}

export function startFromEnv() {
  const port = Number(process.env.PORT ?? 8787);
  const host = process.env.HOST ?? "0.0.0.0";
  const app = createApp();
  app.server.listen(port, host, () => {
    console.log(
      `[synthesis-control] verze ${VERSION} poslouchá na ${host}:${port} ` +
        "(za reverzní proxy, např. control.tatovacesta.cz; služba sama běží na kořeni)",
    );
  });
  for (const signal of ["SIGTERM", "SIGINT"]) {
    process.on(signal, () => {
      app.close().then(() => process.exit(0));
    });
  }
  return app;
}
