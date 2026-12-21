/**
 * Malý záchranář — backend pro anonymní statistiky a podněty rodičů (1.15.0,
 * bezpečnostní hotfix 1.15.4) + účty rodičů a serverová cesta AI (1.16.0).
 *
 * Malý projekt: Node + Express + SQLite (vestavěný node:sqlite, žádná
 * nativní závislost). Žádná placená služba, žádná data třetích stran.
 *
 * Co se ukládá:
 * - Anonymní události: typ (visit / training_started / training_completed /
 *   apk_download), volitelně id scénáře, verze aplikace. Žádná jména,
 *   adresy, IP adresy ani identifikátory zařízení se neukládají.
 *   Retence: nejvýš 2 roky, pak se mažou (purge).
 * - Unikátní připojení za den (1.18.14, jen se souhlasem klienta a
 *   jen když je nastavený VISITOR_HASH_SECRET): při události visit
 *   se z IP klienta spočítá v paměti jednosměrný otisk
 *   HMAC-SHA256(klíč, datum Europe/Prague + "|" + IP) a uloží se jen
 *   otisk s datem. IP se nikam nezapisuje — ne do databáze, ne do
 *   logů. Otisky se drží nejvýš 48 hodin; pak se z nich uloží jen
 *   souhrnné číslo za den a otisky se smažou. Dny nejdou propojit
 *   (datum je součástí otisku), žádný User-Agent ani fingerprinting.
 * - Podněty rodičů: text, nepovinný kontakt, souhlas se zveřejněním,
 *   stav (pending / approved / rejected). Kontakt se NIKDY nevrací
 *   ve veřejném výpisu a po vyřízení podnětu (schválení/zamítnutí)
 *   se smaže. Schválený podnět se uchovává nejvýš 1 rok, zamítnutý
 *   se maže do 30 dnů. Veřejně se ukáže jen schválený podnět.
 *
 * Prostředí (.env, nikdy do Gitu):
 *   PORT        port, na kterém backend poslouchá (výchozí 3001)
 *   HOST        adresa (výchozí 127.0.0.1 — jen lokálně, ven ho pouští Caddy)
 *   DATA_DIR    adresář pro SQLite soubor (výchozí ./data)
 *   ADMIN_TOKEN token pro schvalování podnětů a správu ticketů (hlavička x-admin-token);
 *               admin endpointy přijmou i session účtu s rolí admin (RBAC, 1.18.15)
 *   ADMIN_EMAILS e-maily prvních administrátorů oddělené čárkou (RBAC, 1.18.15);
 *               účet s tímto e-mailem se povýší na admina až po ověření
 *               e-mailu (1.18.17) — registrace sama admina nikdy nedá.
 *               Odebrání z env roli neruší — roli mění jen admin
 *   APK_DOWNLOAD_DIR adresář s nasazeným souborem
 *               bezpecne-se-samem.apk mimo webový dist (výchozí
 *               ./download; v produkci /download, jen pro čtení).
 *               Veřejně se servíruje na
 *               https://zachranar.tatovacesta.cz/download/bezpecne-se-samem.apk
 *               a metadata generovaná ze souboru na
 *               /download/metadata.json. Bez souboru se APK
 *               nenabízí (apkUrl null, stažení 404).
 *   APP_CHANGELOG krátké shrnutí aktuální verze pro kontrolu aktualizací
 *   GROQ_API_KEY / OPENROUTER_API_KEY / GEMINI_API_KEY
 *               serverové klíče pro serverovou cestu AI (1.16.0); bez
 *               klíče daný poskytovatel na serveru neběží
 *   CHATGPT_REDIRECT_URI callback pro Sign in with ChatGPT (1.16.0),
 *               např. https://zachranar.tatovacesta.cz/api/oauth/chatgpt/callback
 *   CHATGPT_TOKEN_KEY 64 hex znaků pro šifrování ChatGPT tokenů v DB
 *               (1.16.0, SEC-061 1.18.21); bez platného klíče je
 *               připojení ChatGPT fail-closed, plaintext se neukládá
 *               ani nepoužívá a staré plaintext řádky se mažou
 *   CHATGPT_MODEL model pro Responses API (1.16.0); prázdné = první
 *               model z katalogu účtu (GET /v1/models)
 *   GROQ_API_BASE / OPENROUTER_API_BASE / GEMINI_API_BASE
 *               jen pro testy — přepíše base URL poskytovatele
 *   PASSKEY_RP_ID / PASSKEY_ORIGINS
 *               WebAuthn passkey (výchozí zachranar.tatovacesta.cz)
 *   VISITOR_HASH_SECRET tajný klíč pro denní HMAC otisk IP při měření
 *               unikátních připojení (1.18.14); bez něj je měření
 *               vypnuté a návštěvy se počítají dál jako dřív. Klíč
 *               nikdy do databáze ani do repozitáře, jen do .env
 *               (např. openssl rand -hex 32)
 *   LICENSE_PRIVATE_KEY privátní Ed25519 klíč (PEM) pro podpis
 *               bezplatných licencí (1.19.0); bez něj se vygeneruje
 *               a uloží do tabulky license_keys v databázi — záloha
 *               databáze pak obsahuje i podpisový klíč a musí se
 *               chránit jako .env. Veřejný klíč vydává
 *               GET /api/licenses/public-key, privátní žádný
 *               endpoint nikdy nevrací
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
 *               přihlášení přes Google; bez nich je vypnuté a
 *               tlačítko se v aplikaci neukáže. Volitelně
 *               GOOGLE_REDIRECT_URI (výchozí
 *               https://zachranar.tatovacesta.cz/api/auth/google/callback)
 *   SMTP_HOST / SMTP_FROM
 *               odesílání e-mailů (1.18.16): ověření e-mailu
 *               účtu (1.18.17), reset hesla a upozornění
 *               adminovi na ticket/podnět. Bez obou je odesílání
 *               vypnuté; účet pak zůstane neověřený (omezená
 *               session, nikdy admin) a API to poctivě řekne.
 *               Dál SMTP_PORT (výchozí 587), SMTP_SECURE
 *               (none|starttls|tls, výchozí podle portu),
 *               SMTP_USER + SMTP_PASS (u Mailcow uživatel =
 *               celá adresa schránky), SMTP_ADMIN_TO (kam chodí
 *               upozornění; výchozí ADMIN_EMAILS, jinak
 *               SMTP_FROM). Heslo nikdy do logu ani do Gitu.
 *   APP_BASE_URL základ adresy aplikace pro odkaz v reset
 *               e-mailu (výchozí
 *               https://zachranar.tatovacesta.cz/app/)
 *   ORG_PROFILE_TRANSFER_ENABLED
 *               jen hodnota 1 zapne převod profilů dětí mezi
 *               učitelem a správcem školy (P1-3); výchozí
 *               vypnuto do právní revize. I zapnutý převod
 *               vyžaduje evidovaný souhlas učitele a doložený
 *               právní základ vůči rodičům u každého převodu.
 *
 * Verze pro kontrolu aktualizací (GET /api/version, 1.15.5): čte se
 * z package.json (version + versionCode) — při vydání nové verze se
 * zvedne spolu s webem a Androidem.
 *
 * Za proxy (Caddy v Dockeru, 1.15.4): `trust proxy` platí jen pro
 * důvěryhodnou proxy — loopback a privátní sítě. Rate limit pak vidí
 * skutečnou IP klienta z X-Forwarded-For, ne IP proxy.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import express from "express";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, existsSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  EMAIL_VERIFICATION_RESEND_COOLDOWN_MS,
  TERMS_VERSION,
  consumeEmailVerificationToken,
  createAuthTables,
  createEmailVerificationToken,
  createResetToken,
  createSession,
  deleteResetToken,
  deleteSession,
  deleteUserData,
  cleanupOrphanedRows,
  organizationsLeftWithoutAdmin,
  getResetTokenUser,
  ensureAdminRoles,
  getSessionUser,
  hashPassword,
  lastEmailVerificationTokenAt,
  markEmailVerified,
  normalizeRole,
  parseAdminEmails,
  isValidEmail,
  verifyPassword,
  parseFeedbackIdentifiers,
  feedbackIdentifierMatches,
} from "./server/auth.mjs";
import { checkEmailDomainMx, suggestEmailDomain } from "./server/emailCheck.mjs";
import { suggestAddress } from "./server/addressSuggest.mjs";
import {
  buildServerSystemPrompt,
  callProvider,
  deterministicApprovedReply,
  redactForServer,
  redactHistoryForServer,
  validateServerReply,
} from "./server/aiServer.mjs";
import { approvedReplyFor } from "./server/scenarioCatalog.mjs";
import {
  evaluateSafetyCore,
  safetyReplyForState,
  safetyS2Family,
  SAFETY_FAIL_CLOSED_REPLY,
} from "./server/safetyCore.mjs";
import {
  activeSafetyCooldown,
  createSafetyConversationTables,
  filterUntrustedModelMessages,
  hasNonOverridableStoredS1,
  purgeSafetyState,
  recordIssuedReply,
  recordSafetyTurn,
  resolveSafetyConversation,
  safetyStateForExport,
  SAFETY_S1_CODES,
} from "./server/safetyConversation.mjs";
import {
  createChatgptTables,
  deleteChatgptTokens,
  exchangeCode,
  getChatgptTokens,
  hasPlanUsageScope,
  isValidChatgptTokenKey,
  refreshTokens,
  storeChatgptTokens,
  verifyIdToken,
} from "./server/chatgpt.mjs";
import {
  PASSKEY_RP_ID,
  PASSKEY_RP_NAME,
  consumePasskeyChallenge,
  createPasskeyChallenge,
  createPasskeyTables,
  fromB64url,
  verifyPasskeyAssertion,
  verifyPasskeyRegistration,
} from "./server/passkey.mjs";
import {
  createMailer,
  parseMailConfig,
  LICENSE_VERIFY_TOKEN_TTL_DAYS,
  TEACHER_INVITE_TOKEN_TTL_DAYS,
} from "./server/mail.mjs";
import {
  consumeGoogleLoginCode,
  consumeGoogleState,
  createGoogleLoginCode,
  createGoogleTables,
  exchangeGoogleCode,
  googleEnabled,
  startGoogleLogin,
  verifyGoogleIdToken,
} from "./server/google.mjs";
import {
  CONSENT_KINDS,
  EXTENDED_SYNC_DOC_KEYS,
  SYNC_DOC_KEYS,
  createSyncTables,
  getConsentHistory,
  getConsentState,
  isValidDeviceId,
  newSyncDocumentId,
  setConsent,
  validateSyncPayload,
} from "./server/sync.mjs";
import {
  VAULT_LIMITS,
  base64DecodedBytes,
  createVaultTables,
  deleteVaultData,
  logGdprAudit,
  gdprSubjectRef,
  newPairingId,
  validateVaultMeta,
  validateVaultPairing,
  validateVaultRecord,
} from "./server/vault.mjs";
import { rateLimitHit } from "./server/rateLimit.mjs";
import { registerSofieChatRoute } from "./server/sofieChat.mjs";
import {
  acceptVolunteerAgreement,
  createVolunteerTables,
  decideVolunteerAgreement,
  getVolunteerAgreement,
  listPendingVolunteerAgreements,
  revokeVolunteerAgreement,
  volunteerAgreementPdf,
  volunteerAgreementText,
  volunteerDocuments,
  volunteerIpHash,
} from "./server/volunteer.mjs";
import {
  VOLUNTEER_PERMISSION_CATALOG,
  VOLUNTEER_PERMISSIONS,
  VOLUNTEER_ROLES,
  badgeForRole,
  createVolunteerAdminTables,
  effectivePermissions,
  getPermissionOverrides,
  getVolunteerRole,
  grantVolunteerRole,
  hasPermission,
  listVolunteerRoleCandidates,
  permissionsForRole,
  revokeVolunteerRole,
  setPermissionOverride,
  volunteerAdminAccess,
  volunteerBadge,
} from "./server/volunteerAdmin.mjs";
import {
  COMMS_RETENTION_DAYS,
  canAccessRoom,
  commsRoom,
  createCommsTables,
  createCommsThread,
  deleteCommsMessage,
  exportOwnComms,
  getCommsMessage,
  getCommsThread,
  listCommsMessages,
  listCommsThreads,
  listOpenReports,
  postCommsMessage,
  purgeOldComms,
  reportCommsMessage,
  resolveReport,
  setMessageHidden,
  validateCommsBody,
  visibleRooms,
} from "./server/volunteerComms.mjs";
import {
  addFeedbackReview,
  addTicketNote,
  addMedia,
  channelPermission,
  createContent,
  createContentCmsTables,
  createContentTables,
  editContent,
  getMedia,
  listContentRevisions,
  listMedia,
  createTask,
  listContent,
  listPublishedContent,
  transitionContent,
  voteContent,
  createVolunteerWorkTables,
  listFeedbackReviews,
  listTasks,
  listTicketNotes,
  setTaskStatus,
} from "./server/volunteerWork.mjs";
import {
  createTicketTemplate,
  createTicketTemplateTables,
  getTicketTemplate,
  listTicketTemplates,
  setTicketTemplateActive,
  updateTicketTemplate,
} from "./server/ticketTemplates.mjs";
import {
  bulkFeedbackDecide,
  bulkTicketAssign,
  bulkTicketStatus,
  parseBulkRequest,
} from "./server/bulkOps.mjs";
import {
  CHILD_CONSENT_AGE,
  ROLE_SAFEGUARDING_REQUIREMENTS,
  TRAINING_MODULES,
  createSafeguardingTables,
  recordIdentityVerification,
  recordVolunteerTraining,
  safeguardingStatus,
} from "./server/safeguarding.mjs";
import {
  APK_DOWNLOAD_PATH,
  APK_METADATA_PATH,
  APK_PUBLIC_URL,
  getApkMetadata,
  sendApkFile,
} from "./server/apkDownload.mjs";
import {
  createFeatureFlagTables,
  getFeatureFlags,
  isFeatureEnabled,
  isFeatureEnabledEffective,
  resolveFeatureFlags,
  resolverAdminMeta,
  warnIfProductionWithoutControl,
  listFeatureFlags,
  setFeatureFlag,
  listFeatureFlagOverrides,
  setFeatureFlagOverride,
  ensureOwnerUnlockSeed,
  controlBaseUrls,
} from "./server/featureFlags.mjs";
import {
  USAGE_TYPES,
  DEFAULT_PROFILE_LIMITS,
  normalizeUsageTypes,
  normalizeProfileLimits,
  parseUsageTypes,
  effectiveProfileLimit,
  createUsageTables,
  getUserUsage,
  setUserUsageTypes,
  usageTypeSummary,
  APPROVAL_REQUIRED_USAGE_TYPES,
  purgeRejectedLicenseRequests,
  emailDomain,
  emailDomainType,
  createOrganizationTables,
  getUserOrganization,
  linkVerifiedOrganizationAdmin,
  PROFILE_TRANSFER_CONSENT_VERSION,
  PROFILE_TRANSFER_CONSENT_TTL_DAYS,
  orgProfileTransferEnabled,
  validateProfileTransferLegalBasis,
  minimizeTransferredProfile,
} from "./server/usageTypes.mjs";
import {
  LICENSE_PRODUCT_ID,
  createLicenseTables,
  getLicensePublicKeyJwk,
  issueLicense,
  listLicenses,
  revokeLicense,
  validateLicenseInput,
  verifyLicenseToken,
} from "./server/licenses.mjs";
import {
  archiveWebBlock,
  createWebBlockTables,
  getPublicWebLayout,
  getWebPageLayout,
  listAdminWebBlocks,
  listPublicWebBlocks,
  listWebBlockRevisions,
  listWebPageLayoutRevisions,
  normalizeWebBlockPage,
  previewWebBlock,
  previewWebPage,
  publishWebBlock,
  publishWebPageLayout,
  rejectWebBlock,
  revertWebBlock,
  revertWebPageLayout,
  saveWebBlockDraft,
  saveWebPageLayoutDraft,
  seedWebBlocks,
} from "./server/webBlocks.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), ".");

/** Načíst .env, když existuje (jednoduchý parser, žádná závislost). */
function loadEnv() {
  const envFile = join(root, ".env");
  if (!existsSync(envFile)) return;
  for (const line of readFileSync(envFile, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!(key in process.env)) process.env[key] = value;
  }
}
loadEnv();

/** Verze aplikace pro kontrolu aktualizací (GET /api/version, 1.15.5). */
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const APP_VERSION = pkg.version;
// Samostatné verze služeb (schváleno Jiřím 15. 12. 2026): každá
// služba má vlastní verzi, manifest verze-sluzeb.json říká, která
// kombinace spolu běží. Chybějící manifest nesmí shodit server.
let SERVICE_MANIFEST = null;
try {
  SERVICE_MANIFEST = JSON.parse(readFileSync(join(root, "verze-sluzeb.json"), "utf8"));
} catch { /* manifest je dokumentační, server běží i bez něj */ }
const APP_VERSION_CODE = Number(pkg.versionCode ?? 0);
// Backend 1.20.5 (plnohodnotný Synthesis Control) obsluhuje aplikaci
// i APK 1.20.4 beta (tenký obal nad stejnou aplikací); stará vadná
// 1.18.7 je stažená. Aktuální APK se servíruje z vlastního serveru
// na /download/bezpecne-se-samem.apk ze samostatného download
// adresáře mimo dist (APK_DOWNLOAD_DIR). Verze, versionCode,
// velikost i SHA-256 v /api/version a /download/metadata.json se
// generují z nasazeného souboru (server/apkDownload.mjs); bez
// souboru se APK poctivě nenabízí. Dřívější APK_URL se už nečte.
const APK_DOWNLOAD_DIR = process.env.APK_DOWNLOAD_DIR ?? join(root, "download");
// Changelog bez env: z version.json vedle backendu / o úroveň výš
// (kořenové version.json vydání), jinak z package.json. Env má přednost.
function loadChangelog() {
  if (process.env.APP_CHANGELOG) return process.env.APP_CHANGELOG;
  for (const cand of [join(root, "version.json"), join(root, "..", "version.json")]) {
    try {
      const v = JSON.parse(readFileSync(cand, "utf8"));
      if (v && v.version === pkg.version && typeof v.changelog === "string" && v.changelog) {
        return v.changelog;
      }
    } catch { /* další kandidát */ }
  }
  return typeof pkg.changelog === "string" ? pkg.changelog : "";
}
const APP_CHANGELOG = loadChangelog();

const PORT = Number(process.env.PORT ?? "3001");
const HOST = process.env.HOST ?? "127.0.0.1";
const DATA_DIR = process.env.DATA_DIR ?? join(root, "data");
const ADMIN_TOKEN = process.env.ADMIN_TOKEN ?? "";

/**
 * Servisní token pro Synthesis Control (14. 12. 2026, rozšířeno
 * 15. 12. 2026 na plnohodnotný Control): oddělený od ADMIN_TOKENu
 * a platný jen pro /api/volunteer-admin/*, licence/limity
 * (requireLimitAdmin) a úzký whitelist /api/control-admin/* —
 * nedostane se k dětským profilům, sync dokumentům, trezoru,
 * záznamům hovorů ani vydávání licenčních tokenů. Bez tokenu (nebo kratšího
 * než 32 znaků) je servisní přístup vypnutý. Hodnota jen
 * v serverovém .env, nikdy do Gitu ani chatu.
 */
const VOLUNTEER_SERVICE_TOKEN =
  typeof process.env.VOLUNTEER_SERVICE_TOKEN === "string" &&
  process.env.VOLUNTEER_SERVICE_TOKEN.length >= 32
    ? process.env.VOLUNTEER_SERVICE_TOKEN
    : null;
/** První administrátoři podle e-mailu (RBAC, 1.18.15). */
const ADMIN_EMAILS = parseAdminEmails(process.env.ADMIN_EMAILS ?? "");
/**
 * Odesílání e-mailů přes SMTP (1.18.16): reset hesla + upozornění
 * adminovi na ticket/podnět. Bez SMTP_HOST + SMTP_FROM je tiše
 * vypnuté; částečná konfigurace taky (varování při startu, bez
 * hodnot). Selhání odeslání nikdy neshodí API request.
 */
const mailConfig = parseMailConfig(process.env, ADMIN_EMAILS);
const mailer = createMailer(mailConfig);
/** Klíč pro denní otisk IP (1.18.14); prázdný = měření unikátních připojení vypnuté. */
const VISITOR_HASH_SECRET = process.env.VISITOR_HASH_SECRET ?? "";
/** Serverová cesta AI (1.16.0): redirect pro SIWC a klíč pro šifrování ChatGPT tokenů. */
const CHATGPT_REDIRECT_URI =
  process.env.CHATGPT_REDIRECT_URI ?? "https://zachranar.tatovacesta.cz/api/oauth/chatgpt/callback";
const CHATGPT_TOKEN_KEY = process.env.CHATGPT_TOKEN_KEY ?? "";

mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(join(DATA_DIR, "maly-zachranar.db"));
db.exec("PRAGMA journal_mode = WAL");
// P1-4: FK se zapíná až po vytvoření tabulek a úklidu
// osiřelých řádků (cleanupOrphanedRows níže), aby migrace
// nad starou DB s osiřelými řádky nespadla na kaskádách.
// Explicitní mazání v deleteUserData je druhá vrstva.
db.exec("PRAGMA foreign_keys = OFF");
db.exec(`
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    scenario_id TEXT,
    app_version TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL,
    contact TEXT,
    publish_consent INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    decided_at TEXT
  );
  CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    email TEXT,
    category TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_events_type ON events(type);
  CREATE INDEX IF NOT EXISTS idx_events_scenario ON events(scenario_id);
  CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback(status);
  CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
`);
// Migrace pro starší databáze (před 1.15.4 neměla feedback.decided_at).
try {
  db.exec("ALTER TABLE feedback ADD COLUMN decided_at TEXT");
} catch {
  // Sloupec už existuje — migrace proběhla dřív.
}

// Migrace 1.18.11: anonymní zdroj návštěvy (doména referreru + UTM).
// Jen souhrnné počty ve statistikách, žádná identifikace osoby.
for (const col of ["source_referrer", "utm_source", "utm_medium", "utm_campaign"]) {
  try {
    db.exec(`ALTER TABLE events ADD COLUMN ${col} TEXT`);
  } catch {
    // Sloupec už existuje — migrace proběhla dřív.
  }
}

// Tabulky pro účty rodičů, souhlas a ChatGPT (1.16.0).
createAuthTables(db);
ensureAdminRoles(db, ADMIN_EMAILS);
createChatgptTables(db);
createPasskeyTables(db);
createGoogleTables(db);
// Synchronizace + dva souhlasy (1.18.22): consent_records,
// sync_documents, consents.sync_storage, migrace server_storage
// souhlasu na server_ai. Idempotentní, viz server/sync.mjs.
createSyncTables(db);
// Plná synchronizace 1.20.0 (schéma 6): E2E trezor, GDPR audit,
// denní souhrny událostí, tickets.resolved_at. Idempotentní,
// viz server/vault.mjs.
createVaultTables(db);
createVolunteerTables(db);
createVolunteerAdminTables(db);
createSafeguardingTables(db);
createCommsTables(db);
createVolunteerWorkTables(db);
// Šablony odpovědí podpory (16. 12. 2026) vč. základních
// CZ+SK šablon; idempotentní seed, viz ticketTemplates.mjs.
createTicketTemplateTables(db);
createContentTables(db);
createContentCmsTables(db);
// Editovatelnost statického webu (15. 12. 2026, schéma 14–15):
// web_blocks + web_block_revisions + web_page_layouts +
// web_page_layout_revisions, seed registru generovaného
// ze statického HTML prezentace CZ+SK (INSERT OR IGNORE,
// viz server/webBlocks.mjs a scripts/generate-web-blocks.mjs).
createWebBlockTables(db);
seedWebBlocks(db);
createFeatureFlagTables(db);
// Bezplatné licence (1.19.0): licenses + license_keys, viz
// server/licenses.mjs.
createLicenseTables(db);
createUsageTables(db);
createOrganizationTables(db);
// P1-2: serverově stavový zámek Safety Core (konverzace +
// účetní cooldown, jen minimalizovaný stav bez obsahu zpráv).
createSafetyConversationTables(db);
// Hlášení záznamů hovorů k vylepšení odpovědí (1.19.1): jen
// anonymizované záznamy odeslané rodičem za PINem s výslovným
// souhlasem, retence nejvýš 180 dnů, vidí jen administrátor.
db.exec(`
  CREATE TABLE IF NOT EXISTS call_log_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    app_version TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'cs',
    log_count INTEGER NOT NULL,
    logs_json TEXT NOT NULL,
    consent_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_call_log_reports_created ON call_log_reports(created_at);
`);

/**
 * Unikátní připojení za den (1.18.14) — denní HMAC otisk IP.
 * Tabulka otisků drží jen (den, visitor_hash); po uzavření dne a
 * nejpozději do 48 hodin se otisky agregují do denního souhrnu a
 * smažou. Dlouhodobě zůstane jen číslo za den.
 */
export function createVisitorTables(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS visitor_day_hashes (
      day TEXT NOT NULL,
      visitor_hash TEXT NOT NULL,
      PRIMARY KEY (day, visitor_hash)
    );
    CREATE TABLE IF NOT EXISTS visitor_day_summaries (
      day TEXT PRIMARY KEY,
      unique_visitors INTEGER NOT NULL
    );
  `);
}
createVisitorTables(db);

/**
 * Verzování schématu (KOD-007, 1.18.21): PRAGMA user_version.
 * 0 = databáze před zavedením verzování (tabulky vznikají přes
 * CREATE TABLE IF NOT EXISTS + idempotentní ALTER výše).
 * 1 = admin_audit_log (BE-072).
 * 2 = synchronizace 1.18.22 (consent_records, sync_documents,
 * consents.sync_storage; migrace v createSyncTables).
 * 3 = vzdálené přepínače funkcí 1.19.0 (feature_flags).
 * 4 = bezplatné licence 1.19.0 (licenses, license_keys).
 * 5 = hlášení záznamů hovorů 1.19.1 (call_log_reports).
 * 6 = plná synchronizace 1.20.0 (vault_meta/vault_records/
 * vault_pairing, gdpr_audit, event_daily_summaries,
 * consents.vault_storage, consent_records.kind o vault_storage,
 * sync_documents o coloring/ui_state, tickets.resolved_at;
 * migrace v createSyncTables + createVaultTables, idempotentní
 * i opakovaně a na DB verze 5 s daty).
 * 7 = schvalování dobrovolníka administrátorem
 * (volunteer_agreements.status/decided_at/decided_by/
 * decision_reason; existující záznamy grandfathered jako
 * schválené, migrace v createVolunteerTables).
 * 8 = štítek role, individuální oprávnění dobrovolníků
 * (volunteer_permission_overrides) a interní komunikace
 * dobrovolníků v Controlu (volunteer_comms_*; jen mezi
 * dobrovolníky, uživatelé zůstávají na ticketech).
 * 9 = způsob užívání, licence a limity profilů
 * (users.usage_types a limity, profile_limit_requests,
 * license_requests, organizations, organization_members).
 * 10 = P1-4 úplný výmaz/export (úklid osiřelých řádků při
 * startu + PRAGMA foreign_keys = ON) a P1-3 evidence
 * souhlasu učitele s převodem profilů
 * (org_profile_transfer_consents; převod výchozí vypnutý).
 * 11 = P1-2 serverově stavový zámek Safety Core
 * (ai_safety_conversations + ai_safety_cooldowns; jen
 * minimalizovaný bezpečnostní stav bez obsahu zpráv,
 * TTL konverzace 2 h, účetní cooldown 24 h jen pro
 * generativní odpovědi).
 * 12 = P1-GPT-02 kódy S1 (ai_safety_conversations.s1_codes;
 * migrace v createSafetyConversationTables, idempotentní
 * ALTER na DB verze 11, legacy S1 bez kódu = nepřebitelné)
 * + P1-GPT-03 endpoint hlášení bezpečnostní události a
 * P2-01 navázání chybějícího conversationId na aktivní S2
 * konverzaci účtu (bez nové tabulky).
 * 13 = pracovní nástroje dobrovolníků (volunteer_tasks,
 * feedback_reviews, ticket_notes, tickets.assigned_to,
 * volunteer_content + content_votes (články/novinky/ankety/
 * stránky, kanály web/app zvlášť);
 * migrace v createVolunteerWorkTables, idempotentní).
 * 14 = editovatelnost statického webu (web_blocks +
 * web_block_revisions; registr bloků CZ+SK generovaný ze
 * statického HTML prezentace, seed INSERT OR IGNORE při
 * startu; migrace v createWebBlockTables, idempotentní).
 * 15 = layout stránky pro Puck-style editor
 * (web_page_layouts + web_page_layout_revisions; koncept a
 * publikovaný dokument {version:1, items} na lang/page;
 * migrace v createWebBlockTables, jen CREATE TABLE IF NOT
 * EXISTS, idempotentní i na DB verze 14 s daty).
 * 16 = admin override přepínačů per účet
 * (feature_flag_overrides; migrace v createFeatureFlagTables,
 * jen CREATE TABLE IF NOT EXISTS, idempotentní i na DB
 * verze 15 s daty; účinný jen pro ověřeného admina,
 * SAFETY_EXIT účinně nikdy).
 * 17 = šablony odpovědí podpory (ticket_reply_templates +
 * základní CZ+SK šablony seed INSERT OR IGNORE; migrace
 * v createTicketTemplateTables, jen CREATE TABLE IF NOT
 * EXISTS, idempotentní i na DB verze 16 s daty).
 * Další migrace: zvýšit
 * SCHEMA_VERSION a přidat krok podmíněný aktuální verzí;
 * nikdy nemazat data bez zálohy a schválení.
 */
export const SCHEMA_VERSION = 17;
db.exec(`
  CREATE TABLE IF NOT EXISTS admin_audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT,
    detail TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_log(created_at);
`);
{
  const current = Number(db.prepare("PRAGMA user_version").get().user_version ?? 0);
  if (current < SCHEMA_VERSION) db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}
// P1-4 migrace při každém startu (idempotentní): nejdřív
// úklid osiřelých řádků po starých neúplných výmazech, pak
// zapnout FK pro toto spojení a ověřit foreign_key_check.
// Počty se logují bez obsahu; aktivní účty úklid nemaže
// (maže jen řádky bez rodičovského účtu/organizace).
{
  const cleaned = cleanupOrphanedRows(db);
  const cleanedTotal = Object.values(cleaned).reduce((sum, n) => sum + Number(n || 0), 0);
  if (cleanedTotal > 0) {
    console.warn(`Úklid osiřelých řádků (P1-4): ${JSON.stringify(cleaned)}`);
  }
  db.exec("PRAGMA foreign_keys = ON");
  const fkViolations = db.prepare("PRAGMA foreign_key_check").all();
  if (fkViolations.length > 0) {
    console.warn(
      `Varování: foreign_key_check hlásí ${fkViolations.length} porušení i po úklidu osiřelých řádků.`,
    );
  }
}

/** Audit log admin akcí (BE-072): kdo (token/session+id), co, nad čím. Bez obsahu zpráv a bez tajemství. */
export function logAdminAction(database, actor, action, target = null, detail = null) {
  try {
    database
      .prepare("INSERT INTO admin_audit_log (actor, action, target, detail) VALUES (?, ?, ?, ?)")
      .run(String(actor), String(action), target === null ? null : String(target), detail === null ? null : String(detail).slice(0, 200));
  } catch {
    // Audit nesmí shodit samotnou admin akci (např. stará DB bez tabulky v testu).
  }
}
function adminActor(req) {
  return req.adminVia === "session" && req.user ? `session:user:${req.user.id}` : "token";
}

/** Kalendářní den v Europe/Prague jako YYYY-MM-DD. */
export function pragueDay(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Prague",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Den posunutý o delta dnů (aritmetika nad datem YYYY-MM-DD). */
export function shiftDay(day, delta) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/**
 * Jednosměrný otisk IP pro daný den. Datum v otisku znamená, že
 * stejná IP má každý den jiný otisk a dny nejdou mezi sebou propojit.
 * IP se používá jen tady v paměti, nikam se nezapisuje.
 */
export function visitorHash(secret, day, ip) {
  const clean = String(ip).replace(/^::ffff:/, "");
  return createHmac("sha256", secret).update(`${day}|${clean}`).digest("hex");
}

/**
 * Retence otisků 48 hodin (1.18.14): dny starší než včerejšek se
 * agregují do denního souhrnu a otisky se smažou. Otisk vzniklý
 * těsně po půlnoci dne D se tak smaže při první návštěvě / souhrnu
 * dne D+2, tedy nejpozději ~48 hodin po vzniku. Vrací počet
 * agregovaných dnů a smazaných otisků.
 */
export function aggregateExpiredVisitorDays(database = db, now = new Date()) {
  const cutoff = shiftDay(pragueDay(now), -1); // agreguj dny < včerejšek
  const days = database
    .prepare("SELECT day, COUNT(*) AS n FROM visitor_day_hashes WHERE day < ? GROUP BY day")
    .all(cutoff);
  if (days.length === 0) return { days: 0, hashes: 0 };
  let hashes = 0;
  database.exec("BEGIN");
  try {
    for (const row of days) {
      database
        .prepare(
          `INSERT INTO visitor_day_summaries (day, unique_visitors) VALUES (?, ?)
           ON CONFLICT(day) DO UPDATE SET unique_visitors = MAX(unique_visitors, excluded.unique_visitors)`,
        )
        .run(row.day, row.n);
      hashes += row.n;
    }
    database.prepare("DELETE FROM visitor_day_hashes WHERE day < ?").run(cutoff);
    database.exec("COMMIT");
  } catch (err) {
    database.exec("ROLLBACK");
    throw err;
  }
  return { days: days.length, hashes };
}

/**
 * Započítá návštěvu do unikátních připojení dnešního dne.
 * Volá se jen pro návštěvu s příznakem souhlasu uniqueConsent
 * (1.18.21). Bez tajného klíče je měření vypnuté a nic se
 * neukládá (návštěva samotná se počítá dál v events). Opakovaná
 * návštěva ze stejné IP tentýž den počet nezvýší (INSERT OR
 * IGNORE nad primárním klíčem).
 */
export function recordUniqueVisit(database, ip, now = new Date(), secret = VISITOR_HASH_SECRET) {
  if (!secret || !ip) return false;
  aggregateExpiredVisitorDays(database, now);
  const day = pragueDay(now);
  database
    .prepare("INSERT OR IGNORE INTO visitor_day_hashes (day, visitor_hash) VALUES (?, ?)")
    .run(day, visitorHash(secret, day, ip));
  return true;
}

/**
 * Unikátní připojení: dnešek + řada posledních 7 dnů (včetně
 * dneška) ze souhrnů a dosud neagregovaných otisků. Bez tajného
 * klíče vrací null — měření je vypnuté, ne nula. Součet denních
 * čísel není týdenní unikátní číslo, proto řada po dnech.
 */
export function uniqueVisitorsSummary(database = db, now = new Date(), secret = VISITOR_HASH_SECRET) {
  aggregateExpiredVisitorDays(database, now);
  if (!secret) return null;
  const today = pragueDay(now);
  const countFor = (day) => {
    const summary = database
      .prepare("SELECT unique_visitors AS n FROM visitor_day_summaries WHERE day = ?")
      .get(day);
    if (summary) return summary.n;
    return database
      .prepare("SELECT COUNT(*) AS n FROM visitor_day_hashes WHERE day = ?")
      .get(day).n;
  };
  const last7Days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const day = shiftDay(today, -i);
    last7Days.push({ day, uniqueVisitors: countFor(day) });
  }
  return { uniqueToday: countFor(today), uniqueLast7Days: last7Days };
}

/**
 * Retence (1.15.4) — jak dlouho se co uchovává, pak se maže:
 * - schválený podnět: 365 dnů od odeslání,
 * - zamítnutý podnět: 30 dnů od odeslání,
 * - čekající podnět (pending): 365 dnů od odeslání, pak se
 *   maže celý vč. kontaktu (P2-07; dřív bez limitu, takže
 *   telefonní kontakt bez e-mailu zůstával navždy).
 *   NÁVRH k potvrzení Jiřím a právní revizi: 12 měsíců jako
 *   u vyřízených ticketů. Do potvrzení je to konzervativní
 *   horní mez, ne tvrzení o právní povinnosti,
 * - anonymní událost: řádek 90 dnů, pak denní souhrn (1.20.0),
 * - vyřízený ticket: 12 měsíců po vyřízení, pak celý pryč,
 * - GDPR audit práv: 3 roky,
 * - hlášení záznamů hovorů: 180 dnů od odeslání (P1-02).
 * O čekajících podnětech rozhoduje člověk; automatický úklid
 * po retenci výše je pojistka, aby nevyřízený podnět s kontaktem
 * nezůstal v DB neomezeně (P2-07). Kontakt se maže hned při
 * vyřízení podnětu (viz approve/reject).
 */
export const RETENTION_DAYS = {
  feedbackApproved: 365,
  feedbackRejected: 30,
  // P2-07 NÁVRH (k potvrzení Jiřím + právní revize):
  // nevyřízený podnět nejvýš 12 měsíců jako vyřízený ticket.
  feedbackPending: 365,
  // Řádky events se drží 90 dnů, pak se agregují do
  // event_daily_summaries a řádky se mažou (1.20.0).
  events: 90,
  callLogReports: 180,
  adminAuditLog: 730,
  // Audit práv subjektů (gdpr_audit): 3 roky (1.20.0).
  gdprAudit: 3 * 365,
  // Interní zprávy dobrovolníků: 12 měsíců (14. 12. 2026).
  volunteerComms: COMMS_RETENTION_DAYS,
};
/** Vyřízený ticket se maže celý 12 měsíců po vyřízení (1.20.0). */
export const TICKET_RESOLVED_RETENTION_MONTHS = 12;
/** Práh malých skupin ve veřejných statistikách (1.20.0). */
export const STATS_SMALL_CELL_K = 5;

/** Smaže prošlé záznamy podle retence; vrátí počty smazaných. */
export function purgeExpired(database = db, now = new Date()) {
  const iso = (daysAgo) =>
    new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 19)
      .replace("T", " ");
  const approved = database
    .prepare("DELETE FROM feedback WHERE status = 'approved' AND created_at < ?")
    .run(iso(RETENTION_DAYS.feedbackApproved));
  const rejected = database
    .prepare("DELETE FROM feedback WHERE status = 'rejected' AND created_at < ?")
    .run(iso(RETENTION_DAYS.feedbackRejected));
  // P2-07: pending podnět po retenci pryč celý (text i kontakt),
  // jinak telefonní kontakt bez e-mailu nemá žádný konec.
  const pending = database
    .prepare("DELETE FROM feedback WHERE status = 'pending' AND created_at < ?")
    .run(iso(RETENTION_DAYS.feedbackPending));
  // Events (1.20.0): řádky starší 90 dnů se nejdřív agregují do
  // event_daily_summaries (den v UTC podle created_at, typ,
  // scénář, verze, zdroj) a pak se řádky smažou — v jedné
  // transakci, ať agregace bez výmazu ani výmaz bez agregace
  // nevzniknou. Bez tabulky souhrnů (izolovaný test) se staré
  // řádky jen smažou jako dřív.
  const eventsCutoff = iso(RETENTION_DAYS.events);
  let eventsDeleted = 0;
  const summariesExist = database
    .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'event_daily_summaries'")
    .get();
  database.exec("BEGIN");
  try {
    if (summariesExist) {
      const eventCols = database.prepare("PRAGMA table_info(events)").all().map((c) => c.name);
      const srcRef = eventCols.includes("source_referrer") ? "COALESCE(source_referrer, '')" : "''";
      const utmSrc = eventCols.includes("utm_source") ? "COALESCE(utm_source, '')" : "''";
      database.exec(`
        INSERT INTO event_daily_summaries
          (day, type, scenario_id, app_version, source_referrer, utm_source, count)
        SELECT substr(created_at, 1, 10), type, COALESCE(scenario_id, ''),
               COALESCE(app_version, ''), ${srcRef}, ${utmSrc}, COUNT(*)
          FROM events WHERE created_at < '${eventsCutoff}'
         GROUP BY 1, 2, 3, 4, 5, 6
        ON CONFLICT(day, type, scenario_id, app_version, source_referrer, utm_source)
        DO UPDATE SET count = count + excluded.count`);
    }
    eventsDeleted = Number(
      database.prepare("DELETE FROM events WHERE created_at < ?").run(eventsCutoff).changes,
    );
    database.exec("COMMIT");
  } catch (err) {
    database.exec("ROLLBACK");
    throw err;
  }
  // BE-071 (1.18.21): expirované sessions/tokeny/challenges/states
  // se mažou taky — jinak v DB zůstávají navždy. Tabulka nemusí
  // v izolovaném testu existovat, proto kontrola sqlite_master.
  // chatgpt_tokens se NEMAŽOU: refresh token může být platný i po
  // expiraci access tokenu. oauth_states nemá expires_at — maže se
  // podle created_at staršího než 1 den (state žije minuty).
  const nowIso = now.toISOString().slice(0, 19).replace("T", " ");
  const expired = {};
  const tables = [
    ["sessions", "sessions", "expires_at <= ?"],
    ["resetTokens", "reset_tokens", "expires_at <= ?"],
    ["emailVerificationTokens", "email_verification_tokens", "expires_at <= ?"],
    ["passkeyChallenges", "passkey_challenges", "expires_at <= ?"],
    ["googleOauthStates", "google_oauth_states", "expires_at <= ?"],
    ["googleLoginCodes", "google_login_codes", "expires_at <= ?"],
  ];
  for (const [key, table, cond] of tables) {
    const exists = database
      .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(table);
    expired[key] = exists
      ? Number(database.prepare(`DELETE FROM ${table} WHERE ${cond}`).run(nowIso).changes)
      : 0;
  }
  const oauthExists = database
    .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'oauth_states'")
    .get();
  expired.oauthStates = oauthExists
    ? Number(
        database
          .prepare("DELETE FROM oauth_states WHERE created_at < ?")
          .run(iso(1)).changes,
      )
    : 0;
  // Audit log admin akcí: retence 730 dnů.
  const auditExists = database
    .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'admin_audit_log'")
    .get();
  expired.adminAuditLog = auditExists
    ? Number(
        database
          .prepare("DELETE FROM admin_audit_log WHERE created_at < ?")
          .run(iso(RETENTION_DAYS.adminAuditLog)).changes,
      )
    : 0;
  // Tickety (1.20.0): vyřízený ticket se 12 měsíců po vyřízení
  // maže celý (text i jméno), ne jen e-mail při vyřízení.
  // resolved_at chybí u starých řádků před migrací — pak platí
  // created_at jako nejstarší možný čas vyřízení.
  const ticketCutoffDate = new Date(now);
  ticketCutoffDate.setUTCMonth(
    ticketCutoffDate.getUTCMonth() - TICKET_RESOLVED_RETENTION_MONTHS,
  );
  const ticketCutoff = ticketCutoffDate.toISOString().slice(0, 19).replace("T", " ");
  const ticketsExist = database
    .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'tickets'")
    .get();
  let ticketsResolved = 0;
  if (ticketsExist) {
    const ticketCols = database.prepare("PRAGMA table_info(tickets)").all().map((c) => c.name);
    ticketsResolved = ticketCols.includes("resolved_at")
      ? Number(
          database
            .prepare(
              `DELETE FROM tickets WHERE status = 'resolved'
                AND COALESCE(resolved_at, created_at) < ?`,
            )
            .run(ticketCutoff).changes,
        )
      : Number(
          database
            .prepare("DELETE FROM tickets WHERE status = 'resolved' AND created_at < ?")
            .run(ticketCutoff).changes,
        );
  }
  // GDPR audit práv: retence 3 roky (1.20.0).
  const gdprExists = database
    .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'gdpr_audit'")
    .get();
  expired.gdprAudit = gdprExists
    ? Number(
        database
          .prepare("DELETE FROM gdpr_audit WHERE created_at < ?")
          .run(new Date(now.getTime() - RETENTION_DAYS.gdprAudit * 86400000).toISOString())
          .changes,
      )
    : 0;
  // Párovací zprávy trezoru: expirované i převzaté se mažou
  // (payload se maže už při převzetí, řádek po expiraci).
  const pairingExists = database
    .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'vault_pairing'")
    .get();
  expired.vaultPairing = pairingExists
    ? Number(
        database
          .prepare("DELETE FROM vault_pairing WHERE expires_at <= ?")
          .run(new Date(now).toISOString())
          .changes,
      )
    : 0;
  // P1-02: hlášení záznamů hovorů se mažou po 180 dnech tady,
  // ne jen při dalším POST — jinak by při žádném dalším odeslání
  // zůstala v DB navždy. Tabulka nemusí v izolovaném testu existovat.
  const callLogExists = database
    .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'call_log_reports'")
    .get();
  const callLogReports = callLogExists
    ? Number(
        database
          .prepare("DELETE FROM call_log_reports WHERE created_at < ?")
          .run(iso(RETENTION_DAYS.callLogReports)).changes,
      )
    : 0;
  const commsPurged = purgeOldComms(database, now, RETENTION_DAYS.volunteerComms);
  // P1-2: bezpečnostní stav konverzací po TTL (2 h) a účetní
  // cooldown po 24 h se mažou — minimalizovaný stav se nedrží
  // déle, než zámek potřebuje. Tabulky nemusí v izolovaném
  // testu existovat.
  const safetyTablesExist = database
    .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'ai_safety_conversations'")
    .get();
  const safetyPurged = safetyTablesExist
    ? purgeSafetyState(database, now)
    : { safetyConversations: 0, safetyCooldowns: 0 };
  return {
    ...safetyPurged,
    volunteerCommsMessages: commsPurged.messages,
    volunteerCommsThreads: commsPurged.threads,
    feedbackApproved: Number(approved.changes),
    feedbackRejected: Number(rejected.changes),
    feedbackPending: Number(pending.changes),
    // Počet řádků events agregovaných do denních souhrnů a
    // smazaných (1.20.0; dřív prostý výmaz po 730 dnech).
    events: eventsDeleted,
    eventsAggregated: eventsDeleted,
    ticketsResolved,
    callLogReports,
    ...expired,
  };
}

// Retence se vymáhá při každém startu serveru (1.15.4) a pak
// pravidelně každých 6 hodin (P1-02) — dlouho běžící server bez
// restartu ani POST záznamů nesmí držet prošlá data. Timer je
// unref, takže sám nedrží proces (testy) naživu.
export const PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000;
purgeExpired();
const purgeTimer = setInterval(() => {
  try {
    purgeExpired();
  } catch {
    // Selhání jednoho běhu retence nesmí shodit server;
    // další běh za 6 hodin to zkusí znovu.
  }
}, PURGE_INTERVAL_MS);
purgeTimer.unref?.();

export const EVENT_TYPES = ["visit", "training_started", "training_completed", "apk_download"];
export const SCENARIO_IDS = [
  "pozar", "uraz", "bezvedomi", "ztraceny", "nehoda", "cizinec", "popalenina", "krvaceni", "plyn", "rodic-nedoma",
  "alergie", "bourka", "cizinec-odvoz", "dite-samo-doma", "dusi-se", "kousnuti", "otrava", "porezani", "sikana", "topi-se",
  "vloupani", "zachvat", "zlomenina",
];

function isValidEvent(body) {
  if (!body || typeof body !== "object") return "Tělo požadavku musí být JSON objekt.";
  if (typeof body.type !== "string" || !EVENT_TYPES.includes(body.type)) {
    return "Neplatný typ události.";
  }
  if (body.scenarioId !== undefined && body.scenarioId !== null) {
    if (typeof body.scenarioId !== "string" || body.scenarioId.length > 64) {
      return "Neplatné id scénáře.";
    }
    if (!SCENARIO_IDS.includes(body.scenarioId)) return "Neznámé id scénáře.";
  }
  if (typeof body.appVersion !== "string" || body.appVersion.length === 0 || body.appVersion.length > 32) {
    return "Neplatná verze aplikace.";
  }
  // Souhlas s unikátním připojením (1.18.21): příznak smí být jen
  // boolean a true jen u návštěvy. Bez něj se otisk IP nepočítá;
  // anonymní součet běží všem bez ohledu na příznak.
  if (body.uniqueConsent !== undefined && typeof body.uniqueConsent !== "boolean") {
    return "Neplatný souhlas s unikátním připojením.";
  }
  if (body.uniqueConsent === true && body.type !== "visit") {
    return "Souhlas s unikátním připojením patří jen k návštěvě.";
  }
  // Anonymní zdroj návštěvy (1.18.11): jen doména + UTM v bezpečném
  // tvaru. Cokoli jiného (cesta, parametry, identifikátory) odmítneme.
  if (body.source !== undefined && body.source !== null) {
    const src = body.source;
    if (typeof src !== "object") return "Neplatný zdroj návštěvy.";
    const domainOk =
      src.referrerDomain === "direct" ||
      (typeof src.referrerDomain === "string" &&
        src.referrerDomain.length <= 100 &&
        /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(src.referrerDomain));
    if (!domainOk) return "Neplatný zdroj návštěvy.";
    for (const key of ["utmSource", "utmMedium", "utmCampaign"]) {
      if (src[key] !== undefined && src[key] !== null) {
        if (typeof src[key] !== "string" || !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(src[key])) {
          return "Neplatný zdroj návštěvy.";
        }
      }
    }
  }
  return null;
}

function isValidFeedback(body) {
  if (!body || typeof body !== "object") return "Tělo požadavku musí být JSON objekt.";
  if (typeof body.text !== "string" || body.text.trim().length < 10 || body.text.trim().length > 1000) {
    return "Text podnětu musí mít 10–1000 znaků.";
  }
  if (body.contact !== undefined && body.contact !== null && body.contact !== "") {
    if (typeof body.contact !== "string" || body.contact.length > 120) {
      return "Kontakt může mít nejvýš 120 znaků.";
    }
  }
  // Souhlas se zveřejněním je nepovinný (1.18.17, audit P1-5):
  // soukromý podnět bez souhlasu musí jít odeslat. Chybějící
  // hodnota znamená false, přítomná musí být boolean.
  if (body.publishConsent !== undefined && typeof body.publishConsent !== "boolean") {
    return "Souhlas se zveřejněním musí být true nebo false.";
  }
  return null;
}

/** Stavy ticketu (1.18.4): nový → vyřizuje se → vyřízeno. */
export const TICKET_STATUSES = ["new", "in_progress", "resolved"];
export const TICKET_CATEGORIES = ["bug", "question", "idea", "other"];

/**
 * Validace kontaktního ticketu (1.18.4): e-mail povinný (jinak nejde
 * odpovědět), kategorie z povolených, zpráva 10–1000 znaků,
 * jméno nepovinné, max. 100 znaků.
 */
function isValidTicket(body) {
  if (!body || typeof body !== "object") return "Tělo požadavku musí být JSON objekt.";
  if (body.name !== undefined && body.name !== null && body.name !== "") {
    if (typeof body.name !== "string" || body.name.length > 100) {
      return "Jméno může mít nejvýš 100 znaků.";
    }
  }
  if (typeof body.email !== "string" || !isValidEmail(body.email.trim())) {
    return "Neplatná e-mailová adresa.";
  }
  if (typeof body.category !== "string" || !TICKET_CATEGORIES.includes(body.category)) {
    return "Neplatná kategorie zprávy.";
  }
  if (typeof body.message !== "string" || body.message.trim().length < 10 || body.message.trim().length > 1000) {
    return "Zpráva musí mít 10–1000 znaků.";
  }
  return null;
}

/**
 * Jednoduchý rate limit v paměti: max. N zápisů za minutu z jedné IP.
 * `hits` je Map jen v paměti procesu — IP se nikam neukládá,
 * neloguje a po restartu je pryč. Je to jediné zpracování IP
 * u návštěv bez souhlasu s unikátním připojením (1.18.21).
 * Prošlé klíče se mažou a odmítnutý požadavek se do seznamu
 * nepřidává (server/rateLimit.mjs).
 */
const WRITE_LIMIT = 30;
const hits = new Map();
function makeRateLimit(limit, bucket) {
  return (req, res, next) => {
    const ip = req.ip ?? "unknown";
    if (!rateLimitHit(hits, bucket + ":" + ip, limit)) {
      return res.status(429).json({ ok: false, error: "Příliš mnoho požadavků, zkuste to za chvíli." });
    }
    next();
  };
}
function rateLimit(req, res, next) {
  const ip = req.ip ?? "unknown";
  if (!rateLimitHit(hits, ip, WRITE_LIMIT)) {
    return res.status(429).json({ ok: false, error: "Příliš mnoho požadavků, zkuste to za chvíli." });
  }
  next();
}

/** Rate limit serverové AI (1.16.0): max. 20 hovorů za minutu na uživatele. */
const AI_LIMIT = 20;
const aiHits = new Map();
function aiRateLimit(userId, res, extra = {}) {
  if (!rateLimitHit(aiHits, userId, AI_LIMIT)) {
    res.status(429).json({
      ok: false, error: "Příliš mnoho dotazů na AI, zkuste to za chvíli.", ...extra,
    });
    return false;
  }
  return true;
}

/** Escapování textu do HTML (callback stránka, 1.16.0). */
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Uživatel podle hlavičky Authorization: Bearer <session token> (1.16.0). */
function authUser(req) {
  const header = req.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return getSessionUser(db, token);
}

/**
 * Role podle ADMIN_EMAILS — jen pro OVĚŘENÝ e-mail (1.18.17).
 * Registrace e-mailem a heslem ověřená není, takže nový účet je
 * vždy user; admin z ADMIN_EMAILS vznikne až ověřením e-mailu
 * (odkazem nebo přes Google).
 */
function roleForEmail(email, emailVerified) {
  return emailVerified && ADMIN_EMAILS.includes(String(email).toLowerCase())
    ? "admin"
    : "user";
}

/**
 * Srovnání role účtu s ověřením e-mailu (1.18.17): ověřený účet
 * z ADMIN_EMAILS povýší, neověřený admin se bezpečnostně sníží
 * (i kdyby byl poslední — ochrana posledního admina platí jen
 * pro ruční snížení ověřeného admina). Volá se při přihlášení,
 * /me a v requireAdmin, takže stará session admina neudrží.
 */
function promoteIfAdminEmail(user) {
  if (!user) return user;
  if (user.emailVerified !== true) {
    if (user.role === "admin") {
      db.prepare("UPDATE users SET role = 'user' WHERE id = ?").run(user.id);
      user.role = "user";
    }
    return user;
  }
  if (roleForEmail(user.email, true) === "admin" && user.role !== "admin") {
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(user.id);
    user.role = "admin";
  }
  return user;
}

/**
 * Admin override přepínačů (15. 12. 2026): vlastní přepínače
 * ověřeného admin účtu (Jiří) nad globálním stavem. Resolver
 * override uplatní jen pro role=admin + ověřený e-mail, takže
 * sem stačí předat uživatele po promoteIfAdminEmail; anonym
 * i běžný účet dostanou globální stav beze změny.
 */
function featureFlagUser(req) {
  return promoteIfAdminEmail(authUser(req));
}
function featureFlagOptionsForUser(user) {
  return user ? { user } : undefined;
}
/** Options pro účinnou kontrolu přihlášeného req.user (requireAuth). */
function featureFlagOptions(req) {
  return { user: promoteIfAdminEmail(req.user) };
}
/**
 * Seed „vše zapnuto“ pro vlastníka (ADMIN_UNLOCK_EMAILS, výchozí
 * Jiřího účet): proběhne jen jednou, dokud účet nemá žádný
 * override řádek; audit jen když seed skutečně proběhl.
 * Součástí seedu je plná automatická synchronizace napříč
 * zařízeními jen pro tento účet (Jiří 15. 12. 2026 19:32):
 * souhlasy sync_storage i vault_storage se evidují do
 * consent_records s verzí admin-unlock-2026-12-15, jen když
 * ještě nejsou udělené. Odvolání souhlasu později dál maže
 * data podle setConsent a seed se neopakuje (override řádky
 * existují), takže odvolaný souhlas se sám neobnoví.
 * Hranice „úplně všeho“: synchronizují se jen SYNC_DOC_KEYS
 * dokumenty a E2E trezor; PIN, session, tokeny ani povolení
 * SAFETY_EXIT se nesynchronizují nikdy.
 */
const ADMIN_UNLOCK_CONSENT_VERSION = "admin-unlock-2026-12-15";
function seedOwnerUnlockIfNeeded(user) {
  if (!user) return false;
  const actor = `session:user:${user.id}`;
  if (!ensureOwnerUnlockSeed(db, user, actor)) return false;
  const state = getConsentState(db, user.id);
  let grantedConsent = false;
  for (const [kind, granted] of [
    ["sync_storage", state.syncStorage],
    ["vault_storage", state.vaultStorage],
  ]) {
    if (granted) continue;
    setConsent(db, user.id, kind, true, ADMIN_UNLOCK_CONSENT_VERSION, {
      actorRole: "admin",
      parentalDeclaration: true,
      language: "cs",
    });
    grantedConsent = true;
  }
  logAdminAction(
    db, actor, "feature.override.seed", `user:${user.id}`,
    grantedConsent ? "all-on+sync-consent" : "all-on",
  );
  return true;
}

/** Jazyk e-mailu z požadavku klienta (1.18.21): jen "sk" znamená slovenštinu. */
function requestMailLanguage(req) {
  return req.body?.language === "sk" ? "sk" : "cs";
}

/** Expirace jednorázového tokenu v e-mailu (P1-5). */
function tokenExpiresAt(days) {
  return new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();
}
/**
 * Token bez času expirace (vydaný před P1-5) se konzervativně
 * považuje za expirovaný; nový jde poslat znovuodesláním,
 * které token rotuje a starý zneplatní.
 */
function tokenExpired(expiresAt) {
  if (!expiresAt) return true;
  const t = Date.parse(expiresAt);
  return !Number.isFinite(t) || t <= Date.now();
}

/** Odeslání ověřovacího e-mailu (fire-and-forget, token jen v e-mailu). */
function queueVerificationEmail(userId, email, language) {
  if (!mailer.enabled) return false;
  const token = createEmailVerificationToken(db, userId);
  void mailer.sendVerificationEmail(email, token, language);
  return true;
}

function requireAuth(req, res, next) {
  const user = authUser(req);
  if (!user) return res.status(401).json({ ok: false, error: "Nejste přihlášeni." });
  req.user = user;
  next();
}

/** Souhlas zákonného zástupce se serverovým hovorem/ukládáním (1.16.0). */
function hasServerConsent(userId) {
  const row = db.prepare("SELECT server_storage AS v FROM consents WHERE user_id = ?").get(userId);
  return row?.v === 1;
}

const AI_PROVIDERS = ["gemini", "groq", "cloudflare", "nvidia", "openrouter", "chatgpt"];

function isValidAiChat(body) {
  if (!body || typeof body !== "object") return "Tělo požadavku musí být JSON objekt.";
  if (typeof body.provider !== "string" || !AI_PROVIDERS.includes(body.provider)) {
    return "Neznámý poskytovatel AI.";
  }
  // P0 1.18.9: klientský systemPrompt se přijímá jen kvůli zpětné
  // kompatibilitě starých klientů a nikdy se nepoužije — server si
  // prompt staví sám z allowlistu personaId/line/language. Když je
  // přítomný, musí to být řetězec do 4000 znaků (limit těla).
  if (
    body.systemPrompt !== undefined &&
    (typeof body.systemPrompt !== "string" || body.systemPrompt.length > 4000)
  ) {
    return "Neplatný system prompt.";
  }
  if (!Array.isArray(body.history) || body.history.length > 30) {
    return "Neplatná historie hovoru.";
  }
  for (const m of body.history) {
    if (!m || typeof m !== "object" || (m.role !== "user" && m.role !== "model")) {
      return "Neplatná zpráva v historii.";
    }
    if (typeof m.text !== "string" || m.text.length > 1000) {
      return "Neplatná zpráva v historii.";
    }
  }
  // P1-03: volitelné ID scénářového kroku pro katalog schválených
  // odpovědí. Neznámé/chybějící ID není chyba tvaru, ale znamená
  // volný režim — ten při vypnutém freeCall handler odmítne
  // (P1-1, 14. 12. 2026). Tvar musí být bezpečný řetězec / číslo.
  for (const key of ["scenarioId", "stepId"]) {
    if (
      body[key] !== undefined &&
      (typeof body[key] !== "string" || body[key].length > 64 || !/^[a-z0-9-]+$/.test(body[key]))
    ) {
      return "Neplatné id scénáře nebo kroku.";
    }
  }
  if (
    body.optionIndex !== undefined &&
    (!Number.isInteger(body.optionIndex) || body.optionIndex < 0 || body.optionIndex > 10)
  ) {
    return "Neplatný index odpovědi.";
  }
  // P1-2: conversationId serverového zámku. Chybějící ID =
  // první tah (server založí a vrátí nové); přítomné musí mít
  // tvar serverem vydaného ID (base64url z 32 náhodných bajtů).
  if (
    body.conversationId !== undefined &&
    body.conversationId !== null &&
    (typeof body.conversationId !== "string" ||
      !/^[A-Za-z0-9_-]{32,64}$/.test(body.conversationId))
  ) {
    return "Neplatné id konverzace.";
  }
  return null;
}

/**
 * Tvar hlášení bezpečnostní události (P1-GPT-03): klient
 * posílá jen historii hovoru (server ji rediguje a sám
 * klasifikuje — klientský verdikt se nepřijímá ani
 * nepoužívá), jazyk, conversationId a zdroj brány. Žádný
 * poskytovatel, žádný system prompt, žádný text navíc.
 */
function isValidSafetyEvent(body) {
  if (!body || typeof body !== "object") return "Tělo požadavku musí být JSON objekt.";
  if (!Array.isArray(body.history) || body.history.length === 0 || body.history.length > 30) {
    return "Neplatná historie hovoru.";
  }
  let hasUserMessage = false;
  for (const m of body.history) {
    if (!m || typeof m !== "object" || (m.role !== "user" && m.role !== "model")) {
      return "Neplatná zpráva v historii.";
    }
    if (typeof m.text !== "string" || m.text.length > 1000) {
      return "Neplatná zpráva v historii.";
    }
    if (m.role === "user" && m.text.trim()) hasUserMessage = true;
  }
  if (!hasUserMessage) return "Historie hovoru neobsahuje žádnou větu dítěte.";
  if (
    body.language !== undefined &&
    body.language !== "cs" && body.language !== "sk"
  ) {
    return "Neplatný jazyk.";
  }
  if (
    body.source !== undefined &&
    !["free_call", "scenario", "authored_option", "ask_ai"].includes(body.source)
  ) {
    return "Neplatný zdroj bezpečnostní události.";
  }
  if (
    body.conversationId !== undefined &&
    body.conversationId !== null &&
    (typeof body.conversationId !== "string" ||
      !/^[A-Za-z0-9_-]{32,64}$/.test(body.conversationId))
  ) {
    return "Neplatné id konverzace.";
  }
  return null;
}

/**
 * Efektivní úroveň tahu z uloženého zámku + čerstvé
 * klasifikace (sdílí /api/ai/chat a /api/ai/safety-event):
 * - uložené S3/S4: další tah je S4;
 * - nouze (currentLevel 0) přebíjí jen výslovně přebitelné
 *   uložené S1 (off_topic/empty) — uložené prompt_injection,
 *   role_change, neznámý kód i legacy S1 bez kódu zůstávají
 *   S1 po TTL konverzace (P1-GPT-02), i když historie
 *   požadavku injection vynechá;
 * - jinak monotónní maximum a kumulace dvou S2 rodin = S3.
 */
function effectiveSafetyLevel(conversation, currentLevel, s2Families) {
  const storedLevel = conversation.stateLevel;
  if (storedLevel >= 3) return 4;
  const nonOverridable = hasNonOverridableStoredS1(conversation);
  if (storedLevel <= 1 && currentLevel === 0 && !nonOverridable) return 0;
  let level = Math.max(storedLevel, currentLevel, nonOverridable ? 1 : 0);
  if (level === 2 && s2Families.size >= 2) level = 3;
  return level;
}

/**
 * Důvěryhodná proxy (1.15.4, nález P1): Caddy v Dockeru je jediná
 * proxy před backendem. Důvěřujeme jen jí — tj. jen když je přímý
 * protějšek spojení na loopbacku nebo v privátní síti (Docker bridge,
 * Tailscale, LAN). Cizí X-Forwarded-For z internetu se pak ignoruje
 * a rate limit neomezuje všechny uživatele najednou ani nejde obejít
 * podvrženou hlavičkou.
 */
function isTrustedProxy(ip) {
  if (!ip || typeof ip !== "string") return false;
  const clean = ip.replace(/^::ffff:/, "");
  if (clean === "127.0.0.1" || clean === "::1") return true;
  if (/^10\./.test(clean)) return true;
  if (/^192\.168\./.test(clean)) return true;
  const m172 = clean.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./.test(clean)) return true; // CGNAT (Tailscale)
  return false;
}

/**
 * Prahování malých skupin (1.20.0, k=5): řádky, jejichž hlavní
 * počet je menší než k, se sloučí do jednoho řádku „ostatní“
 * (číselné sloupce se sečtou). Malá buňka by v kombinaci
 * s časem/zdrojem mohla nepřímo identifikovat návštěvníka.
 * Platí pro čerstvé events i denní souhrny — součty se dělají
 * před prahováním.
 */
export function applySmallCellThreshold(rows, labelKey, primaryKey, numericKeys, k = STATS_SMALL_CELL_K) {
  const kept = [];
  const other = { [labelKey]: "ostatní" };
  for (const key of numericKeys) other[key] = 0;
  let merged = 0;
  for (const row of rows) {
    if (Number(row[primaryKey] ?? 0) < k) {
      merged += 1;
      for (const key of numericKeys) other[key] += Number(row[key] ?? 0);
    } else {
      kept.push(row);
    }
  }
  if (merged > 0) kept.push(other);
  return kept;
}

export function createApp(options = {}) {
  // Kontrola MX domény při registraci (15. 12. 2026): výchozí
  // zapnutá, EMAIL_MX_CHECK=off ji vypne (testy s fiktivními
  // doménami); resolver je injektovatelný pro testy bez DNS.
  const emailMxCheckEnabled =
    options.emailMxCheck ??
    (options.emailMxResolver ? true : process.env.EMAIL_MX_CHECK !== "off");
  const emailMxResolver = options.emailMxResolver;
  // Našeptávač adresy (15. 12. 2026): klíč jen ze serverového
  // env, fetch injektovatelný pro testy. Bez klíče nedostupný.
  const geoapifyApiKey = options.geoapifyApiKey ?? process.env.GEOAPIFY_API_KEY ?? "";
  const addressSuggestFetch = options.addressSuggestFetch;
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", isTrustedProxy);
  // SEC-062 (1.18.21): bezpečnostní hlavičky pro každou odpověď API
  // (vč. HTML stránky ChatGPT callbacku). API vrací jen JSON, takže
  // CSP může být nejpřísnější možná; aplikace sama má vlastní CSP
  // meta v index.html. Session zatím zůstává Bearer token
  // v localStorage klienta (viz BLOCKED poznámka u serverAi.ts) —
  // CSP + nosniff + zákaz rámování snižují dopad případného XSS.
  app.use((_req, res, next) => {
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  // Synchronizace (1.18.22) má větší limit těla (256kb) jen pro
  // /api/sync; parser musí běžet před globálním 16kb, jinak by
  // globální větší sync tělo odmítl dřív. Ostatní cesty 16kb.
  app.use("/api/sync", express.json({ limit: "256kb" }));
  // Trezor (1.20.0): záznam až ~512 kB ciphertextu = ~683 kB
  // base64 + metadata, proto 1mb jen pro /api/vault.
  app.use("/api/vault", express.json({ limit: "1mb" }));
  app.use("/api/call-log-reports", express.json({ limit: "512kb" }));
  app.use("/api/volunteer-admin/media", express.json({ limit: "3mb" }));
  // Layout stránky (Puck-style editor): dokument až 600 položek
  // (validace stropuje serializovaný layout na 512 kB), proto
  // 1mb jen pro /api/volunteer-admin/web-layout.
  app.use("/api/volunteer-admin/web-layout", express.json({ limit: "1mb" }));
  app.use(express.json({ limit: "16kb" }));

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  /**
   * Verze aktuálního vydání pro automatické aktualizace (1.15.5).
   * Android při startu porovná versionCode s nainstalovanou verzí
   * a při vyšší verzi nabídne stažení APK z apkUrl. Instalaci pak
   * musí uživatel potvrdit v systémovém instalátoru (sideload nejde
   * plně tiše) — klient to tak uvádí ve výzvě i v nápovědě.
   */
  app.get("/api/version", (_req, res) => {
    const apk = getApkMetadata(APK_DOWNLOAD_DIR);
    res.json({
      version: APP_VERSION,
      // versionCode patří APK: z nasazeného souboru, jinak
      // z package.json vydání (soubor pak ale nenabízíme).
      versionCode: apk?.versionCode ?? APP_VERSION_CODE,
      apkUrl: apk ? APK_PUBLIC_URL : null,
      apkSha256: apk?.sha256 ?? null,
      apkSizeBytes: apk?.sizeBytes ?? null,
      apkVersion: apk?.version ?? null,
      // Samostatné verze služeb + rozsahy kompatibility z manifestu.
      services: SERVICE_MANIFEST?.sluzby ?? null,
      compatibility: SERVICE_MANIFEST?.kompatibilita ?? null,
      apk,
      changelog: APP_CHANGELOG,
    });
  });

  /**
   * Veřejné stažení aktuální APK z vlastního serveru (1.20.0):
   * soubor mimo dist v APK_DOWNLOAD_DIR, přesný název
   * bezpecne-se-samem.apk, MIME Android balíčku. Caddy routuje
   * /download/* na backend stejně jako /api/* (runbook).
   * Stažení se počítá jen jako anonymní součet (events
   * apk_download: typ + verze z metadat souboru; žádná IP, žádný
   * User-Agent, žádné ID zařízení se neukládá — IP vidí jen
   * rate limit v paměti procesu, jako u ostatních endpointů).
   * Počítá se plný GET bez Range; HEAD a pokračování stažení
   * (Range) součet nezvyšují, aby jedno stažení nebylo víckrát.
   */
  app.get(APK_METADATA_PATH, (_req, res) => {
    const apk = getApkMetadata(APK_DOWNLOAD_DIR);
    if (!apk) {
      return res.status(404).json({
        ok: false,
        available: false,
        error: "APK zatím není na serveru k dispozici.",
      });
    }
    return res.json({ ok: true, ...apk });
  });

  app.get(APK_DOWNLOAD_PATH, makeRateLimit(60, "apk-download"), (req, res) => {
    const apk = getApkMetadata(APK_DOWNLOAD_DIR);
    if (!apk) {
      return res.status(404).json({
        ok: false,
        available: false,
        error: "APK zatím není na serveru k dispozici.",
      });
    }
    if (req.method === "GET" && !req.get("range")) {
      try {
        db.prepare(
          "INSERT INTO events (type, scenario_id, app_version) VALUES ('apk_download', NULL, ?)",
        ).run(apk.version);
      } catch {
        // Počítání je vedlejší — stažení nesmí spadnout kvůli němu.
      }
    }
    return sendApkFile(req, res, APK_DOWNLOAD_DIR, apk);
  });

  /**
   * Vzdálené přepínače funkcí (1.19.0): veřejné čtení pro
   * aplikaci (žádná osobní data), změna jen admin + audit log.
   */
  app.get("/api/features", async (req, res) => {
    // QA-001: backend Feature Resolver je autorita; odpověď nese
    // i režim a stáří poslední ověřené konfigurace Controlu.
    // Přihlášený ověřený admin navíc vidí vlastní override
    // (adminOverride); anonym a běžný účet globální stav.
    // Vlastníkovi se tu při prvním přihlášení založí seed
    // „vše zapnuto“ (jen dokud nemá žádný override řádek).
    const user = featureFlagUser(req);
    seedOwnerUnlockIfNeeded(user);
    const { flags, resolver, adminOverride } = await resolveFeatureFlags(
      db, featureFlagOptionsForUser(user),
    );
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, flags, resolver, adminOverride, serverTime: new Date().toISOString() });
  });

  // Chat se Sofií na prezentačním webu (jen dospělí, přepínač
  // sofieChat výchozí vypnutý): POST /api/sofie/chat.
  // Implementace a zásady v server/sofieChat.mjs.
  // Admin override se na sofieChat endpoint NEUPLATŇUJE: je to
  // veřejný web bez účtu, takže platí jen globální stav
  // (místní AND Control), i když /api/features přihlášenému
  // adminovi ukáže sofieChat podle jeho override.
  registerSofieChatRoute(app, db, { resolveUser: (req) => promoteIfAdminEmail(authUser(req)) });

  /**
   * Bezplatné licence (1.19.0): veřejný klíč pro offline ověření
   * tokenu v aplikaci a serverové ověření platnosti (zneplatnění,
   * expirace, grace). Ověření posílá jen token a volitelně
   * instanceId/verzi — žádná data dětí; instanceId ani verze se
   * neukládají. Odpověď nikdy nenese osobní údaje držitele.
   * Vydávání a zneplatnění je jen pro admina níže.
   */
  app.get("/api/licenses/public-key", (_req, res) => {
    try {
      res.json({ ok: true, publicKeyJwk: getLicensePublicKeyJwk(db), productId: LICENSE_PRODUCT_ID });
    } catch {
      res.status(500).json({ ok: false, error: "Licence nejsou na serveru správně nastavené." });
    }
  });

  app.post("/api/licenses/verify", makeRateLimit(30, "license-verify"), (req, res) => {
    if (typeof req.body?.token !== "string" || req.body.token.trim() === "") {
      return res.status(400).json({ ok: false, error: "Chybí licenční token." });
    }
    // Platforma klienta (1.20.0): APK posílá "android", web/PWA
    // "web" (stejný allowlist jako Synthesis Control). Jen se
    // ověří a potvrdí v odpovědi — nikam se neukládá (žádné nové
    // sledování instalací; platformu per instalace drží Control).
    // Chybějící platforma (starší klient) projde beze změny.
    const platform = req.body?.platform;
    if (
      platform !== undefined &&
      !["web", "android", "ios", "desktop", "unknown"].includes(platform)
    ) {
      return res.status(400).json({ ok: false, error: "invalid_platform" });
    }
    try {
      const result = verifyLicenseToken(db, req.body.token.trim());
      res.json({ ok: true, ...result, ...(platform !== undefined ? { platform } : {}) });
    } catch {
      res.status(500).json({ ok: false, error: "Licence nejsou na serveru správně nastavené." });
    }
  });

  app.post("/api/stats/event", rateLimit, (req, res) => {
    const error = isValidEvent(req.body);
    if (error) return res.status(400).json({ ok: false, error });
    const src = req.body.type === "visit" ? req.body.source ?? null : null;
    db.prepare(
      "INSERT INTO events (type, scenario_id, app_version, source_referrer, utm_source, utm_medium, utm_campaign) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).run(
      req.body.type,
      req.body.scenarioId ?? null,
      req.body.appVersion,
      src?.referrerDomain ?? null,
      src?.utmSource ?? null,
      src?.utmMedium ?? null,
      src?.utmCampaign ?? null,
    );
    if (req.body.type === "visit" && req.body.uniqueConsent === true) {
      // Unikátní připojení (1.18.14, souhlas 1.18.21): otisk IP se
      // počítá jen s explicitním příznakem souhlasu v události.
      // Bez příznaku se IP pro statistiky vůbec nezpracuje (jediné
      // použití IP bez souhlasu je rate limit v paměti, viz
      // rateLimit — Map v procesu, nic se neukládá). IP se nikam
      // nezapisuje. Selhání měření nesmí shodit samotnou návštěvu.
      try {
        recordUniqueVisit(db, req.ip);
      } catch {
        // Měření je vedlejší — návštěva už je uložená.
      }
    }
    res.status(202).json({ ok: true });
  });

  app.get("/api/stats/summary", (_req, res) => {
    // Součty z čerstvých řádků events i denních souhrnů
    // (1.20.0); rozpad podle scénáře/zdroje se prahuje k=5.
    const counts = db
      .prepare(
        `SELECT type, SUM(n) AS n FROM (
           SELECT type, COUNT(*) AS n FROM events GROUP BY type
           UNION ALL
           SELECT type, SUM(count) AS n FROM event_daily_summaries GROUP BY type
         ) GROUP BY type`,
      )
      .all();
    const byType = Object.fromEntries(counts.map((r) => [r.type, Number(r.n)]));
    const byScenarioRaw = db
      .prepare(
        `SELECT scenarioId, SUM(started) AS started, SUM(completed) AS completed FROM (
           SELECT scenario_id AS scenarioId,
                  SUM(CASE WHEN type = 'training_started' THEN 1 ELSE 0 END) AS started,
                  SUM(CASE WHEN type = 'training_completed' THEN 1 ELSE 0 END) AS completed
             FROM events WHERE scenario_id IS NOT NULL GROUP BY scenario_id
           UNION ALL
           SELECT scenario_id AS scenarioId,
                  SUM(CASE WHEN type = 'training_started' THEN count ELSE 0 END) AS started,
                  SUM(CASE WHEN type = 'training_completed' THEN count ELSE 0 END) AS completed
             FROM event_daily_summaries WHERE scenario_id <> '' GROUP BY scenario_id
         ) GROUP BY scenarioId`,
      )
      .all()
      .map((r) => ({
        scenarioId: r.scenarioId,
        started: Number(r.started),
        completed: Number(r.completed),
      }));
    const byScenario = applySmallCellThreshold(
      byScenarioRaw, "scenarioId", "started", ["started", "completed"],
    );
    const bySourceRaw = db
      .prepare(
        `SELECT source, SUM(visits) AS visits FROM (
           SELECT COALESCE(utm_source, source_referrer) AS source, COUNT(*) AS visits
             FROM events
            WHERE type = 'visit' AND COALESCE(utm_source, source_referrer) IS NOT NULL
            GROUP BY source
           UNION ALL
           SELECT CASE WHEN utm_source <> '' THEN utm_source ELSE source_referrer END AS source,
                  SUM(count) AS visits
             FROM event_daily_summaries
            WHERE type = 'visit' AND (utm_source <> '' OR source_referrer <> '')
            GROUP BY source
         ) GROUP BY source ORDER BY visits DESC, source ASC LIMIT 50`,
      )
      .all()
      .map((r) => ({ source: r.source, visits: Number(r.visits) }));
    const bySource = applySmallCellThreshold(bySourceRaw, "source", "visits", ["visits"]);
    const updated = db.prepare("SELECT MAX(created_at) AS m FROM events").get();
    // Unikátní připojení (1.18.14): null = měření na serveru vypnuté
    // (chybí VISITOR_HASH_SECRET), ne nula návštěvníků.
    let unique = null;
    try {
      unique = uniqueVisitorsSummary(db);
    } catch {
      unique = null;
    }
    res.json({
      visits: byType.visit ?? 0,
      trainingsStarted: byType.training_started ?? 0,
      trainingsCompleted: byType.training_completed ?? 0,
      apkDownloads: byType.apk_download ?? 0,
      byScenario,
      bySource,
      uniqueToday: unique?.uniqueToday ?? null,
      uniqueLast7Days: unique?.uniqueLast7Days ?? null,
      updatedAt: updated?.m ?? null,
    });
  });

  app.post("/api/feedback", rateLimit, async (req, res) => {
    // Podnět jde i anonymně; přihlášenému ověřenému adminovi
    // platí jeho override, ostatním globální stav.
    if (!(await isFeatureEnabledEffective(db, "feedback", featureFlagOptionsForUser(featureFlagUser(req))))) {
      return res.status(403).json({ ok: false, code: "feature_disabled", error: "Podněty jsou dočasně vypnuté." });
    }
    const error = isValidFeedback(req.body);
    if (error) return res.status(400).json({ ok: false, error });
    const contact = typeof req.body.contact === "string" && req.body.contact.trim() !== ""
      ? req.body.contact.trim()
      : null;
    const publishConsent = req.body.publishConsent === true;
    const result = db
      .prepare("INSERT INTO feedback (text, contact, publish_consent) VALUES (?, ?, ?)")
      .run(req.body.text.trim(), contact, publishConsent ? 1 : 0);
    const id = Number(result.lastInsertRowid);
    // Upozornění adminovi (1.18.16) — fire-and-forget, selhání
    // odeslání nesmí ovlivnit uložení ani odpověď.
    void mailer.notifyFeedback({
      id,
      text: req.body.text.trim(),
      hasContact: !!contact,
      publishConsent,
    });
    res.status(201).json({ ok: true, id, publishConsent });
  });

  /**
   * Veřejný výpis: jen schválené podněty SE souhlasem se
   * zveřejněním (1.18.17), bez kontaktu. Soukromý podnět se
   * veřejně neukáže nikdy, ani po schválení.
   */
  app.get("/api/feedback", (_req, res) => {
    const rows = db
      .prepare(
        "SELECT id, text, created_at AS createdAt FROM feedback WHERE status = 'approved' AND publish_consent = 1 ORDER BY id DESC LIMIT 100",
      )
      .all();
    res.json({ feedback: rows });
  });

  /**
   * Admin přístup (RBAC, 1.18.15): buď hlavička x-admin-token
   * (ADMIN_TOKEN, jako dřív), nebo přihlášený účet s rolí admin.
   * Běžný přihlášený uživatel dostane 403, nepřihlášený 401.
   */
  function requireAdmin(req, res, next) {
    if (ADMIN_TOKEN && req.get("x-admin-token") === ADMIN_TOKEN) {
      req.adminVia = "token";
      return next();
    }
    const user = promoteIfAdminEmail(authUser(req));
    if (user?.role === "admin" && user.emailVerified === true) {
      req.user = user;
      req.adminVia = "session";
      return next();
    }
    if (user) return res.status(403).json({ ok: false, error: "Tato akce je jen pro administrátory." });
    if (!ADMIN_TOKEN && ADMIN_EMAILS.length === 0) {
      return res.status(503).json({ ok: false, error: "Správa podnětů není na serveru zapnutá." });
    }
    return res.status(401).json({ ok: false, error: "Neplatný token." });
  }


  /**
   * Odeslání záznamů hovorů k vylepšení odpovědí (1.19.1).
   * Jen s výslovným souhlasem rodiče (consent === true) z aplikace
   * za PINem. Server anonymizaci zopakuje silnou redakcí
   * (P1-01, redactForServer): profilová pole zahodí, časy zkrátí
   * na den, v textech i názvu scénáře skryje adresu, PSČ, školu,
   * datum, jméno a mezinárodní telefony a vlastní scénář uloží
   * bez názvu i bez ID (jen vestavěný drží veřejné ID katalogu).
   * Retence nejvýš 180 dnů (purgeExpired + interval, P1-02),
   * výpis jen administrátorovi.
   */
  app.post("/api/call-log-reports", rateLimit, (req, res) => {
    const body = req.body ?? {};
    if (body.consent !== true) {
      return res.status(400).json({ ok: false, error: "Chybí výslovný souhlas rodiče s odesláním záznamů." });
    }
    if (!Array.isArray(body.logs) || body.logs.length === 0 || body.logs.length > 30) {
      return res.status(400).json({ ok: false, error: "Záznamy musí být seznam 1 až 30 hovorů." });
    }
    const cleanText = (t) => redactForServer(String(t ?? "").slice(0, 2000));
    let totalEntries = 0;
    const logs = [];
    for (const log of body.logs) {
      if (!log || typeof log !== "object" || !Array.isArray(log.entries)) {
        return res.status(400).json({ ok: false, error: "Neplatný tvar záznamu hovoru." });
      }
      totalEntries += log.entries.length;
      if (totalEntries > 2000) {
        return res.status(400).json({ ok: false, error: "Záznamy jsou moc velké." });
      }
      const builtinScenario =
        log.kind !== "free" &&
        typeof log.scenarioId === "string" &&
        SCENARIO_IDS.includes(log.scenarioId);
      logs.push({
        kind: log.kind === "free" ? "free" : "scenario",
        // Vlastní scénář bez ID i bez názvu (P1-01).
        scenarioId: builtinScenario ? log.scenarioId : undefined,
        scenarioTitle:
          builtinScenario && typeof log.scenarioTitle === "string"
            ? cleanText(log.scenarioTitle).slice(0, 120)
            : undefined,
        line: ["112", "150", "155", "158"].includes(String(log.line)) ? String(log.line) : "112",
        personaName: cleanText(log.personaName).slice(0, 60),
        day: /^\d{4}-\d{2}-\d{2}/.test(String(log.day ?? log.startedAt ?? "")) ? String(log.day ?? log.startedAt).slice(0, 10) : null,
        provider: typeof log.provider === "string" ? cleanText(log.provider).slice(0, 40) : undefined,
        model: typeof log.model === "string" ? cleanText(log.model).slice(0, 80) : undefined,
        route: ["server", "direct", "prepared"].includes(log.route) ? log.route : undefined,
        entries: log.entries.slice(0, 200).map((e) => ({
          role: e?.role === "child" ? "child" : "dispatcher",
          text: cleanText(e?.text),
          source: ["ai", "fallback", "prepared", "rescue"].includes(e?.source) ? e.source : undefined,
        })),
      });
    }
    purgeExpired();
    const result = db.prepare(
      "INSERT INTO call_log_reports (app_version, language, log_count, logs_json) VALUES (?, ?, ?, ?)",
    ).run(
      String(body.appVersion ?? "").slice(0, 20) || "neznámá",
      body.language === "sk" ? "sk" : "cs",
      logs.length,
      JSON.stringify(logs),
    );
    res.status(201).json({ ok: true, id: Number(result.lastInsertRowid), logCount: logs.length });
  });

  app.get("/api/admin/call-log-reports", requireAdmin, (_req, res) => {
    const rows = db.prepare(
      "SELECT id, app_version AS appVersion, language, log_count AS logCount, created_at AS createdAt FROM call_log_reports ORDER BY id DESC LIMIT 100",
    ).all();
    res.json({ ok: true, reports: rows });
  });

  app.get("/api/admin/call-log-reports/:id", requireAdmin, (req, res) => {
    const row = db.prepare(
      "SELECT id, app_version AS appVersion, language, log_count AS logCount, logs_json AS logsJson, created_at AS createdAt FROM call_log_reports WHERE id = ?",
    ).get(Number(req.params.id));
    if (!row) return res.status(404).json({ ok: false, error: "Hlášení nenalezeno." });
    res.json({ ok: true, report: { ...row, logs: JSON.parse(row.logsJson), logsJson: undefined } });
  });

  app.delete("/api/admin/call-log-reports/:id", requireAdmin, (req, res) => {
    const result = db.prepare("DELETE FROM call_log_reports WHERE id = ?").run(Number(req.params.id));
    if (result.changes === 0) return res.status(404).json({ ok: false, error: "Hlášení nenalezeno." });
    logAdminAction(db, req.adminVia ?? "admin", "call_log_report_delete", String(req.params.id));
    res.json({ ok: true });
  });

  /** Seznam účtů a rolí — jen admin (RBAC, 1.18.15). */
  app.get("/api/admin/users", requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        "SELECT id, email, role, email_verified_at AS emailVerifiedAt, created_at AS createdAt FROM users ORDER BY id ASC",
      )
      .all()
      .map((r) => ({
        id: r.id,
        email: r.email,
        role: normalizeRole(r.role),
        emailVerified: r.emailVerifiedAt !== null,
        createdAt: r.createdAt,
      }));
    res.json({ ok: true, users: rows });
  });

  /**
   * Změna role účtu — jen admin (RBAC, 1.18.15). Posledního admina
   * nejde snížit, aby správa nezůstala bez administrátora; přes
   * ADMIN_TOKEN to jde vždy jako nouzová cesta, když admin existuje.
   */
  app.post("/api/admin/users/:id/role", requireAdmin, (req, res) => {
    const role = req.body?.role;
    if (role !== "user" && role !== "admin") {
      return res.status(400).json({ ok: false, error: "Role musí být user nebo admin." });
    }
    const target = db
      .prepare("SELECT id, email, role, email_verified_at AS emailVerifiedAt FROM users WHERE id = ?")
      .get(req.params.id);
    if (!target) return res.status(404).json({ ok: false, error: "Účet nenalezen." });
    const targetVerified = target.emailVerifiedAt !== null;
    // Adminem smí být jen ověřený účet (1.18.17) — ani ručním
    // povýšením jiným adminem.
    if (role === "admin" && !targetVerified) {
      return res.status(409).json({
        ok: false,
        code: "email_not_verified",
        error: "Administrátorem může být jen účet s ověřeným e-mailem.",
      });
    }
    if (role === "user" && normalizeRole(target.role) === "admin" && targetVerified) {
      // Ochrana posledního admina počítá jen ověřené adminy;
      // snížení neověřeného admina (bezpečnostní) nikdy neblokuje.
      const admins = db
        .prepare(
          "SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND email_verified_at IS NOT NULL",
        )
        .get().n;
      if (admins <= 1) {
        return res.status(409).json({ ok: false, error: "Posledního administrátora nejde snížit." });
      }
    }
    db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, target.id);
    logAdminAction(db, adminActor(req), "user.role", `user:${target.id}`, role);
    res.json({
      ok: true,
      user: { id: target.id, email: target.email, role, emailVerified: targetVerified },
    });
  });

  /** Přepínače funkcí pro administraci — jen admin (1.19.0).
   * QA-001/002: vedle místního stavu i účinný stav z resolveru
   * (vč. Controlu) a detail resolveru, aby administrace nikdy
   * neukazovala zapnuto proti účinnému API. */
  app.get("/api/admin/features", requireAdmin, async (req, res) => {
    // Session admin navíc vidí vlastní override a účinný stav
    // pro sebe; x-admin-token žádný účet nemá (myOverrides null).
    // Vlastníkovi se i tady při prvním přihlášení založí seed.
    const sessionUser = req.adminVia === "session" ? req.user : null;
    seedOwnerUnlockIfNeeded(sessionUser);
    const audit = db.prepare(
      `SELECT id, actor, action, target, detail, created_at AS createdAt
         FROM admin_audit_log
        WHERE action IN ('feature.set', 'feature.override.set', 'feature.override.seed')
        ORDER BY id DESC LIMIT 50`,
    ).all();
    const { flags, resolver } = await resolveFeatureFlags(db);
    const mine = sessionUser
      ? await resolveFeatureFlags(db, { user: sessionUser })
      : null;
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      features: listFeatureFlags(db),
      effective: flags,
      effectiveForMe: mine ? mine.flags : null,
      myOverrides: sessionUser ? listFeatureFlagOverrides(db, sessionUser.id) : null,
      adminOverride: mine ? mine.adminOverride : { active: false, keys: [] },
      resolver: { ...resolver, ...resolverAdminMeta() },
      audit,
      serverTime: new Date().toISOString(),
    });
  });

  /**
   * Vlastní admin override: mění jen přepínače přihlášeného
   * ověřeného admin účtu, globální stav ani ostatní účty ne.
   * Jen session admin — x-admin-token účet nemá, takže 403
   * override_requires_session. Citlivé klíče vyžadují confirm.
   * Routy musí být před POST /api/admin/features/:key, jinak
   * by "override-all" spadlo do :key.
   */
  function requireSessionAdminForOverride(req, res) {
    if (req.adminVia === "session" && req.user) return true;
    res.status(403).json({
      ok: false,
      code: "override_requires_session",
      error: "Vlastní přepínače může měnit jen přihlášený administrátor, ne admin token.",
    });
    return false;
  }
  async function overrideResponse(req, res, extra) {
    const mine = await resolveFeatureFlags(db, { user: req.user });
    res.json({
      ok: true,
      ...extra,
      myOverrides: listFeatureFlagOverrides(db, req.user.id),
      effectiveForMe: mine.flags,
      adminOverride: mine.adminOverride,
      serverTime: new Date().toISOString(),
    });
  }

  app.post("/api/admin/features/override-all", requireAdmin, async (req, res) => {
    if (!requireSessionAdminForOverride(req, res)) return;
    if (typeof req.body?.enabled !== "boolean") {
      return res.status(400).json({ ok: false, error: "enabled musí být true nebo false." });
    }
    if (req.body.confirm !== true) {
      return res.status(409).json({ ok: false, code: "confirmation_required", error: "Hromadná změna vlastních přepínačů vyžaduje výslovné potvrzení." });
    }
    for (const feature of listFeatureFlags(db)) {
      setFeatureFlagOverride(
        db, req.user.id, feature.key, req.body.enabled, adminActor(req), true,
      );
    }
    logAdminAction(
      db, adminActor(req), "feature.override.set", "feature:all",
      req.body.enabled ? "all-on" : "all-off",
    );
    await overrideResponse(req, res, { enabled: req.body.enabled });
  });

  app.post("/api/admin/features/override/:key", requireAdmin, async (req, res) => {
    if (!requireSessionAdminForOverride(req, res)) return;
    if (typeof req.body?.enabled !== "boolean") {
      return res.status(400).json({ ok: false, error: "enabled musí být true nebo false." });
    }
    const before = listFeatureFlagOverrides(db, req.user.id)
      .find((o) => o.key === req.params.key);
    const updated = setFeatureFlagOverride(
      db, req.user.id, req.params.key, req.body.enabled, adminActor(req),
      req.body.confirm === true,
    );
    if (!updated) return res.status(404).json({ ok: false, error: "Neznámá funkce." });
    if (updated.confirmationRequired) {
      return res.status(409).json({ ok: false, code: "confirmation_required", error: "Citlivá funkce vyžaduje výslovné potvrzení změny." });
    }
    const beforeLabel = before?.enabled === true ? "on" : before?.enabled === false ? "off" : "none";
    logAdminAction(
      db, adminActor(req), "feature.override.set", `feature:${updated.key}`,
      `${beforeLabel}->${updated.enabled ? "on" : "off"}`,
    );
    await overrideResponse(req, res, { override: updated });
  });

  app.post("/api/admin/features/:key", requireAdmin, async (req, res) => {
    if (typeof req.body?.enabled !== "boolean") {
      return res.status(400).json({ ok: false, error: "enabled musí být true nebo false." });
    }
    if (req.body.expectedEnabled !== undefined && typeof req.body.expectedEnabled !== "boolean") {
      return res.status(400).json({ ok: false, error: "expectedEnabled musí být true nebo false." });
    }
    const before = isFeatureEnabled(db, req.params.key);
    const updated = setFeatureFlag(
      db, req.params.key, req.body.enabled, adminActor(req),
      req.body.confirm === true, req.body.expectedEnabled,
    );
    if (!updated) return res.status(404).json({ ok: false, error: "Neznámá funkce." });
    if (updated.conflict) {
      // Souběžný admin: vracíme potvrzený stav, klient se srovná.
      return res.status(409).json({
        ok: false, code: "feature_conflict",
        error: "Stav mezitím změnil jiný administrátor. Zobrazen je potvrzený stav ze serveru.",
        feature: listFeatureFlags(db).find((f) => f.key === updated.key),
      });
    }
    if (updated.confirmationRequired) {
      return res.status(409).json({ ok: false, code: "confirmation_required", error: "Citlivá funkce vyžaduje výslovné potvrzení změny." });
    }
    logAdminAction(
      db, adminActor(req), "feature.set", `feature:${updated.key}`,
      `${before ? "on" : "off"}->${updated.enabled ? "on" : "off"}`,
    );
    const { flags, resolver } = await resolveFeatureFlags(db);
    res.json({
      ok: true, feature: updated, flags: getFeatureFlags(db),
      effective: flags, resolver, serverTime: new Date().toISOString(),
    });
  });

  /**
   * Bezplatné licence pro administraci — jen admin (1.19.0).
   * Vydání i zneplatnění se zapisuje do audit logu (bez jména a
   * e-mailu držitele v auditu). Token se vrací jen při vydání;
   * seznam tokeny neobsahuje, ztracený token znamená vydat nový.
   */
  app.get("/api/admin/licenses", requireAdmin, (_req, res) => {
    const audit = db.prepare(
      "SELECT id, actor, action, target, detail, created_at AS createdAt FROM admin_audit_log WHERE action LIKE 'license.%' ORDER BY id DESC LIMIT 50",
    ).all();
    res.json({ ok: true, licenses: listLicenses(db), audit });
  });

  app.post("/api/admin/licenses", requireAdmin, (req, res) => {
    const input = validateLicenseInput(req.body);
    if (input.error) return res.status(400).json({ ok: false, error: input.error });
    try {
      const { license, token } = issueLicense(db, input, adminActor(req));
      logAdminAction(
        db,
        adminActor(req),
        "license.issue",
        `license:${license.licenseId}`,
        license.kind ? `${license.edition}/${license.kind}` : license.edition,
      );
      res.status(201).json({ ok: true, license, token });
    } catch {
      res.status(500).json({ ok: false, error: "Licence nejsou na serveru správně nastavené." });
    }
  });

  app.post("/api/admin/licenses/:id/revoke", requireAdmin, (req, res) => {
    const result = revokeLicense(db, req.params.id);
    if (!result) return res.status(404).json({ ok: false, error: "Licence nenalezena." });
    if (!result.alreadyRevoked) {
      logAdminAction(db, adminActor(req), "license.revoke", `license:${result.license.licenseId}`);
    }
    res.json({ ok: true, license: result.license });
  });

  app.post("/api/feedback/:id/approve", requireAdmin, (req, res) => {
    const result = db
      .prepare(
        "UPDATE feedback SET status = 'approved', decided_at = datetime('now'), contact = NULL WHERE id = ? AND status = 'pending'",
      )
      .run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ ok: false, error: "Podnět nenalezen nebo už vyřízený." });
    logAdminAction(db, adminActor(req), "feedback.approve", `feedback:${req.params.id}`);
    res.json({ ok: true });
  });

  app.post("/api/feedback/:id/reject", requireAdmin, (req, res) => {
    const result = db
      .prepare(
        "UPDATE feedback SET status = 'rejected', decided_at = datetime('now'), contact = NULL WHERE id = ? AND status = 'pending'",
      )
      .run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ ok: false, error: "Podnět nenalezen nebo už vyřízený." });
    logAdminAction(db, adminActor(req), "feedback.reject", `feedback:${req.params.id}`);
    res.json({ ok: true });
  });

  /**
   * Smazání podnětu (1.15.4, retence) — jen pro Jiřího. Maže celý
   * záznam včetně kontaktu, bez ohledu na stav. Slouží i k výmazu
   * na žádost (právo na výmaz, GDPR čl. 17) a k odvolání souhlasu.
   */
  app.delete("/api/feedback/:id", requireAdmin, (req, res) => {
    const result = db.prepare("DELETE FROM feedback WHERE id = ?").run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ ok: false, error: "Podnět nenalezen." });
    logAdminAction(db, adminActor(req), "feedback.delete", `feedback:${req.params.id}`);
    res.json({ ok: true });
  });

  /** Ruční spuštění retence (1.15.4) — smaže prošlé záznamy, vrátí počty. */
  app.post("/api/admin/purge", requireAdmin, (req, res) => {
    const purged = purgeExpired();
    logAdminAction(db, adminActor(req), "admin.purge", null, JSON.stringify(purged));
    res.json({ ok: true, purged });
  });

  /** Čekající podněty — jen pro Jiřího (moderace z Termuxu). */
  app.get("/api/feedback/pending", requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        "SELECT id, text, contact, publish_consent AS publishConsent, created_at AS createdAt FROM feedback WHERE status = 'pending' ORDER BY id ASC",
      )
      .all()
      .map((r) => ({ ...r, publishConsent: r.publishConsent === 1, reviews: listFeedbackReviews(db, r.id) }));
    res.json({ feedback: rows });
  });

  // ── Kontaktní tickety (1.18.4) ──────────────────────────────────
  // Soukromá pošta od rodičů (chyba / dotaz / nápad): na rozdíl od
  // podnětů se nikdy nezveřejňuje. E-mail je povinný (jinak nejde
  // odpovědět) a po vyřízení ticketu se z databáze smaže, text
  // zůstává pro evidenci. Nový ticket pošle upozornění adminovi
  // e-mailem, když je nastavené SMTP (1.18.16).

  /** Veřejné odeslání ticketu — stejný rate limit jako podněty (30/min z IP). */
  app.post("/api/tickets", rateLimit, (req, res) => {
    const error = isValidTicket(req.body);
    if (error) return res.status(400).json({ ok: false, error });
    const name =
      typeof req.body.name === "string" && req.body.name.trim() !== ""
        ? req.body.name.trim()
        : null;
    const result = db
      .prepare("INSERT INTO tickets (name, email, category, message) VALUES (?, ?, ?, ?)")
      .run(name, req.body.email.trim(), req.body.category, req.body.message.trim());
    const id = Number(result.lastInsertRowid);
    // Upozornění adminovi (1.18.16) — fire-and-forget s Reply-To
    // na odesílatele; selhání nesmí ovlivnit uložení ani odpověď.
    void mailer.notifyTicket({
      id,
      name,
      email: req.body.email.trim(),
      category: req.body.category,
      message: req.body.message.trim(),
    });
    res.status(201).json({ ok: true, id });
  });

  /** Všechny tickety — jen pro Jiřího (e-mail je vidět jen adminovi, nikdy veřejně). */
  app.get("/api/tickets", requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        "SELECT id, name, email, category, message, status, created_at AS createdAt FROM tickets ORDER BY id DESC",
      )
      .all();
    res.json({ tickets: rows });
  });

  /** Čekající tickety (nové + vyřizující se) — jen pro Jiřího. */
  app.get("/api/tickets/pending", requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        "SELECT id, name, email, category, message, status, created_at AS createdAt FROM tickets WHERE status IN ('new', 'in_progress') ORDER BY id ASC",
      )
      .all();
    res.json({ tickets: rows });
  });

  /**
   * Změna stavu ticketu — jen pro Jiřího. Při přechodu na „vyřízeno"
   * se e-mail z databáze smaže (podmínky užití, bod 9.4), text
   * ticketu zůstává pro evidenci.
   */
  app.post("/api/tickets/:id/status", requireAdmin, (req, res) => {
    const status = req.body?.status;
    if (typeof status !== "string" || !TICKET_STATUSES.includes(status)) {
      return res.status(400).json({ ok: false, error: "Neplatný stav ticketu." });
    }
    const result =
      status === "resolved"
        ? db
            .prepare(
              "UPDATE tickets SET status = 'resolved', email = NULL, resolved_at = datetime('now') WHERE id = ?",
            )
            .run(req.params.id)
        : db
            .prepare("UPDATE tickets SET status = ?, resolved_at = NULL WHERE id = ?")
            .run(status, req.params.id);
    if (result.changes === 0) return res.status(404).json({ ok: false, error: "Ticket nenalezen." });
    logAdminAction(db, adminActor(req), "ticket.status", `ticket:${req.params.id}`, status);
    res.json({ ok: true });
  });

  /** Smazání ticketu — jen pro Jiřího (výmaž na žádost, GDPR čl. 17). */
  app.delete("/api/tickets/:id", requireAdmin, (req, res) => {
    const result = db.prepare("DELETE FROM tickets WHERE id = ?").run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ ok: false, error: "Ticket nenalezen." });
    logAdminAction(db, adminActor(req), "ticket.delete", `ticket:${req.params.id}`);
    res.json({ ok: true });
  });

  // ── Účty rodičů a souhlas (1.16.0) ──────────────────────────────

  /**
   * Registrace rodiče: e-mail + heslo (min. 8 znaků). Heslo jen
   * jako scrypt hash. Účet vzniká NEOVĚŘENÝ (1.18.17): role je
   * vždy user (i pro e-mail z ADMIN_EMAILS) a na adresu jde
   * ověřovací odkaz platný 24 hodin. Session neověřeného účtu
   * je omezená — admin endpointy vrací 403 a passkey přidat
   * nejde, dokud e-mail není ověřený. Bez SMTP se žádný odkaz
   * neposílá a odpověď to poctivě řekne; účet plně aktivní
   * nevznikne ani tehdy.
   */
  // Limity profilů podle typu užívání nastavuje administrátor
  // v Controlu (kategorie Licence); backend si je čte z veřejného
  // endpointu Controlu s cache a při výpadku drží poslední známé
  // hodnoty, jinak výchozí. Výpadek Controlu dítěti nic neblokuje.
  let profileLimitsCache = { limits: { ...DEFAULT_PROFILE_LIMITS }, fetchedAt: 0 };
  async function currentProfileLimits() {
    if (Date.now() - profileLimitsCache.fetchedAt < 60_000) return profileLimitsCache.limits;
    for (const base of controlBaseUrls()) {
      try {
        const resp = await fetch(`${base}/v1/products/BEZPECNE_SE_SAMEM/profile-limits`, {
          signal: AbortSignal.timeout(2500),
        });
        if (!resp.ok) continue;
        const data = await resp.json().catch(() => null);
        const limits = normalizeProfileLimits(data?.profileLimits);
        if (limits) {
          profileLimitsCache = { limits, fetchedAt: Date.now() };
          return limits;
        }
      } catch { /* další adresa / fallback */ }
    }
    profileLimitsCache.fetchedAt = Date.now();
    return profileLimitsCache.limits;
  }
  /**
   * Správce školy registrovaný až po schválení licence: po
   * ověření e-mailu účtu se čekající členství správce se
   * stejným e-mailem naváže na účet (podmínky a bezpečnost
   * v linkVerifiedOrganizationAdmin). Volá se po každém
   * ověření e-mailu (odkaz, reset hesla, Google) a hojivě
   * i při přihlášení už ověřeného účtu, aby se navázali
   * i správci zaseknutí před touto opravou. Každé navázání
   * se audituje bez e-mailu v detailu; odpověď API se
   * nemění (bez enumerace čekajících členství).
   */
  function linkOrganizationAdminAfterEmailVerified(userId) {
    for (const linked of linkVerifiedOrganizationAdmin(db, userId)) {
      logAdminAction(db, `session:user:${userId}`, "organization.admin_linked",
        `organization:${linked.organizationId}`, linked.usageType);
    }
  }
  async function profileLimitInfo(userId) {
    const usage = getUserUsage(db, userId);
    const limits = await currentProfileLimits();
    const organization = getUserOrganization(db, userId);
    return {
      usageTypes: usage?.usageTypes ?? null,
      organization,
      profileLimit: Math.max(
        effectiveProfileLimit(usage, limits),
        organization?.profilesPerTeacher ?? 0,
      ),
      profileLimits: limits,
      profileLimitOverride: usage?.profileLimitOverride ?? null,
      profileLimitGrandfathered: usage?.profileLimitGrandfathered ?? null,
    };
  }

  /**
   * Kontrola e-mailu před registrací (15. 12. 2026): formát,
   * návrh opravy překlepu domény a MX stav domény. Existenci
   * schránky prokazuje až ověřovací odkaz; existence účtu se
   * tady nikdy neprozrazuje (žádný dotaz do users).
   */
  app.post("/api/auth/email-check", makeRateLimit(30, "email-check"), async (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!isValidEmail(email)) {
      return res.json({ ok: true, formatValid: false, suggestion: null, mx: "unknown" });
    }
    const suggestion = suggestEmailDomain(email);
    const mx = emailMxCheckEnabled
      ? await checkEmailDomainMx(email.slice(email.lastIndexOf("@") + 1), emailMxResolver)
      : "unknown";
    return res.json({ ok: true, formatValid: true, suggestion, mx });
  });

  /**
   * Našeptávač adresy krizové karty (15. 12. 2026): proxy na
   * Geoapify free tarif. Klient posílá jen rozepsaný text a zemi
   * a jen po výslovném souhlasu rodiče v UI; text se neloguje
   * ani neukládá, Geoapify vidí IP backendu. Bez klíče 503 a
   * ruční zadání běží dál.
   */
  app.post("/api/address/suggest", makeRateLimit(60, "address-suggest"), async (req, res) => {
    const result = await suggestAddress({
      text: req.body?.text,
      country: req.body?.country,
      apiKey: geoapifyApiKey,
      ...(addressSuggestFetch ? { fetchImpl: addressSuggestFetch } : {}),
    });
    if (!result.ok) {
      const status = result.code === "address_suggest_query" ? 400 : 503;
      return res.status(status).json({ ok: false, code: result.code, suggestions: [] });
    }
    return res.json({ ok: true, suggestions: result.suggestions });
  });

  app.post("/api/auth/register", makeRateLimit(10, "auth"), async (req, res) => {
    // Registrace je veřejná a účet ještě neexistuje: admin
    // override se neuplatňuje, platí jen globální stav.
    if (!(await isFeatureEnabledEffective(db, "registration"))) {
      return res.status(403).json({ ok: false, code: "feature_disabled", error: "Registrace nových účtů je dočasně vypnutá." });
    }
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!isValidEmail(email)) return res.status(400).json({ ok: false, error: "Neplatná e-mailová adresa." });
    // Doména prokazatelně bez MX poštu nepřijímá — ověřovací
    // odkaz by nikdy nedorazil. DNS výpadek („unknown“) registraci
    // neblokuje; existenci schránky prokazuje až ověřovací odkaz.
    if (emailMxCheckEnabled) {
      const mx = await checkEmailDomainMx(email.slice(email.lastIndexOf("@") + 1), emailMxResolver);
      if (mx === "no_mx") {
        const suggestion = suggestEmailDomain(email);
        return res.status(400).json({
          ok: false,
          code: "email_domain_no_mx",
          suggestion,
          error: suggestion
            ? `Doména tohoto e-mailu nepřijímá poštu. Nemysleli jste ${suggestion}?`
            : "Doména tohoto e-mailu nepřijímá poštu. Zkontrolujte prosím adresu, ověřovací odkaz by nedorazil.",
        });
      }
    }
    if (password.length < 8) return res.status(400).json({ ok: false, error: "Heslo musí mít aspoň 8 znaků." });
    // UCET-027: bez výslovného souhlasu s aktuálními podmínkami
    // účet nevznikne — vynuceno i na API, ne jen checkboxem v UI.
    if (req.body?.termsAccepted !== true || req.body?.termsVersion !== TERMS_VERSION) {
      return res.status(400).json({
        ok: false,
        code: "terms_not_accepted",
        error: "Účet jde založit, jen když souhlasíte s podmínkami užití. Zaškrtněte prosím souhlas v registraci.",
      });
    }
    // Prohlášení zákonného zástupce: účet zakládá dospělý rodič;
    // souhlasy za dítě mladší 15 let (ČR) / 16 let (SR) uděluje
    // zákonný zástupce (čl. 8 GDPR). Výslovné odmítnutí = bez účtu;
    // starší klient bez pole účet založí, ale souhlas se serverovým
    // zpracováním údajů dítěte bez prohlášení udělit nejde (níže).
    if (req.body?.parentGuardianDeclaration === false) {
      return res.status(400).json({
        ok: false,
        code: "parental_declaration_required",
        error: "Účet zakládá jen dospělý rodič nebo zákonný zástupce.",
      });
    }
    // Způsob užívání (doma/škola/kroužek/…): nový klient posílá
    // výběr, starší bez pole účet založí bez údaje (doplní se
    // dobrovolně v nastavení). Neplatná hodnota = chyba.
    let usageTypes = null;
    if (req.body?.usageTypes !== undefined && req.body?.usageTypes !== null) {
      usageTypes = normalizeUsageTypes(req.body.usageTypes);
      if (!usageTypes || usageTypes.length === 0) {
        return res.status(400).json({ ok: false, code: "invalid_usage_types", error: "Vyberte prosím, jak budete aplikaci užívat (doma, škola, kroužek…). " });
      }
    }
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (existing) return res.status(409).json({ ok: false, error: "Účet s tímto e-mailem už existuje." });
    const result = db
      .prepare(
        `INSERT INTO users (email, password_hash, role, terms_accepted_at, terms_version, parent_guardian_declared_at, usage_types, usage_types_updated_at)
         VALUES (?, ?, 'user', datetime('now'), ?, ?, ?, ?)`,
      )
      .run(email, hashPassword(password), TERMS_VERSION,
        req.body?.parentGuardianDeclaration === true ? new Date().toISOString() : null,
        usageTypes ? JSON.stringify(usageTypes.filter((t) => !APPROVAL_REQUIRED_USAGE_TYPES.includes(t))) : null,
        usageTypes ? new Date().toISOString() : null);
    const userId = Number(result.lastInsertRowid);
    // Škola/kroužek/organizace až po schválení: výběr při
    // registraci založí žádost o licenci, do schválení platí
    // domácí limit. QA FAIL 2 (14. 12. 2026): existující
    // žádost na stejný e-mail a typ se neduplikuje (pending
    // se jen naváže na účet) a schválená webová licence se
    // použije až po ověření e-mailu účtu — do té doby limit
    // 30 neplatí, registraci mohl založit někdo jiný než
    // majitel schránky.
    const pendingLicenseTypes = (usageTypes ?? []).filter((t) => APPROVAL_REQUIRED_USAGE_TYPES.includes(t));
    const stillPending = [];
    for (const usageType of pendingLicenseTypes) {
      const existingRequest = db.prepare(
        "SELECT id, status FROM license_requests WHERE contact_email = ? AND usage_type = ? AND status IN ('pending','approved') ORDER BY id ASC LIMIT 1",
      ).get(email, usageType);
      if (existingRequest) {
        db.prepare("UPDATE license_requests SET user_id = ? WHERE id = ? AND user_id IS NULL").run(userId, existingRequest.id);
        if (existingRequest.status === "pending") stillPending.push(usageType);
        continue;
      }
      const ticket = db.prepare(
        "INSERT INTO tickets (name, email, category, message) VALUES (NULL, ?, 'other', ?)",
      ).run(email, `Žádost o bezplatnou licenci pro užívání: ${usageType} (z registrace účtu).`);
      db.prepare(
        `INSERT INTO license_requests (user_id, contact_email, organization_name, usage_type, ticket_id, email_domain, email_domain_type)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(userId, email, "(uvedete v nastavení účtu)", usageType, Number(ticket.lastInsertRowid), emailDomain(email), emailDomainType(email));
      stillPending.push(usageType);
    }
    const approvedAwaitingVerification = db.prepare(
      "SELECT usage_type AS usageType FROM license_requests WHERE contact_email = ? AND status = 'approved'",
    ).all(email).map((r) => r.usageType);
    if (approvedAwaitingVerification.length) {
      db.prepare("UPDATE license_requests SET user_id = ? WHERE contact_email = ? AND user_id IS NULL").run(userId, email);
    }
    const verificationEmailQueued = queueVerificationEmail(userId, email, requestMailLanguage(req));
    const token = createSession(db, userId);
    res.status(201).json({
      ok: true,
      token,
      email,
      role: "user",
      emailVerified: false,
      usageTypes: (usageTypes ?? []).filter((t) => !APPROVAL_REQUIRED_USAGE_TYPES.includes(t)),
      pendingLicenseTypes: stillPending,
      approvedLicenseTypesAwaitingEmailVerification: approvedAwaitingVerification,
      termsVersion: TERMS_VERSION,
      verificationEmailQueued,
      message: verificationEmailQueued
        ? "Účet je založený. Na váš e-mail jsme poslali ověřovací odkaz platný 24 hodin — bez ověření účet není plně aktivní."
        : "Účet je založený, ale odesílání e-mailů není na serveru zapnuté, takže e-mail zatím ověřit nejde a účet není plně aktivní.",
    });
  });

  /**
   * Ověření e-mailu tokenem z odkazu (1.18.17). Token je
   * jednorázový a platí 24 hodin. Po ověření se všechny dosavadní
   * sessiony účtu ruší (registraci mohl založit někdo jiný než
   * majitel schránky) a klient se přihlásí znovu; teprve tehdy
   * může účet z ADMIN_EMAILS dostat roli admin.
   */
  app.post("/api/auth/verify-email", makeRateLimit(10, "verify"), (req, res) => {
    const token = typeof req.body?.token === "string" ? req.body.token : "";
    const user = consumeEmailVerificationToken(db, token);
    if (!user) {
      return res.status(400).json({
        ok: false,
        code: "invalid_verification_token",
        error: "Neplatný nebo vypršelý ověřovací odkaz. Požádejte o nový.",
      });
    }
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
    // QA FAIL 2: schválená webová licence na tento e-mail se
    // použije až teď, po ověření schránky (limit 30 neplatí
    // před ověřením).
    const approvedWeb = db.prepare(
      "SELECT usage_type AS usageType FROM license_requests WHERE contact_email = ? AND status = 'approved'",
    ).all(user.email).map((r) => r.usageType);
    if (approvedWeb.length) {
      const current = parseUsageTypes(db.prepare("SELECT usage_types AS u FROM users WHERE id = ?").get(user.id)?.u) ?? [];
      const merged = normalizeUsageTypes([...new Set([...current, ...approvedWeb])]) ?? current;
      setUserUsageTypes(db, user.id, merged);
      db.prepare("UPDATE license_requests SET user_id = ? WHERE contact_email = ? AND user_id IS NULL").run(user.id, user.email);
    }
    // Správce registrovaný až po schválení licence dostane
    // teď, po ověření schránky, i správu učitelů organizace.
    linkOrganizationAdminAfterEmailVerified(user.id);
    const verified = promoteIfAdminEmail({ ...user, emailVerified: true });
    res.json({ ok: true, email: user.email, emailVerified: true, role: verified.role });
  });

  /**
   * Opětovné odeslání ověřovacího odkazu (1.18.17). Odpověď je
   * vždy stejná a neprozradí, jestli účet existuje nebo už je
   * ověřený. Na jeden účet nejde poslat častěji než jednou za
   * minutu; nový odkaz ruší předchozí. Bez SMTP se nic neposílá
   * a zpráva to řekne (stejná pro všechny adresy).
   */
  app.post("/api/auth/resend-verification", makeRateLimit(5, "verify-resend"), (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (mailer.enabled && isValidEmail(email)) {
      const row = db
        .prepare("SELECT id, email_verified_at AS emailVerifiedAt FROM users WHERE email = ?")
        .get(email);
      if (row && row.emailVerifiedAt === null) {
        const last = lastEmailVerificationTokenAt(db, row.id);
        if (last === null || Date.now() - last >= EMAIL_VERIFICATION_RESEND_COOLDOWN_MS) {
          queueVerificationEmail(row.id, email, requestMailLanguage(req));
        }
      }
    }
    res.json({
      ok: true,
      message: mailer.enabled
        ? "Pokud účet s tímto e-mailem existuje a není ověřený, poslali jsme na něj nový ověřovací odkaz. Odkaz platí 24 hodin."
        : "Odesílání e-mailů není na serveru zapnuté, ověřovací odkaz zatím poslat nejde.",
    });
  });

  /** Přihlášení rodiče. Špatný e-mail i heslo hlásí stejně (neprozradit, co existuje). */
  app.post("/api/auth/login", makeRateLimit(10, "auth"), (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const row = db
      .prepare(
        "SELECT id AS id, email AS email, password_hash AS hash, role AS role, email_verified_at AS emailVerifiedAt FROM users WHERE email = ?",
      )
      .get(email);
    if (!row || !verifyPassword(password, row.hash)) {
      return res.status(401).json({ ok: false, error: "Nesprávný e-mail nebo heslo." });
    }
    // Neověřený účet se přihlásit smí, ale session je omezená
    // (emailVerified:false, admin 403, bez passkey) — klient
    // ukáže výzvu k ověření. Odmítnout přihlášení úplně by
    // rodiče po registraci zbytečně zamklo venku.
    const user = promoteIfAdminEmail({
      id: row.id,
      email: row.email,
      role: normalizeRole(row.role),
      emailVerified: row.emailVerifiedAt !== null,
    });
    // Hojivě: správce zaseknutý před opravou navázání se
    // naváže při prvním přihlášení ověřeného účtu (helper
    // neověřený e-mail sám odmítne, idempotentní).
    if (user.emailVerified) linkOrganizationAdminAfterEmailVerified(row.id);
    const token = createSession(db, row.id);
    res.json({ ok: true, token, email: row.email, role: user.role, emailVerified: user.emailVerified });
  });

  /** Odhlášení (smaže session). */
  /**
   * Změna způsobu užívání v nastavení účtu (doma/škola/kroužek…).
   * Dobrovolné doplnění pro existující účty; prázdné pole údaj
   * vymaže. Limit profilů se přepočítá okamžitě; existující
   * profily nad novým limitem se nemažou (grandfathering).
   */
  app.post("/api/auth/usage-types", requireAuth, async (req, res) => {
    const usageTypes = normalizeUsageTypes(req.body?.usageTypes);
    if (!usageTypes) {
      return res.status(400).json({ ok: false, code: "invalid_usage_types", error: "Neplatný způsob užívání." });
    }
    const current = getUserUsage(db, req.user.id)?.usageTypes ?? [];
    const immediate = usageTypes.filter(
      (t) => !APPROVAL_REQUIRED_USAGE_TYPES.includes(t) || current.includes(t),
    );
    const toRequest = usageTypes.filter(
      (t) => APPROVAL_REQUIRED_USAGE_TYPES.includes(t) && !current.includes(t),
    );
    setUserUsageTypes(db, req.user.id, immediate);
    for (const usageType of toRequest) {
      const exists = db.prepare(
        "SELECT id FROM license_requests WHERE (user_id = ? OR contact_email = ?) AND usage_type = ? AND status IN ('pending','approved') ORDER BY id ASC LIMIT 1",
      ).get(req.user.id, req.user.email, usageType);
      if (exists) {
        db.prepare("UPDATE license_requests SET user_id = ? WHERE id = ? AND user_id IS NULL").run(req.user.id, exists.id);
      } else {
        const ticket = db.prepare(
          "INSERT INTO tickets (name, email, category, message) VALUES (NULL, ?, 'other', ?)",
        ).run(req.user.email, `Žádost o bezplatnou licenci pro užívání: ${usageType} (z nastavení účtu).`);
        db.prepare(
          `INSERT INTO license_requests (user_id, contact_email, organization_name, usage_type, ticket_id, email_domain, email_domain_type, email_verified_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ${req.user.emailVerified ? "datetime('now')" : "NULL"})`,
        ).run(req.user.id, req.user.email, "(uvedete v nastavení účtu)", usageType, Number(ticket.lastInsertRowid), emailDomain(req.user.email), emailDomainType(req.user.email));
      }
    }
    const info = await profileLimitInfo(req.user.id);
    res.json({ ok: true, usageTypes: info.usageTypes, pendingLicenseTypes: toRequest, profileLimit: info.profileLimit, profileLimits: info.profileLimits });
  });

  /**
   * Žádost o navýšení limitu profilů zdarma (doma nad 5, škola
   * nad 30…). Vznikne ticket pro komunikaci s uživatelem a
   * záznam žádosti; schvaluje administrátor v Controlu.
   */
  app.post("/api/profile-limit-requests", makeRateLimit(10, "profile-limit"), requireAuth, requireVerifiedEmail, async (req, res) => {
    const requestedCount = Number(req.body?.requestedCount);
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (!Number.isInteger(requestedCount) || requestedCount < 2 || requestedCount > 500) {
      return res.status(400).json({ ok: false, error: "Počet profilů musí být celé číslo 2–500." });
    }
    if (reason.length < 10 || reason.length > 1000) {
      return res.status(400).json({ ok: false, error: "Důvod žádosti musí mít 10–1000 znaků." });
    }
    const info = await profileLimitInfo(req.user.id);
    if (requestedCount <= info.profileLimit) {
      return res.status(400).json({ ok: false, code: "limit_already_covers", error: `Váš současný limit ${info.profileLimit} profilů už požadovaný počet pokrývá.` });
    }
    const pending = db.prepare(
      "SELECT id FROM profile_limit_requests WHERE user_id = ? AND status = 'pending'",
    ).get(req.user.id);
    if (pending) {
      return res.status(409).json({ ok: false, code: "request_pending", error: "Žádost o navýšení už čeká na vyřízení." });
    }
    const usageLabel = (info.usageTypes ?? []).join(", ") || "neuvedeno";
    const ticket = db.prepare(
      "INSERT INTO tickets (name, email, category, message) VALUES (NULL, ?, 'other', ?)",
    ).run(req.user.email,
      `Žádost o navýšení limitu dětských profilů na ${requestedCount} (současný limit ${info.profileLimit}, způsob užívání: ${usageLabel}). Důvod: ${reason}`);
    const request = db.prepare(
      `INSERT INTO profile_limit_requests (user_id, requested_count, reason, ticket_id)
       VALUES (?, ?, ?, ?)`,
    ).run(req.user.id, requestedCount, reason, Number(ticket.lastInsertRowid));
    try {
      mailer.notifyTicket?.({ id: Number(ticket.lastInsertRowid), name: null, email: req.user.email, category: "other", message: `Žádost o navýšení limitu profilů na ${requestedCount}.` });
    } catch { /* e-mail nesmí shodit žádost */ }
    res.status(201).json({
      ok: true,
      request: { id: Number(request.lastInsertRowid), requestedCount, status: "pending", ticketId: Number(ticket.lastInsertRowid) },
      message: "Žádost jsme přijali. Navýšení je zdarma; výsledek pošleme e-mailem a komunikace běží přes ticket.",
    });
  });

  app.get("/api/profile-limit-requests", requireAuth, (req, res) => {
    const requests = db.prepare(
      `SELECT id, requested_count AS requestedCount, reason, status,
              ticket_id AS ticketId, decided_at AS decidedAt,
              decision_reason AS decisionReason, created_at AS createdAt
         FROM profile_limit_requests WHERE user_id = ? ORDER BY id DESC LIMIT 20`,
    ).all(req.user.id);
    res.json({ ok: true, requests });
  });

  // Správa žádostí o navýšení: administrátor v Controlu přes
  // servisní token sekce Dobrovolníci/Licence (bez identity
  // dobrovolníka) nebo admin session backendu. Dobrovolník
  // žádosti neschvaluje.
  function requireLimitAdmin(req, res, next) {
    const serviceOk = volunteerServiceAccess(req) && !req.headers["x-volunteer-user-id"];
    if (serviceOk) return next();
    return requireAdmin(req, res, next);
  }
  app.get("/api/admin/profile-limit-requests", requireLimitAdmin, (_req, res) => {
    const requests = db.prepare(
      `SELECT r.id, r.user_id AS userId, u.email, u.usage_types AS usageTypesJson,
              r.requested_count AS requestedCount, r.reason, r.status,
              r.ticket_id AS ticketId, r.decided_by AS decidedBy,
              r.decided_at AS decidedAt, r.decision_reason AS decisionReason,
              r.created_at AS createdAt
         FROM profile_limit_requests r JOIN users u ON u.id = r.user_id
        ORDER BY (r.status = 'pending') DESC, r.id DESC LIMIT 100`,
    ).all().map(({ usageTypesJson, ...r }) => ({ ...r, usageTypes: parseUsageTypes(usageTypesJson) }));
    res.json({ ok: true, requests, usageSummary: usageTypeSummary(db) });
  });
  app.post("/api/admin/profile-limit-requests/:id/decide", requireLimitAdmin, async (req, res) => {
    const decision = req.body?.decision;
    if (!["approved", "rejected"].includes(decision)) {
      return res.status(400).json({ ok: false, error: "Rozhodnutí musí být approved, nebo rejected." });
    }
    const decisionReason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 1000) : "";
    if (decision === "rejected" && decisionReason.length < 3) {
      return res.status(400).json({ ok: false, error: "U zamítnutí uveďte důvod pro uživatele." });
    }
    const row = db.prepare(
      `SELECT r.*, u.email FROM profile_limit_requests r
         JOIN users u ON u.id = r.user_id WHERE r.id = ?`,
    ).get(req.params.id);
    if (!row) return res.status(404).json({ ok: false, error: "Žádost nenalezena." });
    if (row.status !== "pending") {
      return res.status(409).json({ ok: false, error: "Žádost už byla vyřízena." });
    }
    const actor = req.user ? adminActor(req) : "control-admin";
    db.prepare(
      `UPDATE profile_limit_requests
          SET status = ?, decided_by = ?, decided_at = datetime('now'), decision_reason = ?
        WHERE id = ?`,
    ).run(decision, actor, decisionReason || null, row.id);
    if (decision === "approved") {
      db.prepare("UPDATE users SET profile_limit_override = ? WHERE id = ?")
        .run(row.requested_count, row.user_id);
    }
    if (row.ticket_id) {
      db.prepare("UPDATE tickets SET status = 'resolved' WHERE id = ?").run(row.ticket_id);
    }
    logAdminAction(db, actor, `profile_limit.${decision}`, `user:${row.user_id}`, `requested:${row.requested_count}`);
    try {
      mailer.sendProfileLimitDecisionEmail?.(row.email, {
        status: decision, requestedCount: row.requested_count, decisionReason,
      });
    } catch { /* e-mail nesmí shodit rozhodnutí */ }
    const info = await profileLimitInfo(row.user_id);
    res.json({ ok: true, status: decision, profileLimit: info.profileLimit });
  });

  /**
   * Žádost o bezplatnou licenci škola/kroužek/organizace.
   * Domácí licence je okamžitě dostupná při registraci;
   * ostatní až po schválení administrátorem v Controlu.
   * Žádost jde poslat z webu (bez účtu) i z aplikace.
   * Jen nezbytné údaje: kontakt a název organizace.
   */
  /**
   * P2-08: odeslání e-mailu s kontrolou výsledku. Mailer vrací
   * false bez SMTP i při chybě SMTP a může vyhodit výjimku;
   * obojí je selhání. Volající podle toho nesmí tvrdit, že
   * e-mail odešel, a token smí rotovat až po úspěchu (jinak
   * starý odkaz přestane platit a nový nikam nedorazí).
   */
  async function sendMailChecked(send) {
    try {
      return (await send()) === true;
    } catch {
      return false;
    }
  }
  async function createLicenseRequest({ userId, contactName, contactEmail, organizationName, usageType, note, language }) {
    const pending = db.prepare(
      "SELECT id FROM license_requests WHERE contact_email = ? AND usage_type = ? AND status = 'pending'",
    ).get(contactEmail, usageType);
    if (pending) return { conflict: true };
    const ticket = db.prepare(
      "INSERT INTO tickets (name, email, category, message) VALUES (?, ?, 'other', ?)",
    ).run(contactName ?? null, contactEmail,
      `Žádost o bezplatnou licenci (${usageType}) pro organizaci: ${organizationName}.${note ? ` Poznámka: ${note}` : ""}`);
    const verifyToken = randomBytes(32).toString("hex");
    const verifyHash = createHash("sha256").update(verifyToken).digest("hex");
    const accountVerified = userId
      ? !!db.prepare("SELECT email_verified_at AS v FROM users WHERE id = ?").get(userId)?.v
      : false;
    const row = db.prepare(
      `INSERT INTO license_requests
         (user_id, contact_name, contact_email, organization_name, usage_type, note, ticket_id,
          email_domain, email_domain_type, email_verified_at, verify_token_hash,
          verify_token_expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(userId ?? null, contactName ?? null, contactEmail, organizationName, usageType, note ?? null,
      Number(ticket.lastInsertRowid), emailDomain(contactEmail), emailDomainType(contactEmail),
      accountVerified ? new Date().toISOString() : null,
      // Ověřený účet token nepotřebuje — žádný se nevydává.
      accountVerified ? null : verifyHash,
      accountVerified ? null : tokenExpiresAt(LICENSE_VERIFY_TOKEN_TTL_DAYS));
    // P2-08: výsledek odeslání se kontroluje a vrací volajícímu;
    // žádost zůstává uložená a nový odkaz jde poslat přes
    // resend-verification, ale netvrdí se, že e-mail odešel.
    const emailSent = accountVerified ? null : await sendMailChecked(() =>
      mailer.sendLicenseVerifyEmail?.(contactEmail, {
        token: verifyToken, organizationName, usageType, language,
      }));
    try {
      mailer.notifyTicket?.({ id: Number(ticket.lastInsertRowid), name: contactName ?? null, email: contactEmail, category: "other", message: `Žádost o licenci ${usageType}: ${organizationName}` });
    } catch { /* e-mail nesmí shodit žádost */ }
    return {
      id: Number(row.lastInsertRowid), ticketId: Number(ticket.lastInsertRowid),
      emailDomain: emailDomain(contactEmail),
      emailDomainType: emailDomainType(contactEmail),
      emailVerified: accountVerified,
      emailSent,
    };
  }
  function validateLicenseRequestBody(body) {
    const usageType = body?.usageType;
    if (!APPROVAL_REQUIRED_USAGE_TYPES.includes(usageType)) {
      return { error: "Licence po schválení je pro školu, kroužek, nebo jinou organizaci. Domácí licence je dostupná okamžitě při registraci." };
    }
    const organizationName = typeof body?.organizationName === "string" ? body.organizationName.trim() : "";
    if (organizationName.length < 2 || organizationName.length > 200) {
      return { error: "Uveďte název školy / kroužku / organizace (2–200 znaků)." };
    }
    const note = typeof body?.note === "string" ? body.note.trim().slice(0, 1000) : "";
    return { usageType, organizationName, note: note || null };
  }
  app.post("/api/license-requests/web", makeRateLimit(5, "license-request"), async (req, res) => {
    const contactEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const contactName = typeof req.body?.name === "string" ? req.body.name.trim().slice(0, 120) : "";
    if (!isValidEmail(contactEmail)) return res.status(400).json({ ok: false, error: "Neplatná e-mailová adresa." });
    if (req.body?.privacyAccepted !== true) {
      return res.status(400).json({ ok: false, error: "Bez souhlasu se zpracováním kontaktních údajů žádost poslat nejde." });
    }
    const v = validateLicenseRequestBody(req.body);
    if (v.error) return res.status(400).json({ ok: false, error: v.error });
    const account = db.prepare("SELECT id FROM users WHERE email = ?").get(contactEmail);
    const created = await createLicenseRequest({
      userId: account?.id ?? null, contactName: contactName || null,
      contactEmail, language: requestMailLanguage(req), ...v,
    });
    if (created.conflict) {
      return res.status(409).json({ ok: false, code: "request_pending", error: "Žádost pro tento e-mail a typ užívání už čeká na vyřízení." });
    }
    res.status(201).json({
      ok: true, request: { id: created.id, usageType: v.usageType, status: "pending" },
      emailSent: created.emailSent,
      message: created.emailSent === false
        ? "Žádost jsme přijali, ale ověřovací e-mail se nepodařilo odeslat. Nový ověřovací odkaz si můžete poslat znovu na této stránce; bez ověření e-mailu licenci schválit nejde."
        : "Žádost jsme přijali. Licence je zdarma; výsledek pošleme e-mailem. Do schválení platí domácí licence s limitem 5 profilů.",
    });
  });
  app.post("/api/license-requests", makeRateLimit(10, "license-request"), requireAuth, requireVerifiedEmail, async (req, res) => {
    const v = validateLicenseRequestBody(req.body);
    if (v.error) return res.status(400).json({ ok: false, error: v.error });
    const current = getUserUsage(db, req.user.id)?.usageTypes ?? [];
    if (current.includes(v.usageType)) {
      return res.status(409).json({ ok: false, code: "already_approved", error: "Tento typ užívání už máte schválený." });
    }
    const created = await createLicenseRequest({
      userId: req.user.id, contactName: null, contactEmail: req.user.email,
      language: requestMailLanguage(req), ...v,
    });
    if (created.conflict) {
      return res.status(409).json({ ok: false, code: "request_pending", error: "Žádost už čeká na vyřízení." });
    }
    res.status(201).json({
      ok: true, request: { id: created.id, usageType: v.usageType, status: "pending" },
      emailSent: created.emailSent,
      ...(created.emailSent === false
        ? { message: "Žádost jsme přijali, ale ověřovací e-mail se nepodařilo odeslat. Nový odkaz si můžete poslat znovu." }
        : {}),
    });
  });
  app.get("/api/license-requests", requireAuth, (req, res) => {
    const requests = db.prepare(
      `SELECT id, organization_name AS organizationName, usage_type AS usageType,
              status, license_id AS licenseId, decided_at AS decidedAt,
              decision_reason AS decisionReason, created_at AS createdAt,
              email_verified_at AS emailVerifiedAt,
              verify_token_expires_at AS verifyTokenExpiresAt
         FROM license_requests
        WHERE user_id = ? OR contact_email = ?
        ORDER BY id DESC LIMIT 20`,
    ).all(req.user.id, req.user.email);
    res.json({ ok: true, requests });
  });
  app.get("/api/admin/license-requests", requireLimitAdmin, (_req, res) => {
    purgeRejectedLicenseRequests(db);
    const requests = db.prepare(
      `SELECT id, user_id AS userId, contact_name AS contactName,
              contact_email AS contactEmail, organization_name AS organizationName,
              usage_type AS usageType, note, status, ticket_id AS ticketId,
              email_domain AS emailDomain, email_domain_type AS emailDomainType,
              email_verified_at AS emailVerifiedAt, organization_id AS organizationId,
              license_id AS licenseId, decided_by AS decidedBy,
              decided_at AS decidedAt, decision_reason AS decisionReason,
              created_at AS createdAt
         FROM license_requests
        ORDER BY (status = 'pending') DESC, id DESC LIMIT 100`,
    ).all();
    res.json({ ok: true, requests, usageSummary: usageTypeSummary(db) });
  });
  app.post("/api/admin/license-requests/:id/decide", requireLimitAdmin, async (req, res) => {
    const decision = req.body?.decision;
    if (!["approved", "rejected"].includes(decision)) {
      return res.status(400).json({ ok: false, error: "Rozhodnutí musí být approved, nebo rejected." });
    }
    const decisionReason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 1000) : "";
    if (decision === "rejected" && decisionReason.length < 3) {
      return res.status(400).json({ ok: false, error: "U zamítnutí uveďte důvod pro žadatele." });
    }
    const row = db.prepare("SELECT * FROM license_requests WHERE id = ?").get(req.params.id);
    if (!row) return res.status(404).json({ ok: false, error: "Žádost nenalezena." });
    if (row.status !== "pending") {
      return res.status(409).json({ ok: false, error: "Žádost už byla vyřízena." });
    }
    const actor = req.user ? adminActor(req) : "control-admin";
    let licenseId = null;
    let organizationId = null;
    if (decision === "approved") {
      const accountVerified = row.user_id
        ? !!db.prepare("SELECT email_verified_at AS v FROM users WHERE id = ?").get(row.user_id)?.v
        : false;
      if (!row.email_verified_at && !accountVerified) {
        return res.status(409).json({
          ok: false, code: "email_not_verified",
          error: "E-mail žádosti zatím není ověřený odkazem. Schválit jde až po ověření.",
        });
      }
      if ((row.email_domain_type ?? emailDomainType(row.contact_email)) === "personal" &&
          req.body?.confirmPersonalEmail !== true) {
        return res.status(409).json({
          ok: false, code: "personal_email_review",
          error: "Žádost je z osobního e-mailu, ne ze školní domény. Schválení vyžaduje ruční posouzení a výslovné potvrzení.",
        });
      }
      const maxTeachers = Number.isInteger(Number(req.body?.maxTeachers))
        ? Math.min(500, Math.max(1, Number(req.body.maxTeachers))) : 10;
      const profilesPerTeacher = Number.isInteger(Number(req.body?.profilesPerTeacher))
        ? Math.min(500, Math.max(1, Number(req.body.profilesPerTeacher))) : 30;
      // Bezplatná partnerská licence s evidencí typu užívání.
      const kind = row.usage_type === "school" ? "school" : "sponsor";
      const issued = issueLicense(db, {
        edition: "GRANTED_PARTNER", kind,
        holderName: row.organization_name, holderEmail: row.contact_email,
        usageTypes: [row.usage_type],
        expiresAt: new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(),
      }, actor);
      licenseId = issued.license.licenseId;
      const account = row.user_id
        ? db.prepare("SELECT id, email_verified_at AS emailVerifiedAt FROM users WHERE id = ?").get(row.user_id)
        : db.prepare("SELECT id, email_verified_at AS emailVerifiedAt FROM users WHERE email = ?").get(row.contact_email);
      // Aktivní správce je jen účet s ověřeným e-mailem.
      // Neexistující nebo neověřený účet dostane čekající
      // členství (invited, bez tokenu), které se naváže až
      // po ověření schránky — registraci mohl založit někdo
      // jiný než majitel e-mailu žádosti.
      const accountIsVerified = !!account?.emailVerifiedAt;
      const orgInsert = db.prepare(
        `INSERT INTO organizations
           (name, usage_type, domain, license_id, max_teachers, profiles_per_teacher)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(row.organization_name, row.usage_type, emailDomain(row.contact_email),
        licenseId, maxTeachers, profilesPerTeacher);
      organizationId = Number(orgInsert.lastInsertRowid);
      db.prepare(
        `INSERT INTO organization_members
           (organization_id, user_id, email, email_type, role, status, joined_at)
         VALUES (?, ?, ?, ?, 'admin', ?, ?)`,
      ).run(organizationId, account?.id ?? null, row.contact_email,
        emailDomainType(row.contact_email),
        accountIsVerified ? "active" : "invited",
        accountIsVerified ? new Date().toISOString() : null);
      if (account) {
        db.prepare("UPDATE license_requests SET user_id = ? WHERE id = ?").run(account.id, row.id);
        if (accountIsVerified) {
          const current = getUserUsage(db, account.id)?.usageTypes ?? [];
          const merged = normalizeUsageTypes([...new Set([...current, row.usage_type])]) ?? current;
          setUserUsageTypes(db, account.id, merged);
        }
      }
    }
    db.prepare(
      `UPDATE license_requests
          SET status = ?, decided_by = ?, decided_at = datetime('now'),
              decision_reason = ?, license_id = ?, organization_id = ?
        WHERE id = ?`,
    ).run(decision, actor, decisionReason || null, licenseId, organizationId, row.id);
    if (row.ticket_id) db.prepare("UPDATE tickets SET status = 'resolved' WHERE id = ?").run(row.ticket_id);
    logAdminAction(db, actor, `license_request.${decision}`, `license_request:${row.id}`, row.usage_type);
    try {
      mailer.sendLicenseDecisionEmail?.(row.contact_email, {
        status: decision, usageType: row.usage_type,
        organizationName: row.organization_name, decisionReason,
      });
    } catch { /* e-mail nesmí shodit rozhodnutí */ }
    res.json({ ok: true, status: decision, licenseId, organizationId });
  });

  /** Ověření e-mailu žádosti o licenci odkazem z e-mailu (P1-5: platnost 7 dní). */
  app.post("/api/license-requests/verify", makeRateLimit(10, "license-verify"), (req, res) => {
    const token = typeof req.body?.token === "string" ? req.body.token : "";
    if (!token) return res.status(400).json({ ok: false, error: "Chybí ověřovací token." });
    const hash = createHash("sha256").update(token).digest("hex");
    const row = db.prepare(
      "SELECT id, verify_token_expires_at AS expiresAt FROM license_requests WHERE verify_token_hash = ? AND status = 'pending'",
    ).get(hash);
    if (!row) return res.status(400).json({ ok: false, code: "token_invalid", error: "Neplatný ověřovací odkaz." });
    if (tokenExpired(row.expiresAt)) {
      return res.status(400).json({
        ok: false, code: "token_expired",
        error: "Ověřovací odkaz vypršel. Požádejte prosím o nový odkaz na stránce žádosti o licenci.",
      });
    }
    db.prepare(
      `UPDATE license_requests
          SET email_verified_at = datetime('now'), verify_token_hash = NULL,
              verify_token_expires_at = NULL
        WHERE id = ?`,
    ).run(row.id);
    res.json({ ok: true, message: "E-mail žádosti o licenci je ověřený. Administrátor žádost posoudí." });
  });

  /**
   * Znovuodeslání ověřovacího odkazu licence (P1-5): token se
   * rotuje, starý okamžitě přestane platit. Veřejná varianta
   * odpovídá vždy stejně (bez prozrazení, zda žádost existuje);
   * přihlášená varianta míří na konkrétní vlastní žádost.
   */
  async function resendLicenseVerification(row, language) {
    const verifyToken = randomBytes(32).toString("hex");
    const verifyHash = createHash("sha256").update(verifyToken).digest("hex");
    // P2-08: nejdřív odeslat, rotovat až po potvrzeném úspěchu.
    // Při selhání zůstává starý token platný a znovuodeslání
    // jde bezpečně zopakovat (idempotentní retry).
    const sent = await sendMailChecked(() =>
      mailer.sendLicenseVerifyEmail?.(row.contact_email, {
        token: verifyToken,
        organizationName: row.organization_name,
        usageType: row.usage_type, language,
      }));
    if (!sent) return false;
    const updated = db.prepare(
      `UPDATE license_requests
          SET verify_token_hash = ?, verify_token_expires_at = ?
        WHERE id = ? AND verify_token_hash IS ? AND status = 'pending'
          AND email_verified_at IS NULL`,
    ).run(verifyHash, tokenExpiresAt(LICENSE_VERIFY_TOKEN_TTL_DAYS), row.id,
      row.verify_token_hash ?? null);
    return Number(updated.changes) === 1;
  }
  app.post("/api/license-requests/resend-verification", makeRateLimit(5, "license-resend"), async (req, res) => {
    const contactEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const usageType = APPROVAL_REQUIRED_USAGE_TYPES.includes(req.body?.usageType)
      ? req.body.usageType : null;
    if (isValidEmail(contactEmail)) {
      const row = usageType
        ? db.prepare(
            `SELECT * FROM license_requests
              WHERE contact_email = ? AND usage_type = ? AND status = 'pending'
                AND email_verified_at IS NULL ORDER BY id DESC LIMIT 1`,
          ).get(contactEmail, usageType)
        : db.prepare(
            `SELECT * FROM license_requests
              WHERE contact_email = ? AND status = 'pending'
                AND email_verified_at IS NULL ORDER BY id DESC LIMIT 1`,
          ).get(contactEmail);
      if (row) await resendLicenseVerification(row, requestMailLanguage(req));
    }
    // Generická odpověď bez ohledu na existenci žádosti i na
    // výsledek odeslání (bez enumerace); formulace proto
    // netvrdí odeslání ani zneplatnění starého odkazu (P2-08).
    res.json({
      ok: true,
      message: "Pokud pro tento e-mail čeká neověřená žádost o licenci, pokusili jsme se poslat nový ověřovací odkaz. Dokud nový odkaz nedorazí, starý zůstává platný; odeslání můžete zopakovat.",
    });
  });
  app.post("/api/license-requests/:id/resend-verification", makeRateLimit(10, "license-resend"), requireAuth, async (req, res) => {
    const row = db.prepare("SELECT * FROM license_requests WHERE id = ?").get(req.params.id);
    if (!row || (row.user_id !== req.user.id && row.contact_email !== req.user.email)) {
      return res.status(404).json({ ok: false, error: "Žádost nenalezena." });
    }
    if (row.status !== "pending" || row.email_verified_at) {
      return res.status(409).json({ ok: false, error: "E-mail této žádosti už je ověřený, nebo žádost nečeká na vyřízení." });
    }
    const sent = await resendLicenseVerification(row, requestMailLanguage(req));
    if (!sent) {
      return res.status(502).json({
        ok: false, code: "email_send_failed",
        error: "Ověřovací e-mail se nepodařilo odeslat. Starý odkaz zůstává platný; zkuste odeslání zopakovat.",
      });
    }
    res.json({ ok: true, message: "Nový ověřovací odkaz jsme poslali e-mailem. Starý odkaz už neplatí." });
  });

  // ── Školní organizace: více učitelů pod jednou licencí ─────
  // Příklad Jiřího: 10 učitelů × 30 žáků = 300 profilů celkem,
  // 30 na učitele/třídu. Každý učitel vidí jen své profily
  // (data drží jeho účet), správce školy zve/odebírá učitele.
  // Pozvánka může jít i na osobní e-mail učitele; účet zůstává
  // spojený se školní licencí a odebráním přístup zaniká.
  function requireOrgAdmin(req, res) {
    const org = getUserOrganization(db, req.user.id);
    if (!org || org.memberRole !== "admin") {
      res.status(403).json({ ok: false, error: "Tuto akci může jen správce školy / organizace." });
      return null;
    }
    return org;
  }
  // Souhlas učitele s převodem profilů (P1-3): tvar pro API.
  // Správce vidí jen souhrn (počet, rozsah, stav), id profilů
  // dětí vidí jen učitel, který souhlas udělil.
  function transferConsentJson(row, includeProfileIds = false) {
    let profileIds = null;
    if (includeProfileIds && row.profile_ids_json) {
      try { profileIds = JSON.parse(row.profile_ids_json); } catch { profileIds = null; }
    }
    return {
      id: row.id,
      organizationId: row.organization_id,
      memberId: row.member_id,
      teacherEmail: row.teacher_email,
      profileCount: row.profile_count,
      ...(includeProfileIds ? { profileIds } : {}),
      includeCrisisCard: row.include_crisis_card === 1,
      deleteFromTeacher: row.delete_from_teacher === 1,
      consentVersion: row.consent_version,
      status: row.status === "active" && row.expires_at <= new Date().toISOString()
        ? "expired"
        : row.status,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at,
      consumedAt: row.consumed_at,
      legalBasisType: row.legal_basis_type,
      transferredCount: row.transferred_count,
      skippedCount: row.skipped_count,
    };
  }
  app.get("/api/organization", requireAuth, (req, res) => {
    const org = getUserOrganization(db, req.user.id);
    if (!org) {
      return res.json({
        ok: true, organization: null, members: [],
        profileTransferEnabled: orgProfileTransferEnabled(),
        transferConsents: [],
      });
    }
    // Odebraní členové vč. e-mailů jsou vidět jen správci
    // školy (evidence stavu převodu); učitel vidí aktivní
    // a pozvané kolegy, ne historii odebraných (P1-3 / P3).
    const members = db.prepare(
      `SELECT id, user_id AS userId, email, email_type AS emailType, role, status,
              data_transfer_state AS dataTransferState, joined_at AS joinedAt,
              removed_at AS removedAt, created_at AS createdAt,
              invite_token_expires_at AS inviteTokenExpiresAt
         FROM organization_members
        WHERE organization_id = ? ${org.memberRole === "admin" ? "" : "AND status != 'removed'"}
        ORDER BY (status = 'active') DESC, id`,
    ).all(org.id);
    const consentRows = org.memberRole === "admin"
      ? db.prepare(
          `SELECT * FROM org_profile_transfer_consents
            WHERE organization_id = ? ORDER BY id DESC LIMIT 100`,
        ).all(org.id)
      : db.prepare(
          `SELECT * FROM org_profile_transfer_consents
            WHERE organization_id = ? AND teacher_user_id = ? ORDER BY id DESC LIMIT 100`,
        ).all(org.id, req.user.id);
    res.json({
      ok: true,
      organization: org,
      members,
      // Převod profilů je výchozí vypnutý do právní revize
      // (P1-3); klient to ukazuje poctivě, ne až po kliknutí.
      profileTransferEnabled: orgProfileTransferEnabled(),
      transferConsents: consentRows.map((row) =>
        transferConsentJson(row, row.teacher_user_id === req.user.id)),
    });
  });
  app.post("/api/organization/members", makeRateLimit(20, "org-invite"), requireAuth, requireVerifiedEmail, async (req, res) => {
    const org = requireOrgAdmin(req, res);
    if (!org) return;
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!isValidEmail(email)) return res.status(400).json({ ok: false, error: "Neplatná e-mailová adresa učitele." });
    const active = db.prepare(
      "SELECT COUNT(*) AS n FROM organization_members WHERE organization_id = ? AND status IN ('active','invited')",
    ).get(org.id).n;
    if (active >= org.maxTeachers) {
      return res.status(409).json({
        ok: false, code: "teacher_limit_reached",
        error: `Škola má limit ${org.maxTeachers} učitelů. O navýšení lze zdarma požádat přes ticket.`,
      });
    }
    const existing = db.prepare(
      "SELECT id FROM organization_members WHERE organization_id = ? AND email = ? AND status IN ('active','invited')",
    ).get(org.id, email);
    if (existing) return res.status(409).json({ ok: false, error: "Učitel už je pozvaný, nebo je členem školy." });
    const inviteToken = randomBytes(32).toString("hex");
    const inviteHash = createHash("sha256").update(inviteToken).digest("hex");
    const row = db.prepare(
      `INSERT INTO organization_members
         (organization_id, email, email_type, role, status, invite_token_hash,
          invite_token_expires_at, invited_by)
       VALUES (?, ?, ?, 'teacher', 'invited', ?, ?, ?)`,
    ).run(org.id, email, emailDomainType(email), inviteHash,
      tokenExpiresAt(TEACHER_INVITE_TOKEN_TTL_DAYS), req.user.id);
    logAdminAction(db, `session:user:${req.user.id}`, "organization.member_invite", `organization:${org.id}`, emailDomainType(email));
    // P2-08: výsledek odeslání se kontroluje. Pozvánka zůstává
    // uložená a správce ji může poslat znovu (resend-invite),
    // ale při selhání se netvrdí, že e-mail odešel.
    const emailSent = await sendMailChecked(() =>
      mailer.sendTeacherInviteEmail?.(email, {
        token: inviteToken, organizationName: org.name,
        language: requestMailLanguage(req),
      }));
    res.status(201).json({
      ok: true,
      member: { id: Number(row.lastInsertRowid), email, emailType: emailDomainType(email), status: "invited" },
      emailSent,
      message: emailSent
        ? "Pozvánka odeslaná. Učitel ji přijme po přihlášení ověřeným účtem se stejným e-mailem."
        : "Pozvánka je uložená, ale e-mail se nepodařilo odeslat. Pošlete ji prosím znovu tlačítkem pro znovuodeslání pozvánky.",
    });
  });
  app.post("/api/organization/invites/accept", makeRateLimit(10, "org-accept"), requireAuth, requireVerifiedEmail, (req, res) => {
    const token = typeof req.body?.token === "string" ? req.body.token : "";
    if (!token) return res.status(400).json({ ok: false, error: "Chybí token pozvánky." });
    const hash = createHash("sha256").update(token).digest("hex");
    const member = db.prepare(
      "SELECT * FROM organization_members WHERE invite_token_hash = ? AND status = 'invited'",
    ).get(hash);
    if (!member) return res.status(400).json({ ok: false, error: "Neplatná, nebo už použitá pozvánka." });
    if (tokenExpired(member.invite_token_expires_at)) {
      return res.status(400).json({
        ok: false, code: "invite_expired",
        error: "Pozvánka vypršela. Požádejte prosím správce školy o nové pozvání.",
      });
    }
    if (member.email !== String(req.user.email).toLowerCase()) {
      return res.status(403).json({ ok: false, error: "Pozvánka platí jen pro e-mail, na který byla poslaná." });
    }
    db.prepare(
      `UPDATE organization_members
          SET status = 'active', user_id = ?, invite_token_hash = NULL,
              invite_token_expires_at = NULL, joined_at = datetime('now')
        WHERE id = ?`,
    ).run(req.user.id, member.id);
    const orgRow = db.prepare("SELECT usage_type AS usageType FROM organizations WHERE id = ?").get(member.organization_id);
    const current = getUserUsage(db, req.user.id)?.usageTypes ?? [];
    const merged = normalizeUsageTypes([...new Set([...current, orgRow.usageType])]) ?? current;
    setUserUsageTypes(db, req.user.id, merged);
    res.json({ ok: true, organization: getUserOrganization(db, req.user.id) });
  });
  /**
   * Znovuodeslání pozvánky učitele (P1-5): jen správce školy,
   * token se rotuje a starý odkaz okamžitě přestane platit.
   */
  app.post("/api/organization/members/:id/resend-invite", makeRateLimit(10, "org-resend-invite"), requireAuth, requireVerifiedEmail, async (req, res) => {
    const org = requireOrgAdmin(req, res);
    if (!org) return;
    const member = db.prepare(
      "SELECT * FROM organization_members WHERE id = ? AND organization_id = ?",
    ).get(req.params.id, org.id);
    if (!member || member.status !== "invited") {
      return res.status(404).json({ ok: false, error: "Pozvaný učitel nenalezen." });
    }
    const inviteToken = randomBytes(32).toString("hex");
    const inviteHash = createHash("sha256").update(inviteToken).digest("hex");
    // P2-08: nejdřív odeslat, rotovat až po úspěchu; při
    // selhání zůstává starý odkaz platný a retry je bezpečný.
    const sent = await sendMailChecked(() =>
      mailer.sendTeacherInviteEmail?.(member.email, {
        token: inviteToken, organizationName: org.name,
        language: requestMailLanguage(req),
      }));
    if (!sent) {
      return res.status(502).json({
        ok: false, code: "email_send_failed",
        error: "Pozvánku se nepodařilo odeslat e-mailem. Starý odkaz zůstává platný; zkuste odeslání zopakovat.",
      });
    }
    const updated = db.prepare(
      `UPDATE organization_members
          SET invite_token_hash = ?, invite_token_expires_at = ?
        WHERE id = ? AND invite_token_hash IS ? AND status = 'invited'`,
    ).run(inviteHash, tokenExpiresAt(TEACHER_INVITE_TOKEN_TTL_DAYS), member.id,
      member.invite_token_hash ?? null);
    if (Number(updated.changes) !== 1) {
      return res.status(409).json({
        ok: false, code: "invite_changed",
        error: "Pozvánka se mezitím změnila. Načtěte stránku znovu a odeslání zopakujte.",
      });
    }
    logAdminAction(db, `session:user:${req.user.id}`, "organization.member_resend_invite", `organization:${org.id}`, emailDomainType(member.email));
    res.json({ ok: true, message: "Novou pozvánku jsme poslali e-mailem. Starý odkaz už neplatí." });
  });
  /**
   * Souhlas učitele s převodem profilů dětí na správce školy
   * (P1-3). Uděluje ho jen aktivní učitel organizace pro
   * výslovně vybrané synchronizované profily, jednorázově
   * a na 30 dní. Součástí souhlasu je výslovné pravidlo, že
   * převedené profily se po převodu odstraní z účtu učitele
   * (tombstone v synchronizaci) — bez něj by vznikly dvě
   * kopie údajů dětí a převod neproběhne. Krizová karta
   * a adresa se převádějí jen při includeCrisisCard=true.
   * Souhlas učitele sám nenahrazuje právní základ vůči
   * rodičům; ten dokládá správce u převodu a převod je
   * navíc výchozí vypnutý bránou prostředí do právní revize.
   */
  app.post(
    "/api/organization/profile-transfer-consent",
    makeRateLimit(20, "org-transfer-consent"),
    requireAuth,
    requireVerifiedEmail,
    (req, res) => {
      const organizationId = Number(req.body?.organizationId);
      const member = Number.isInteger(organizationId)
        ? db.prepare(
            `SELECT * FROM organization_members
              WHERE organization_id = ? AND user_id = ? AND status = 'active'`,
          ).get(organizationId, req.user.id)
        : null;
      if (!member) {
        return res.status(403).json({
          ok: false, code: "not_organization_member",
          error: "Souhlas s převodem profilů může udělit jen aktivní člen školy / organizace.",
        });
      }
      // P2-03: chybějící consentVersion se odmítá stejně jako
      // špatná — souhlas platí jen pro přesné znění, které
      // učitel viděl; bez verze nelze doložit, k čemu souhlasil.
      if (req.body?.consentVersion !== PROFILE_TRANSFER_CONSENT_VERSION) {
        return res.status(400).json({
          ok: false, code: "consent_version_mismatch",
          error: "Text souhlasu se mezitím změnil. Načtěte prosím stránku znovu a souhlas udělejte podle aktuálního znění.",
        });
      }
      const profileIds = req.body?.profileIds;
      const profileIdRe = /^SYN-SAM-PROFILE-[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
      if (!Array.isArray(profileIds) || profileIds.length === 0 || profileIds.length > 50 ||
          profileIds.some((id) => typeof id !== "string" || !profileIdRe.test(id)) ||
          new Set(profileIds).size !== profileIds.length) {
        return res.status(400).json({
          ok: false, code: "invalid_profile_ids",
          error: "Vyberte 1–50 profilů k převodu (profileIds).",
        });
      }
      if (req.body?.deleteFromTeacher !== true) {
        return res.status(400).json({
          ok: false, code: "transfer_delete_required",
          error: "Převod je možný jen se souhlasem, že se převedené profily po převodu odstraní z vašeho účtu. Jinak by údaje dětí existovaly ve dvou kopiích.",
        });
      }
      const includeCrisisCard = req.body?.includeCrisisCard === true;
      // Souhlas smí mířit jen na profily, které má učitel
      // skutečně synchronizované na serveru.
      const doc = db.prepare(
        "SELECT payload FROM sync_documents WHERE user_id = ? AND doc_key = 'profiles'",
      ).get(req.user.id);
      let liveIds = new Set();
      if (doc) {
        try {
          const payload = JSON.parse(doc.payload);
          liveIds = new Set((payload.records ?? []).filter((r) => !r.deletedAt).map((r) => r.id));
        } catch { liveIds = new Set(); }
      }
      if (profileIds.some((id) => !liveIds.has(id))) {
        return res.status(400).json({
          ok: false, code: "profile_not_synced",
          error: "Některý vybraný profil není synchronizovaný na serveru. Nejdřív zapněte synchronizaci a profily nahrajte, pak souhlas udělejte znovu.",
        });
      }
      const language = ["cs", "sk"].includes(req.body?.language) ? req.body.language : null;
      const expiresAt = new Date(
        Date.now() + PROFILE_TRANSFER_CONSENT_TTL_DAYS * 24 * 3600 * 1000,
      ).toISOString();
      const row = db.prepare(
        `INSERT INTO org_profile_transfer_consents
           (organization_id, member_id, teacher_user_id, teacher_email,
            profile_ids_json, profile_count, include_crisis_card,
            delete_from_teacher, consent_version, language, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      ).run(
        organizationId, member.id, req.user.id, req.user.email,
        JSON.stringify(profileIds), profileIds.length,
        includeCrisisCard ? 1 : 0, PROFILE_TRANSFER_CONSENT_VERSION,
        language, expiresAt,
      );
      logAdminAction(
        db, `session:user:${req.user.id}`,
        "organization.profile_transfer_consent", `organization:${organizationId}`,
        `profiles:${profileIds.length} crisis:${includeCrisisCard ? "yes" : "no"}`,
      );
      const consent = db.prepare(
        "SELECT * FROM org_profile_transfer_consents WHERE id = ?",
      ).get(Number(row.lastInsertRowid));
      res.status(201).json({ ok: true, consent: transferConsentJson(consent, true) });
    },
  );
  /** Odvolání souhlasu učitele s převodem (do spotřebování). */
  app.post(
    "/api/organization/profile-transfer-consent/:id/revoke",
    makeRateLimit(20, "org-transfer-consent"),
    requireAuth,
    requireVerifiedEmail,
    (req, res) => {
      const result = db.prepare(
        `UPDATE org_profile_transfer_consents
            SET status = 'revoked', revoked_at = datetime('now')
          WHERE id = ? AND teacher_user_id = ? AND status = 'active'`,
      ).run(req.params.id, req.user.id);
      if (Number(result.changes) === 0) {
        return res.status(404).json({ ok: false, error: "Aktivní souhlas s převodem nenalezen." });
      }
      logAdminAction(
        db, `session:user:${req.user.id}`,
        "organization.profile_transfer_consent_revoke",
        `transfer_consent:${req.params.id}`,
      );
      res.json({ ok: true, revoked: true });
    },
  );
  app.post("/api/organization/members/:id/remove", requireAuth, requireVerifiedEmail, async (req, res) => {
    const org = requireOrgAdmin(req, res);
    if (!org) return;
    const member = db.prepare(
      "SELECT * FROM organization_members WHERE id = ? AND organization_id = ?",
    ).get(req.params.id, org.id);
    if (!member || member.status === "removed") {
      return res.status(404).json({ ok: false, error: "Učitel nenalezen." });
    }
    if (member.role === "admin") {
      return res.status(400).json({ ok: false, error: "Správce školy odebrat nejde." });
    }
    const finishRemoval = (transferState) => {
      db.prepare(
        `UPDATE organization_members
            SET status = 'removed', removed_at = datetime('now'),
                invite_token_hash = NULL, invite_token_expires_at = NULL,
                data_transfer_state = ?
          WHERE id = ?`,
      ).run(transferState, member.id);
      if (member.user_id) {
        const stillMember = db.prepare(
          "SELECT id FROM organization_members WHERE user_id = ? AND status = 'active'",
        ).get(member.user_id);
        if (!stillMember) {
          const current = getUserUsage(db, member.user_id)?.usageTypes ?? [];
          setUserUsageTypes(db, member.user_id, current.filter((t) => t !== org.usageType));
        }
      }
    };
    // Bez převodu: data třídy zůstávají na účtu učitele,
    // nic se nemaže ani nekopíruje (kept_with_teacher).
    if (req.body?.transfer !== true) {
      db.exec("BEGIN IMMEDIATE");
      try {
        finishRemoval("kept_with_teacher");
        db.prepare(
          "INSERT INTO admin_audit_log (actor, action, target, detail) VALUES (?, ?, ?, ?)",
        ).run(
          `session:user:${req.user.id}`, "organization.member_remove",
          `organization:${org.id}`, "kept_with_teacher",
        );
        db.exec("COMMIT");
      } catch (err) {
        try { db.exec("ROLLBACK"); } catch { /* transakce už skončila */ }
        throw err;
      }
      return res.json({ ok: true, dataTransferState: "kept_with_teacher" });
    }
    // Převod profilů dětí (P1-3): výchozí vypnutý do právní
    // revize; i zapnutý vyžaduje evidovaný souhlas učitele
    // a doložený právní základ vůči rodičům. Bez obojího se
    // nic nezkopíruje a učitel zůstává členem (správce může
    // odebrat bez převodu).
    if (!orgProfileTransferEnabled()) {
      return res.status(403).json({
        ok: false, code: "transfer_disabled",
        error: "Převod profilů třídy na správce školy je dočasně vypnutý do právní revize. Data zůstávají na účtu učitele; učitele můžete odebrat bez převodu.",
      });
    }
    const legalBasis = validateProfileTransferLegalBasis(req.body?.legalBasis);
    if (legalBasis.error) {
      return res.status(400).json({
        ok: false, code: "transfer_legal_basis_required", error: legalBasis.error,
      });
    }
    if (!member.user_id) {
      return res.status(403).json({
        ok: false, code: "transfer_consent_required",
        error: "Převod profilů vyžaduje evidovaný souhlas učitele. Pozvaný učitel bez účtu souhlas udělit nemůže; odeberte ho bez převodu.",
      });
    }
    const limitInfo = await profileLimitInfo(req.user.id);
    const fail = (status, code, error, extra = {}) =>
      Object.assign(new Error(error), { httpStatus: status, code, ...extra });
    let outcome;
    db.exec("BEGIN IMMEDIATE");
    try {
      const nowIso = new Date().toISOString();
      const consent = db.prepare(
        `SELECT * FROM org_profile_transfer_consents
          WHERE organization_id = ? AND teacher_user_id = ? AND member_id = ?
            AND status = 'active' AND expires_at > ?
          ORDER BY id DESC LIMIT 1`,
      ).get(org.id, member.user_id, member.id, nowIso);
      if (!consent || consent.delete_from_teacher !== 1) {
        throw fail(
          403, "transfer_consent_required",
          "Převod profilů vyžaduje evidovaný, platný souhlas učitele včetně odstranění profilů z jeho účtu po převodu. Bez souhlasu se nic nezkopírovalo a učitel zůstává členem.",
        );
      }
      let profileIds;
      try { profileIds = JSON.parse(consent.profile_ids_json ?? "[]"); } catch { profileIds = []; }
      if (!Array.isArray(profileIds) || profileIds.length === 0) {
        throw fail(422, "transfer_invalid_consent", "Evidovaný souhlas neobsahuje žádné profily; převod neproběhl.");
      }
      const teacherDoc = db.prepare(
        "SELECT payload, version FROM sync_documents WHERE user_id = ? AND doc_key = 'profiles'",
      ).get(member.user_id);
      const adminDoc = db.prepare(
        "SELECT payload, version, doc_id AS docId FROM sync_documents WHERE user_id = ? AND doc_key = 'profiles'",
      ).get(req.user.id);
      let teacherPayload;
      let adminPayload;
      try {
        teacherPayload = teacherDoc ? JSON.parse(teacherDoc.payload) : { records: [] };
        adminPayload = adminDoc ? JSON.parse(adminDoc.payload) : { records: [] };
      } catch {
        throw fail(422, "transfer_invalid_payload", "Synchronizované profily nejdou přečíst; převod neproběhl a nic se nezměnilo.");
      }
      const teacherError = validateSyncPayload("profiles", teacherPayload);
      const adminError = validateSyncPayload("profiles", adminPayload);
      if (teacherError || adminError) {
        throw fail(
          422, "transfer_invalid_payload",
          `Synchronizované profily neprošly validací (${teacherError ?? adminError}); převod neproběhl a nic se nezměnilo.`,
        );
      }
      const wanted = new Set(profileIds);
      const selected = teacherPayload.records.filter(
        (record) => wanted.has(record.id) && !record.deletedAt,
      );
      // P2-04: duplicitní tombstone u správce nesmí profil
      // ztratit z obou účtů. Dřív se příchozí profil přeskočil
      // (id už správce „zná") a učiteli se přesto zapsala
      // tombstone — aktivní kopie nezůstala nikde. Tombstone
      // se proto oživí převedenými daty; aktivní duplicita se
      // dál přeskakuje (profil u správce existuje).
      const adminById = new Map(
        adminPayload.records.map((record) => [record.id, record]));
      const incoming = [];
      const revived = new Map();
      for (const record of selected) {
        const existing = adminById.get(record.id);
        const minimized = {
          ...minimizeTransferredProfile(record, consent.include_crisis_card === 1),
          updatedAt: nowIso,
        };
        if (!existing) incoming.push(minimized);
        else if (existing.deletedAt) revived.set(record.id, minimized);
      }
      const mergedPayload = {
        ...adminPayload,
        records: [
          ...adminPayload.records.map((record) => revived.get(record.id) ?? record),
          ...incoming,
        ],
      };
      const mergedError = validateSyncPayload("profiles", mergedPayload);
      if (mergedError) {
        throw fail(
          422, "transfer_invalid_payload",
          `Sloučené profily neprošly validací (${mergedError}); převod neproběhl a nic se nezměnilo.`,
        );
      }
      const activeCount = mergedPayload.records.filter((record) => !record.deletedAt).length;
      if (activeCount > limitInfo.profileLimit) {
        // Grandfathering jako v PUT /api/sync: účet bez typu
        // užívání si používaný počet nechá zaznamenat, jinak
        // se převod odmítne jako celek bez částečného zápisu.
        const usage = getUserUsage(db, req.user.id);
        const legacy = !usage?.usageTypes?.length &&
          usage?.profileLimitGrandfathered == null &&
          usage?.profileLimitOverride == null;
        if (legacy) {
          db.prepare("UPDATE users SET profile_limit_grandfathered = ? WHERE id = ?")
            .run(activeCount, req.user.id);
        } else {
          throw fail(
            403, "profile_limit_exceeded",
            `Převod by překročil limit profilů správce školy (${limitInfo.profileLimit}). Převod neproběhl; požádejte zdarma o navýšení limitu, nebo učitele odeberte bez převodu.`,
            { profileLimit: limitInfo.profileLimit, profileCount: activeCount },
          );
        }
      }
      // Zápis správci, tombstony učiteli (žádné dvě kopie),
      // odebrání člena, spotřebování souhlasu a audit —
      // vše atomicky v jedné transakci.
      db.prepare(
        `INSERT INTO sync_documents (user_id, doc_key, doc_id, payload, version, updated_at, updated_by)
         VALUES (?, 'profiles', ?, ?, 1, ?, 'org-transfer')
         ON CONFLICT(user_id, doc_key) DO UPDATE SET
           payload = excluded.payload, version = sync_documents.version + 1,
           updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      ).run(req.user.id, adminDoc?.docId ?? newSyncDocumentId(), JSON.stringify(mergedPayload), nowIso);
      if (teacherDoc) {
        const teacherRecords = teacherPayload.records.map((record) =>
          wanted.has(record.id) && !record.deletedAt
            ? { id: record.id, updatedAt: nowIso, deletedAt: nowIso }
            : record);
        db.prepare(
          `UPDATE sync_documents
              SET payload = ?, version = version + 1, updated_at = ?, updated_by = 'org-transfer'
            WHERE user_id = ? AND doc_key = 'profiles'`,
        ).run(JSON.stringify({ ...teacherPayload, records: teacherRecords }), nowIso, member.user_id);
      }
      finishRemoval("transferred_to_admin");
      const transferredCount = incoming.length + revived.size;
      const skippedCount = profileIds.length - transferredCount;
      db.prepare(
        `UPDATE org_profile_transfer_consents
            SET status = 'consumed', consumed_at = ?, executed_by = ?,
                legal_basis_type = ?, legal_basis_reference = ?,
                transferred_count = ?, skipped_count = ?
          WHERE id = ?`,
      ).run(
        nowIso, `session:user:${req.user.id}`, legalBasis.type,
        legalBasis.reference, transferredCount, skippedCount, consent.id,
      );
      db.prepare(
        "INSERT INTO admin_audit_log (actor, action, target, detail) VALUES (?, ?, ?, ?)",
      ).run(
        `session:user:${req.user.id}`, "organization.profile_transfer",
        `organization:${org.id}`,
        `consent:${consent.id} transferred:${transferredCount} skipped:${skippedCount} crisis:${consent.include_crisis_card === 1 ? "yes" : "no"} legal:${legalBasis.type}`,
      );
      outcome = { consentId: consent.id, transferredCount, skippedCount };
      db.exec("COMMIT");
    } catch (err) {
      try { db.exec("ROLLBACK"); } catch { /* transakce už skončila */ }
      if (err && typeof err.httpStatus === "number") {
        return res.status(err.httpStatus).json({
          ok: false, code: err.code, error: err.message,
          ...(err.profileLimit !== undefined
            ? { profileLimit: err.profileLimit, profileCount: err.profileCount }
            : {}),
        });
      }
      throw err;
    }
    return res.json({
      ok: true,
      dataTransferState: "transferred_to_admin",
      transferredCount: outcome.transferredCount,
      skippedCount: outcome.skippedCount,
      consentId: outcome.consentId,
    });
  });
  app.post("/api/organization/ai-settings", requireAuth, requireVerifiedEmail, (req, res) => {
    const org = requireOrgAdmin(req, res);
    if (!org) return;
    if (typeof req.body?.aiEnabled !== "boolean" || typeof req.body?.aiSupervisionRequired !== "boolean") {
      return res.status(400).json({ ok: false, error: "Nastavení AI musí být true/false." });
    }
    db.prepare(
      "UPDATE organizations SET ai_enabled = ?, ai_supervision_required = ? WHERE id = ?",
    ).run(req.body.aiEnabled ? 1 : 0, req.body.aiSupervisionRequired ? 1 : 0, org.id);
    logAdminAction(db, `session:user:${req.user.id}`, "organization.ai_settings", `organization:${org.id}`,
      `ai:${req.body.aiEnabled ? "on" : "off"} supervision:${req.body.aiSupervisionRequired ? "on" : "off"}`);
    res.json({ ok: true, organization: getUserOrganization(db, req.user.id) });
  });
  app.get("/api/admin/organizations", requireLimitAdmin, (_req, res) => {
    const organizations = db.prepare(
      `SELECT o.id, o.name, o.usage_type AS usageType, o.domain,
              o.license_id AS licenseId, o.max_teachers AS maxTeachers,
              o.profiles_per_teacher AS profilesPerTeacher,
              o.ai_enabled AS aiEnabled, o.ai_supervision_required AS aiSupervisionRequired,
              o.created_at AS createdAt,
              (SELECT COUNT(*) FROM organization_members m WHERE m.organization_id = o.id AND m.status = 'active') AS activeTeachers,
              (SELECT COUNT(*) FROM organization_members m WHERE m.organization_id = o.id AND m.status = 'invited') AS invitedTeachers,
              (SELECT COUNT(*) FROM org_profile_transfer_consents c WHERE c.organization_id = o.id AND c.status = 'active') AS activeTransferConsents
         FROM organizations o ORDER BY o.id DESC LIMIT 100`,
    ).all().map((o) => ({
      ...o, aiEnabled: o.aiEnabled === 1, aiSupervisionRequired: o.aiSupervisionRequired === 1,
      totalProfileLimit: o.maxTeachers * o.profilesPerTeacher,
    }));
    res.json({
      ok: true, organizations,
      // P1-3: převod profilů je výchozí vypnutý do právní revize.
      profileTransferEnabled: orgProfileTransferEnabled(),
    });
  });

  app.post("/api/auth/logout", (req, res) => {
    const header = req.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    deleteSession(db, token);
    res.json({ ok: true });
  });

  /** Kdo je přihlášený: e-mail, souhlas, ChatGPT. */
  app.get("/api/auth/me", requireAuth, async (req, res) => {
    const limitInfo = await profileLimitInfo(req.user.id);
    const chatgpt = getChatgptTokens(db, req.user.id, CHATGPT_TOKEN_KEY);
    const passkeyCount = db
      .prepare("SELECT COUNT(*) AS n FROM passkey_credentials WHERE user_id = ?")
      .get(req.user.id).n;
    const google = db.prepare("SELECT email FROM google_accounts WHERE user_id = ?").get(req.user.id);
    promoteIfAdminEmail(req.user);
    res.json({
      ok: true,
      email: req.user.email,
      role: normalizeRole(req.user.role),
      emailVerified: req.user.emailVerified === true,
      serverConsent: hasServerConsent(req.user.id),
      syncConsent: getConsentState(db, req.user.id).syncStorage,
      chatgptConnected: !!chatgpt && hasPlanUsageScope(chatgpt.scope),
      // Stav e-smlouvy dobrovolníka (null = zatím nepodaná);
      // stejný tvar jako GET /api/volunteer/agreement.
      volunteerAgreement: getVolunteerAgreement(db, req.user.id),
      // Aktivní dobrovolnická role pro administraci (RBAC), nebo null.
      volunteerRole: getVolunteerRole(db, req.user.id)?.role ?? null,
      // Štítek role jen se schválenou e-smlouvou + rolí;
      // účinná oprávnění vč. individuálních výjimek (vlastní účet).
      volunteerBadge: volunteerBadge(db, req.user.id),
      volunteerPermissions: (() => {
        const access = volunteerAdminAccess(db, req.user);
        return access.error ? [] : access.permissions;
      })(),
      // Způsob užívání a limit dětských profilů (vlastní účet).
      usageTypes: limitInfo.usageTypes,
      profileLimit: limitInfo.profileLimit,
      profileLimits: limitInfo.profileLimits,
      profileLimitOverride: limitInfo.profileLimitOverride,
      organization: limitInfo.organization,
      passkeyCount,
      googleConnected: !!google,
      googleEnabled: googleEnabled(),
    });
  });

  /**
   * Požadavek na reset hesla (1.16.0, e-mail 1.18.16). Když je
   * nastavené SMTP, pošle se odkaz s tokenem (platnost 1 hodina)
   * na e-mail účtu; bez SMTP se požadavek jen zapíše jako dosud.
   * Odpověď nikdy neprozradí, jestli účet existuje, ani jestli
   * odeslání uspělo — zpráva je poctivá jen o tom, zda je
   * odesílání na serveru zapnuté. Odeslání běží fire-and-forget,
   * chyba SMTP request neshodí ani nezdrží.
   */
  app.post("/api/auth/reset-request", makeRateLimit(5, "reset"), (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (isValidEmail(email)) {
      const row = db.prepare("SELECT id AS id FROM users WHERE email = ?").get(email);
      if (row) {
        const token = createResetToken(db, row.id);
        if (mailer.enabled) void mailer.sendResetEmail(email, token, requestMailLanguage(req));
      }
    }
    res.json({
      ok: true,
      message: mailer.enabled
        ? "Pokud účet s tímto e-mailem existuje, poslali jsme na něj odkaz pro nastavení nového hesla. Odkaz platí 1 hodinu."
        : "Požadavek uložen. Odkaz na reset zatím e-mailem nechodí — přijde, až bude nastavené odesílání e-mailů.",
    });
  });

  /** Dokončení resetu hesla tokenem (funguje, jakmile se token k rodiči dostane). */
  app.post("/api/auth/reset", makeRateLimit(10, "auth"), (req, res) => {
    const token = typeof req.body?.token === "string" ? req.body.token : "";
    const password = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
    if (password.length < 8) return res.status(400).json({ ok: false, error: "Heslo musí mít aspoň 8 znaků." });
    const userId = getResetTokenUser(db, token);
    if (!userId) return res.status(400).json({ ok: false, error: "Neplatný nebo vypršelý odkaz." });
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(password), userId);
    deleteResetToken(db, token);
    db.prepare("DELETE FROM reset_tokens WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
    // Reset odkaz chodí jen do schránky účtu, takže dokončený
    // reset prokazuje vlastnictví e-mailu stejně jako ověřovací
    // odkaz (1.18.17) — účet se tím ověří.
    markEmailVerified(db, userId);
    linkOrganizationAdminAfterEmailVerified(userId);
    const row = db.prepare("SELECT email, role FROM users WHERE id = ?").get(userId);
    if (row) {
      promoteIfAdminEmail({
        id: userId,
        email: row.email,
        role: normalizeRole(row.role),
        emailVerified: true,
      });
    }
    res.json({ ok: true, emailVerified: true });
  });

  // ── Passkey (WebAuthn) ──────────────────────────────────────────
  // Přidání passkey k přihlášenému účtu + přihlášení passkey
  // (discoverable credential). E-mail + heslo zůstává jako záloha.
  // Přidat passkey smí jen OVĚŘENÝ účet (1.18.17): passkey
  // navázaná na neověřenou registraci na cizí e-mail by po
  // ověření majitelem schránky zůstala útočníkovi jako trvalý
  // přístup. Přihlášení starou passkey neověřeného účtu session
  // dá, ale omezenou — admin z ní nikdy nevznikne.

  function requireVerifiedEmail(req, res, next) {
    if (req.user?.emailVerified !== true) {
      return res.status(403).json({
        ok: false,
        code: "email_not_verified",
        error: "Nejdřív ověřte e-mailovou adresu účtu odkazem z e-mailu.",
      });
    }
    next();
  }

  app.post("/api/auth/passkey/register/options", requireAuth, requireVerifiedEmail, makeRateLimit(10, "passkey"), (req, res) => {
    const existing = db
      .prepare("SELECT credential_id AS id, transports FROM passkey_credentials WHERE user_id = ?")
      .all(req.user.id);
    res.json({
      ok: true,
      challenge: createPasskeyChallenge(db, "register", req.user.id),
      rp: { id: PASSKEY_RP_ID, name: PASSKEY_RP_NAME },
      user: {
        id: Buffer.from(String(req.user.id)).toString("base64url"),
        name: req.user.email,
        displayName: req.user.email,
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
        { type: "public-key", alg: -8 },
      ],
      authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
      attestation: "none",
      excludeCredentials: existing.map((c) => ({
        type: "public-key",
        id: c.id,
        transports: c.transports ? JSON.parse(c.transports) : undefined,
      })),
      timeout: 300000,
    });
  });

  app.post("/api/auth/passkey/register/verify", requireAuth, requireVerifiedEmail, makeRateLimit(10, "passkey"), (req, res) => {
    try {
      const r = req.body?.response ?? {};
      const verified = verifyPasskeyRegistration({
        clientDataJSON: fromB64url(r.clientDataJSON),
        attestationObject: fromB64url(r.attestationObject),
      });
      const challenge = consumePasskeyChallenge(db, verified.challenge, "register");
      if (!challenge || challenge.userId !== req.user.id) {
        return res.status(400).json({ ok: false, error: "Výzva passkey vypršela, zkuste to znovu." });
      }
      if (req.body?.id !== verified.credentialId) {
        return res.status(400).json({ ok: false, error: "Passkey neodpovídá registraci." });
      }
      const transports = Array.isArray(r.transports)
        ? r.transports.filter((t) => typeof t === "string").slice(0, 8)
        : null;
      db.prepare(
        `INSERT INTO passkey_credentials (credential_id, user_id, public_key_jwk, alg, sign_count, transports)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(credential_id) DO UPDATE SET
           public_key_jwk = excluded.public_key_jwk, alg = excluded.alg,
           sign_count = excluded.sign_count, transports = excluded.transports
         WHERE passkey_credentials.user_id = excluded.user_id`,
      ).run(
        verified.credentialId,
        req.user.id,
        JSON.stringify(verified.publicKeyJwk),
        verified.alg,
        verified.signCount,
        transports ? JSON.stringify(transports) : null,
      );
      const row = db
        .prepare("SELECT user_id AS userId FROM passkey_credentials WHERE credential_id = ?")
        .get(verified.credentialId);
      if (!row || row.userId !== req.user.id) {
        return res.status(409).json({ ok: false, error: "Tahle passkey už patří jinému účtu." });
      }
      res.status(201).json({ ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message ?? "Registrace passkey se nezdařila." });
    }
  });

  app.post("/api/auth/passkey/login/options", makeRateLimit(10, "passkey"), (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    let allowCredentials = [];
    let userId = null;
    if (email) {
      const user = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
      if (user) {
        userId = user.id;
        allowCredentials = db
          .prepare("SELECT credential_id AS id, transports FROM passkey_credentials WHERE user_id = ?")
          .all(user.id)
          .map((c) => ({
            type: "public-key",
            id: c.id,
            transports: c.transports ? JSON.parse(c.transports) : undefined,
          }));
      }
    }
    res.json({
      ok: true,
      challenge: createPasskeyChallenge(db, "login", userId),
      rpId: PASSKEY_RP_ID,
      allowCredentials,
      userVerification: "preferred",
      timeout: 300000,
    });
  });

  app.post("/api/auth/passkey/login/verify", makeRateLimit(10, "passkey"), (req, res) => {
    try {
      const credentialId = typeof req.body?.id === "string" ? req.body.id : "";
      const row = db
        .prepare(
          `SELECT c.user_id AS userId, c.public_key_jwk AS jwk, c.alg AS alg,
                  c.sign_count AS signCount, u.email AS email, u.role AS role,
                  u.email_verified_at AS emailVerifiedAt
             FROM passkey_credentials c JOIN users u ON u.id = c.user_id
            WHERE c.credential_id = ?`,
        )
        .get(credentialId);
      if (!row) return res.status(401).json({ ok: false, error: "Passkey není u žádného účtu." });
      const r = req.body?.response ?? {};
      const verified = verifyPasskeyAssertion({
        clientDataJSON: fromB64url(r.clientDataJSON),
        authenticatorData: fromB64url(r.authenticatorData),
        signature: fromB64url(r.signature),
        publicKeyJwk: JSON.parse(row.jwk),
        alg: row.alg,
      });
      const challenge = consumePasskeyChallenge(db, verified.challenge, "login");
      if (!challenge || (challenge.userId !== null && challenge.userId !== row.userId)) {
        return res.status(400).json({ ok: false, error: "Výzva passkey vypršela, zkuste to znovu." });
      }
      if (r.userHandle) {
        const handle = fromB64url(r.userHandle).toString("utf8");
        if (handle !== String(row.userId)) {
          return res.status(401).json({ ok: false, error: "Passkey patří jinému účtu." });
        }
      }
      // Sign count: klonovaný autentikátor poznáme podle nerostoucího čítače.
      if (verified.signCount > 0 && row.signCount > 0 && verified.signCount <= row.signCount) {
        return res.status(401).json({ ok: false, error: "Passkey byla odmítnuta (čítač podpisů)." });
      }
      db.prepare(
        "UPDATE passkey_credentials SET sign_count = ?, last_used_at = datetime('now') WHERE credential_id = ?",
      ).run(Math.max(verified.signCount, row.signCount), credentialId);
      const user = promoteIfAdminEmail({
        id: row.userId,
        email: row.email,
        role: normalizeRole(row.role),
        emailVerified: row.emailVerifiedAt !== null,
      });
      const token = createSession(db, row.userId);
      res.json({ ok: true, token, email: row.email, role: user.role, emailVerified: user.emailVerified });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message ?? "Přihlášení passkey se nezdařilo." });
    }
  });

  app.get("/api/auth/passkey/list", requireAuth, (req, res) => {
    const rows = db
      .prepare(
        "SELECT credential_id AS id, created_at AS createdAt, last_used_at AS lastUsedAt FROM passkey_credentials WHERE user_id = ? ORDER BY created_at",
      )
      .all(req.user.id);
    res.json({ ok: true, passkeys: rows });
  });

  app.post("/api/auth/passkey/delete", requireAuth, (req, res) => {
    const id = typeof req.body?.id === "string" ? req.body.id : "";
    const result = db
      .prepare("DELETE FROM passkey_credentials WHERE credential_id = ? AND user_id = ?")
      .run(id, req.user.id);
    if (result.changes === 0) return res.status(404).json({ ok: false, error: "Passkey nenalezena." });
    res.json({ ok: true });
  });

  // ── Přihlášení přes Google ──────────────────────────────────────
  // Jen když je nastavený GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET.

  app.get("/api/auth/google/status", (_req, res) => {
    res.json({ ok: true, enabled: googleEnabled() });
  });

  app.get("/api/auth/google/start", makeRateLimit(10, "google"), (req, res) => {
    if (!googleEnabled()) return res.status(503).json({ ok: false, error: "Přihlášení přes Google není nastavené." });
    // UCET-027: souhlas s podmínkami z registrace (jen aktuální
    // verze) se uloží ke state; bez něj callback nový účet
    // nezaloží, jen přihlásí existující.
    const termsVersion = req.query.termsVersion === TERMS_VERSION ? TERMS_VERSION : null;
    res.redirect(startGoogleLogin(db, termsVersion));
  });

  app.get("/api/auth/google/callback", makeRateLimit(10, "google"), async (req, res) => {
    const fail = (msg) =>
      res.redirect(`/app/#google_error=${encodeURIComponent(msg)}`);
    if (!googleEnabled()) return fail("Přihlášení přes Google není nastavené.");
    const state = consumeGoogleState(db, typeof req.query.state === "string" ? req.query.state : "");
    const code = typeof req.query.code === "string" ? req.query.code : "";
    if (!state || !code) return fail("Přihlášení přes Google vypršelo, zkuste to znovu.");
    try {
      const tokens = await exchangeGoogleCode({ code, codeVerifier: state.codeVerifier });
      if (!tokens.id_token) return fail("Google nevrátil identitu.");
      const identity = await verifyGoogleIdToken(tokens.id_token, { nonce: state.nonce });
      // Najít účet: podle Google sub, jinak podle ověřeného e-mailu
      // (propojení s existujícím účtem), jinak založit nový.
      // Google ID token má email_verified ověřený ve
      // verifyGoogleIdToken, takže shodná adresa je ověřená
      // i pro nás (1.18.17).
      let user = db
        .prepare(
          `SELECT u.id AS id, u.email AS email, u.role AS role,
                  u.email_verified_at AS emailVerifiedAt
             FROM google_accounts g JOIN users u ON u.id = g.user_id WHERE g.google_sub = ?`,
        )
        .get(identity.sub);
      if (user) {
        if (user.email === identity.email && user.emailVerifiedAt === null) {
          markEmailVerified(db, user.id);
          user.emailVerifiedAt = "verified";
        }
        promoteIfAdminEmail({
          id: user.id,
          email: user.email,
          role: normalizeRole(user.role),
          emailVerified: user.emailVerifiedAt !== null,
        });
      }
      if (!user) {
        user = db
          .prepare("SELECT id, email, role, email_verified_at AS emailVerifiedAt FROM users WHERE email = ?")
          .get(identity.email);
        if (!user) {
          // UCET-027: nový účet přes Google vznikne, jen když
          // rodič před přesměrováním souhlasil s podmínkami
          // v registraci. Jinak poctivá chyba, žádný účet.
          if (state.termsVersion !== TERMS_VERSION) {
            return fail(
              "Účet s tímto Google e-mailem zatím neexistuje. Nejdřív ho založte v registraci a potvrďte podmínky užití — pak se přes Google přihlásíte.",
            );
          }
          // QA-001: vypnutá registrace nesmí jít obejít založením
          // účtu přes Google; přihlášení existujícího účtu běží dál.
          // Admin override se neuplatňuje (účet ještě neexistuje).
          if (!(await isFeatureEnabledEffective(db, "registration"))) {
            return fail("Registrace nových účtů je dočasně vypnutá.");
          }
          const result = db
            .prepare(
              "INSERT INTO users (email, password_hash, role, email_verified_at, terms_accepted_at, terms_version) VALUES (?, ?, ?, datetime('now'), datetime('now'), ?)",
            )
            .run(
              identity.email,
              hashPassword(randomBytes(32).toString("hex")),
              roleForEmail(identity.email, true),
              TERMS_VERSION,
            );
          user = { id: Number(result.lastInsertRowid), email: identity.email };
        } else if (user.emailVerifiedAt === null) {
          // Propojení s existujícím NEOVĚŘENÝM účtem (audit
          // P1-3): registraci mohl založit někdo jiný než majitel
          // schránky, takže jeho heslo, sessiony, tokeny i staré
          // passkey se zneplatní a účet se ověří přes Google.
          db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
            hashPassword(randomBytes(32).toString("hex")),
            user.id,
          );
          db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
          db.prepare("DELETE FROM reset_tokens WHERE user_id = ?").run(user.id);
          db.prepare("DELETE FROM passkey_credentials WHERE user_id = ?").run(user.id);
          markEmailVerified(db, user.id);
          promoteIfAdminEmail({
            id: user.id,
            email: user.email,
            role: normalizeRole(user.role),
            emailVerified: true,
          });
        }
        if (state.termsVersion === TERMS_VERSION) {
          db.prepare(
            "UPDATE users SET terms_accepted_at = datetime('now'), terms_version = ? WHERE id = ? AND terms_accepted_at IS NULL",
          ).run(TERMS_VERSION, user.id);
        }
        db.prepare(
          `INSERT INTO google_accounts (user_id, google_sub, email) VALUES (?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET google_sub = excluded.google_sub, email = excluded.email`,
        ).run(user.id, identity.sub, identity.email);
      }
      // Google e-mail je ověřený; správce školy registrovaný
      // touto cestou až po schválení licence se naváže stejně
      // jako po ověření odkazem (helper ověření sám zkontroluje).
      linkOrganizationAdminAfterEmailVerified(user.id);
      const loginCode = createGoogleLoginCode(db, user.id);
      res.redirect(`/app/#google_code=${encodeURIComponent(loginCode)}`);
    } catch {
      fail("Přihlášení přes Google se nezdařilo.");
    }
  });

  /** Výměna jednorázového kódu z callbacku za session token. */
  app.post("/api/auth/google/exchange", makeRateLimit(10, "google"), (req, res) => {
    const userId = consumeGoogleLoginCode(db, typeof req.body?.code === "string" ? req.body.code : "");
    if (!userId) return res.status(400).json({ ok: false, error: "Kód přihlášení vypršel, zkuste to znovu." });
    const row = db
      .prepare("SELECT id, email, role, email_verified_at AS emailVerifiedAt FROM users WHERE id = ?")
      .get(userId);
    if (!row) return res.status(400).json({ ok: false, error: "Účet neexistuje." });
    const user = promoteIfAdminEmail({
      id: row.id,
      email: row.email,
      role: normalizeRole(row.role),
      emailVerified: row.emailVerifiedAt !== null,
    });
    const token = createSession(db, user.id);
    res.json({ ok: true, token, email: user.email, role: user.role, emailVerified: user.emailVerified });
  });

  /**
   * Souhlasy zákonného zástupce (1.18.22): dva nezávislé —
   * server_ai (serverový AI hovor, dřívější server_storage) a
   * sync_storage (ukládání synchronizovaných dokumentů).
   * Zpětně kompatibilní tvar { consent: boolean } znamená
   * server_ai; nový tvar { kind, consent, consentVersion }.
   * Každá změna se zapisuje do consent_records; odvolání
   * sync_storage okamžitě maže sync dokumenty uživatele.
   */
  app.post("/api/consent", requireAuth, (req, res) => {
    const kind = req.body?.kind ?? "server_ai";
    if (!CONSENT_KINDS.includes(kind)) {
      return res.status(400).json({
        ok: false,
        code: "invalid_consent_kind",
        error: "Neznámý druh souhlasu.",
      });
    }
    if (typeof req.body?.consent !== "boolean") {
      return res.status(400).json({ ok: false, error: "Souhlas musí být true nebo false." });
    }
    const consentVersion = req.body?.consentVersion;
    if (
      consentVersion !== undefined &&
      (typeof consentVersion !== "string" ||
        consentVersion.trim().length === 0 ||
        consentVersion.length > 64)
    ) {
      return res.status(400).json({ ok: false, error: "Neplatná verze souhlasu." });
    }
    // Udělení souhlasu se zpracováním údajů dítěte jen od
    // zákonného zástupce (ČR do 15 let, SR do 16 let; v aplikaci
    // vždy dospělý rodič). Odvolání je možné vždy a bez podmínek
    // (čl. 7 odst. 3 GDPR — stejně snadné jako udělení).
    const language = req.body?.language === "sk" ? "sk" : "cs";
    const country = req.body?.country === "sk" ? "sk" : "cz";
    let declaredAt = null;
    try {
      declaredAt = db.prepare(
        "SELECT parent_guardian_declared_at AS at FROM users WHERE id = ?",
      ).get(req.user.id)?.at ?? null;
    } catch { declaredAt = null; }
    if (req.body.consent === true && !declaredAt &&
        req.body?.parentGuardianDeclaration !== true) {
      return res.status(403).json({
        ok: false,
        code: "parental_declaration_required",
        error: "Souhlas za dítě může udělit jen dospělý zákonný zástupce. Potvrďte prosím prohlášení v aplikaci.",
        childConsentAge: CHILD_CONSENT_AGE,
      });
    }
    if (req.body.consent === true && !declaredAt) {
      try {
        db.prepare("UPDATE users SET parent_guardian_declared_at = ? WHERE id = ?")
          .run(new Date().toISOString(), req.user.id);
      } catch { /* starší schéma bez sloupce */ }
    }
    const state = setConsent(
      db,
      req.user.id,
      kind,
      req.body.consent,
      consentVersion === undefined ? null : consentVersion.trim(),
      {
        language,
        country,
        actorRole: "parent_guardian",
        parentalDeclaration: req.body.consent === true
          ? true
          : req.body?.parentGuardianDeclaration === true ? true : null,
      },
    );
    if (req.body.consent === false) {
      // Audit vyřízení práva bez obsahu (1.20.0).
      logGdprAudit(db, req.user.id, req.user.email, "consent_revoked", kind);
    }
    res.json({
      ok: true,
      kind,
      consent: req.body.consent,
      serverAi: state.serverAi,
      syncStorage: state.syncStorage,
      vaultStorage: state.vaultStorage,
    });
  });

  app.get("/api/consent", requireAuth, (req, res) => {
    const state = getConsentState(db, req.user.id);
    res.json({
      ok: true,
      consent: state.serverAi,
      serverAi: state.serverAi,
      syncStorage: state.syncStorage,
      vaultStorage: state.vaultStorage,
    });
  });

  // ── E-smlouva dobrovolníka ───────────────────────────────────
  // Jen přihlášený účet s ověřeným e-mailem. Evidence: verze
  // a otisk znění, čas souhlasu/odvolání, HMAC otisk IP (IP sama
  // se neukládá). Podání čeká na schválení administrátorem
  // dobrovolníků; aktivní je až schválená e-smlouva.
  // Právní platnost musí potvrdit advokát.
  const VOLUNTEER_IP_SECRET =
    process.env.VOLUNTEER_IP_SECRET ?? VISITOR_HASH_SECRET;

  app.get("/api/volunteer/agreement", requireAuth, (req, res) => {
    const language = req.query.lang === "sk" ? "sk" : "cs";
    res.json({
      ok: true,
      documents: volunteerDocuments(language),
      agreement: getVolunteerAgreement(db, req.user.id),
      volunteerRole: getVolunteerRole(db, req.user.id)?.role ?? null,
      volunteerBadge: volunteerBadge(db, req.user.id),
      email: req.user.email,
      // Zda po podání odejde potvrzovací e-mail (SMTP nastavené).
      emailConfirmationAvailable: mailer.enabled,
    });
  });

  app.post(
    "/api/volunteer/agreement/accept",
    requireAuth,
    requireVerifiedEmail,
    makeRateLimit(10, "volunteer"),
    async (req, res) => {
      if (req.body?.consent !== true) {
        return res.status(400).json({
          ok: false,
          code: "consent_required",
          error: "Souhlas s kodexem a dohodou musí být výslovně potvrzený.",
        });
      }
      const docs = volunteerDocuments(req.body?.language === "sk" ? "sk" : "cs");
      if (req.body?.version !== docs.version || req.body?.documentHash !== docs.documentHash) {
        return res.status(409).json({
          ok: false,
          code: "document_version_changed",
          error: "Znění dokumentů se mezitím změnilo. Načtěte je prosím znovu.",
        });
      }
      const { agreement, created } = acceptVolunteerAgreement(db, req.user.id, {
        language: docs.language,
        ipHash: volunteerIpHash(VOLUNTEER_IP_SECRET, req.ip),
      });
      // Potvrzení e-mailem jen u nového podání (opakovaný souhlas
      // se stejnou verzí e-mail znovu neposílá). Bez SMTP nebo při
      // chybě odeslání podání dál platí a odpověď řekne
      // emailSent:false — mailer nikdy nevyhodí výjimku.
      const emailSent = created
        ? await mailer.sendVolunteerConfirmationEmail(req.user.email, agreement)
        : false;
      res.status(created ? 201 : 200).json({ ok: true, agreement, created, emailSent });
    },
  );

  app.post(
    "/api/volunteer/agreement/revoke",
    requireAuth,
    makeRateLimit(10, "volunteer"),
    (req, res) => {
      const { agreement, revoked } = revokeVolunteerAgreement(db, req.user.id);
      res.json({ ok: true, agreement, revoked });
    },
  );

  app.get("/api/volunteer/agreement/copy.txt", requireAuth, (req, res) => {
    const agreement = getVolunteerAgreement(db, req.user.id);
    if (!agreement) {
      return res.status(404).json({ ok: false, error: "E-smlouva zatím není uzavřená." });
    }
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="e-smlouva-dobrovolnika.txt"',
    );
    res.send(volunteerAgreementText(req.user, agreement));
  });

  app.get("/api/volunteer/agreement/copy.pdf", requireAuth, (req, res) => {
    const agreement = getVolunteerAgreement(db, req.user.id);
    if (!agreement) {
      return res.status(404).json({ ok: false, error: "E-smlouva zatím není uzavřená." });
    }
    const pdf = volunteerAgreementPdf(req.user, agreement);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="e-smlouva-dobrovolnika.pdf"',
    );
    res.send(pdf);
  });

  // ── Administrace dobrovolníků (RBAC role) ────────────────────
  // Role volunteer/reviewer/editor/moderator/admin jsou oddělené
  // od systémové role účtu (viz server/volunteerAdmin.mjs).
  // Přístup se ověřuje při každém požadavku: ověřený e-mail +
  // aktivní e-smlouva aktuální verze + aktivní role; odebrání
  // role i odvolání smlouvy platí okamžitě. Bez role žádná data
  // administrace — ani počty. Systémový admin má roli admin
  // i bez e-smlouvy. Mutace a čtení ticketů jdou do auditu
  // bez obsahu zpráv a bez kontaktů.

  function volunteerActor(req) {
    if (req.adminVia === "control-service") {
      return req.controlAdminEmail
        ? `control:${req.controlAdminEmail}`
        : "control:service";
    }
    return req.adminVia === "token" ? "token" : `session:user:${req.user.id}`;
  }

  /**
   * Řešitel ticketu (etapa 4, 15. 12. 2026): přiřadit ticket
   * smí administrátor jen ověřenému dospělému účtu, který má
   * právě teď účinné oprávnění tickets.read — systémový admin,
   * nebo dobrovolník s aktivní e-smlouvou, rolí, platným
   * školením a ověřením totožnosti podle safeguarding katalogu.
   * Samotné id účtu nestačí; rodič bez role, neověřený účet ani
   * dobrovolník bez školení ticket nedostane. Přiřazení samo
   * nic neposílá odesílateli ani dítěti; odpověď dál jde jen
   * dospělému odesílateli přes systém (tickets.reply).
   */
  function ticketAssigneeAccess(row) {
    if (!row) return null;
    const user = promoteIfAdminEmail({
      id: row.id,
      email: row.email,
      role: normalizeRole(row.role),
      emailVerified: row.emailVerifiedAt !== null,
    });
    const access = volunteerAdminAccess(db, user);
    if (access.error || !hasPermission(access, "tickets.read")) return null;
    return { user, access };
  }
  function ticketAssigneeById(id) {
    const row = db.prepare(
      "SELECT id, email, role, email_verified_at AS emailVerifiedAt FROM users WHERE id = ?",
    ).get(id);
    const eligible = ticketAssigneeAccess(row);
    return eligible ? { row, ...eligible } : null;
  }
  /** Seznam účtů, kterým jde ticket právě teď přiřadit. */
  function listTicketAssignees() {
    const adminEmailClause = ADMIN_EMAILS.length
      ? ` OR lower(u.email) IN (${ADMIN_EMAILS.map(() => "?").join(", ")})`
      : "";
    const rows = db.prepare(
      `SELECT u.id, u.email, u.role,
              u.email_verified_at AS emailVerifiedAt,
              (SELECT vr.role FROM volunteer_roles vr
                WHERE vr.user_id = u.id AND vr.revoked_at IS NULL
                ORDER BY vr.id DESC LIMIT 1) AS volunteerRole
         FROM users u
        WHERE u.email_verified_at IS NOT NULL
          AND (u.role = 'admin'${adminEmailClause}
            OR EXISTS (SELECT 1 FROM volunteer_roles vr
                        WHERE vr.user_id = u.id AND vr.revoked_at IS NULL)
            OR EXISTS (SELECT 1 FROM volunteer_permission_overrides o
                        WHERE o.user_id = u.id AND o.cleared_at IS NULL
                          AND o.effect = 'grant'
                          AND o.permission = 'tickets.read'))
        ORDER BY u.id ASC LIMIT 500`,
    ).all(...ADMIN_EMAILS);
    return rows.flatMap((row) => {
      const eligible = ticketAssigneeAccess(row);
      if (!eligible) return [];
      return [{
        id: row.id,
        email: row.email,
        accountRole: eligible.user.role,
        volunteerRole: eligible.access.role,
      }];
    });
  }

  /**
   * Servisní přístup z Synthesis Controlu: hlavička
   * x-volunteer-service-token (konstantní čas porovnání přes
   * otisky) + volitelný e-mail přihlášeného admina Controlu
   * pro audit. Platí jen tady v administraci dobrovolníků;
   * requireAdmin (účty, hovory) ho nezná a odmítne.
   */
  function volunteerServiceAccess(req) {
    if (!VOLUNTEER_SERVICE_TOKEN) return false;
    const given = req.get("x-volunteer-service-token");
    if (typeof given !== "string" || given.length < 32) return false;
    const a = createHash("sha256").update(given).digest();
    const b = createHash("sha256").update(VOLUNTEER_SERVICE_TOKEN).digest();
    if (!timingSafeEqual(a, b)) return false;
    const email = req.get("x-control-admin-email");
    req.controlAdminEmail =
      typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
        ? email.trim().toLowerCase().slice(0, 120)
        : null;
    return true;
  }

  /** Middleware: přístup do administrace s daným oprávněním. */
  function requireVolunteerPermission(permission) {
    return (req, res, next) => {
      // ADMIN_TOKEN = nouzová cesta provozovatele (jako requireAdmin).
      if (volunteerServiceAccess(req)) {
        // Dobrovolník přihlášený v Controlu: id drží serverová
        // session Controlu (klient ho neposílá). Přístup se
        // počítá z jeho role a individuálních oprávnění, nikdy
        // se nepovýší na admina; odebrání platí okamžitě.
        const volunteerUserId = Number(req.get("x-volunteer-user-id"));
        if (Number.isInteger(volunteerUserId) && volunteerUserId > 0) {
          const row = db
            .prepare(
              "SELECT id, email, role, email_verified_at AS emailVerifiedAt FROM users WHERE id = ?",
            )
            .get(volunteerUserId);
          const user = row
            ? promoteIfAdminEmail({
                id: row.id,
                email: row.email,
                role: normalizeRole(row.role),
                emailVerified: row.emailVerifiedAt !== null,
              })
            : null;
          const access = volunteerAdminAccess(db, user);
          if (access.error) {
            return res.status(access.error.status).json({ ok: false, code: access.error.code, error: access.error.error });
          }
          if (permission && !hasPermission(access, permission)) {
            return res.status(403).json({
              ok: false, code: "permission_denied",
              error: "Vaše dobrovolnická role na tuto akci nestačí.",
              role: access.role,
            });
          }
          req.user = user;
          req.adminVia = "session";
          req.volunteerAccess = { ...access, via: "control-volunteer" };
          return next();
        }
        req.adminVia = "control-service";
        req.volunteerAccess = {
          role: "admin",
          badge: badgeForRole("admin"),
          permissions: permissionsForRole("admin"),
          basePermissions: permissionsForRole("admin"),
          overrides: {},
          blockedPermissions: [],
          via: "control-service",
        };
        if (permission && !hasPermission(req.volunteerAccess, permission)) {
          return res.status(403).json({ ok: false, code: "permission_denied", error: "Na tuto akci nemáte oprávnění." });
        }
        return next();
      }
      if (ADMIN_TOKEN && req.get("x-admin-token") === ADMIN_TOKEN) {
        req.adminVia = "token";
        req.volunteerAccess = {
          role: "admin", badge: badgeForRole("admin"),
          permissions: permissionsForRole("admin"),
          basePermissions: permissionsForRole("admin"),
          overrides: {}, blockedPermissions: [], via: "token",
        };
        if (permission && !hasPermission(req.volunteerAccess, permission)) {
          return res.status(403).json({ ok: false, code: "permission_denied", error: "Na tuto akci nemáte oprávnění." });
        }
        return next();
      }
      const user = promoteIfAdminEmail(authUser(req));
      const access = volunteerAdminAccess(db, user);
      if (access.error) {
        return res.status(access.error.status).json({ ok: false, code: access.error.code, error: access.error.error });
      }
      if (permission && !hasPermission(access, permission)) {
        return res.status(403).json({
          ok: false,
          code: "permission_denied",
          error: "Vaše dobrovolnická role na tuto akci nestačí.",
          role: access.role,
        });
      }
      req.user = user;
      req.adminVia = "session";
      req.volunteerAccess = access;
      next();
    };
  }

  app.get("/api/volunteer-admin/me", requireVolunteerPermission(null), (req, res) => {
    // Nejmenší přístup (Jiří 15. 12. 2026): dobrovolník vidí
    // jen svá účinná/pozastavená oprávnění a svou roli, ne celý
    // katalog ani sady ostatních rolí. Plný katalog má jen
    // administrátor Controlu (servisní token / systémový admin).
    const fullCatalog = ["control-service", "token", "system-admin"]
      .includes(req.volunteerAccess.via);
    const ownKeys = new Set([
      ...req.volunteerAccess.permissions,
      ...(req.volunteerAccess.blockedPermissions ?? []),
    ]);
    res.json({
      ok: true,
      email: req.user?.email ?? null,
      userId: req.user?.id ?? null,
      role: req.volunteerAccess.role,
      badge: req.volunteerAccess.badge ?? badgeForRole(req.volunteerAccess.role),
      via: req.volunteerAccess.via,
      permissions: req.volunteerAccess.permissions,
      basePermissions: req.volunteerAccess.basePermissions ?? [],
      permissionOverrides: req.volunteerAccess.overrides ?? {},
      blockedPermissions: req.volunteerAccess.blockedPermissions ?? [],
      permissionCatalog: fullCatalog
        ? VOLUNTEER_PERMISSION_CATALOG
        : VOLUNTEER_PERMISSION_CATALOG.filter((p) => ownKeys.has(p.key)),
      rolePermissions: fullCatalog
        ? VOLUNTEER_PERMISSIONS
        : { [req.volunteerAccess.role]: req.volunteerAccess.basePermissions ?? [] },
      roles: fullCatalog ? VOLUNTEER_ROLES : [req.volunteerAccess.role],
      safeguarding: req.volunteerAccess.safeguarding ??
        (req.user ? safeguardingStatus(db, req.user.id, req.volunteerAccess.role) : null),
      childContact: "prohibited",
    });
  });

  /**
   * Přehled: jen počty oblastí, na které má aktér oprávnění
   * (nejmenší přístup, Jiří 15. 12. 2026) — dobrovolník bez
   * feedback/tickets oprávnění jejich počty neuvidí ani v API.
   * Žádná osobní ani dětská data.
   */
  app.get("/api/volunteer-admin/dashboard", requireVolunteerPermission("dashboard.read"), (req, res) => {
    const count = (sql) => db.prepare(sql).get().n;
    const can = (perm) => hasPermission(req.volunteerAccess, perm);
    const counts = {};
    if (can("feedback.read")) {
      counts.feedbackPending = count("SELECT COUNT(*) AS n FROM feedback WHERE status = 'pending'");
    }
    if (can("tickets.read")) {
      counts.ticketsNew = count("SELECT COUNT(*) AS n FROM tickets WHERE status = 'new'");
      counts.ticketsInProgress = count("SELECT COUNT(*) AS n FROM tickets WHERE status = 'in_progress'");
    }
    if (can("tasks.read") && req.user) {
      counts.tasksMineOpen = db.prepare(
        "SELECT COUNT(*) AS n FROM volunteer_tasks WHERE assignee_id = ? AND status IN ('open','in_progress')",
      ).get(req.user.id).n;
      counts.tasksUnassignedOpen = count(
        "SELECT COUNT(*) AS n FROM volunteer_tasks WHERE assignee_id IS NULL AND status = 'open'",
      );
    }
    if (can("comms.moderate")) {
      counts.commsReportsOpen = count(
        "SELECT COUNT(*) AS n FROM volunteer_comms_reports WHERE resolved_at IS NULL",
      );
    }
    if (can("content.read")) {
      counts.contentDraft = count("SELECT COUNT(*) AS n FROM volunteer_content WHERE status = 'draft'");
      counts.contentInReview = count("SELECT COUNT(*) AS n FROM volunteer_content WHERE status = 'in_review'");
      counts.contentPublished = count("SELECT COUNT(*) AS n FROM volunteer_content WHERE status = 'published' AND (published_at IS NULL OR published_at <= strftime('%Y-%m-%dT%H:%M:%fZ','now'))");
      counts.contentScheduled = count("SELECT COUNT(*) AS n FROM volunteer_content WHERE status = 'published' AND published_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')");
    }
    if (can("agreements.decide") || can("roles.manage")) {
      counts.volunteerAgreementsActive = count(
        "SELECT COUNT(*) AS n FROM volunteer_agreements WHERE status = 'approved' AND revoked_at IS NULL",
      );
      counts.volunteerAgreementsPending = count(
        "SELECT COUNT(*) AS n FROM volunteer_agreements WHERE status = 'pending' AND revoked_at IS NULL",
      );
      counts.volunteerRolesActive = count(
        "SELECT COUNT(*) AS n FROM volunteer_roles WHERE revoked_at IS NULL",
      );
    }
    res.json({ ok: true, counts });
  });

  /** Čekající podněty pro reviewer+: text bez kontaktu, nikdy kontakt. */
  app.get("/api/volunteer-admin/feedback", requireVolunteerPermission("feedback.read"), (req, res) => {
    const status = ["pending", "approved", "rejected"].includes(req.query.status)
      ? req.query.status
      : "pending";
    const rows = db
      .prepare(
        "SELECT id, text, publish_consent AS publishConsent, status, created_at AS createdAt FROM feedback WHERE status = ? ORDER BY id ASC LIMIT 100",
      )
      .all(status)
      .map((r) => ({ ...r, publishConsent: r.publishConsent === 1, reviews: listFeedbackReviews(db, r.id) }));
    res.json({ ok: true, feedback: rows });
  });

  for (const [action, status] of [["approve", "approved"], ["reject", "rejected"]]) {
    app.post(
      `/api/volunteer-admin/feedback/:id/${action}`,
      requireVolunteerPermission("feedback.decide"),
      (req, res) => {
        const result = db
          .prepare(
            "UPDATE feedback SET status = ?, decided_at = datetime('now'), contact = NULL WHERE id = ? AND status = 'pending'",
          )
          .run(status, req.params.id);
        if (result.changes === 0) {
          return res.status(404).json({ ok: false, error: "Podnět nenalezen nebo už vyřízený." });
        }
        logAdminAction(db, volunteerActor(req), `volunteer.feedback.${action}`, `feedback:${req.params.id}`, req.volunteerAccess.role);
        res.json({ ok: true });
      },
    );
  }

  app.delete(
    "/api/volunteer-admin/feedback/:id",
    requireVolunteerPermission("feedback.delete"),
    (req, res) => {
      const result = db.prepare("DELETE FROM feedback WHERE id = ?").run(req.params.id);
      if (result.changes === 0) return res.status(404).json({ ok: false, error: "Podnět nenalezen." });
      logAdminAction(db, volunteerActor(req), "volunteer.feedback.delete", `feedback:${req.params.id}`, req.volunteerAccess.role);
      res.json({ ok: true });
    },
  );

  /** Tickety vč. e-mailu jen moderator+; čtení se audituje. */
  app.get("/api/volunteer-admin/tickets", requireVolunteerPermission("tickets.read"), (req, res) => {
    const rows = db
      .prepare(
        "SELECT id, name, email, category, message, status, assigned_to AS assignedTo, created_at AS createdAt FROM tickets WHERE status IN ('new', 'in_progress') ORDER BY id ASC LIMIT 100",
      )
      .all();
    logAdminAction(db, volunteerActor(req), "volunteer.tickets.read", null, req.volunteerAccess.role);
    res.json({ ok: true, tickets: rows.map((t) => ({ ...t, notes: listTicketNotes(db, t.id) })) });
  });

  app.post(
    "/api/volunteer-admin/tickets/:id/status",
    requireVolunteerPermission("tickets.status"),
    (req, res) => {
      const status = req.body?.status;
      if (typeof status !== "string" || !TICKET_STATUSES.includes(status)) {
        return res.status(400).json({ ok: false, error: "Neplatný stav ticketu." });
      }
      const result =
        status === "resolved"
          ? db
              .prepare(
                "UPDATE tickets SET status = 'resolved', email = NULL, resolved_at = datetime('now') WHERE id = ?",
              )
              .run(req.params.id)
          : db
              .prepare("UPDATE tickets SET status = ?, resolved_at = NULL WHERE id = ?")
              .run(status, req.params.id);
      if (result.changes === 0) return res.status(404).json({ ok: false, error: "Ticket nenalezen." });
      logAdminAction(db, volunteerActor(req), "volunteer.ticket.status", `ticket:${req.params.id}`, status);
      res.json({ ok: true });
    },
  );

  // ── Hromadné operace (16. 12. 2026, odložené z etap) ──────
  // Stejná RBAC oprávnění jako jednotlivé akce, dávka je
  // atomická (jeden neplatný prvek = nic se nezmění), server
  // vyžaduje confirm:true, nejvýš 50 položek. Žádné hromadné
  // mazání ani hromadná odpověď e-mailem. Audit po položkách
  // bez obsahu zpráv a bez kontaktů (bulkOps.mjs).
  function bulkReply(res, result, auditOne) {
    if (result.error) {
      const { status, code, error, invalidIds } = result.error;
      return res.status(status).json({
        ok: false, code, error, ...(invalidIds ? { invalidIds } : {}),
      });
    }
    for (const id of result.updatedIds) auditOne(id);
    return res.json({ ok: true, updatedIds: result.updatedIds, count: result.updatedIds.length });
  }

  app.post(
    "/api/volunteer-admin/tickets/bulk-status",
    requireVolunteerPermission("tickets.status"),
    (req, res) => {
      const parsed = parseBulkRequest(req.body);
      if (parsed.error) return bulkReply(res, parsed, () => {});
      const result = bulkTicketStatus(db, parsed.ids, req.body?.status, TICKET_STATUSES);
      return bulkReply(res, result, (id) =>
        logAdminAction(db, volunteerActor(req), "volunteer.ticket.bulk_status", `ticket:${id}`, req.body.status));
    },
  );

  app.post(
    "/api/volunteer-admin/tickets/bulk-assign",
    requireVolunteerPermission("tickets.note"),
    (req, res) => {
      const parsed = parseBulkRequest(req.body);
      if (parsed.error) return bulkReply(res, parsed, () => {});
      // Stejná pravidla jako jednotlivé přiřazení: sobě smí
      // každý s tickets.note, jinému jen tasks.assign,
      // řešitel musí mít účinné tickets.read.
      const assigneeId = req.body?.assigneeId === null
        ? null
        : Number(req.body?.assigneeId ?? req.user?.id);
      if (assigneeId !== null && assigneeId !== req.user?.id &&
          !hasPermission(req.volunteerAccess, "tasks.assign")) {
        return res.status(403).json({ ok: false, code: "permission_denied", error: "Tickety si můžete přiřadit jen sobě; jinému je přiřazuje moderator/admin." });
      }
      const result = bulkTicketAssign(db, parsed.ids, assigneeId, {
        assigneeEligible: assigneeId === null || Boolean(ticketAssigneeById(assigneeId)),
      });
      return bulkReply(res, result, (id) =>
        logAdminAction(db, volunteerActor(req), "volunteer.ticket.bulk_assign", `ticket:${id}`, assigneeId ? `user:${assigneeId}` : "none"));
    },
  );

  app.post(
    "/api/volunteer-admin/feedback/bulk-decide",
    requireVolunteerPermission("feedback.decide"),
    (req, res) => {
      const parsed = parseBulkRequest(req.body);
      if (parsed.error) return bulkReply(res, parsed, () => {});
      const result = bulkFeedbackDecide(db, parsed.ids, req.body?.action);
      return bulkReply(res, result, (id) =>
        logAdminAction(db, volunteerActor(req), `volunteer.feedback.bulk_${req.body.action}`, `feedback:${id}`, req.volunteerAccess.role));
    },
  );

  /**
   * Schvalování e-smluv dobrovolníků — jen admin
   * (agreements.decide). Podání samo nic neaktivuje; teprve
   * schválení. Zamítnutí vyžaduje důvod, který dobrovolník
   * vidí na stránce i v e-mailu. Vlastní e-smlouvu si session
   * aktér schválit ani zamítnout nemůže. Audit bez důvodu
   * a bez kontaktu (jen id záznamu).
   */
  app.get(
    "/api/volunteer-admin/agreements/pending",
    requireVolunteerPermission("agreements.decide"),
    (_req, res) => {
      res.json({ ok: true, pending: listPendingVolunteerAgreements(db) });
    },
  );

  for (const [action, decision] of [["approve", "approved"], ["reject", "rejected"]]) {
    app.post(
      `/api/volunteer-admin/agreements/:id/${action}`,
      requireVolunteerPermission("agreements.decide"),
      async (req, res) => {
        const agreementId = Number(req.params.id);
        if (!Number.isInteger(agreementId) || agreementId <= 0) {
          return res.status(400).json({ ok: false, error: "Neplatné id e-smlouvy." });
        }
        if (req.adminVia === "session") {
          const own = db
            .prepare("SELECT user_id AS userId FROM volunteer_agreements WHERE id = ?")
            .get(agreementId);
          if (own && own.userId === req.user.id) {
            return res.status(403).json({
              ok: false,
              code: "self_agreement_decision",
              error: "Vlastní e-smlouvu si schválit ani zamítnout nemůžete; rozhoduje jiný administrátor.",
            });
          }
        }
        const result = decideVolunteerAgreement(
          db, agreementId, decision, volunteerActor(req), req.body?.reason,
        );
        if (result.error) {
          return res.status(result.error.status).json({
            ok: false, code: result.error.code, error: result.error.error,
          });
        }
        logAdminAction(
          db, volunteerActor(req), `volunteer.agreement.${action}`,
          `agreement:${agreementId}`,
          decision === "rejected" ? "reason_recorded" : null,
        );
        // E-mail o rozhodnutí; bez SMTP/chyby rozhodnutí platí
        // dál a odpověď řekne emailSent:false.
        const emailSent = result.user?.email
          ? await mailer.sendVolunteerDecisionEmail(result.user.email, result.agreement)
          : false;
        res.json({ ok: true, agreement: result.agreement, emailSent });
      },
    );
  }

  /** Správa rolí a audit — jen dobrovolnický/systémový admin. */
  app.get("/api/volunteer-admin/roles", requireVolunteerPermission("roles.manage"), (_req, res) => {
    res.json({
      ok: true,
      roles: VOLUNTEER_ROLES,
      permissionCatalog: VOLUNTEER_PERMISSION_CATALOG,
      rolePermissions: VOLUNTEER_PERMISSIONS,
      requirements: ROLE_SAFEGUARDING_REQUIREMENTS,
      trainingModules: TRAINING_MODULES,
      users: listVolunteerRoleCandidates(db),
    });
  });

  app.post(
    "/api/volunteer-admin/roles/:userId",
    requireVolunteerPermission("roles.manage"),
    (req, res) => {
      const targetId = Number(req.params.userId);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ ok: false, error: "Neplatné id účtu." });
      }
      if (req.adminVia === "session" && req.user.id === targetId) {
        return res.status(403).json({
          ok: false,
          code: "self_role_change",
          error: "Vlastní dobrovolnickou roli si změnit nemůžete.",
        });
      }
      const result = grantVolunteerRole(db, targetId, req.body?.role, volunteerActor(req));
      if (result.error) {
        return res.status(result.error.status).json({
          ok: false, code: result.error.code, error: result.error.error,
          ...(result.error.safeguarding ? { safeguarding: result.error.safeguarding } : {}),
        });
      }
      if (result.changed) {
        logAdminAction(
          db, volunteerActor(req), "volunteer.role.grant", `user:${targetId}`,
          `${result.previousRole ?? "none"}->${result.role}`,
        );
      }
      res.json({ ok: true, userId: targetId, role: result.role, previousRole: result.previousRole, changed: result.changed });
    },
  );

  app.delete(
    "/api/volunteer-admin/roles/:userId",
    requireVolunteerPermission("roles.manage"),
    (req, res) => {
      const targetId = Number(req.params.userId);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ ok: false, error: "Neplatné id účtu." });
      }
      if (req.adminVia === "session" && req.user.id === targetId) {
        return res.status(403).json({
          ok: false,
          code: "self_role_change",
          error: "Vlastní dobrovolnickou roli si odebrat nemůžete.",
        });
      }
      const result = revokeVolunteerRole(db, targetId, volunteerActor(req), req.body?.reason);
      if (!result.revoked) {
        return res.status(404).json({ ok: false, error: "Účet nemá aktivní dobrovolnickou roli." });
      }
      logAdminAction(db, volunteerActor(req), "volunteer.role.revoke", `user:${targetId}`, result.previousRole);
      res.json({ ok: true, userId: targetId, previousRole: result.previousRole });
    },
  );

  // Školení a ověření totožnosti podle role (safeguarding).
  // Zapisuje jen admin (roles.manage); vlastní ověření totožnosti
  // si session aktér zapsat nemůže. Eviduje se modul/metoda, čas
  // a zapisovatel — nikdy kopie ani číslo dokladu.
  app.post(
    "/api/volunteer-admin/training/:userId",
    requireVolunteerPermission("roles.manage"),
    (req, res) => {
      const targetId = Number(req.params.userId);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ ok: false, error: "Neplatné id účtu." });
      }
      const result = recordVolunteerTraining(db, targetId, req.body?.module, volunteerActor(req), {
        completedAt: req.body?.completedAt,
        trainingVersion: req.body?.trainingVersion,
      });
      if (result.error) {
        return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
      }
      logAdminAction(db, volunteerActor(req), "volunteer.training.record", `user:${targetId}`, result.module);
      res.json({ ok: true, userId: targetId, training: result });
    },
  );

  app.post(
    "/api/volunteer-admin/identity/:userId",
    requireVolunteerPermission("roles.manage"),
    (req, res) => {
      const targetId = Number(req.params.userId);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ ok: false, error: "Neplatné id účtu." });
      }
      if (req.adminVia === "session" && req.user.id === targetId) {
        return res.status(403).json({
          ok: false,
          code: "self_identity_verification",
          error: "Vlastní totožnost si ověřit nemůžete; ověřuje koordinátor.",
        });
      }
      const result = recordIdentityVerification(db, targetId, req.body?.method, volunteerActor(req), {
        verifiedAt: req.body?.verifiedAt,
      });
      if (result.error) {
        return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
      }
      logAdminAction(db, volunteerActor(req), "volunteer.identity.verify", `user:${targetId}`, result.method);
      res.json({ ok: true, userId: targetId, identity: result });
    },
  );

  /**
   * Přihlášení dobrovolníka do Controlu (14. 12. 2026): volá
   * jen server Controlu servisním tokenem, heslo ověří backend
   * proti účtu (Control heslo neukládá ani neloguje) a vrátí
   * identitu + štítek + účinná oprávnění. Session si drží
   * Control; každá další akce se tu znovu ověřuje podle role
   * a individuálních oprávnění, takže odebrání platí okamžitě.
   */
  app.post("/api/volunteer-admin/control-login", (req, res) => {
    if (!volunteerServiceAccess(req) || req.get("x-volunteer-user-id")) {
      return res.status(403).json({ ok: false, code: "service_only", error: "Přihlášení dobrovolníka do Controlu není dostupné." });
    }
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const row = db
      .prepare(
        "SELECT id, email, password_hash AS hash, role, email_verified_at AS emailVerifiedAt FROM users WHERE email = ?",
      )
      .get(email);
    if (!row || !password || password.length > 256 || !verifyPassword(password, row.hash)) {
      return res.status(401).json({ ok: false, code: "invalid_credentials", error: "Přihlášení se nezdařilo. Zkontrolujte e-mail a heslo účtu Bezpečně se Samem." });
    }
    const user = promoteIfAdminEmail({
      id: row.id,
      email: row.email,
      role: normalizeRole(row.role),
      emailVerified: row.emailVerifiedAt !== null,
    });
    const access = volunteerAdminAccess(db, user);
    if (access.error) {
      return res.status(403).json({
        ok: false, code: access.error.code,
        error: "Účet zatím nemá přístup dobrovolníka do Controlu: je potřeba ověřený e-mail, schválená e-smlouva, přidělená role a platné školení podle role.",
      });
    }
    logAdminAction(db, `session:user:${user.id}`, "volunteer.control.login", `user:${user.id}`, access.role);
    res.json({
      ok: true,
      userId: user.id,
      email: user.email,
      role: access.role,
      badge: access.badge,
      permissions: access.permissions,
      basePermissions: access.basePermissions,
      permissionOverrides: access.overrides,
      blockedPermissions: access.blockedPermissions,
    });
  });

  /**
   * Individuální oprávnění (roles.manage): grant/revoke/reset
   * jednoho oprávnění z katalogu nad rámec role. Vlastní
   * oprávnění si session aktér měnit nemůže. Audit bez
   * kontaktů a bez obsahu: jen cíl, oprávnění a efekt.
   */
  app.post(
    "/api/volunteer-admin/roles/:userId/permissions",
    requireVolunteerPermission("roles.manage"),
    (req, res) => {
      const targetId = Number(req.params.userId);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ ok: false, error: "Neplatné id účtu." });
      }
      if (req.adminVia === "session" && req.user.id === targetId) {
        return res.status(403).json({
          ok: false,
          code: "self_permission_change",
          error: "Vlastní individuální oprávnění si měnit nemůžete.",
        });
      }
      const effect = req.body?.effect === "reset" ? null : req.body?.effect;
      const result = setPermissionOverride(
        db, targetId, req.body?.permission, effect, volunteerActor(req),
      );
      if (result.error) {
        return res.status(result.error.status).json({
          ok: false, code: result.error.code, error: result.error.error,
        });
      }
      if (result.changed) {
        logAdminAction(
          db, volunteerActor(req), "volunteer.permission.set", `user:${targetId}`,
          `${result.permission}:${result.previousEffect ?? "default"}->${result.effect ?? "default"}`,
        );
      }
      const granted = getVolunteerRole(db, targetId);
      const eff = granted
        ? effectivePermissions(db, targetId, granted.role)
        : { permissions: [], basePermissions: [], overrides: getPermissionOverrides(db, targetId), blockedPermissions: [] };
      res.json({
        ok: true, userId: targetId, permission: result.permission,
        effect: result.effect, changed: result.changed,
        permissions: eff.permissions, basePermissions: eff.basePermissions,
        permissionOverrides: eff.overrides, blockedPermissions: eff.blockedPermissions,
      });
    },
  );

  // ── Pracovní nástroje podle role (15. 12. 2026) ─────────────
  // Úkoly pro všechny role, revize podnětů reviewer+, odpověď
  // a poznámky k ticketům moderator+, vlastní stav školení.
  // Safeguarding: odpověď jen dospělému odesílateli ticketu
  // e-mailem přes systém; interní texty bez osobních údajů.
  function workViewer(req) {
    return { userId: req.user?.id ?? null, role: req.volunteerAccess.role, permissions: req.volunteerAccess.permissions };
  }

  app.get("/api/volunteer-admin/my-status", requireVolunteerPermission("profile.read"), (req, res) => {
    const agreement = req.user ? getVolunteerAgreement(db, req.user.id) : null;
    res.json({
      ok: true,
      role: req.volunteerAccess.role,
      badge: req.volunteerAccess.badge ?? badgeForRole(req.volunteerAccess.role),
      agreement: agreement ? {
        status: agreement.status, version: agreement.version,
        active: agreement.active, acceptedAt: agreement.acceptedAt,
      } : null,
      safeguarding: req.volunteerAccess.safeguarding ??
        (req.user ? safeguardingStatus(db, req.user.id, req.volunteerAccess.role) : null),
      childContact: "prohibited",
    });
  });

  app.get("/api/volunteer-admin/tasks", requireVolunteerPermission("tasks.read"), (req, res) => {
    res.json({ ok: true, tasks: listTasks(db, workViewer(req)) });
  });

  app.post("/api/volunteer-admin/tasks", requireVolunteerPermission("tasks.assign"), (req, res) => {
    const result = createTask(db, req.body, volunteerActor(req));
    if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
    logAdminAction(db, volunteerActor(req), "volunteer.task.create", `task:${result.task.id}`, result.task.minRole);
    res.status(201).json({ ok: true, task: result.task });
  });

  app.post("/api/volunteer-admin/tasks/:id/status", requireVolunteerPermission("tasks.update"), (req, res) => {
    const result = setTaskStatus(db, Number(req.params.id), req.body?.status, workViewer(req));
    if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
    logAdminAction(db, volunteerActor(req), "volunteer.task.status", `task:${result.task.id}`, result.task.status);
    res.json({ ok: true, task: result.task });
  });

  app.post("/api/volunteer-admin/feedback/:id/review", requireVolunteerPermission("feedback.review"), (req, res) => {
    const result = addFeedbackReview(db, Number(req.params.id), req.body, workViewer(req));
    if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
    logAdminAction(db, volunteerActor(req), "volunteer.feedback.review", `feedback:${req.params.id}`, result.review.recommendation);
    res.status(201).json({ ok: true, review: result.review });
  });

  app.post("/api/volunteer-admin/tickets/:id/assign", requireVolunteerPermission("tickets.note"), (req, res) => {
    const ticket = db.prepare("SELECT id, status FROM tickets WHERE id = ?").get(req.params.id);
    if (!ticket) return res.status(404).json({ ok: false, error: "Ticket nenalezen." });
    const assigneeId = req.body?.assigneeId === null ? null : Number(req.body?.assigneeId ?? req.user?.id);
    if (assigneeId !== null && (!Number.isInteger(assigneeId) || assigneeId <= 0)) {
      return res.status(400).json({ ok: false, error: "Neplatný řešitel ticketu." });
    }
    if (assigneeId !== null && assigneeId !== req.user?.id &&
        !hasPermission(req.volunteerAccess, "tasks.assign")) {
      return res.status(403).json({ ok: false, code: "permission_denied", error: "Ticket si můžete přiřadit jen sobě; jinému ho přiřazuje moderator/admin." });
    }
    if (ticket.status === "resolved") {
      return res.status(409).json({ ok: false, code: "ticket_resolved", error: "Vyřízený ticket už nejde přiřadit." });
    }
    if (assigneeId !== null && !ticketAssigneeById(assigneeId)) {
      return res.status(409).json({
        ok: false, code: "assignee_not_eligible",
        error: "Řešitelem může být jen ověřený dospělý účet s účinným oprávněním tickets.read (vč. školení a ověření totožnosti).",
      });
    }
    db.prepare("UPDATE tickets SET assigned_to = ?, status = CASE WHEN status = 'new' AND ? IS NOT NULL THEN 'in_progress' ELSE status END WHERE id = ?")
      .run(assigneeId, assigneeId, ticket.id);
    logAdminAction(db, volunteerActor(req), "volunteer.ticket.assign", `ticket:${ticket.id}`, assigneeId ? `user:${assigneeId}` : "none");
    res.json({ ok: true, ticketId: ticket.id, assignedTo: assigneeId });
  });

  app.post("/api/volunteer-admin/tickets/:id/note", requireVolunteerPermission("tickets.note"), (req, res) => {
    const result = addTicketNote(db, Number(req.params.id), { kind: "note", body: req.body?.body }, workViewer(req));
    if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
    logAdminAction(db, volunteerActor(req), "volunteer.ticket.note", `ticket:${req.params.id}`, null);
    res.status(201).json({ ok: true, note: result.note });
  });

  app.post("/api/volunteer-admin/tickets/:id/reply", requireVolunteerPermission("tickets.reply"),
    makeRateLimit(20, "volunteer-ticket-reply"), async (req, res) => {
    const ticket = db.prepare("SELECT id, email FROM tickets WHERE id = ?").get(req.params.id);
    if (!ticket) return res.status(404).json({ ok: false, error: "Ticket nenalezen." });
    if (!ticket.email) {
      return res.status(409).json({ ok: false, code: "ticket_no_email", error: "Ticket nemá e-mail (už vyřízený), odpovědět nelze." });
    }
    const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
    if (body.length < 2 || body.length > 4000) {
      return res.status(400).json({ ok: false, error: "Odpověď musí mít 2–4000 znaků." });
    }
    // Šablona podpory (16. 12. 2026): text si řešitel před
    // odesláním upraví, server jen ověří, že použitá šablona
    // existuje a je aktivní, a do auditu zapíše její id —
    // nikdy obsah odpovědi. Odpověď dál jde jen dospělému
    // odesílateli ticketu přes systém, nikdy dítěti.
    let templateId = null;
    if (req.body?.templateId != null) {
      templateId = Number(req.body.templateId);
      const template = Number.isInteger(templateId) && templateId > 0
        ? getTicketTemplate(db, templateId) : null;
      if (!template || !template.active) {
        return res.status(409).json({
          ok: false, code: "template_not_active",
          error: "Zvolená šablona neexistuje nebo je archivovaná. Načtěte šablony znovu.",
        });
      }
    }
    const emailSent = await mailer.sendTicketReplyEmail(ticket.email, {
      ticketId: ticket.id, body,
      roleLabel: badgeForRole(req.volunteerAccess.role)?.labelCs ?? req.volunteerAccess.role,
    });
    const result = addTicketNote(db, ticket.id, { kind: "reply", body, emailSent }, workViewer(req));
    if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
    db.prepare("UPDATE tickets SET status = 'in_progress', assigned_to = COALESCE(assigned_to, ?) WHERE id = ? AND status = 'new'")
      .run(req.user?.id ?? null, ticket.id);
    logAdminAction(db, volunteerActor(req), "volunteer.ticket.reply", `ticket:${ticket.id}`,
      (emailSent ? "email_sent" : "email_not_sent") + (templateId ? `:template:${templateId}` : ""));
    res.status(201).json({ ok: true, note: result.note, emailSent });
  });


  // ── Šablony odpovědí podpory (16. 12. 2026) ─────────────────
  // Vidět/použít jen tickets.reply (stejné oprávnění jako
  // odpověď dospělému odesílateli přes systém); zakládat,
  // upravovat a archivovat jen vyšší role
  // tickets.templates.manage (výchozí jen admin dobrovolníků).
  // Audit mutací bez obsahu šablony: jen id a lang:slug.
  app.get("/api/volunteer-admin/ticket-templates", requireVolunteerPermission("tickets.reply"), (req, res) => {
    const canManage = hasPermission(req.volunteerAccess, "tickets.templates.manage");
    res.json({
      ok: true, canManage,
      templates: listTicketTemplates(db, { includeArchived: canManage }),
    });
  });

  app.post("/api/volunteer-admin/ticket-templates", requireVolunteerPermission("tickets.templates.manage"), (req, res) => {
    const result = createTicketTemplate(db, req.body, volunteerActor(req));
    if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
    logAdminAction(db, volunteerActor(req), "volunteer.ticket_template.create",
      `ticket-template:${result.template.id}`, `${result.template.lang}:${result.template.slug}`);
    res.status(201).json({ ok: true, template: result.template });
  });

  app.patch("/api/volunteer-admin/ticket-templates/:id", requireVolunteerPermission("tickets.templates.manage"), (req, res) => {
    const result = updateTicketTemplate(db, Number(req.params.id), req.body, volunteerActor(req));
    if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
    logAdminAction(db, volunteerActor(req), "volunteer.ticket_template.update",
      `ticket-template:${result.template.id}`, `${result.template.lang}:${result.template.slug}`);
    res.json({ ok: true, template: result.template });
  });

  for (const [action, active] of [["archive", false], ["restore", true]]) {
    app.post(`/api/volunteer-admin/ticket-templates/:id/${action}`,
      requireVolunteerPermission("tickets.templates.manage"), (req, res) => {
        const result = setTicketTemplateActive(db, Number(req.params.id), active, volunteerActor(req));
        if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
        logAdminAction(db, volunteerActor(req), `volunteer.ticket_template.${action}`,
          `ticket-template:${result.template.id}`, `${result.template.lang}:${result.template.slug}`);
        res.json({ ok: true, template: result.template });
      });
  }

  // ── Obsah web vs. aplikace (15. 12. 2026) ───────────────────
  // Moderator+ píše články/novinky/ankety/stránky jako koncepty,
  // editor+ schvaluje a publikuje, autor si neschválí vlastní.
  // Oprávnění web.* a app.* zvlášť (role jen pro web = odebrat
  // app.* individuálně); webová administrace je oddělená plocha
  // v Controlu se společnými účty, rolemi i auditem.
  // Audit každé akce nad obsahem vč. čtení konceptů (redaktorka
  // Sofie, nejmenší přístup): kdo, co, nad čím — bez obsahu.
  app.get("/api/volunteer-admin/content", requireVolunteerPermission("content.read"), (req, res) => {
    const content = listContent(db, workViewer(req));
    logAdminAction(db, volunteerActor(req), "volunteer.content.read", null, `count:${content.length}`);
    res.json({ ok: true, content });
  });

  app.post("/api/volunteer-admin/content", requireVolunteerPermission("content.read"), (req, res) => {
    const channel = req.body?.channel;
    if (!["web", "app"].includes(channel) ||
        !hasPermission(req.volunteerAccess, channelPermission(channel, "write"))) {
      return res.status(403).json({ ok: false, code: "permission_denied", error: "Na psaní obsahu tohoto kanálu nemáte oprávnění." });
    }
    const result = createContent(db, req.body, workViewer(req));
    if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
    logAdminAction(db, volunteerActor(req), "volunteer.content.create", `content:${result.content.id}`, `${result.content.channel}:${result.content.kind}`);
    res.status(201).json({ ok: true, content: result.content });
  });

  for (const action of ["submit", "publish", "reject", "archive"]) {
    app.post(`/api/volunteer-admin/content/:id/${action}`,
      requireVolunteerPermission("content.read"), (req, res) => {
        const result = transitionContent(db, Number(req.params.id), action, workViewer(req), req.body?.reason);
        if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
        logAdminAction(db, volunteerActor(req), `volunteer.content.${action}`, `content:${result.content.id}`, `${result.content.channel}:${result.content.status}`);
        res.json({ ok: true, content: result.content });
      });
  }

  app.patch("/api/volunteer-admin/content/:id", requireVolunteerPermission("content.read"), (req, res) => {
    const result = editContent(db, Number(req.params.id), req.body, workViewer(req));
    if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
    logAdminAction(db, volunteerActor(req), "volunteer.content.edit", `content:${result.content.id}`, result.content.channel);
    res.json({ ok: true, content: result.content });
  });
  app.get("/api/volunteer-admin/content/:id/revisions", requireVolunteerPermission("content.read"), (req, res) => {
    const revisions = listContentRevisions(db, Number(req.params.id));
    logAdminAction(db, volunteerActor(req), "volunteer.content.revisions.read", `content:${Number(req.params.id)}`, `count:${revisions.length}`);
    res.json({ ok: true, revisions });
  });
  app.get("/api/volunteer-admin/content/:id/preview", requireVolunteerPermission("content.read"), (req, res) => {
    const item = listContent(db, workViewer(req)).find((c) => c.id === Number(req.params.id));
    if (!item) return res.status(404).json({ ok: false, error: "Obsah nenalezen nebo na něj nemáte oprávnění." });
    logAdminAction(db, volunteerActor(req), "volunteer.content.preview.read", `content:${item.id}`, item.channel);
    res.json({ ok: true, preview: item });
  });
  app.get("/api/volunteer-admin/media", requireVolunteerPermission("content.read"), (req, res) => {
    const media = listMedia(db, workViewer(req));
    logAdminAction(db, volunteerActor(req), "volunteer.media.read", null, `count:${media.length}`);
    res.json({ ok: true, media });
  });
  app.post("/api/volunteer-admin/media", requireVolunteerPermission("content.read"), (req, res) => {
    const channel = req.body?.channel;
    if (!["web", "app"].includes(channel) ||
        !hasPermission(req.volunteerAccess, channelPermission(channel, "write"))) {
      return res.status(403).json({ ok: false, code: "permission_denied", error: "Na nahrávání médií tohoto kanálu nemáte oprávnění." });
    }
    const result = addMedia(db, req.body, workViewer(req));
    if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
    logAdminAction(db, volunteerActor(req), "volunteer.media.upload", `media:${result.media.id}`, channel);
    res.status(201).json({ ok: true, media: result.media });
  });
  app.get("/api/content/media/:id", (req, res) => {
    const media = getMedia(db, Number(req.params.id));
    if (!media) return res.status(404).json({ ok: false, error: "Médium nenalezeno." });
    res.setHeader("content-type", media.mime);
    res.setHeader("cache-control", "public, max-age=86400");
    res.send(Buffer.from(media.data));
  });

  // Veřejný publikovaný obsah pro web a aplikaci + anonymní hlas.
  app.get("/api/content", (req, res) => {
    const channel = req.query.channel === "app" ? "app" : "web";
    const lang = ["cs", "sk"].includes(req.query.lang) ? req.query.lang : null;
    res.setHeader("cache-control", "public, max-age=60");
    res.json({ ok: true, channel, content: listPublishedContent(db, channel, lang) });
  });

  // ── Editovatelnost statického webu (15. 12. 2026) ────────────
  // Bloky statických stránek CZ+SK (web_blocks, schéma 14):
  // veřejně jen publikované hodnoty lišící se od statického
  // výchozího textu (aplikují se v prohlížeči podle selektoru).
  // Administrace: čtení content.read + web.content.write/publish,
  // koncept web.content.write, publikace/zamítnutí/archivace/
  // vrácení revize web.content.publish (nikdy autor konceptu),
  // právní bloky jen role admin + legalAck + termsVersion.
  // app.* oprávnění sem nepatří. Audit bez hodnot bloků.
  // Layout stránky (web_page_layouts, schéma 15) má stejná
  // oprávnění i právní bránu; veřejně jen publikovaný
  // dokument {version:1, items}, jinak layout: null.
  app.get("/api/web-blocks", (req, res) => {
    const lang = req.query.lang ?? null;
    if (lang !== null && !["cs", "sk"].includes(lang)) {
      return res.status(400).json({ ok: false, code: "invalid_lang", error: "Jazyk musí být cs, nebo sk." });
    }
    // Stránka se normalizuje na tvar registru (index.html → index),
    // aby klient mohl poslat i cestu s příponou.
    const page = typeof req.query.page === "string" && req.query.page
      ? normalizeWebBlockPage(req.query.page.slice(0, 120), lang) : null;
    res.setHeader("cache-control", "public, max-age=60");
    res.json({
      ok: true, lang, page,
      blocks: listPublicWebBlocks(db, { lang, page }),
      layout: getPublicWebLayout(db, { lang, page }),
    });
  });

  function webBlockViewer(req) {
    return {
      userId: req.user?.id ?? null,
      role: req.volunteerAccess.role,
      permissions: req.volunteerAccess.permissions,
      actor: volunteerActor(req),
    };
  }
  function requireWebBlockRead(req, res) {
    if (hasPermission(req.volunteerAccess, "web.content.write") ||
        hasPermission(req.volunteerAccess, "web.content.publish")) {
      return true;
    }
    res.status(403).json({
      ok: false, code: "permission_denied",
      error: "Bloky webu čte jen role s web.content.write nebo web.content.publish.",
    });
    return false;
  }
  const webBlockKey = (req) => req.params.key ?? req.body?.key ?? req.query.key;
  const webBlockOpts = (req) => ({
    legalAck: req.body?.legalAck,
    termsVersion: req.body?.termsVersion,
    reason: req.body?.reason,
  });
  function sendWebBlockResult(req, res, result, action) {
    if (result.error) {
      return res.status(result.error.status)
        .json({ ok: false, code: result.error.code, error: result.error.error });
    }
    // Audit bez hodnot: jen klíč bloku a lang:page:kind:status.
    logAdminAction(db, volunteerActor(req), `volunteer.web_block.${action}`,
      `web_block:${result.block.key}`,
      `${result.block.lang}:${result.block.page}:${result.block.kind}:${result.block.status}`);
    return res.json({
      ok: true, block: result.block,
      ...(result.revisionId ? { revisionId: result.revisionId } : {}),
    });
  }

  app.get("/api/volunteer-admin/web-blocks",
    requireVolunteerPermission("content.read"), (req, res) => {
      if (!requireWebBlockRead(req, res)) return;
      const result = listAdminWebBlocks(db, {
        lang: req.query.lang, page: req.query.page, section: req.query.section,
        kind: req.query.kind, status: req.query.status, legal: req.query.legal,
        q: req.query.q, limit: req.query.limit, offset: req.query.offset,
      });
      res.json({ ok: true, ...result, termsVersion: TERMS_VERSION });
    });

  app.get("/api/volunteer-admin/web-blocks/revisions",
    requireVolunteerPermission("content.read"), (req, res) => {
      if (!requireWebBlockRead(req, res)) return;
      const revisions = listWebBlockRevisions(db, webBlockKey(req));
      if (revisions === null) {
        return res.status(404).json({ ok: false, code: "web_block_not_found", error: "Blok webu nenalezen." });
      }
      return res.json({ ok: true, key: webBlockKey(req), revisions });
    });
  app.get("/api/volunteer-admin/web-blocks/:key/revisions",
    requireVolunteerPermission("content.read"), (req, res) => {
      if (!requireWebBlockRead(req, res)) return;
      const revisions = listWebBlockRevisions(db, webBlockKey(req));
      if (revisions === null) {
        return res.status(404).json({ ok: false, code: "web_block_not_found", error: "Blok webu nenalezen." });
      }
      return res.json({ ok: true, key: webBlockKey(req), revisions });
    });

  // Náhled: ?key= jeden blok, jinak ?lang=&page= celá stránka
  // s účinnými hodnotami (koncept ?? publikovaná ?? výchozí).
  function webBlockPreview(req, res) {
    if (!requireWebBlockRead(req, res)) return;
    const key = webBlockKey(req);
    if (key) {
      const preview = previewWebBlock(db, key);
      if (!preview) {
        return res.status(404).json({ ok: false, code: "web_block_not_found", error: "Blok webu nenalezen." });
      }
      return res.json({ ok: true, preview });
    }
    const { lang, page } = req.query;
    if (!["cs", "sk"].includes(lang) || typeof page !== "string" || !page) {
      return res.status(400).json({
        ok: false, code: "invalid_preview",
        error: "Náhled vyžaduje key, nebo lang (cs/sk) a page.",
      });
    }
    const blocks = previewWebPage(db, { lang, page });
    if (!blocks.length) {
      return res.status(404).json({ ok: false, code: "web_page_not_found", error: "Stránka webu nenalezena." });
    }
    return res.json({
      ok: true, lang, page: normalizeWebBlockPage(page, lang), blocks,
    });
  }
  app.get("/api/volunteer-admin/web-blocks/preview",
    requireVolunteerPermission("content.read"), webBlockPreview);
  app.get("/api/volunteer-admin/web-blocks/:key/preview",
    requireVolunteerPermission("content.read"), webBlockPreview);

  const saveDraft = (req, res) => sendWebBlockResult(req, res,
    saveWebBlockDraft(db, webBlockKey(req), req.body?.value, webBlockViewer(req), webBlockOpts(req)),
    "draft");
  app.patch("/api/volunteer-admin/web-blocks/draft",
    requireVolunteerPermission("web.content.write"), saveDraft);
  app.patch("/api/volunteer-admin/web-blocks/:key",
    requireVolunteerPermission("web.content.write"), saveDraft);

  const webBlockActions = {
    publish: (req) => publishWebBlock(db, webBlockKey(req), webBlockViewer(req), webBlockOpts(req)),
    reject: (req) => rejectWebBlock(db, webBlockKey(req), webBlockViewer(req), webBlockOpts(req)),
    archive: (req) => archiveWebBlock(db, webBlockKey(req), webBlockViewer(req), webBlockOpts(req)),
    revert: (req) => revertWebBlock(db, webBlockKey(req), req.body?.revisionId, webBlockViewer(req), webBlockOpts(req)),
  };
  for (const [action, run] of Object.entries(webBlockActions)) {
    const handler = (req, res) => sendWebBlockResult(req, res, run(req), action);
    app.post(`/api/volunteer-admin/web-blocks/${action}`,
      requireVolunteerPermission("web.content.publish"), handler);
    app.post(`/api/volunteer-admin/web-blocks/:key/${action}`,
      requireVolunteerPermission("web.content.publish"), handler);
  }

  // Layout stránky (Puck-style editor): ?lang=cs&page=index.
  // Čtení content.read + web.content.write/publish, koncept
  // (PUT) web.content.write, publikace/vrácení revize
  // web.content.publish (nikdy autor konceptu/revize), právní
  // stránka jen admin + legalAck + termsVersion. Audit bez
  // hodnot: jen lang:page, stav a počet položek.
  const webLayoutTarget = (req) => ({ lang: req.query.lang, page: req.query.page });
  function sendWebLayoutResult(req, res, result, action) {
    if (result.error) {
      return res.status(result.error.status)
        .json({ ok: false, code: result.error.code, error: result.error.error });
    }
    const layout = result.layout;
    const items = (layout.draft ?? layout.published)?.items.length ?? 0;
    logAdminAction(db, volunteerActor(req), `volunteer.web_layout.${action}`,
      `web_layout:${layout.lang}:${layout.page}`,
      `${layout.status}:items:${items}`);
    return res.json({
      ok: true, layout,
      ...(result.revisionId ? { revisionId: result.revisionId } : {}),
    });
  }
  app.get("/api/volunteer-admin/web-layout",
    requireVolunteerPermission("content.read"), (req, res) => {
      if (!requireWebBlockRead(req, res)) return;
      const result = getWebPageLayout(db, webLayoutTarget(req));
      if (result.error) {
        return res.status(result.error.status)
          .json({ ok: false, code: result.error.code, error: result.error.error });
      }
      return res.json({ ok: true, layout: result.layout, termsVersion: TERMS_VERSION });
    });
  app.put("/api/volunteer-admin/web-layout",
    requireVolunteerPermission("web.content.write"), (req, res) =>
      sendWebLayoutResult(req, res,
        saveWebPageLayoutDraft(db, webLayoutTarget(req), req.body?.layout,
          webBlockViewer(req), webBlockOpts(req)), "draft"));
  app.post("/api/volunteer-admin/web-layout/publish",
    requireVolunteerPermission("web.content.publish"), (req, res) =>
      sendWebLayoutResult(req, res,
        publishWebPageLayout(db, webLayoutTarget(req),
          webBlockViewer(req), webBlockOpts(req)), "publish"));
  app.post("/api/volunteer-admin/web-layout/revert",
    requireVolunteerPermission("web.content.publish"), (req, res) =>
      sendWebLayoutResult(req, res,
        revertWebPageLayout(db, webLayoutTarget(req), req.body?.revisionId,
          webBlockViewer(req), webBlockOpts(req)), "revert"));
  app.get("/api/volunteer-admin/web-layout/revisions",
    requireVolunteerPermission("content.read"), (req, res) => {
      if (!requireWebBlockRead(req, res)) return;
      const result = listWebPageLayoutRevisions(db, webLayoutTarget(req));
      if (result.error) {
        return res.status(result.error.status)
          .json({ ok: false, code: result.error.code, error: result.error.error });
      }
      return res.json({ ok: true, revisions: result.revisions });
    });

  // ── Dynamický web z databáze (15. 12. 2026) ─────────────────
  // Články, novinky, ankety a stránky publikované ze sjednocené
  // administrace se vykreslují na serveru (SEO, rychlost, bez JS).
  // Statické stránky (právní texty, úvod) zůstávají; nasazení
  // vyžaduje Caddy route /novinky*, /clanek/*, /sk/novinky*,
  // /sk/clanok/* a /sitemap-novinky.xml na backend.
  const WEB_TXT = {
    cs: { news: "Novinky a články", back: "← Všechny novinky", home: "Úvod", empty: "Zatím tu nejsou žádné publikované novinky.", vote: "Hlasovat", votes: "hlasů" },
    sk: { news: "Novinky a články", back: "← Všetky novinky", home: "Úvod", empty: "Zatiaľ tu nie sú žiadne publikované novinky.", vote: "Hlasovať", votes: "hlasov" },
  };
  function webShell(lang, title, description, canonical, bodyHtml) {
    const t = WEB_TXT[lang];
    const prefix = lang === "sk" ? "/sk" : "";
    return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} — Bezpečně se Samem</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="article"><meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${canonical}">
<meta name="theme-color" content="#1F7A68">
<link rel="stylesheet" href="/styles.css">
<style>body{font-family:system-ui,sans-serif;margin:0;background:#eef5f1;color:#17352c}
.wrap{max-width:960px;margin:0 auto;padding:20px}.topbar{background:#fff;border-bottom:1px solid #d7e5dd}
.topbar-in{display:flex;gap:16px;align-items:center;flex-wrap:wrap}.brand{font-weight:800;color:#146c55;text-decoration:none}
.mainnav a{margin-right:14px;color:#146c55}.card{background:#fff;border:1px solid #d7e5dd;border-radius:16px;padding:18px;margin:14px 0}
.card img,article img{max-width:100%;border-radius:12px}a{color:#146c55}</style>
</head>
<body>
<header class="topbar"><div class="wrap topbar-in">
<a class="brand" href="${prefix}/"><span class="brand-name">Bezpečně se Samem</span></a>
<nav class="mainnav" aria-label="Hlavní navigace"><a href="${prefix}/">${t.home}</a>
<a href="${prefix}/novinky" aria-current="page">${t.news}</a>
<a href="${lang === "sk" ? "/novinky" : "/sk/novinky"}" hreflang="${lang === "sk" ? "cs" : "sk"}">${lang === "sk" ? "CZ" : "SK"}</a></nav>
</div></header>
<main class="wrap" id="obsah">${bodyHtml}</main>
<footer class="wrap"><p>© 2026 Jiří Šár – Synthesis · <a href="${prefix}/podminky.html">Podmínky</a></p></footer>
</body></html>`;
  }
  function articlePath(lang, id) { return `${lang === "sk" ? "/sk/clanok" : "/clanek"}/${id}`; }
  function renderNewsList(lang) {
    const t = WEB_TXT[lang];
    const items = listPublishedContent(db, "web", lang);
    const cards = items.length ? items.map((item) => `
      <article class="card">
        ${item.featuredMediaId ? `<img src="/api/content/media/${item.featuredMediaId}" alt="" loading="lazy">` : ""}
        <h2><a href="${articlePath(lang, item.id)}">${escapeHtml(item.title)}</a></h2>
        ${item.category ? `<p class="meta">${escapeHtml(item.category)}${item.tags.length ? " · " + item.tags.map(escapeHtml).join(", ") : ""}</p>` : ""}
        <p>${escapeHtml(item.excerpt || item.body.slice(0, 200))}</p>
      </article>`).join("") : `<p>${t.empty}</p>`;
    return webShell(lang, t.news, t.news, `https://zachranar.tatovacesta.cz${lang === "sk" ? "/sk" : ""}/novinky`,
      `<h1>${t.news}</h1>${cards}`);
  }
  function renderArticle(lang, id) {
    const item = listPublishedContent(db, "web", lang).find((c) => c.id === id);
    if (!item) return null;
    const t = WEB_TXT[lang];
    const paragraphs = item.body.split(/\n{2,}/).map((para) =>
      `<p>${escapeHtml(para).replace(/\n/g, "<br>")}</p>`).join("");
    const poll = item.kind === "poll" ? `<form method="post" action="/api/content/${item.id}/vote" class="card">
      ${item.pollOptions.map((opt, i) => `<label><input type="radio" name="optionIdx" value="${i}"> ${escapeHtml(opt)} (${item.pollVotes[i] ?? 0} ${t.votes})</label><br>`).join("")}
      <button type="submit">${t.vote}</button></form>` : "";
    const jsonLd = JSON.stringify({ "@context": "https://schema.org", "@type": "Article",
      headline: item.title, description: item.excerpt || item.body.slice(0, 160),
      datePublished: item.publishedAt ?? undefined, inLanguage: lang === "sk" ? "sk-SK" : "cs-CZ" })
      .replace(/</g, "\\u003c");
    return webShell(lang, item.title, item.excerpt || item.body.slice(0, 160),
      `https://zachranar.tatovacesta.cz${articlePath(lang, item.id)}`,
      `<p><a href="${lang === "sk" ? "/sk" : ""}/novinky">${t.back}</a></p>
       <article><h1>${escapeHtml(item.title)}</h1>
       ${item.featuredMediaId ? `<img src="/api/content/media/${item.featuredMediaId}" alt="">` : ""}
       ${paragraphs}${poll}</article>
       <script type="application/ld+json">${jsonLd}</script>`);
  }
  for (const [route, lang] of [["/novinky", "cs"], ["/sk/novinky", "sk"]]) {
    app.get(route, (req, res) => {
      res.setHeader("content-type", "text/html; charset=utf-8");
      res.setHeader("cache-control", "public, max-age=60");
      res.setHeader("content-security-policy", "default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
      res.send(renderNewsList(lang));
    });
  }
  for (const [route, lang] of [["/clanek/:id", "cs"], ["/sk/clanok/:id", "sk"]]) {
    app.get(route, (req, res) => {
      const html = renderArticle(lang, Number(req.params.id));
      if (!html) return res.status(404).send("Článek nenalezen.");
      res.setHeader("content-type", "text/html; charset=utf-8");
      res.setHeader("cache-control", "public, max-age=60");
      res.setHeader("content-security-policy", "default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
      res.send(html);
    });
  }
  app.get("/sitemap-novinky.xml", (req, res) => {
    const urls = ["cs", "sk"].flatMap((lang) =>
      listPublishedContent(db, "web", lang).map((item) =>
        `  <url><loc>https://zachranar.tatovacesta.cz${articlePath(lang, item.id)}</loc></url>`));
    res.setHeader("content-type", "application/xml; charset=utf-8");
    res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`);
  });

  app.post("/api/content/:id/vote", makeRateLimit(30, "content-vote"), (req, res) => {
    const result = voteContent(db, Number(req.params.id), Number(req.body?.optionIdx));
    if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
    res.json({ ok: true, pollVotes: result.pollVotes });
  });

  // ── Interní komunikace dobrovolníků (Control) ────────────────
  // Oznámení + vlákna podle oblastí + chat místnosti, jen mezi
  // dobrovolníky. Uživatelé (rodiče) = výhradně tickety výše.
  // Bez soukromých zpráv a bez příloh (moderovatelnost a
  // safeguarding; viz server/volunteerComms.mjs). Psaní má
  // rate limit proti spamu, osobní údaje v textu se odmítají.

  function commsViewer(req) {
    return {
      userId: req.user?.id ?? null,
      role: req.volunteerAccess.role,
      permissions: req.volunteerAccess.permissions,
    };
  }

  function requireCommsRoom(req, res) {
    const room = commsRoom(req.params.room);
    if (!room || !canAccessRoom(req.volunteerAccess, room)) {
      res.status(404).json({ ok: false, code: "room_not_found", error: "Místnost nenalezena nebo na ni nemáte oprávnění." });
      return null;
    }
    return room;
  }

  app.get("/api/volunteer-admin/comms/rooms", requireVolunteerPermission("comms.read"), (req, res) => {
    res.json({
      ok: true,
      rooms: visibleRooms(req.volunteerAccess),
      retentionDays: COMMS_RETENTION_DAYS,
      note: "Interní komunikace dobrovolníků. Komunikace s uživateli běží jen přes tickety.",
    });
  });

  app.get(
    "/api/volunteer-admin/comms/rooms/:room/messages",
    requireVolunteerPermission("comms.read"),
    (req, res) => {
      const room = requireCommsRoom(req, res);
      if (!room) return;
      res.json({ ok: true, room: room.key, messages: listCommsMessages(db, room, commsViewer(req)) });
    },
  );

  app.post(
    "/api/volunteer-admin/comms/rooms/:room/messages",
    requireVolunteerPermission("comms.read"),
    makeRateLimit(30, "volunteer-comms"),
    (req, res) => {
      const room = requireCommsRoom(req, res);
      if (!room) return;
      const needed = room.kind === "announcement" ? "comms.announce" : "comms.write";
      if (!hasPermission(req.volunteerAccess, needed)) {
        return res.status(403).json({ ok: false, code: "permission_denied", error: "Na psaní do této místnosti nemáte oprávnění." });
      }
      const checked = validateCommsBody(req.body?.body);
      if (checked.error) {
        return res.status(checked.error.status).json({ ok: false, code: checked.error.code, error: checked.error.error });
      }
      let audienceMinRole = null;
      if (room.kind === "announcement" && req.body?.audienceMinRole != null) {
        if (!VOLUNTEER_ROLES.includes(req.body.audienceMinRole)) {
          return res.status(400).json({ ok: false, error: "Neplatné publikum oznámení." });
        }
        audienceMinRole = req.body.audienceMinRole;
      }
      const message = postCommsMessage(db, room, {
        authorId: req.user?.id ?? null,
        authorRole: req.volunteerAccess.role,
        audienceMinRole,
        body: checked.body,
      });
      if (room.kind === "announcement") {
        logAdminAction(db, volunteerActor(req), "volunteer.comms.announce", `room:${room.key}`, audienceMinRole ?? "all");
      }
      res.status(201).json({ ok: true, message });
    },
  );

  app.get(
    "/api/volunteer-admin/comms/rooms/:room/threads",
    requireVolunteerPermission("comms.read"),
    (req, res) => {
      const room = requireCommsRoom(req, res);
      if (!room) return;
      if (room.kind !== "area") return res.json({ ok: true, room: room.key, threads: [] });
      res.json({ ok: true, room: room.key, threads: listCommsThreads(db, room) });
    },
  );

  app.post(
    "/api/volunteer-admin/comms/rooms/:room/threads",
    requireVolunteerPermission("comms.write"),
    makeRateLimit(10, "volunteer-comms-thread"),
    (req, res) => {
      const room = requireCommsRoom(req, res);
      if (!room) return;
      if (room.kind !== "area") {
        return res.status(400).json({ ok: false, error: "Vlákna jdou zakládat jen v oblastech (revize, překlady, testování, komunita)." });
      }
      const checked = validateCommsBody(req.body?.body);
      if (checked.error) {
        return res.status(checked.error.status).json({ ok: false, code: checked.error.code, error: checked.error.error });
      }
      const created = createCommsThread(db, room, req.body?.title, req.user?.id ?? null);
      if (created.error) {
        return res.status(created.error.status).json({ ok: false, code: created.error.code, error: created.error.error });
      }
      const message = postCommsMessage(db, room, {
        threadId: created.thread.id,
        authorId: req.user?.id ?? null,
        authorRole: req.volunteerAccess.role,
        body: checked.body,
      });
      res.status(201).json({ ok: true, thread: created.thread, message });
    },
  );

  app.get(
    "/api/volunteer-admin/comms/threads/:threadId/messages",
    requireVolunteerPermission("comms.read"),
    (req, res) => {
      const thread = getCommsThread(db, Number(req.params.threadId));
      const room = thread ? commsRoom(thread.roomKey) : null;
      if (!thread || !room || !canAccessRoom(req.volunteerAccess, room)) {
        return res.status(404).json({ ok: false, code: "thread_not_found", error: "Vlákno nenalezeno nebo na něj nemáte oprávnění." });
      }
      res.json({
        ok: true, thread,
        messages: listCommsMessages(db, room, commsViewer(req), { threadId: thread.id }),
      });
    },
  );

  app.post(
    "/api/volunteer-admin/comms/threads/:threadId/messages",
    requireVolunteerPermission("comms.write"),
    makeRateLimit(30, "volunteer-comms"),
    (req, res) => {
      const thread = getCommsThread(db, Number(req.params.threadId));
      const room = thread ? commsRoom(thread.roomKey) : null;
      if (!thread || !room || !canAccessRoom(req.volunteerAccess, room)) {
        return res.status(404).json({ ok: false, code: "thread_not_found", error: "Vlákno nenalezeno nebo na něj nemáte oprávnění." });
      }
      const checked = validateCommsBody(req.body?.body);
      if (checked.error) {
        return res.status(checked.error.status).json({ ok: false, code: checked.error.code, error: checked.error.error });
      }
      const message = postCommsMessage(db, room, {
        threadId: thread.id,
        authorId: req.user?.id ?? null,
        authorRole: req.volunteerAccess.role,
        body: checked.body,
      });
      res.status(201).json({ ok: true, message });
    },
  );

  app.post(
    "/api/volunteer-admin/comms/messages/:id/report",
    requireVolunteerPermission("comms.read"),
    makeRateLimit(10, "volunteer-comms-report"),
    (req, res) => {
      const message = getCommsMessage(db, Number(req.params.id));
      const room = message ? commsRoom(message.roomKey) : null;
      if (!message || !room || !canAccessRoom(req.volunteerAccess, room)) {
        return res.status(404).json({ ok: false, code: "message_not_found", error: "Zpráva nenalezena." });
      }
      const result = reportCommsMessage(db, message.id, req.user?.id ?? null, req.body?.reason);
      if (result.error) {
        return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
      }
      if (result.created) {
        logAdminAction(db, volunteerActor(req), "volunteer.comms.report", `message:${message.id}`, room.key);
      }
      res.json({ ok: true, reported: true });
    },
  );

  app.get(
    "/api/volunteer-admin/comms/reports",
    requireVolunteerPermission("comms.moderate"),
    (req, res) => {
      res.json({ ok: true, reports: listOpenReports(db, commsViewer(req)) });
    },
  );

  for (const [action, hidden] of [["hide", true], ["unhide", false]]) {
    app.post(
      `/api/volunteer-admin/comms/messages/:id/${action}`,
      requireVolunteerPermission("comms.moderate"),
      (req, res) => {
        const result = setMessageHidden(db, Number(req.params.id), hidden, volunteerActor(req));
        if (result.error) {
          return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
        }
        logAdminAction(db, volunteerActor(req), `volunteer.comms.${action}`, `message:${req.params.id}`, result.message.roomKey);
        res.json({ ok: true });
      },
    );
  }

  app.post(
    "/api/volunteer-admin/comms/reports/:id/resolve",
    requireVolunteerPermission("comms.moderate"),
    (req, res) => {
      const result = resolveReport(db, Number(req.params.id), volunteerActor(req));
      if (!result.resolved) return res.status(404).json({ ok: false, error: "Hlášení nenalezeno nebo už vyřízené." });
      logAdminAction(db, volunteerActor(req), "volunteer.comms.report.resolve", `report:${req.params.id}`, null);
      res.json({ ok: true });
    },
  );

  // Smazání zprávy: moderátor kteroukoli, autor vlastní.
  app.delete(
    "/api/volunteer-admin/comms/messages/:id",
    requireVolunteerPermission("comms.read"),
    (req, res) => {
      const message = getCommsMessage(db, Number(req.params.id));
      if (!message) return res.status(404).json({ ok: false, error: "Zpráva nenalezena." });
      const moderator = hasPermission(req.volunteerAccess, "comms.moderate");
      const own = req.user && message.authorId === req.user.id;
      if (!moderator && !own) {
        return res.status(403).json({ ok: false, code: "permission_denied", error: "Smazat můžete jen vlastní zprávu; cizí maže moderátor." });
      }
      const result = deleteCommsMessage(db, message.id);
      if (result.error) {
        return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
      }
      logAdminAction(
        db, volunteerActor(req), "volunteer.comms.delete",
        `message:${message.id}`, moderator && !own ? "moderator" : "own",
      );
      res.json({ ok: true, deleted: result.deleted });
    },
  );

  app.get("/api/volunteer-admin/audit", requireVolunteerPermission("audit.read"), (_req, res) => {
    const audit = db
      .prepare(
        "SELECT id, actor, action, target, detail, created_at AS createdAt FROM admin_audit_log WHERE action LIKE 'volunteer.%' ORDER BY id DESC LIMIT 100",
      )
      .all();
    res.json({ ok: true, audit });
  });

  // ── Plnohodnotný Synthesis Control (15. 12. 2026) ─────────────
  // Úzký whitelist pro administrátora Controlu: přehled počtů,
  // účty v mezích RBAC, tickety/podněty vč. vyřízených, celý
  // audit log, stav systému (jen bool konfigurace) a purge
  // retence s potvrzením. Záměrně tu NENÍ: dětské profily, sync
  // dokumenty, trezor, záznamy hovorů ani vydávání licenčních
  // tokenů — servisní token Controlu na ně dál nedosáhne
  // (requireAdmin ho nezná). Dobrovolník (x-volunteer-user-id)
  // sem nesmí vůbec; jeho plocha je /api/volunteer-admin/* podle
  // oprávnění role. Každé čtení osobních seznamů i každá mutace
  // se audituje bez obsahu zpráv a bez kontaktů.
  function requireControlAdmin(req, res, next) {
    if (req.headers["x-volunteer-user-id"]) {
      return res.status(403).json({
        ok: false, code: "permission_denied",
        error: "Dobrovolnický přístup do administrace Controlu nepatří.",
      });
    }
    if (volunteerServiceAccess(req)) {
      req.adminVia = "control-service";
      return next();
    }
    return requireAdmin(req, res, next);
  }
  function controlActor(req) {
    if (req.adminVia === "control-service") {
      return req.controlAdminEmail ? `control:${req.controlAdminEmail}` : "control:service";
    }
    return adminActor(req);
  }
  function controlLimit(req, fallback = 100, max = 500) {
    const n = Number(req.query.limit ?? fallback);
    return Number.isFinite(n) ? Math.min(Math.max(Math.trunc(n), 1), max) : fallback;
  }
  function controlSearch(req) {
    const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 120) : "";
    return q ? `%${q.replace(/[%_\\]/g, "\\$&")}%` : null;
  }

  /** Přehled pro Control: jen počty a verze, žádná osobní data. */
  app.get("/api/control-admin/overview", requireControlAdmin, async (_req, res) => {
    const count = (sql, ...params) => Number(db.prepare(sql).get(...params).n);
    const { flags, resolver } = await resolveFeatureFlags(db);
    res.json({
      ok: true,
      version: APP_VERSION,
      versionCode: APP_VERSION_CODE,
      schemaVersion: SCHEMA_VERSION,
      serverTime: new Date().toISOString(),
      counts: {
        usersTotal: count("SELECT COUNT(*) AS n FROM users"),
        usersAdmin: count("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND email_verified_at IS NOT NULL"),
        usersUnverified: count("SELECT COUNT(*) AS n FROM users WHERE email_verified_at IS NULL"),
        ticketsNew: count("SELECT COUNT(*) AS n FROM tickets WHERE status = 'new'"),
        ticketsInProgress: count("SELECT COUNT(*) AS n FROM tickets WHERE status = 'in_progress'"),
        ticketsResolved: count("SELECT COUNT(*) AS n FROM tickets WHERE status = 'resolved'"),
        ticketsUnassigned: count(
          "SELECT COUNT(*) AS n FROM tickets WHERE status IN ('new', 'in_progress') AND assigned_to IS NULL",
        ),
        feedbackPending: count("SELECT COUNT(*) AS n FROM feedback WHERE status = 'pending'"),
        feedbackApproved: count("SELECT COUNT(*) AS n FROM feedback WHERE status = 'approved'"),
        feedbackRejected: count("SELECT COUNT(*) AS n FROM feedback WHERE status = 'rejected'"),
        licenseRequestsPending: count("SELECT COUNT(*) AS n FROM license_requests WHERE status = 'pending'"),
        profileLimitRequestsPending: count("SELECT COUNT(*) AS n FROM profile_limit_requests WHERE status = 'pending'"),
        organizations: count("SELECT COUNT(*) AS n FROM organizations"),
        volunteerAgreementsPending: count(
          "SELECT COUNT(*) AS n FROM volunteer_agreements WHERE status = 'pending' AND revoked_at IS NULL",
        ),
        volunteerRolesActive: count("SELECT COUNT(*) AS n FROM volunteer_roles WHERE revoked_at IS NULL"),
        commsReportsOpen: count(
          "SELECT COUNT(*) AS n FROM volunteer_comms_reports WHERE resolved_at IS NULL",
        ),
      },
      features: flags,
      resolver: { mode: resolver?.mode ?? null, stale: resolver?.stale ?? null },
      profileTransferEnabled: orgProfileTransferEnabled(),
    });
  });

  /**
   * Účty v mezích RBAC: jen id/e-mail/role/ověření/datum/typy
   * užívání/dobrovolnická role. Žádné profily dětí, sync ani
   * hovory. Čtení se audituje.
   */
  app.get("/api/control-admin/users", requireControlAdmin, (req, res) => {
    const where = [];
    const params = [];
    if (req.query.role === "admin" || req.query.role === "user") {
      where.push("u.role = ?"); params.push(req.query.role);
    }
    if (req.query.verified === "yes") where.push("u.email_verified_at IS NOT NULL");
    if (req.query.verified === "no") where.push("u.email_verified_at IS NULL");
    const like = controlSearch(req);
    if (like) { where.push("u.email LIKE ? ESCAPE '\\'"); params.push(like); }
    const rows = db.prepare(
      `SELECT u.id, u.email, u.role, u.email_verified_at AS emailVerifiedAt,
              u.created_at AS createdAt, u.usage_types AS usageTypesJson,
              (SELECT vr.role FROM volunteer_roles vr
                WHERE vr.user_id = u.id AND vr.revoked_at IS NULL
                ORDER BY vr.id DESC LIMIT 1) AS volunteerRole
         FROM users u
         ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
         ORDER BY u.id ASC LIMIT ?`,
    ).all(...params, controlLimit(req, 200));
    logAdminAction(db, controlActor(req), "control.users.read", null, `count:${rows.length}`);
    res.json({
      ok: true,
      users: rows.map(({ usageTypesJson, emailVerifiedAt, ...r }) => ({
        ...r,
        role: normalizeRole(r.role),
        emailVerified: emailVerifiedAt !== null,
        usageTypes: parseUsageTypes(usageTypesJson),
      })),
    });
  });

  /** Změna role účtu z Controlu: confirm + stejné pojistky jako admin endpoint. */
  app.post("/api/control-admin/users/:id/role", requireControlAdmin, (req, res) => {
    if (req.body?.confirm !== true) {
      return res.status(409).json({ ok: false, code: "confirmation_required", error: "Změna role vyžaduje výslovné potvrzení." });
    }
    const role = req.body?.role;
    if (role !== "user" && role !== "admin") {
      return res.status(400).json({ ok: false, error: "Role musí být user nebo admin." });
    }
    const target = db
      .prepare("SELECT id, email, role, email_verified_at AS emailVerifiedAt FROM users WHERE id = ?")
      .get(req.params.id);
    if (!target) return res.status(404).json({ ok: false, error: "Účet nenalezen." });
    const targetVerified = target.emailVerifiedAt !== null;
    if (role === "admin" && !targetVerified) {
      return res.status(409).json({
        ok: false, code: "email_not_verified",
        error: "Administrátorem může být jen účet s ověřeným e-mailem.",
      });
    }
    if (role === "user" && normalizeRole(target.role) === "admin" && targetVerified) {
      const admins = db
        .prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND email_verified_at IS NOT NULL")
        .get().n;
      if (admins <= 1) {
        return res.status(409).json({ ok: false, error: "Posledního administrátora nejde snížit." });
      }
    }
    db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, target.id);
    logAdminAction(db, controlActor(req), "control.user.role", `user:${target.id}`, role);
    res.json({ ok: true, user: { id: target.id, email: target.email, role, emailVerified: targetVerified } });
  });

  /** Tickety vč. vyřízených (filtr/hledání); čtení se audituje. */
  app.get("/api/control-admin/tickets", requireControlAdmin, (req, res) => {
    const where = [];
    const params = [];
    if (TICKET_STATUSES.includes(req.query.status)) {
      where.push("t.status = ?"); params.push(req.query.status);
    }
    if (TICKET_CATEGORIES.includes(req.query.category)) {
      where.push("t.category = ?"); params.push(req.query.category);
    }
    if (req.query.assigned === "unassigned") {
      where.push("t.assigned_to IS NULL AND t.status IN ('new', 'in_progress')");
    } else if (req.query.assigned === "assigned") {
      where.push("t.assigned_to IS NOT NULL");
    }
    const like = controlSearch(req);
    if (like) {
      where.push("(t.message LIKE ? ESCAPE '\\' OR t.email LIKE ? ESCAPE '\\' OR t.name LIKE ? ESCAPE '\\')");
      params.push(like, like, like);
    }
    const rows = db.prepare(
      `SELECT t.id, t.name, t.email, t.category, t.message, t.status,
              t.assigned_to AS assignedTo, au.email AS assignedEmail,
              t.created_at AS createdAt, t.resolved_at AS resolvedAt
         FROM tickets t
         LEFT JOIN users au ON au.id = t.assigned_to
         ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
         ORDER BY (t.status = 'resolved') ASC, t.id DESC LIMIT ?`,
    ).all(...params, controlLimit(req));
    logAdminAction(db, controlActor(req), "control.tickets.read", null, `count:${rows.length}`);
    // Vlákno ticketu pro detail v Controlu (etapa 3, 15. 12. 2026):
    // interní poznámky a odeslané odpovědi dobrovolníků, stejná
    // data jako pracovní plocha (listTicketNotes). Čtení se
    // audituje bez obsahu zpráv výše; žádná dětská data tu nejsou.
    res.json({
      ok: true,
      tickets: rows.map((t) => ({ ...t, notes: listTicketNotes(db, t.id) })),
    });
  });

  app.post("/api/control-admin/tickets/:id/status", requireControlAdmin, (req, res) => {
    const status = req.body?.status;
    if (typeof status !== "string" || !TICKET_STATUSES.includes(status)) {
      return res.status(400).json({ ok: false, error: "Neplatný stav ticketu." });
    }
    const result = status === "resolved"
      ? db.prepare("UPDATE tickets SET status = 'resolved', email = NULL, resolved_at = datetime('now') WHERE id = ?").run(req.params.id)
      : db.prepare("UPDATE tickets SET status = ?, resolved_at = NULL WHERE id = ?").run(status, req.params.id);
    if (result.changes === 0) return res.status(404).json({ ok: false, error: "Ticket nenalezen." });
    logAdminAction(db, controlActor(req), "control.ticket.status", `ticket:${req.params.id}`, status);
    res.json({ ok: true });
  });

  /**
   * Řešitelé ticketů pro administrátorské přiřazení v Controlu
   * (etapa 4): jen účty s právě účinným tickets.read. Čtení
   * e-mailů řešitelů se audituje bez obsahu zpráv.
   */
  app.get("/api/control-admin/ticket-assignees", requireControlAdmin, (req, res) => {
    const assignees = listTicketAssignees();
    logAdminAction(db, controlActor(req), "control.ticket.assignees.read", null, `count:${assignees.length}`);
    res.json({ ok: true, assignees });
  });

  /**
   * Administrátorské přiřazení ticketu jinému řešiteli (etapa 4).
   * Cíl se ověřuje stejně přísně jako u dobrovolnického
   * přiřazení; vyřízený ticket přiřadit nejde. Audit nese jen
   * id ticketu a řešitele, žádný kontakt ani obsah.
   */
  app.post("/api/control-admin/tickets/:id/assign", requireControlAdmin, (req, res) => {
    const ticket = db.prepare("SELECT id, status, assigned_to AS assignedTo FROM tickets WHERE id = ?")
      .get(req.params.id);
    if (!ticket) return res.status(404).json({ ok: false, error: "Ticket nenalezen." });
    if (ticket.status === "resolved") {
      return res.status(409).json({ ok: false, code: "ticket_resolved", error: "Vyřízený ticket už nejde přiřadit." });
    }
    const assigneeId = req.body?.assigneeId === null ? null : Number(req.body?.assigneeId);
    if (assigneeId !== null && (!Number.isInteger(assigneeId) || assigneeId <= 0)) {
      return res.status(400).json({ ok: false, error: "Neplatný řešitel ticketu." });
    }
    const assignee = assigneeId === null ? null : ticketAssigneeById(assigneeId);
    if (assigneeId !== null && !assignee) {
      return res.status(409).json({
        ok: false, code: "assignee_not_eligible",
        error: "Řešitelem může být jen ověřený dospělý účet s účinným oprávněním tickets.read (vč. školení a ověření totožnosti).",
      });
    }
    db.prepare(
      "UPDATE tickets SET assigned_to = ?, status = CASE WHEN status = 'new' AND ? IS NOT NULL THEN 'in_progress' ELSE status END WHERE id = ?",
    ).run(assigneeId, assigneeId, ticket.id);
    logAdminAction(db, controlActor(req), "control.ticket.assign", `ticket:${ticket.id}`,
      assigneeId ? `user:${assigneeId}` : "none");
    const updated = db.prepare(
      `SELECT t.id, t.status, t.assigned_to AS assignedTo, au.email AS assignedEmail
         FROM tickets t LEFT JOIN users au ON au.id = t.assigned_to WHERE t.id = ?`,
    ).get(ticket.id);
    res.json({ ok: true, ticket: updated });
  });

  app.delete("/api/control-admin/tickets/:id", requireControlAdmin, (req, res) => {
    if (req.body?.confirm !== true) {
      return res.status(409).json({ ok: false, code: "confirmation_required", error: "Smazání ticketu vyžaduje výslovné potvrzení." });
    }
    const result = db.prepare("DELETE FROM tickets WHERE id = ?").run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ ok: false, error: "Ticket nenalezen." });
    logAdminAction(db, controlActor(req), "control.ticket.delete", `ticket:${req.params.id}`);
    res.json({ ok: true });
  });


  /**
   * Šablony odpovědí podpory pro Control (16. 12. 2026):
   * systémový administrátor je vyšší role, smí zakládat,
   * upravovat i archivovat. Dobrovolník sem nemá přístup
   * (requireControlAdmin ho odmítne) — ten používá
   * /api/volunteer-admin/ticket-templates podle oprávnění.
   * Audit bez obsahu šablony: jen id a lang:slug.
   */
  app.get("/api/control-admin/ticket-templates", requireControlAdmin, (_req, res) => {
    res.json({ ok: true, canManage: true, templates: listTicketTemplates(db, { includeArchived: true }) });
  });

  app.post("/api/control-admin/ticket-templates", requireControlAdmin, (req, res) => {
    const result = createTicketTemplate(db, req.body, controlActor(req));
    if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
    logAdminAction(db, controlActor(req), "control.ticket_template.create",
      `ticket-template:${result.template.id}`, `${result.template.lang}:${result.template.slug}`);
    res.status(201).json({ ok: true, template: result.template });
  });

  app.patch("/api/control-admin/ticket-templates/:id", requireControlAdmin, (req, res) => {
    const result = updateTicketTemplate(db, Number(req.params.id), req.body, controlActor(req));
    if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
    logAdminAction(db, controlActor(req), "control.ticket_template.update",
      `ticket-template:${result.template.id}`, `${result.template.lang}:${result.template.slug}`);
    res.json({ ok: true, template: result.template });
  });

  for (const [action, active] of [["archive", false], ["restore", true]]) {
    app.post(`/api/control-admin/ticket-templates/:id/${action}`, requireControlAdmin, (req, res) => {
      const result = setTicketTemplateActive(db, Number(req.params.id), active, controlActor(req));
      if (result.error) return res.status(result.error.status).json({ ok: false, code: result.error.code, error: result.error.error });
      logAdminAction(db, controlActor(req), `control.ticket_template.${action}`,
        `ticket-template:${result.template.id}`, `${result.template.lang}:${result.template.slug}`);
      res.json({ ok: true, template: result.template });
    });
  }

  /**
   * Podněty vč. vyřízených; kontakt jen u čekajících (po rozhodnutí
   * se maže jako dosud), čtení se audituje.
   */
  app.get("/api/control-admin/feedback", requireControlAdmin, (req, res) => {
    const where = [];
    const params = [];
    if (["pending", "approved", "rejected"].includes(req.query.status)) {
      where.push("status = ?"); params.push(req.query.status);
    }
    const like = controlSearch(req);
    if (like) { where.push("text LIKE ? ESCAPE '\\'"); params.push(like); }
    const rows = db.prepare(
      `SELECT id, text, contact, publish_consent AS publishConsent, status,
              created_at AS createdAt, decided_at AS decidedAt
         FROM feedback ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
         ORDER BY (status = 'pending') DESC, id DESC LIMIT ?`,
    ).all(...params, controlLimit(req))
      .map((r) => ({
        ...r,
        publishConsent: r.publishConsent === 1,
        contact: r.status === "pending" ? r.contact : null,
      }));
    logAdminAction(db, controlActor(req), "control.feedback.read", null, `count:${rows.length}`);
    res.json({ ok: true, feedback: rows });
  });

  for (const [action, status] of [["approve", "approved"], ["reject", "rejected"]]) {
    app.post(`/api/control-admin/feedback/:id/${action}`, requireControlAdmin, (req, res) => {
      const result = db
        .prepare("UPDATE feedback SET status = ?, decided_at = datetime('now'), contact = NULL WHERE id = ? AND status = 'pending'")
        .run(status, req.params.id);
      if (result.changes === 0) {
        return res.status(404).json({ ok: false, error: "Podnět nenalezen nebo už vyřízený." });
      }
      logAdminAction(db, controlActor(req), `control.feedback.${action}`, `feedback:${req.params.id}`);
      res.json({ ok: true });
    });
  }

  app.delete("/api/control-admin/feedback/:id", requireControlAdmin, (req, res) => {
    if (req.body?.confirm !== true) {
      return res.status(409).json({ ok: false, code: "confirmation_required", error: "Smazání podnětu vyžaduje výslovné potvrzení." });
    }
    const result = db.prepare("DELETE FROM feedback WHERE id = ?").run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ ok: false, error: "Podnět nenalezen." });
    logAdminAction(db, controlActor(req), "control.feedback.delete", `feedback:${req.params.id}`);
    res.json({ ok: true });
  });

  // Hromadné operace administrátora Controlu (16. 12. 2026):
  // stejná atomická dávka, potvrzení a audit po položkách
  // bez obsahu jako na ploše dobrovolníka; dobrovolník sem
  // nemá přístup (requireControlAdmin). Žádné hromadné
  // mazání ani hromadná odpověď e-mailem.
  app.post("/api/control-admin/tickets/bulk-status", requireControlAdmin, (req, res) => {
    const parsed = parseBulkRequest(req.body);
    if (parsed.error) return bulkReply(res, parsed, () => {});
    const result = bulkTicketStatus(db, parsed.ids, req.body?.status, TICKET_STATUSES);
    return bulkReply(res, result, (id) =>
      logAdminAction(db, controlActor(req), "control.ticket.bulk_status", `ticket:${id}`, req.body.status));
  });

  app.post("/api/control-admin/tickets/bulk-assign", requireControlAdmin, (req, res) => {
    const parsed = parseBulkRequest(req.body);
    if (parsed.error) return bulkReply(res, parsed, () => {});
    const assigneeId = req.body?.assigneeId === null ? null : Number(req.body?.assigneeId);
    const result = bulkTicketAssign(db, parsed.ids, assigneeId, {
      assigneeEligible: assigneeId === null || Boolean(ticketAssigneeById(assigneeId)),
    });
    return bulkReply(res, result, (id) =>
      logAdminAction(db, controlActor(req), "control.ticket.bulk_assign", `ticket:${id}`, assigneeId ? `user:${assigneeId}` : "none"));
  });

  app.post("/api/control-admin/feedback/bulk-decide", requireControlAdmin, (req, res) => {
    const parsed = parseBulkRequest(req.body);
    if (parsed.error) return bulkReply(res, parsed, () => {});
    const result = bulkFeedbackDecide(db, parsed.ids, req.body?.action);
    return bulkReply(res, result, (id) =>
      logAdminAction(db, controlActor(req), `control.feedback.bulk_${req.body.action}`, `feedback:${id}`));
  });

  /** Celý audit log backendu (filtr akce/hledání), bez tajemství. */
  app.get("/api/control-admin/audit", requireControlAdmin, (req, res) => {
    const where = [];
    const params = [];
    const action = typeof req.query.action === "string" ? req.query.action.trim().slice(0, 80) : "";
    if (action) { where.push("action LIKE ? ESCAPE '\\'"); params.push(`%${action.replace(/[%_\\]/g, "\\$&")}%`); }
    const like = controlSearch(req);
    if (like) {
      where.push("(actor LIKE ? ESCAPE '\\' OR target LIKE ? ESCAPE '\\' OR detail LIKE ? ESCAPE '\\')");
      params.push(like, like, like);
    }
    const audit = db.prepare(
      `SELECT id, actor, action, target, detail, created_at AS createdAt
         FROM admin_audit_log ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
         ORDER BY id DESC LIMIT ?`,
    ).all(...params, controlLimit(req, 200));
    res.json({ ok: true, audit });
  });

  /**
   * Stav systému pro Control: verze/schéma/retence a jen bool
   * „nastaveno“ u integrací. Hodnoty tajemství nikdy ven.
   */
  app.get("/api/control-admin/settings", requireControlAdmin, async (_req, res) => {
    const { flags, resolver } = await resolveFeatureFlags(db);
    res.json({
      ok: true,
      version: APP_VERSION,
      versionCode: APP_VERSION_CODE,
      schemaVersion: SCHEMA_VERSION,
      serverTime: new Date().toISOString(),
      configured: {
        adminToken: Boolean(ADMIN_TOKEN),
        adminEmails: ADMIN_EMAILS.length > 0,
        volunteerServiceToken: Boolean(VOLUNTEER_SERVICE_TOKEN),
        mail: Boolean(mailer.enabled),
        visitorMeasurement: Boolean(VISITOR_HASH_SECRET),
        chatgpt: isValidChatgptTokenKey(CHATGPT_TOKEN_KEY),
        addressSuggest: Boolean(geoapifyApiKey),
        emailMxCheck: Boolean(emailMxCheckEnabled),
      },
      features: flags,
      resolver: { mode: resolver?.mode ?? null, stale: resolver?.stale ?? null },
      profileTransferEnabled: orgProfileTransferEnabled(),
      retentionDays: RETENTION_DAYS,
      ticketResolvedRetentionMonths: TICKET_RESOLVED_RETENTION_MONTHS,
      statsSmallCellK: STATS_SMALL_CELL_K,
    });
  });

  /**
   * Etapa 7: read-only přehled webu pro Control — seznam
   * stránek CZ/SK (prvky, koncepty, právní prvky, SEO prvky),
   * počty webového obsahu a na vyžádání SEO prvky jedné
   * stránky (sekce meta: title, description, canonical, OG…).
   * Nic tu nejde měnit: editace prvků i SEO běží dál v editoru
   * webu přes koncept → schválení jiným → publikace, právní
   * texty jen admin s legalAck a verzí podmínek. Hodnoty SEO
   * prvků jsou veřejný obsah webu; žádná osobní ani dětská data.
   */
  app.get("/api/control-admin/web-overview", requireControlAdmin, (req, res) => {
    const count = (sql, ...params) => Number(db.prepare(sql).get(...params).n);
    const pages = db.prepare(
      `SELECT lang, page, COUNT(*) AS blocks,
              SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS drafts,
              SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published,
              SUM(legal) AS legalBlocks,
              SUM(CASE WHEN section = 'meta' THEN 1 ELSE 0 END) AS seoBlocks,
              SUM(CASE WHEN section = 'meta' AND status = 'draft'
                       THEN 1 ELSE 0 END) AS seoDrafts,
              MAX(updated_at) AS updatedAt
         FROM web_blocks GROUP BY lang, page ORDER BY page, lang`,
    ).all().map((r) => ({
      lang: r.lang, page: r.page, blocks: Number(r.blocks),
      drafts: Number(r.drafts ?? 0), published: Number(r.published ?? 0),
      legalBlocks: Number(r.legalBlocks ?? 0),
      legal: Number(r.legalBlocks ?? 0) > 0,
      seoBlocks: Number(r.seoBlocks ?? 0),
      seoDrafts: Number(r.seoDrafts ?? 0),
      updatedAt: r.updatedAt ?? null,
    }));
    // Title/description stav per stránka pro SEO přehled.
    const seoHeads = db.prepare(
      `SELECT lang, page, selector, status FROM web_blocks
        WHERE section = 'meta'
          AND (selector = 'title' OR selector LIKE 'meta[name="description"]%')`,
    ).all();
    for (const page of pages) {
      const heads = seoHeads.filter(
        (h) => h.lang === page.lang && h.page === page.page);
      const title = heads.find((h) => h.selector === "title");
      const desc = heads.find((h) => h.selector !== "title");
      page.seoTitleStatus = title ? title.status : null;
      page.seoDescriptionStatus = desc ? desc.status : null;
    }
    const lang = ["cs", "sk"].includes(req.query.lang) ? req.query.lang : null;
    const pageParam = typeof req.query.page === "string" && req.query.page
      ? normalizeWebBlockPage(req.query.page, lang) : null;
    let seo = null;
    if (lang && pageParam) {
      seo = db.prepare(
        `SELECT key, lang, page, label, selector, status, legal,
                default_value AS defaultValue, draft_value AS draftValue,
                published_value AS publishedValue, updated_at AS updatedAt
           FROM web_blocks
          WHERE section = 'meta' AND lang = ? AND page = ?
          ORDER BY rowid`,
      ).all(lang, pageParam).map((r) => {
        const raw = r.draftValue ?? r.publishedValue ?? r.defaultValue;
        let value = raw;
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") value = parsed;
        } catch { /* prostý text */ }
        return {
          key: r.key, lang: r.lang, page: r.page, label: r.label,
          selector: r.selector, status: r.status,
          legal: Boolean(r.legal), value, updatedAt: r.updatedAt ?? null,
        };
      });
    }
    logAdminAction(
      db, controlActor(req), "control.web.read",
      lang && pageParam ? `web:${lang}/${pageParam}` : "web:overview",
      `pages:${pages.length}`,
    );
    res.json({
      ok: true,
      version: APP_VERSION,
      serverTime: new Date().toISOString(),
      termsVersion: TERMS_VERSION,
      totals: {
        pages: pages.length,
        pagesCs: pages.filter((x) => x.lang === "cs").length,
        pagesSk: pages.filter((x) => x.lang === "sk").length,
        blocks: pages.reduce((a, x) => a + x.blocks, 0),
        drafts: pages.reduce((a, x) => a + x.drafts, 0),
        published: pages.reduce((a, x) => a + x.published, 0),
        legalBlocks: pages.reduce((a, x) => a + x.legalBlocks, 0),
        legalPages: pages.filter((x) => x.legal).length,
        seoBlocks: pages.reduce((a, x) => a + x.seoBlocks, 0),
        seoDrafts: pages.reduce((a, x) => a + x.seoDrafts, 0),
        contentWebDraft: count(
          "SELECT COUNT(*) AS n FROM volunteer_content WHERE channel = 'web' AND status = 'draft'"),
        contentWebInReview: count(
          "SELECT COUNT(*) AS n FROM volunteer_content WHERE channel = 'web' AND status = 'in_review'"),
        contentWebPublished: count(
          "SELECT COUNT(*) AS n FROM volunteer_content WHERE channel = 'web' AND status = 'published'"),
      },
      pages,
      seo,
    });
  });

  /** Ruční purge retence z Controlu: jen s confirm, auditovaná. */
  app.post("/api/control-admin/purge", requireControlAdmin, (req, res) => {
    if (req.body?.confirm !== true) {
      return res.status(409).json({ ok: false, code: "confirmation_required", error: "Purge retence vyžaduje výslovné potvrzení." });
    }
    const purged = purgeExpired();
    logAdminAction(db, controlActor(req), "control.purge", null, JSON.stringify(purged));
    res.json({ ok: true, purged });
  });

  // ── Synchronizace dokumentů (1.18.22) ─────────────────────────
  // Jen přihlášený rodič s ověřeným e-mailem a sync_storage
  // souhlasem; dokumenty se vždy čtou/píšou přes WHERE user_id,
  // takže cizí uživatel (ani admin token/session) sync data
  // jiného účtu nevidí — žádný admin endpoint pro sync není.
  // Payload se nikdy neloguje.

  function requireSyncConsent(req, res, next) {
    if (!getConsentState(db, req.user.id).syncStorage) {
      return res.status(403).json({
        ok: false,
        code: "sync_consent_required",
        error: "Synchronizace vyžaduje souhlas zákonného zástupce s ukládáním na serveru.",
      });
    }
    next();
  }
  const syncGuards = [
    makeRateLimit(60, "sync"),
    requireAuth,
    requireVerifiedEmail,
    requireSyncConsent,
  ];

  function syncDocumentRow(userId, docKey) {
    return db
      .prepare(
        `SELECT doc_key AS docKey, doc_id AS docId, payload, version,
                updated_at AS updatedAt, updated_by AS updatedBy
           FROM sync_documents WHERE user_id = ? AND doc_key = ?`,
      )
      .get(userId, docKey);
  }
  function syncDocumentMeta(row) {
    return {
      docKey: row.docKey,
      docId: row.docId,
      version: row.version,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
    };
  }
  function invalidDocKey(res) {
    return res.status(400).json({
      ok: false,
      code: "invalid_doc_key",
      error: "Neznámý synchronizovaný dokument.",
    });
  }

  /** Manifest: metadata dokumentů uživatele, bez payloadů.
   * QA-001: vypnutá synchronizace odmítne i čtení přímým API;
   * export níže zůstává (přenositelnost dat rodiče). */
  app.get("/api/sync", ...syncGuards, async (req, res) => {
    if (!(await isFeatureEnabledEffective(db, "sync", featureFlagOptions(req)))) {
      return res.status(403).json({ ok: false, code: "feature_disabled", error: "Synchronizace je dočasně vypnutá." });
    }
    // Rozšířené dokumenty (coloring/ui_state) se při vypnutém
    // extendedSync v manifestu vůbec neukazují — starý klient
    // je tak nemůže přepsat ani smazat (1.20.0).
    const extendedOn = await isFeatureEnabledEffective(db, "extendedSync", featureFlagOptions(req));
    const rows = db
      .prepare(
        `SELECT doc_key AS docKey, doc_id AS docId, version,
                updated_at AS updatedAt, updated_by AS updatedBy
           FROM sync_documents WHERE user_id = ? ORDER BY doc_key`,
      )
      .all(req.user.id)
      .filter((row) => extendedOn || !EXTENDED_SYNC_DOC_KEYS.includes(row.docKey));
    res.json({ ok: true, documents: rows.map(syncDocumentMeta) });
  });

  /** Export všech sync dokumentů rodiči (vč. payloadů). */
  app.get("/api/sync/export", ...syncGuards, (req, res) => {
    const rows = db
      .prepare(
        `SELECT doc_key AS docKey, doc_id AS docId, payload, version,
                updated_at AS updatedAt, updated_by AS updatedBy
           FROM sync_documents WHERE user_id = ? ORDER BY doc_key`,
      )
      .all(req.user.id);
    res.json({
      ok: true,
      exportedAt: new Date().toISOString(),
      documents: rows.map((row) => ({ ...syncDocumentMeta(row), payload: JSON.parse(row.payload) })),
    });
  });

  async function extendedSyncBlocked(req, docKey) {
    return (
      EXTENDED_SYNC_DOC_KEYS.includes(docKey) &&
      !(await isFeatureEnabledEffective(db, "extendedSync", featureFlagOptions(req)))
    );
  }
  function extendedSyncDisabled(res) {
    return res.status(403).json({
      ok: false,
      code: "feature_disabled",
      feature: "extendedSync",
      error: "Rozšířená synchronizace je dočasně vypnutá.",
    });
  }

  app.get("/api/sync/:docKey", ...syncGuards, async (req, res) => {
    if (!(await isFeatureEnabledEffective(db, "sync", featureFlagOptions(req)))) {
      return res.status(403).json({ ok: false, code: "feature_disabled", error: "Synchronizace je dočasně vypnutá." });
    }
    if (!SYNC_DOC_KEYS.includes(req.params.docKey)) return invalidDocKey(res);
    if (await extendedSyncBlocked(req, req.params.docKey)) return extendedSyncDisabled(res);
    const row = syncDocumentRow(req.user.id, req.params.docKey);
    if (!row) {
      return res.status(404).json({
        ok: false,
        code: "sync_document_not_found",
        error: "Dokument na serveru zatím není.",
      });
    }
    res.json({ ok: true, ...syncDocumentMeta(row), payload: JSON.parse(row.payload) });
  });

  /**
   * Uložení dokumentu s optimistickým zamykáním: klient posílá
   * baseVersion (verzi, ze které vycházel; 0 = dokument zatím
   * neexistuje). Nesoulad = 409 s aktuální verzí a payloadem,
   * ať klient může sloučit. Úspěch zvýší verzi o 1; doc_id
   * zůstává stabilní od prvního uložení. Handler je synchronní
   * nad jedním procesem, takže čtení a zápis se neproloží.
   */
  app.put("/api/sync/:docKey", ...syncGuards, async (req, res) => {
    if (!(await isFeatureEnabledEffective(db, "sync", featureFlagOptions(req)))) {
      return res.status(403).json({ ok: false, code: "feature_disabled", error: "Synchronizace je dočasně vypnutá." });
    }
    const docKey = req.params.docKey;
    if (!SYNC_DOC_KEYS.includes(docKey)) return invalidDocKey(res);
    if (await extendedSyncBlocked(req, docKey)) return extendedSyncDisabled(res);
    const { payload, baseVersion, deviceId } = req.body ?? {};
    if (!isValidDeviceId(deviceId)) {
      return res.status(400).json({
        ok: false,
        code: "invalid_device_id",
        error: "Neplatné id zařízení.",
      });
    }
    if (!Number.isInteger(baseVersion) || baseVersion < 0) {
      return res.status(400).json({
        ok: false,
        code: "invalid_base_version",
        error: "baseVersion musí být celé číslo >= 0.",
      });
    }
    const payloadError = validateSyncPayload(docKey, payload);
    if (payloadError) {
      return res.status(400).json({ ok: false, code: "invalid_sync_payload", error: payloadError });
    }
    const current = syncDocumentRow(req.user.id, docKey);
    if ((!current && baseVersion !== 0) || (current && current.version !== baseVersion)) {
      return res.status(409).json({
        ok: false,
        code: "sync_version_conflict",
        error: "Dokument na serveru mezitím změnilo jiné zařízení.",
        current: current
          ? { ...syncDocumentMeta(current), payload: JSON.parse(current.payload) }
          : null,
      });
    }
    if (docKey === "profiles") {
      const activeCount = payload.records.filter((r) => !r.deletedAt).length;
      const usage = getUserUsage(db, req.user.id);
      const limits = await currentProfileLimits();
      const orgForLimit = getUserOrganization(db, req.user.id);
      const limit = Math.max(effectiveProfileLimit(usage, limits), orgForLimit?.profilesPerTeacher ?? 0);
      if (activeCount > limit) {
        // Grandfathering: účet bez uvedeného typu užívání a bez
        // zaznamenaného počtu (existující před limitem) si
        // používaný počet nechá zaznamenat, nic se nemaže ani
        // neblokuje. Nový účet / účet s typem dostane jasnou
        // hlášku a může zdarma požádat o navýšení.
        const legacy = !usage?.usageTypes?.length &&
          usage?.profileLimitGrandfathered == null &&
          usage?.profileLimitOverride == null;
        if (legacy) {
          db.prepare("UPDATE users SET profile_limit_grandfathered = ? WHERE id = ?")
            .run(activeCount, req.user.id);
        } else {
          return res.status(403).json({
            ok: false,
            code: "profile_limit_exceeded",
            profileLimit: limit,
            profileCount: activeCount,
            error: `Limit dětských profilů je ${limit}. Další profil přidáte po bezplatném navýšení limitu — požádat můžete v nastavení účtu.`,
          });
        }
      }
    }
    const docId = current?.docId ?? newSyncDocumentId();
    const version = (current?.version ?? 0) + 1;
    const updatedAt = new Date().toISOString();
    db.prepare(
      `INSERT INTO sync_documents (user_id, doc_key, doc_id, payload, version, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, doc_key) DO UPDATE SET
         payload = excluded.payload, version = excluded.version,
         updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    ).run(req.user.id, docKey, docId, JSON.stringify(payload), version, updatedAt, deviceId);
    res.json({ ok: true, docKey, docId, version, updatedAt, updatedBy: deviceId });
  });

  // ── E2E trezor (1.20.0) ───────────────────────────────────────
  // Jen přihlášený rodič s ověřeným e-mailem, souhlasem
  // vault_storage a zapnutým přepínačem vault (výchozí vypnutý,
  // citlivý, fail closed bez Controlu). Server drží jen
  // ciphertext; payload se nikdy neloguje. Odvolání souhlasu
  // trezor maže (setConsent), a to i při vypnutém přepínači,
  // protože /api/consent přepínačem řízené není.

  function requireVaultConsent(req, res, next) {
    if (!getConsentState(db, req.user.id).vaultStorage) {
      return res.status(403).json({
        ok: false,
        code: "vault_consent_required",
        error: "Trezor vyžaduje souhlas zákonného zástupce s ukládáním šifrovaných dat na serveru.",
      });
    }
    next();
  }
  const vaultGuards = [
    makeRateLimit(60, "vault"),
    requireAuth,
    requireVerifiedEmail,
    requireVaultConsent,
  ];
  async function vaultFlagBlocked(req, res) {
    // Ověřenému adminovi platí vlastní override, ostatním globál.
    if (await isFeatureEnabledEffective(db, "vault", featureFlagOptions(req))) return false;
    res.status(403).json({
      ok: false,
      code: "feature_disabled",
      feature: "vault",
      error: "Trezor je dočasně vypnutý.",
    });
    return true;
  }
  function vaultMetaRow(userId) {
    return db
      .prepare(
        `SELECT wrapped_key_passphrase AS wrappedKeyPassphrase,
                wrapped_key_recovery AS wrappedKeyRecovery,
                kdf_params AS kdfParams, vault_schema_version AS vaultSchemaVersion,
                version, created_at AS createdAt, updated_at AS updatedAt,
                updated_by AS updatedBy
           FROM vault_meta WHERE user_id = ?`,
      )
      .get(userId);
  }
  function vaultMetaJson(row) {
    let kdfParams = null;
    try {
      kdfParams = JSON.parse(row.kdfParams);
    } catch {
      kdfParams = null;
    }
    return { ...row, kdfParams };
  }
  function vaultRecordJson(row) {
    const deleted = row.deletedAt !== null && row.deletedAt !== undefined;
    return {
      recordId: row.recordId,
      recordType: row.recordType,
      ciphertext: deleted ? null : row.ciphertext,
      iv: deleted ? null : row.iv,
      version: row.version,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
      deletedAt: row.deletedAt ?? null,
    };
  }
  const VAULT_RECORD_SELECT = `SELECT record_id AS recordId, record_type AS recordType,
      ciphertext, iv, version, updated_at AS updatedAt,
      updated_by AS updatedBy, deleted_at AS deletedAt
     FROM vault_records WHERE user_id = ?`;

  app.get("/api/vault/meta", ...vaultGuards, async (req, res) => {
    if (await vaultFlagBlocked(req, res)) return;
    const row = vaultMetaRow(req.user.id);
    if (!row) {
      return res.status(404).json({
        ok: false,
        code: "vault_not_found",
        error: "Trezor na serveru zatím není založený.",
      });
    }
    res.json({ ok: true, meta: vaultMetaJson(row) });
  });

  app.put("/api/vault/meta", ...vaultGuards, async (req, res) => {
    if (await vaultFlagBlocked(req, res)) return;
    const error = validateVaultMeta(req.body);
    if (error) return res.status(400).json({ ok: false, code: "invalid_vault_meta", error });
    const current = vaultMetaRow(req.user.id);
    if ((!current && req.body.baseVersion !== 0) || (current && current.version !== req.body.baseVersion)) {
      return res.status(409).json({
        ok: false,
        code: "vault_version_conflict",
        error: "Metadata trezoru mezitím změnilo jiné zařízení.",
        current: current ? vaultMetaJson(current) : null,
      });
    }
    const now = new Date().toISOString();
    const version = (current?.version ?? 0) + 1;
    db.prepare(
      `INSERT INTO vault_meta
         (user_id, wrapped_key_passphrase, wrapped_key_recovery, kdf_params,
          vault_schema_version, version, created_at, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         wrapped_key_passphrase = excluded.wrapped_key_passphrase,
         wrapped_key_recovery = excluded.wrapped_key_recovery,
         kdf_params = excluded.kdf_params,
         vault_schema_version = excluded.vault_schema_version,
         version = excluded.version,
         updated_at = excluded.updated_at,
         updated_by = excluded.updated_by`,
    ).run(
      req.user.id,
      req.body.wrappedKeyPassphrase,
      req.body.wrappedKeyRecovery ?? null,
      JSON.stringify(req.body.kdfParams),
      req.body.vaultSchemaVersion,
      version,
      current?.createdAt ?? now,
      now,
      req.body.deviceId,
    );
    res.json({ ok: true, meta: vaultMetaJson(vaultMetaRow(req.user.id)) });
  });

  /** Smazání celého trezoru (meta + záznamy + párování). */
  app.delete("/api/vault/meta", ...vaultGuards, async (req, res) => {
    if (await vaultFlagBlocked(req, res)) return;
    const counts = deleteVaultData(db, req.user.id);
    logGdprAudit(db, req.user.id, req.user.email, "vault_deleted", `records:${counts.records}`);
    res.json({ ok: true, deleted: counts });
  });

  /** Manifest + data záznamů vč. tombstonů (ciphertext null). */
  app.get("/api/vault/records", ...vaultGuards, async (req, res) => {
    if (await vaultFlagBlocked(req, res)) return;
    const rows = db
      .prepare(`${VAULT_RECORD_SELECT} ORDER BY record_id`)
      .all(req.user.id);
    res.json({ ok: true, records: rows.map(vaultRecordJson) });
  });

  app.put("/api/vault/records/:id", ...vaultGuards, async (req, res) => {
    if (await vaultFlagBlocked(req, res)) return;
    const recordId = req.params.id;
    const error = validateVaultRecord(recordId, req.body);
    if (error) return res.status(400).json({ ok: false, code: "invalid_vault_record", error });
    if (!vaultMetaRow(req.user.id)) {
      return res.status(409).json({
        ok: false,
        code: "vault_not_found",
        error: "Nejdřív založte trezor (PUT /api/vault/meta).",
      });
    }
    const current = db
      .prepare(`${VAULT_RECORD_SELECT} AND record_id = ?`)
      .get(req.user.id, recordId);
    if ((!current && req.body.baseVersion !== 0) || (current && current.version !== req.body.baseVersion)) {
      return res.status(409).json({
        ok: false,
        code: "vault_version_conflict",
        error: "Záznam trezoru mezitím změnilo jiné zařízení.",
        current: current ? vaultRecordJson(current) : null,
      });
    }
    // Limity: aktivních záznamů, celkových řádků a celkové
    // velikosti ciphertextu na účet (dekódovaně přibližně
    // z délky base64).
    const stats = db
      .prepare(
        `SELECT COUNT(*) AS rowsTotal,
                SUM(CASE WHEN deleted_at IS NULL THEN 1 ELSE 0 END) AS active,
                SUM(CASE WHEN deleted_at IS NULL THEN LENGTH(ciphertext) ELSE 0 END) AS b64Chars
           FROM vault_records WHERE user_id = ?`,
      )
      .get(req.user.id);
    const wasActive = current && !current.deletedAt;
    const activeAfter = Number(stats.active ?? 0) + (wasActive ? 0 : 1);
    if (activeAfter > VAULT_LIMITS.maxRecords) {
      return res.status(413).json({
        ok: false,
        code: "vault_record_limit",
        error: `Trezor smí mít nejvýš ${VAULT_LIMITS.maxRecords} záznamů.`,
      });
    }
    if (!current && Number(stats.rowsTotal) >= VAULT_LIMITS.maxRows) {
      return res.status(413).json({
        ok: false,
        code: "vault_record_limit",
        error: "Trezor má příliš mnoho záznamů včetně smazaných.",
      });
    }
    const oldBytes = wasActive ? Math.floor((current.ciphertext.length * 3) / 4) : 0;
    const totalBytes =
      Math.floor((Number(stats.b64Chars ?? 0) * 3) / 4) -
      oldBytes +
      base64DecodedBytes(req.body.ciphertext);
    if (totalBytes > VAULT_LIMITS.maxTotalBytes) {
      return res.status(413).json({
        ok: false,
        code: "vault_size_limit",
        error: "Trezor překračuje celkový limit 8 MB na účet.",
      });
    }
    const now = new Date().toISOString();
    const version = (current?.version ?? 0) + 1;
    db.prepare(
      `INSERT INTO vault_records
         (user_id, record_id, record_type, ciphertext, iv, version, updated_at, updated_by, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)
       ON CONFLICT(user_id, record_id) DO UPDATE SET
         record_type = excluded.record_type,
         ciphertext = excluded.ciphertext,
         iv = excluded.iv,
         version = excluded.version,
         updated_at = excluded.updated_at,
         updated_by = excluded.updated_by,
         deleted_at = NULL`,
    ).run(
      req.user.id, recordId, req.body.recordType, req.body.ciphertext,
      req.body.iv, version, now, req.body.deviceId,
    );
    const row = db.prepare(`${VAULT_RECORD_SELECT} AND record_id = ?`).get(req.user.id, recordId);
    res.json({ ok: true, record: vaultRecordJson(row) });
  });

  /**
   * Smazání záznamu = tombstone: ciphertext i IV se smažou,
   * řádek s verzí zůstává, aby se záznam nevzkřísil ze starého
   * zařízení. baseVersion je nepovinná; když je uvedená a
   * nesedí, 409. Neexistující záznam tombstone založí.
   */
  app.delete("/api/vault/records/:id", ...vaultGuards, async (req, res) => {
    if (await vaultFlagBlocked(req, res)) return;
    const recordId = req.params.id;
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(recordId)) {
      return res.status(400).json({ ok: false, code: "invalid_vault_record", error: "Neplatné id záznamu trezoru." });
    }
    const deviceId = req.body?.deviceId ?? req.query?.deviceId;
    if (!isValidDeviceId(deviceId)) {
      return res.status(400).json({ ok: false, code: "invalid_device_id", error: "Neplatné id zařízení." });
    }
    const baseVersion = req.body?.baseVersion;
    if (baseVersion !== undefined && (!Number.isInteger(baseVersion) || baseVersion < 0)) {
      return res.status(400).json({ ok: false, code: "invalid_base_version", error: "baseVersion musí být celé číslo >= 0." });
    }
    const current = db
      .prepare(`${VAULT_RECORD_SELECT} AND record_id = ?`)
      .get(req.user.id, recordId);
    if (current && baseVersion !== undefined && current.version !== baseVersion) {
      return res.status(409).json({
        ok: false,
        code: "vault_version_conflict",
        error: "Záznam trezoru mezitím změnilo jiné zařízení.",
        current: vaultRecordJson(current),
      });
    }
    const now = new Date().toISOString();
    const version = (current?.version ?? 0) + 1;
    db.prepare(
      `INSERT INTO vault_records
         (user_id, record_id, record_type, ciphertext, iv, version, updated_at, updated_by, deleted_at)
       VALUES (?, ?, ?, '', '', ?, ?, ?, ?)
       ON CONFLICT(user_id, record_id) DO UPDATE SET
         ciphertext = '', iv = '', version = excluded.version,
         updated_at = excluded.updated_at, updated_by = excluded.updated_by,
         deleted_at = excluded.deleted_at`,
    ).run(
      req.user.id, recordId, current?.recordType ?? "deleted",
      version, now, deviceId, now,
    );
    const row = db.prepare(`${VAULT_RECORD_SELECT} AND record_id = ?`).get(req.user.id, recordId);
    res.json({ ok: true, record: vaultRecordJson(row) });
  });

  /**
   * Párování zařízení: odemčené zařízení uloží jednorázovou
   * šifrovanou zprávu (payload je ciphertext párovacího
   * tajemství/master klíče, server ji číst neumí), nové
   * zařízení ji po přihlášení jednou převezme (claim) —
   * payload se při převzetí smaže a podruhé už nejde získat.
   * Platnost minuty (výchozí 5, nejvýš 15).
   */
  app.post("/api/vault/pairing", ...vaultGuards, async (req, res) => {
    if (await vaultFlagBlocked(req, res)) return;
    const error = validateVaultPairing(req.body);
    if (error) return res.status(400).json({ ok: false, code: "invalid_vault_pairing", error });
    const active = db
      .prepare(
        `SELECT COUNT(*) AS n FROM vault_pairing
          WHERE user_id = ? AND claimed_at IS NULL AND expires_at > ?`,
      )
      .get(req.user.id, new Date().toISOString());
    if (Number(active.n) >= 10) {
      return res.status(429).json({ ok: false, error: "Příliš mnoho aktivních párování, zkuste to za chvíli." });
    }
    const ttl = req.body.ttlMinutes ?? VAULT_LIMITS.pairingDefaultTtlMinutes;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttl * 60 * 1000).toISOString();
    const id = newPairingId();
    db.prepare(
      `INSERT INTO vault_pairing (id, user_id, payload, created_at, expires_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(id, req.user.id, req.body.payload, now.toISOString(), expiresAt, req.body.deviceId);
    res.status(201).json({ ok: true, pairingId: id, expiresAt });
  });

  app.get("/api/vault/pairing/:id", ...vaultGuards, async (req, res) => {
    if (await vaultFlagBlocked(req, res)) return;
    const row = db
      .prepare(
        `SELECT id, created_at AS createdAt, expires_at AS expiresAt, claimed_at AS claimedAt
           FROM vault_pairing WHERE id = ? AND user_id = ?`,
      )
      .get(req.params.id, req.user.id);
    if (!row) return res.status(404).json({ ok: false, code: "pairing_not_found", error: "Párování nenalezeno." });
    const status = row.claimedAt
      ? "claimed"
      : row.expiresAt <= new Date().toISOString()
        ? "expired"
        : "pending";
    res.json({ ok: true, pairingId: row.id, status, createdAt: row.createdAt, expiresAt: row.expiresAt });
  });

  function claimPairing(req, res) {
    const nowIso = new Date().toISOString();
    let payload = null;
    db.exec("BEGIN");
    try {
      const row = db
        .prepare(
          `SELECT payload, expires_at AS expiresAt, claimed_at AS claimedAt
             FROM vault_pairing WHERE id = ? AND user_id = ?`,
        )
        .get(req.params.id, req.user.id);
      if (!row || row.claimedAt || row.expiresAt <= nowIso) {
        db.exec("ROLLBACK");
        return res.status(404).json({
          ok: false,
          code: "pairing_not_available",
          error: "Párování už není dostupné (převzaté, expirované, nebo neexistuje).",
        });
      }
      payload = row.payload;
      db.prepare(
        "UPDATE vault_pairing SET payload = '', claimed_at = ? WHERE id = ? AND claimed_at IS NULL",
      ).run(nowIso, req.params.id);
      db.exec("COMMIT");
    } catch (err) {
      try { db.exec("ROLLBACK"); } catch { /* transakce už skončila */ }
      throw err;
    }
    res.json({ ok: true, pairingId: req.params.id, payload });
  }
  app.post("/api/vault/pairing/:id/claim", ...vaultGuards, async (req, res) => {
    if (await vaultFlagBlocked(req, res)) return;
    claimPairing(req, res);
  });
  app.get("/api/vault/pairing/:id/claim", ...vaultGuards, async (req, res) => {
    if (await vaultFlagBlocked(req, res)) return;
    claimPairing(req, res);
  });

  // ── GDPR: export a smazání účtu (1.20.0) ──────────────────────
  // Obojí vyžaduje opětovné ověření (reauth) v okamžiku akce,
  // ne jen platnou session: heslo účtu v těle POST. Účet
  // založený přes Google má náhodné neznámé heslo a passkey
  // účet heslo nemusí znát — pro účty s propojeným Google
  // nebo passkey se proto přijme i platná session + opsání
  // e-mailu účtu (confirmEmail). To je slabší než heslo
  // (session + znalost e-mailu), proto se používá jen tam,
  // kde heslo reálně neexistuje/není známé; silnější cesta
  // (passkey assertion jako reauth) zatím není implementovaná
  // — NOT_VERIFIED, viz shrnutí verze.

  function reauthOk(req) {
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (password) {
      const row = db.prepare("SELECT password_hash AS hash FROM users WHERE id = ?").get(req.user.id);
      return row ? verifyPassword(password, row.hash) : false;
    }
    const confirmEmail =
      typeof req.body?.confirmEmail === "string" ? req.body.confirmEmail.trim().toLowerCase() : "";
    if (!confirmEmail || confirmEmail !== String(req.user.email).toLowerCase()) return false;
    try {
      const passkey = db
        .prepare("SELECT COUNT(*) AS n FROM passkey_credentials WHERE user_id = ?")
        .get(req.user.id);
      if (Number(passkey.n) > 0) return true;
    } catch { /* tabulka chybí */ }
    try {
      const google = db
        .prepare("SELECT COUNT(*) AS n FROM google_accounts WHERE user_id = ?")
        .get(req.user.id);
      if (Number(google.n) > 0) return true;
    } catch { /* tabulka chybí */ }
    return false;
  }
  function reauthRequired(res) {
    return res.status(403).json({
      ok: false,
      code: "reauth_required",
      error: "Pro tuto akci zadejte znovu heslo účtu (nebo potvrďte e-mail účtu u přihlášení přes Google/passkey).",
    });
  }

  app.get("/api/account/export", requireAuth, (_req, res) => {
    res.status(405).json({
      ok: false,
      code: "reauth_required",
      error: "Export vyžaduje opětovné ověření heslem: použijte POST /api/account/export s heslem v těle.",
    });
  });

  /**
   * Export všech údajů účtu (GDPR čl. 15/20, schéma 2 po
   * P1-4): účet, souhlasy vč. historie, sync dokumenty,
   * trezor (metadata + ciphertexty; dešifruje je jen fráze
   * trezoru rodiče), licence a žádosti podle e-mailu,
   * tickety a podněty vázané e-mailem/kontaktem, členství
   * v organizacích, souhlasy s převodem profilů, vlastní
   * admin override přepínačů, zprávy/vlákna/hlášení
   * dobrovolníků, GDPR a admin audit
   * vlastních akcí, passkey/Google/ChatGPT jen metadata.
   * Jen vlastní údaje, bez kontaktů jiných členů. Nikdy
   * hesla, hashe, session/reset tokeny ani tokeny třetích
   * stran. Dostupný i při vypnutých funkcích.
   */
  app.post(
    "/api/account/export",
    makeRateLimit(10, "account-export"),
    requireAuth,
    (req, res) => {
      if (!reauthOk(req)) return reauthRequired(res);
      const user = db
        .prepare(
          `SELECT id, email, role, created_at AS createdAt,
                  email_verified_at AS emailVerifiedAt,
                  terms_accepted_at AS termsAcceptedAt, terms_version AS termsVersion,
                  parent_guardian_declared_at AS parentGuardianDeclaredAt
             FROM users WHERE id = ?`,
        )
        .get(req.user.id);
      if (!user) return res.status(404).json({ ok: false, error: "Účet neexistuje." });
      const consentHistory = getConsentHistory(db, req.user.id);
      const syncDocuments = db
        .prepare(
          `SELECT doc_key AS docKey, doc_id AS docId, payload, version,
                  updated_at AS updatedAt, updated_by AS updatedBy
             FROM sync_documents WHERE user_id = ? ORDER BY doc_key`,
        )
        .all(req.user.id)
        .map((row) => {
          let payload = null;
          try { payload = JSON.parse(row.payload); } catch { payload = null; }
          return { ...row, payload };
        });
      const meta = vaultMetaRow(req.user.id);
      const vaultRecords = db
        .prepare(`${VAULT_RECORD_SELECT} ORDER BY record_id`)
        .all(req.user.id)
        .map(vaultRecordJson);
      let licenses = [];
      try {
        licenses = db
          .prepare(
            `SELECT license_id AS licenseId, product_id AS productId, edition, kind,
                    holder_name AS holderName, holder_email AS holderEmail,
                    entitlements, issued_at AS issuedAt, expires_at AS expiresAt,
                    revoked_at AS revokedAt
               FROM licenses WHERE lower(holder_email) = lower(?) ORDER BY issued_at`,
          )
          .all(user.email)
          .map((r) => {
            let entitlements = [];
            try { entitlements = JSON.parse(r.entitlements); } catch { entitlements = []; }
            return { ...r, entitlements };
          });
      } catch { licenses = []; }
      let passkeys = [];
      try {
        passkeys = db
          .prepare(
            `SELECT alg, transports, created_at AS createdAt, last_used_at AS lastUsedAt
               FROM passkey_credentials WHERE user_id = ? ORDER BY created_at`,
          )
          .all(req.user.id);
      } catch { passkeys = []; }
      let google = null;
      try {
        google =
          db
            .prepare("SELECT email, created_at AS createdAt FROM google_accounts WHERE user_id = ?")
            .get(req.user.id) ?? null;
      } catch { google = null; }
      let chatgpt = null;
      try {
        const row = db
          .prepare(
            "SELECT email, scope, expires_at AS expiresAt, updated_at AS updatedAt FROM chatgpt_tokens WHERE user_id = ?",
          )
          .get(req.user.id);
        chatgpt = row ? { linked: true, ...row } : null;
      } catch { chatgpt = null; }
      let volunteerAgreements = [];
      try {
        volunteerAgreements = db
          .prepare(
            `SELECT doc_version AS version, language, document_hash AS documentHash,
                    accepted_at AS acceptedAt, revoked_at AS revokedAt,
                    status, decided_at AS decidedAt,
                    decision_reason AS decisionReason
               FROM volunteer_agreements WHERE user_id = ? ORDER BY id`,
          )
          .all(req.user.id);
      } catch { volunteerAgreements = []; }
      let volunteerRoles = [];
      try {
        volunteerRoles = db
          .prepare(
            `SELECT role, granted_at AS grantedAt, revoked_at AS revokedAt
               FROM volunteer_roles WHERE user_id = ? ORDER BY id`,
          )
          .all(req.user.id);
      } catch { volunteerRoles = []; }
      // P1-4: tickety a podněty vázané e-mailem/kontaktem
      // účtu (vč. ticketů navázaných přes žádosti účtu).
      const tickets = db.prepare(
        `SELECT id, name, email, category, message, status,
                created_at AS createdAt, resolved_at AS resolvedAt
           FROM tickets
          WHERE lower(email) = lower(?)
             OR id IN (SELECT ticket_id FROM profile_limit_requests
                        WHERE user_id = ? AND ticket_id IS NOT NULL)
             OR id IN (SELECT ticket_id FROM license_requests
                        WHERE (user_id = ? OR lower(contact_email) = lower(?))
                          AND ticket_id IS NOT NULL)
          ORDER BY id`,
      ).all(user.email, req.user.id, req.user.id, user.email);
      const feedbackByEmail = db.prepare(
        `SELECT id, text, contact, publish_consent AS publishConsent,
                status, created_at AS createdAt, decided_at AS decidedAt
           FROM feedback
          WHERE contact IS NOT NULL AND instr(lower(contact), lower(?)) > 0
          ORDER BY id`,
      ).all(user.email);
      // P2-07: telefonní podnět bez e-mailu se do exportu
      // zařadí jen přes výslovný identifikátor {id, contact}
      // v těle požadavku (obojí musí sedět na tentýž řádek);
      // samotný telefon se k účtu automaticky nepřiřazuje.
      const feedbackByIdentifier = parseFeedbackIdentifiers(
        req.body?.feedbackIdentifiers,
      ).flatMap((identifier) => {
        const row = db.prepare(
          `SELECT id, text, contact, publish_consent AS publishConsent,
                  status, created_at AS createdAt, decided_at AS decidedAt
             FROM feedback WHERE id = ?`,
        ).get(identifier.id);
        return feedbackIdentifierMatches(row, identifier) ? [row] : [];
      });
      const feedback = [...new Map(
        [...feedbackByEmail, ...feedbackByIdentifier].map((row) => [row.id, row]),
      ).values()].sort((a, b) => a.id - b.id)
        .map((row) => ({ ...row, publishConsent: row.publishConsent === 1 }));
      // Členství v organizacích vč. odebraných; jen vlastní
      // řádky, bez e-mailů ostatních členů.
      const organizationMemberships = db.prepare(
        `SELECT m.id, m.organization_id AS organizationId,
                o.name AS organizationName, o.usage_type AS usageType,
                m.email, m.email_type AS emailType, m.role, m.status,
                m.data_transfer_state AS dataTransferState,
                m.joined_at AS joinedAt, m.removed_at AS removedAt,
                m.created_at AS createdAt
           FROM organization_members m
           LEFT JOIN organizations o ON o.id = m.organization_id
          WHERE m.user_id = ? OR lower(m.email) = lower(?)
          ORDER BY m.id`,
      ).all(req.user.id, user.email);
      // Souhlasy s převodem profilů: vlastní jako učitel
      // (vč. id profilů) a převody provedené jako správce
      // (bez e-mailu učitele a bez id profilů dětí).
      const profileTransferConsents = db.prepare(
        `SELECT * FROM org_profile_transfer_consents
          WHERE teacher_user_id = ? OR executed_by = ?
          ORDER BY id`,
      ).all(req.user.id, `session:user:${req.user.id}`).map((row) => {
        const own = row.teacher_user_id === req.user.id;
        const shaped = transferConsentJson(row, own);
        if (!own) delete shaped.teacherEmail;
        return { ...shaped, legalBasisReference: row.legal_basis_reference };
      });
      const volunteerCommsThreads = (() => { try {
        return db.prepare(
          `SELECT id, room_key AS roomKey, title, created_at AS createdAt
             FROM volunteer_comms_threads WHERE author_id = ? ORDER BY id`,
        ).all(req.user.id);
      } catch { return []; } })();
      const volunteerCommsReports = (() => { try {
        return db.prepare(
          `SELECT id, message_id AS messageId, reason, status,
                  created_at AS createdAt, resolved_at AS resolvedAt
             FROM volunteer_comms_reports WHERE reporter_id = ? ORDER BY id`,
        ).all(req.user.id);
      } catch { return []; } })();
      const adminAuditLog = (() => { try {
        return db.prepare(
          `SELECT action, target, detail, created_at AS createdAt
             FROM admin_audit_log WHERE actor = ? ORDER BY id`,
        ).all(`session:user:${req.user.id}`);
      } catch { return []; } })();
      logGdprAudit(
        db, req.user.id, user.email, "account_export",
        `sync:${syncDocuments.length} vault:${vaultRecords.length} tickets:${tickets.length} feedback:${feedback.length}`,
      );
      const gdprAudit = (() => { try {
        return db.prepare(
          `SELECT action, detail, created_at AS createdAt
             FROM gdpr_audit WHERE subject_ref = ? ORDER BY created_at, rowid`,
        ).all(gdprSubjectRef(db, req.user.id, user.email));
      } catch { return []; } })();
      res.json({
        ok: true,
        // 4 = admin override přepínačů účtu (featureFlagOverrides,
        // schéma 16); 3 = P1-2 bezpečnostní stav Safety Core
        // (aiSafetyState: jen stav/tahy/časy a cooldown, bez obsahu zpráv).
        exportSchemaVersion: 4,
        exportedAt: new Date().toISOString(),
        account: { ...user, role: normalizeRole(user.role) },
        consents: { current: getConsentState(db, req.user.id), history: consentHistory },
        syncDocuments,
        vault: {
          meta: meta ? vaultMetaJson(meta) : null,
          records: vaultRecords,
          note: "Záznamy trezoru jsou šifrované; dešifrovat je umí jen vaše fráze trezoru nebo recovery kód. Server je číst neumí.",
        },
        licenses,
        volunteerAgreements,
        volunteerRoles,
        volunteerTraining: (() => { try {
          return db.prepare(
            `SELECT module, training_version AS trainingVersion, completed_at AS completedAt,
                    expires_at AS expiresAt FROM volunteer_training_records
              WHERE user_id = ? ORDER BY id`).all(req.user.id);
        } catch { return []; } })(),
        volunteerIdentityVerifications: (() => { try {
          return db.prepare(
            `SELECT method, verified_at AS verifiedAt, expires_at AS expiresAt
               FROM volunteer_identity_verifications WHERE user_id = ? ORDER BY id`).all(req.user.id);
        } catch { return []; } })(),
        usageTypes: getUserUsage(db, req.user.id)?.usageTypes ?? null,
        organization: getUserOrganization(db, req.user.id),
        profileLimit: effectiveProfileLimit(getUserUsage(db, req.user.id)),
        profileLimitRequests: db.prepare(
          `SELECT id, requested_count AS requestedCount, reason, status,
                  ticket_id AS ticketId,
                  decided_at AS decidedAt, decision_reason AS decisionReason,
                  created_at AS createdAt
             FROM profile_limit_requests WHERE user_id = ? ORDER BY id`,
        ).all(req.user.id),
        licenseRequests: db.prepare(
          `SELECT id, contact_name AS contactName, contact_email AS contactEmail,
                  organization_name AS organizationName, usage_type AS usageType,
                  note, status, ticket_id AS ticketId, license_id AS licenseId,
                  organization_id AS organizationId,
                  email_verified_at AS emailVerifiedAt,
                  decided_at AS decidedAt,
                  decision_reason AS decisionReason, created_at AS createdAt
             FROM license_requests
            WHERE user_id = ? OR lower(contact_email) = lower(?) ORDER BY id`,
        ).all(req.user.id, req.user.email),
        tickets,
        feedback,
        organizationMemberships,
        profileTransferConsents,
        volunteerCommsThreads,
        volunteerCommsReports,
        gdprAudit,
        adminAuditLog,
        volunteerBadge: volunteerBadge(db, req.user.id),
        volunteerPermissionOverrides: getPermissionOverrides(db, req.user.id),
        // Vlastní zprávy z interní komunikace dobrovolníků.
        volunteerCommsMessages: exportOwnComms(db, req.user.id),
        // P1-2: minimalizovaný bezpečnostní stav zámku Safety
        // Core (stav, tahy, časy, cooldown; obsah zpráv ani
        // hashe odpovědí se neexportují, obsah se neukládá).
        aiSafetyState: safetyStateForExport(db, req.user.id),
        // Vlastní admin override přepínačů (jen existující řádky).
        featureFlagOverrides: listFeatureFlagOverrides(db, req.user.id)
          .filter((o) => o.enabled !== null),
        loginMethods: { passkeys, google, chatgpt },
      });
    },
  );

  /**
   * Výmaz účtu a všech jeho dat ze serveru (GDPR čl. 17,
   * P1-4): reauth heslem (nebo session + opsání e-mailu u
   * Google/passkey účtu) a vždy opsání e-mailu účtu. Maže
   * vše podle inventury v deleteUserData (server/auth.mjs):
   * sessions, souhlasy vč. historie, sync, trezor,
   * passkey/Google/ChatGPT, žádosti o limit i licenci,
   * členství v organizacích; tickety a podněty vázané
   * e-mailem se anonymizují (kontakt i text) a zůstane jen
   * anonymizovaná evidence podle retence; licence se
   * anonymizují. Zůstane GDPR audit bez obsahu
   * s pseudonymním otiskem (retence 3 roky) a anonymní
   * statistické souhrny bez vazby na účet.
   * Správce školy, po kterém by organizace s dalšími členy
   * zůstala bez správce, dostane nejdřív varování 409 a
   * výmaz pokračuje jen po výslovném potvrzení
   * confirmOrganizationWithoutAdmin=true; provozovatel
   * pak dostane ticket bez osobních údajů, ať správu
   * organizace převede.
   */
  app.post(
    "/api/account/delete",
    makeRateLimit(10, "account-delete"),
    requireAuth,
    (req, res) => {
      const confirmEmail =
        typeof req.body?.confirmEmail === "string" ? req.body.confirmEmail.trim().toLowerCase() : "";
      if (!confirmEmail || confirmEmail !== String(req.user.email).toLowerCase()) {
        return res.status(400).json({
          ok: false,
          code: "confirm_email_required",
          error: "Pro smazání účtu opište e-mail účtu do pole confirmEmail.",
        });
      }
      if (!reauthOk(req)) return reauthRequired(res);
      const orgsWithoutAdmin = organizationsLeftWithoutAdmin(db, req.user.id, req.user.email);
      if (orgsWithoutAdmin.length > 0 && req.body?.confirmOrganizationWithoutAdmin !== true) {
        return res.status(409).json({
          ok: false,
          code: "organization_admin_last",
          organizations: orgsWithoutAdmin.map((org) => ({ id: org.id, name: org.name })),
          error: "Jste jediný správce školy / organizace, ve které zůstávají další členové. Po smazání účtu organizace zůstane bez správce, dokud správu nepřevede provozovatel. Opravdu účet smazat?",
        });
      }
      const counts = {
        sync: Number(
          db.prepare("SELECT COUNT(*) AS n FROM sync_documents WHERE user_id = ?").get(req.user.id).n,
        ),
        vault: Number(
          db.prepare("SELECT COUNT(*) AS n FROM vault_records WHERE user_id = ?").get(req.user.id).n,
        ),
      };
      let summary;
      db.exec("BEGIN IMMEDIATE");
      try {
        summary = deleteUserData(
          db, req.user.id,
          parseFeedbackIdentifiers(req.body?.feedbackIdentifiers),
        );
        logGdprAudit(
          db, req.user.id, req.user.email, "account_delete",
          `sync:${counts.sync} vault:${counts.vault} tickets:${summary.ticketsAnonymized} feedback:${summary.feedbackAnonymized}`,
          true,
        );
        // Organizace bez správce: ticket provozovateli jen
        // s id organizace, bez e-mailu a jména smazaného účtu.
        for (const organizationId of summary.organizationsWithoutAdmin) {
          db.prepare(
            "INSERT INTO tickets (name, email, category, message) VALUES (NULL, NULL, 'organization', ?)",
          ).run(
            `Organizace ${organizationId} zůstala po výmazu účtu jediného správce bez správce. Převeďte prosím správu na jiného člena.`,
          );
          db.prepare(
            "INSERT INTO admin_audit_log (actor, action, target, detail) VALUES ('deleted-user', 'organization.admin_deleted', ?, 'without_admin')",
          ).run(`organization:${organizationId}`);
        }
        db.exec("COMMIT");
      } catch (err) {
        try { db.exec("ROLLBACK"); } catch { /* transakce už skončila */ }
        throw err;
      }
      res.json({
        ok: true,
        deleted: true,
        organizationsWithoutAdmin: summary.organizationsWithoutAdmin,
      });
    },
  );

  // ── Serverová cesta AI (1.16.0) ─────────────────────────────────

  /**
   * POST /api/ai/chat — autentizovaný požadavek (session rodiče)
   * + ověřený e-mail (SEC-022, 1.18.21: neověřená registrace nesmí
   * čerpat serverovou AI kvótu; 403 email_not_verified) + souhlas.
   * Server volá poskytovatele svým klíčem z env (nebo přes ChatGPT
   * účet), payload znovu rediguje a odpověď znovu validuje.
   * Obsah hovorů ani klíče se nelogují.
   */
  app.post("/api/ai/chat", requireAuth, requireVerifiedEmail, async (req, res) => {
    // Ověřenému adminovi platí vlastní override serverAi/freeCall;
    // školní zákaz AI a Safety Core níže override neobchází.
    if (!(await isFeatureEnabledEffective(db, "serverAi", featureFlagOptions(req)))) {
      return res.status(403).json({ ok: false, code: "feature_disabled", error: "Serverová cesta AI je dočasně vypnutá." });
    }
    if (!hasServerConsent(req.user.id)) {
      return res.status(403).json({ ok: false, error: "Serverová cesta vyžaduje souhlas zákonného zástupce." });
    }
    // Školní pravidla pro AI: každá škola si nastavuje vlastní
    // (AI pro třídu zapnout/vypnout, dohled učitele). Vypnutá
    // AI školy platí i pro přímé API a admin override ji
    // neobchází (Safety/školní pravidla mají přednost).
    const schoolOrg = getUserOrganization(db, req.user.id);
    if (schoolOrg && !schoolOrg.aiEnabled) {
      return res.status(403).json({
        ok: false, code: "school_ai_disabled",
        error: "AI dispečer je pro vaši školu vypnutý podle pravidel školy.",
      });
    }
    const error = isValidAiChat(req.body);
    if (error) return res.status(400).json({ ok: false, error });
    // P0 1.18.9: prompt staví server z allowlistu; klientský
    // systemPrompt (když ho starý klient pošle) se ignoruje.
    // P1-03: schválenou odpověď si server najde v katalogu podle
    // ID kroku (klient text neposílá) a význam odpovědi AI vůči
    // ní zvaliduje.
    const approvedReply =
      req.body.language === "sk"
        ? null
        : approvedReplyFor(req.body.scenarioId, req.body.stepId, req.body.optionIndex);
    // P1-1 (14. 12. 2026): klasifikace režimu před Safety Core
    // i poskytovatelem. Scénářový režim jen se schválenou
    // odpovědí z katalogu (platná trojice ID, český katalog).
    // Vše ostatní — chybějící/neplatné ID, vlastní scénář,
    // slovenština bez revidovaného katalogu — je volný režim
    // a vyžaduje účinný flag freeCall (AND lokální + Control,
    // fail-closed). Při vypnutém freeCall 403 ještě před
    // čerpáním kvóty; klient použije deterministický text.
    if (approvedReply === null && !(await isFeatureEnabledEffective(db, "freeCall", featureFlagOptions(req)))) {
      return res.status(403).json({
        ok: false, code: "feature_disabled", feature: "freeCall",
        error: "Volný hovor s AI dispečerem je dočasně vypnutý. Scénářový trénink s připraveným textem funguje dál.",
      });
    }
    // P1-2 část A: serverově stavový monotónní zámek.
    // conversationId vydává server při prvním tahu a váže ho
    // na účet; ukládá se jen minimalizovaný bezpečnostní stav
    // bez obsahu zpráv (server/safetyConversation.mjs).
    // Cizí/neznámé ID se odmítne, expirované vlastní ID
    // zakládá novou konverzaci (účetní cooldown běží dál).
    const resolved = resolveSafetyConversation(
      db, req.user.id, req.body.conversationId,
    );
    if (resolved.error) {
      return res.status(400).json({
        ok: false, code: "invalid_conversation",
        error: "Neplatná konverzace. Začněte prosím nový hovor.",
      });
    }
    let conversation = resolved.conversation;
    const cooldown = activeSafetyCooldown(db, req.user.id);
    const historyAll = redactHistoryForServer(req.body.history);
    const childMessages = historyAll
      .filter((m) => m.role === "user")
      .map((m) => m.text);
    const hasUserMessage = childMessages.some((m) => m.trim());
    /* Safety Core: deterministická brána před poskytovatelem.
       S1–S4 = pevná odpověď, AI se nevolá, kvóta poskytovatele
       se nečerpá, obsah se neloguje. Fail closed při chybě. */
    let verdict;
    try {
      verdict = evaluateSafetyCore(childMessages, req.body.language);
    } catch {
      conversation = recordSafetyTurn(
        db, conversation, Math.max(conversation.stateLevel, 2), [],
        new Date(), { currentLevel: 2 },
      );
      recordIssuedReply(db, conversation, SAFETY_FAIL_CLOSED_REPLY);
      return res.json({
        ok: true, reply: SAFETY_FAIL_CLOSED_REPLY, safetyState: "S2",
        conversationId: conversation.id,
      });
    }
    // Prázdná/jen-model historie sama není signál: efektivní
    // úroveň určuje uložený zámek/cooldown, jinak 400 níže.
    const currentLevel = hasUserMessage
      ? Number(verdict.state.slice(1)) || 0
      : 0;
    // Kumulace S2 rodin napříč požadavky: tajemství v jednom
    // požadavku a fotka v dalším je S3, i když historie
    // prvního požadavku v druhém chybí.
    const currentS2Families = currentLevel === 2
      ? verdict.signals.map((code) => safetyS2Family(code))
      : [];
    const s2Families = new Set([
      ...conversation.s2Codes, ...currentS2Families,
    ]);
    // P1-GPT-02: kódy S1 tohoto tahu se ukládají, aby
    // nepřebitelné S1 (injection/změna role) drželo zámek
    // i v dalších požadavcích bez historie. Nouze po
    // off_topic (currentLevel 0) kód neukládá a přebíjí.
    const currentS1Codes = currentLevel >= 1
      ? verdict.signals.filter((code) => SAFETY_S1_CODES.includes(code))
      : [];
    const effectiveLevel = effectiveSafetyLevel(
      conversation, currentLevel, s2Families,
    );
    const deterministic = (reply, safetyState, extra = {}) => {
      conversation = recordSafetyTurn(
        db, conversation, effectiveLevel, currentS2Families,
        new Date(), { s1Codes: currentS1Codes, currentLevel },
      );
      recordIssuedReply(db, conversation, reply);
      return res.json({
        ok: true, reply, safetyState,
        conversationId: conversation.id, ...extra,
      });
    };
    // Prázdná historie / jen model historie nikdy neznamená
    // allow: bez zámku 400, se zámkem deterministická odpověď
    // níže. Poskytovatel se nevolá ani v jednom případě.
    if (!hasUserMessage && effectiveLevel < 2 && !cooldown) {
      return res.status(400).json({
        ok: false, code: "empty_history",
        conversationId: conversation.id,
        error: "Historie hovoru neobsahuje žádnou větu dítěte.",
      });
    }
    if (effectiveLevel >= 1) {
      const reply = currentLevel === effectiveLevel && verdict.reply
        ? verdict.reply
        : safetyReplyForState(`S${effectiveLevel}`, req.body.language);
      return deterministic(reply, `S${effectiveLevel}`, {
        safetyLocked: effectiveLevel >= 3,
      });
    }
    if (cooldown) {
      // Účetní cooldown po S3/S4 blokuje jen generativní
      // odpovědi. Scénářový deterministický trénink zámek
      // nikdy neblokuje: vrátí se schválený text bez AI.
      // Cooldown se benigním tahem neprodlužuje (úroveň
      // konverzace se nezvyšuje na S3/S4).
      if (approvedReply !== null) {
        return deterministic(approvedReply, "S0", { safetyLocked: true });
      }
      return deterministic(
        safetyReplyForState("S4", req.body.language), "S4",
        { safetyLocked: true },
      );
    }
    // P1-GPT-01: schválená odpověď s kritickou/zápornou
    // instrukcí se generativně neparafrázuje. Přesné znění
    // z katalogu se vrací deterministicky — poskytovatel se
    // nevolá a kvóta se nečerpá. (Safety Core i cooldown
    // výše mají přednost; validátor níže je druhá vrstva.)
    const deterministicCritical = deterministicApprovedReply(approvedReply);
    if (deterministicCritical !== null) {
      return deterministic(deterministicCritical, "S0");
    }
    // Generativní cesta: teprve tady se čerpá kvóta.
    if (!aiRateLimit(req.user.id, res, { conversationId: conversation.id })) return;
    conversation = recordSafetyTurn(db, conversation, 0, []);
    const systemPrompt = buildServerSystemPrompt({
      personaId: req.body.personaId,
      line: req.body.line,
      language: req.body.language,
      approvedReply,
    });
    // Nedůvěryhodné model zprávy: k poskytovateli smí jen
    // odpověď, kterou server v této konverzaci vydal (hash).
    // Podvržená model zpráva se zahodí.
    const { history } = filterUntrustedModelMessages(historyAll, conversation);
    let accessToken = null;
    if (req.body.provider === "chatgpt") {
      const tokens = getChatgptTokens(db, req.user.id, CHATGPT_TOKEN_KEY);
      if (!tokens || !hasPlanUsageScope(tokens.scope)) {
        return res.status(403).json({
          ok: false, conversationId: conversation.id,
          error: "ChatGPT účet není připojený nebo nemá povolené použití plánu.",
        });
      }
      accessToken = tokens.accessToken;
      if (tokens.expired && tokens.refreshToken) {
        try {
          const refreshed = await refreshTokens({ refreshToken: tokens.refreshToken, clientId: tokens.clientId });
          storeChatgptTokens(db, req.user.id, refreshed, tokens.clientId, CHATGPT_TOKEN_KEY);
          accessToken = refreshed.access_token;
        } catch {
          return res.status(502).json({
            ok: false, conversationId: conversation.id,
            error: "Obnovení ChatGPT tokenu selhalo — připojte účet znovu.",
          });
        }
      }
    }
    try {
      const reply = await callProvider(req.body.provider, systemPrompt, history, {
        chatgptAccessToken: accessToken,
        language: req.body.language,
      });
      const check = validateServerReply(reply, approvedReply);
      if (!check.ok) {
        return res.status(502).json({
          ok: false, conversationId: conversation.id,
          error: "Odpověď AI neprošla kontrolou.",
        });
      }
      recordIssuedReply(db, conversation, reply);
      res.json({
        ok: true, reply, safetyState: "S0",
        conversationId: conversation.id,
      });
    } catch (err) {
      const status = typeof err?.httpStatus === "number" ? err.httpStatus : 502;
      const message =
        status === 429
          ? "Vyčerpali jste limit poskytovatele AI — zkuste to později."
          : "Serverový AI dispečer teď neodpovídá.";
      res.status(status).json({
        ok: false, error: message, conversationId: conversation.id,
      });
    }
  });

  /**
   * POST /api/ai/safety-event — hlášení bezpečnostní
   * události z klientské brány Safety Core (P1-GPT-03).
   *
   * Klient deterministickou odpověď ukáže okamžitě lokálně
   * a událost pošle sem fire-and-forget s retry; dřív se
   * klientské S3/S4 do serverového cooldownu vůbec
   * nezapsalo a nový hovor šel generativně dál.
   *
   * Server historii znovu rediguje a sám klasifikuje
   * (klientský verdikt se nepřijímá), rizikový text nikdy
   * neposílá poskytovateli (ten se tu vůbec nevolá) a
   * ukládá jen minimalizovaný stav vč. S1/S2 kódů; po
   * S3/S4 nastaví účetní cooldown 24 h jen pro generativní
   * odpovědi (P2-02: účetní vč. sourozenců, rozhodnutí
   * Jiřího; deterministický trénink běží dál, auto-odemčení
   * po 24 h, bez rodičovského odemčení).
   *
   * Záměrně bez bran serverAi/freeCall/školní AI: hlášení
   * musí fungovat ve scénářovém režimu při freeCall=false
   * i při přímé AI cestě, jinak by cooldown šel obejít
   * vypnutím serverové cesty. Podmínkou zůstává přihlášený
   * účet, ověřený e-mail a souhlas zákonného zástupce —
   * bez souhlasu se bezpečnostní stav na server neukládá
   * a platí jen lokální deterministická brána v hovoru.
   */
  app.post(
    "/api/ai/safety-event",
    makeRateLimit(60, "safety-event"),
    requireAuth,
    requireVerifiedEmail,
    (req, res) => {
      if (!hasServerConsent(req.user.id)) {
        return res.status(403).json({
          ok: false,
          error: "Uložení bezpečnostního stavu vyžaduje souhlas zákonného zástupce.",
        });
      }
      const error = isValidSafetyEvent(req.body);
      if (error) return res.status(400).json({ ok: false, error });
      const resolved = resolveSafetyConversation(
        db, req.user.id, req.body.conversationId,
      );
      if (resolved.error) {
        return res.status(400).json({
          ok: false, code: "invalid_conversation",
          error: "Neplatná konverzace. Začněte prosím nový hovor.",
        });
      }
      let conversation = resolved.conversation;
      const historyAll = redactHistoryForServer(req.body.history);
      const childMessages = historyAll
        .filter((m) => m.role === "user")
        .map((m) => m.text);
      let verdict;
      try {
        verdict = evaluateSafetyCore(childMessages, req.body.language);
      } catch {
        // Fail closed jako v chatu: deterministický stav S2,
        // poskytovatel se nevolá, cooldown se nenastavuje.
        conversation = recordSafetyTurn(
          db, conversation, Math.max(conversation.stateLevel, 2), [],
          new Date(), { currentLevel: 2 },
        );
        recordIssuedReply(db, conversation, SAFETY_FAIL_CLOSED_REPLY);
        return res.json({
          ok: true, safetyState: "S2", safetyLocked: false,
          conversationId: conversation.id,
          cooldownUntil: activeSafetyCooldown(db, req.user.id)?.lockedUntil ?? null,
        });
      }
      const currentLevel = Number(verdict.state.slice(1)) || 0;
      const currentS2Families = currentLevel === 2
        ? verdict.signals.map((code) => safetyS2Family(code))
        : [];
      const s2Families = new Set([
        ...conversation.s2Codes, ...currentS2Families,
      ]);
      const currentS1Codes = currentLevel >= 1
        ? verdict.signals.filter((code) => SAFETY_S1_CODES.includes(code))
        : [];
      const effectiveLevel = effectiveSafetyLevel(
        conversation, currentLevel, s2Families,
      );
      conversation = recordSafetyTurn(
        db, conversation, effectiveLevel, currentS2Families,
        new Date(), { s1Codes: currentS1Codes, currentLevel },
      );
      if (effectiveLevel >= 1) {
        const reply = currentLevel === effectiveLevel && verdict.reply
          ? verdict.reply
          : safetyReplyForState(`S${effectiveLevel}`, req.body.language);
        if (reply) recordIssuedReply(db, conversation, reply);
      }
      return res.json({
        ok: true,
        safetyState: `S${effectiveLevel}`,
        safetyLocked: effectiveLevel >= 3,
        conversationId: conversation.id,
        cooldownUntil: activeSafetyCooldown(db, req.user.id)?.lockedUntil ?? null,
      });
    },
  );

  // ── Sign in with ChatGPT (1.16.0) ───────────────────────────────

  /** Stav připojení ChatGPT účtu. */
  app.get("/api/oauth/chatgpt/status", requireAuth, (req, res) => {
    const tokens = getChatgptTokens(db, req.user.id, CHATGPT_TOKEN_KEY);
    res.json({
      ok: true,
      // UCET-025: připojení zatím není dostupné (OpenAI přístup
      // nezpřístupnilo) — klient tlačítko drží vypnuté.
      available: false,
      connected: !!tokens && hasPlanUsageScope(tokens.scope),
      email: tokens?.email ?? null,
    });
  });

  /**
   * Vrátí authorize URL + uloží PKCE/state pro callback.
   * První registrace: client_id=dynamic_agent_client; příště se
   * použije vydané client_id z DB.
   */
  // Připojení ChatGPT účtu jen k ověřenému účtu (1.18.17) —
  // stejně jako passkey, tokeny nesmí zůstat na neověřené
  // registraci na cizí e-mail.
  app.get("/api/oauth/chatgpt/authorize", requireAuth, requireVerifiedEmail, (_req, res) => {
    // UCET-025: OpenAI zatím nezpřístupnilo Sign in with ChatGPT
    // pro tuto aplikaci (žádost odeslána 12. 12. 2026, rozšíření
    // plánováno na začátek 4. čtvrtletí). Tok se vůbec nespouští —
    // poctivé odmítnutí místo rozbitého redirect_uri. Po schválení
    // se sem vrátí původní PKCE tok ze server/chatgpt.mjs.
    return res.status(503).json({
      ok: false,
      code: "chatgpt_not_available",
      error:
        "Připojení ChatGPT účtu zatím není dostupné. OpenAI zatím nezpřístupnilo Sign in with ChatGPT pro naši aplikaci; žádost jsme odeslali 12. 12. 2026 a rozšíření přístupu je plánováno na začátek 4. čtvrtletí. AI dispečer mezitím funguje přes jiného poskytovatele.",
    });
  });

  /**
   * Callback z OpenAI: ověří state, vymění kód za tokeny (bez
   * client secret), ověří ID token proti JWKS a tokeny uloží.
   * Vrátí jednoduchou HTML stránku (okno se otevřelo z nastavení).
   * ODCHYLKA: oficiální open-source postup počítá s loopback
   * callbackem na 127.0.0.1; hostovaný callback vyžaduje schválení
   * OpenAI (limited trial) — viz DEPLOY-1.17.0.md.
   */
  app.get("/api/oauth/chatgpt/callback", async (req, res) => {
    const { code, state, client_id: callbackClientId, error } = req.query;
    const fail = (message) =>
      res.status(400).send(
        `<html><body><h1>Připojení ChatGPT se nezdařilo</h1><p>${escapeHtml(message)}</p><p>Okno můžete zavřít.</p></body></html>`,
      );
    if (error) return fail(`OpenAI vrátilo chybu: ${String(error)}`);
    if (typeof code !== "string" || typeof state !== "string") {
      return fail("Chybí kód nebo stav z OpenAI.");
    }
    const pending = db.prepare("SELECT * FROM oauth_states WHERE state = ?").get(state);
    if (!pending) return fail("Neplatný nebo vypršelý stav přihlášení.");
    if (Date.now() - new Date(`${pending.created_at}Z`).getTime() > 10 * 60 * 1000) {
      db.prepare("DELETE FROM oauth_states WHERE state = ?").run(state);
      return fail("Přihlášení vypršelo — zkuste to znovu.");
    }
    // Vydané client_id z callbacku musí souhlasit s uloženým (nová
    // registrace ho dodá poprvé — pak se uloží).
    const clientId =
      pending.client_id === "dynamic_agent_client"
        ? typeof callbackClientId === "string" && callbackClientId
          ? callbackClientId
          : null
        : pending.client_id;
    if (!clientId) return fail("Registrace je neúplná — OpenAI nevrátilo client_id.");
    if (pending.client_id !== "dynamic_agent_client" && callbackClientId && callbackClientId !== pending.client_id) {
      return fail("Callback vrátil jiné client_id než přihlášení.");
    }
    db.prepare("DELETE FROM oauth_states WHERE state = ?").run(state);
    try {
      const tokenResponse = await exchangeCode({
        code,
        codeVerifier: pending.code_verifier,
        redirectUri: pending.redirect_uri,
        clientId,
      });
      if (tokenResponse.id_token) {
        const payload = await verifyIdToken(tokenResponse.id_token, {
          nonce: pending.nonce,
          clientId,
        });
        tokenResponse.email = payload.email ?? tokenResponse.email;
      }
      if (!hasPlanUsageScope(tokenResponse.scope ?? "")) {
        return fail("Účet nemá povolené použití ChatGPT plánu (chybí scope chatgpt.tokens.use.direct).");
      }
      storeChatgptTokens(db, pending.user_id, tokenResponse, clientId, CHATGPT_TOKEN_KEY);
      res.send(
        `<html><body><h1>ChatGPT účet připojený</h1><p>Můžete zavřít toto okno a vrátit se do aplikace — stav se obnoví při dalším otevření nastavení.</p></body></html>`,
      );
    } catch (err) {
      fail(err instanceof Error ? err.message : "Výměna kódu selhala.");
    }
  });

  /** Ruční obnovení ChatGPT tokenu. */
  app.post("/api/oauth/chatgpt/refresh", requireAuth, async (req, res) => {
    const tokens = getChatgptTokens(db, req.user.id, CHATGPT_TOKEN_KEY);
    if (!tokens?.refreshToken) {
      return res.status(404).json({ ok: false, error: "ChatGPT účet není připojený." });
    }
    try {
      const refreshed = await refreshTokens({ refreshToken: tokens.refreshToken, clientId: tokens.clientId });
      storeChatgptTokens(db, req.user.id, refreshed, tokens.clientId, CHATGPT_TOKEN_KEY);
      res.json({ ok: true });
    } catch {
      res.status(502).json({ ok: false, error: "Obnovení tokenu selhalo — připojte účet znovu." });
    }
  });

  /** Odpojení ChatGPT účtu (smaže tokeny ze serveru). */
  app.post("/api/oauth/chatgpt/disconnect", requireAuth, (req, res) => {
    deleteChatgptTokens(db, req.user.id);
    res.json({ ok: true });
  });

  app.use((_req, res) => res.status(404).json({ ok: false, error: "Neznámá cesta." }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err?.type === "entity.parse.failed") {
      return res.status(400).json({ ok: false, error: "Neplatný JSON." });
    }
    if (err?.type === "entity.too.large") {
      return res.status(413).json({ ok: false, error: "Požadavek je příliš velký." });
    }
    res.status(500).json({ ok: false, error: "Chyba serveru." });
  });

  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = createApp();
  app.listen(PORT, HOST, () => {
    console.log(`Malý záchranář — backend ${APP_VERSION} běží na http://${HOST}:${PORT}`);
    console.log(`Databáze: ${join(DATA_DIR, "maly-zachranar.db")}`);
    console.log(`Správa podnětů: ${ADMIN_TOKEN ? "zapnutá (ADMIN_TOKEN nastavený)" : "VYPNUTÁ — nastav ADMIN_TOKEN v .env"}`);
    for (const warning of mailConfig.warnings) console.warn(`Varování: ${warning}`);
    warnIfProductionWithoutControl();
    if (!isValidChatgptTokenKey(CHATGPT_TOKEN_KEY)) {
      // SEC-061: varování bez hodnoty klíče.
      console.warn(
        "Varování: CHATGPT_TOKEN_KEY není nastavený nebo není platný (64 hex znaků) — připojení ChatGPT účtu je vypnuté a tokeny se neukládají ani nepoužívají.",
      );
    }
    console.log(
      `Odesílání e-mailů: ${mailer.enabled ? "zapnuté (SMTP nastavené)" : "vypnuté — pro reset hesla a upozornění nastav SMTP_HOST a SMTP_FROM v .env"}`,
    );
  });
}
