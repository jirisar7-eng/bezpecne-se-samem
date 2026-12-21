#!/usr/bin/env node
/**
 * Záloha a obnova databáze Malého záchranáře (1.15.4, zpřísněno
 * v opravné fázi po auditu 1.19.x — P1-04).
 *
 * Proč ne prostá kopie .db souboru: databáze běží v režimu WAL
 * a kopie souboru může minout transakce, které jsou zatím jen
 * v -wal souboru. `VACUUM INTO` je SQLite online backup přes SQL:
 * vytvoří konzistentní, samostatný soubor celé databáze včetně
 * WAL transakcí — i za běhu serveru, bez jeho zastavování.
 * (Poznámka: `db.serialize()` v tomto Node.js jen načte snímek
 * do paměti a soubor nezapíše — proto se nepoužívá.)
 *
 * Bezpečnostní zásady (P1-04):
 *  - Flagové argumenty se parsují striktně: neznámý flag, chybějící
 *    hodnota i nadbytečný poziční argument jsou chyba použití,
 *    nikdy se flag tiše neinterpretuje jako cesta k souboru
 *    (dřív `--restore zaloha.db --force` zapsalo do souboru
 *    jménem `--force` v aktuálním adresáři).
 *  - Zdroj obnovy se ověří DŘÍV, než se sáhne na cíl: musí to být
 *    čitelný SQLite soubor, `PRAGMA integrity_check` musí vrátit
 *    `ok`, schéma musí obsahovat jádrové tabulky aplikace se
 *    sloupci, které server používá, a `PRAGMA user_version` nesmí
 *    být vyšší, než jakou tahle verze kódu zná (SCHEMA_VERSION
 *    v server.mjs) — novější databázi starší kód nepřepíše ani
 *    „neobnoví" do stavu, kterému nerozumí.
 *  - Zdroj = cíl se odmítá vždy, i přes symlink a hardlink
 *    (porovnání realpath + dev/ino), stejně jako cíl, který je
 *    symlink nebo adresář.
 *  - Obnova i záloha píšou nejdřív do dočasného souboru ve stejném
 *    adresáři jako cíl, dočasný soubor se znovu ověří a teprve
 *    pak se atomicky přejmenuje (rename) na cíl. Záloha cílový
 *    soubor nikdy nepřepíše (link bez přepisu).
 *  - Přepsání existujícího cíle vyžaduje --force a před ním vznikne
 *    záloha dosavadního cíle (včetně -wal/-shm) vedle něj; její
 *    cesta se vypíše. Stale -wal/-shm se před rename odsunou
 *    stranou a smažou až po úspěšném ověření obnovené databáze;
 *    při chybě se vrátí zpět. Žádná chyba nesmí ztratit dosavadní
 *    databázi — při selhání ověření po rename se původní cíl
 *    obnoví ze zálohy.
 *
 * Použití:
 *   node scripts/backup.mjs [cesta-k-zaloze]
 *   node scripts/backup.mjs --restore <zaloha> [cilova-db] [--force]
 *   (cestu začínající pomlčkou lze předat za `--`)
 *
 * Výchozí záloha: data/maly-zachranar-YYYY-MM-DD.db
 * (DATA_DIR jde přepsat přes env, stejně jako u serveru).
 * Před obnovou živé databáze zastavte server (systemd stop) —
 * atomický rename chrání soubor, ne běžící proces s otevřenou DB.
 */
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  fsyncSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = process.env.DATA_DIR || join(root, "data");
const DB_PATH = join(DATA_DIR, "maly-zachranar.db");

/**
 * Nejvyšší verze schématu, kterou tenhle kód zná. MUSÍ souhlasit
 * se SCHEMA_VERSION v server.mjs (hlídá test-backup.mjs) —
 * server.mjs sem importovat nejde, jeho načtení spouští server.
 */
export const KNOWN_SCHEMA_VERSION = 17;

/**
 * Povinné schéma podle verze databáze (P2-09, audit GPT
 * 15. 12. 2026). Dřív se ověřovaly jen events+feedback, takže
 * DB hlásící se jako schéma 11 bez tabulek P1 oprav prošla
 * obnovou tiše a server by chybějící tabulky vytvořil prázdné
 * (ztráta dat bez varování).
 *
 * - Schéma 17: totéž + ticket_reply_templates (šablony
 *   odpovědí podpory); schéma 16 a starší ji nemají a obnova
 *   starší zálohy ji nesmí vyžadovat.
 * - Schéma 16: totéž + feature_flag_overrides (admin override
 *   přepínačů per účet); schéma 15 a starší ji nemají a obnova
 *   starší zálohy ji nesmí vyžadovat.
 * - Schéma 15: totéž + web_page_layouts/
 *   web_page_layout_revisions (layout stránky, Puck-style
 *   editor); schéma 14 a starší je nemají a obnova starší
 *   zálohy je nesmí vyžadovat.
 * - Schéma 14: totéž + web_blocks/web_block_revisions
 *   (editovatelnost webu); schéma 13 a starší je nemají a
 *   obnova starší zálohy je nesmí vyžadovat.
 * - Schéma 12: všechny tabulky a sloupce, které server
 *   vytváří (vč. ai_safety_conversations.s1_codes z P1-GPT-02).
 *   Chybějící tabulka/sloupec = odmítnutí obnovy.
 * - Schéma 11: totéž bez s1_codes; schéma 10: totéž bez
 *   tabulek bezpečnostního zámku (ai_safety_*).
 * - Schéma 0–9 (staré zálohy): jádro events+feedback plus
 *   tabulky zavedené danou verzí (viz LEGACY_TABLES_BY_VERSION);
 *   obnova je povolená, ale NIKDY tiše — backup/restore
 *   vypíše varování s verzí a tím, že migraci na schéma 12
 *   provede server při startu. Sloupce navíc nevadí.
 */
export const REQUIRED_SCHEMA = {
  admin_audit_log: ["id", "actor", "action", "target", "detail", "created_at"],
  ai_safety_conversations: ["id", "user_id", "state_level", "s1_codes", "s2_codes", "turn_count", "issued_hashes", "created_at", "updated_at", "expires_at"],
  ai_safety_cooldowns: ["user_id", "state_level", "locked_until", "updated_at"],
  call_log_reports: ["id", "app_version", "language", "log_count", "logs_json", "consent_at", "created_at"],
  chatgpt_tokens: ["user_id", "client_id", "access_token", "refresh_token", "id_token", "email", "scope", "expires_at", "updated_at"],
  consent_records: ["id", "user_id", "kind", "granted", "consent_version", "created_at", "language", "country", "actor_role", "parental_declaration"],
  consents: ["user_id", "server_storage", "updated_at", "sync_storage", "vault_storage"],
  email_verification_tokens: ["token_hash", "user_id", "expires_at", "created_at"],
  event_daily_summaries: ["day", "type", "scenario_id", "app_version", "source_referrer", "utm_source", "count"],
  events: ["id", "type", "scenario_id", "app_version", "created_at", "source_referrer", "utm_source", "utm_medium", "utm_campaign"],
  feature_flag_overrides: ["user_id", "key", "enabled", "updated_at", "updated_by"],
  feature_flags: ["key", "enabled", "updated_at", "updated_by"],
  feedback: ["id", "text", "contact", "publish_consent", "status", "created_at", "decided_at"],
  gdpr_audit: ["id", "subject_ref", "action", "detail", "created_at"],
  google_accounts: ["user_id", "google_sub", "email", "created_at"],
  google_login_codes: ["code_hash", "user_id", "expires_at", "created_at"],
  google_oauth_states: ["state_hash", "nonce", "code_verifier", "expires_at", "created_at", "terms_version"],
  license_keys: ["id", "private_key_pem", "created_at"],
  license_requests: ["id", "user_id", "contact_name", "contact_email", "organization_name", "usage_type", "note", "status", "ticket_id", "license_id", "decided_by", "decided_at", "decision_reason", "created_at", "email_domain", "email_domain_type", "email_verified_at", "verify_token_hash", "verify_token_expires_at", "organization_id"],
  licenses: ["license_id", "product_id", "edition", "kind", "holder_name", "holder_email", "entitlements", "issued_at", "expires_at", "revoked_at", "created_by", "usage_types"],
  meta: ["key", "value"],
  oauth_states: ["state", "user_id", "code_verifier", "nonce", "redirect_uri", "client_id", "created_at"],
  org_profile_transfer_consents: ["id", "organization_id", "member_id", "teacher_user_id", "teacher_email", "profile_ids_json", "profile_count", "include_crisis_card", "delete_from_teacher", "consent_version", "language", "status", "created_at", "expires_at", "revoked_at", "consumed_at", "executed_by", "legal_basis_type", "legal_basis_reference", "transferred_count", "skipped_count"],
  organization_members: ["id", "organization_id", "user_id", "email", "email_type", "role", "status", "invite_token_hash", "invite_token_expires_at", "invited_by", "data_transfer_state", "joined_at", "removed_at", "created_at"],
  organizations: ["id", "name", "usage_type", "domain", "license_id", "max_teachers", "profiles_per_teacher", "ai_enabled", "ai_supervision_required", "created_at"],
  passkey_challenges: ["challenge_hash", "purpose", "user_id", "expires_at", "created_at"],
  passkey_credentials: ["credential_id", "user_id", "public_key_jwk", "alg", "sign_count", "transports", "created_at", "last_used_at"],
  profile_limit_requests: ["id", "user_id", "requested_count", "reason", "status", "ticket_id", "decided_by", "decided_at", "decision_reason", "created_at"],
  reset_tokens: ["token_hash", "user_id", "expires_at", "created_at"],
  sessions: ["token_hash", "user_id", "expires_at", "created_at"],
  sync_documents: ["user_id", "doc_key", "doc_id", "payload", "version", "updated_at", "updated_by"],
  tickets: ["id", "name", "email", "category", "message", "status", "created_at", "resolved_at"],
  ticket_reply_templates: ["id", "slug", "lang", "title", "body", "active", "created_by", "updated_by", "created_at", "updated_at"],
  users: ["id", "email", "password_hash", "role", "created_at", "email_verified_at", "terms_accepted_at", "terms_version", "parent_guardian_declared_at", "usage_types", "usage_types_updated_at", "profile_limit_override", "profile_limit_grandfathered"],
  vault_meta: ["user_id", "wrapped_key_passphrase", "wrapped_key_recovery", "kdf_params", "vault_schema_version", "version", "created_at", "updated_at", "updated_by"],
  vault_pairing: ["id", "user_id", "payload", "created_at", "expires_at", "claimed_at", "created_by"],
  vault_records: ["user_id", "record_id", "record_type", "ciphertext", "iv", "version", "updated_at", "updated_by", "deleted_at"],
  visitor_day_hashes: ["day", "visitor_hash"],
  visitor_day_summaries: ["day", "unique_visitors"],
  web_block_revisions: ["id", "block_key", "action", "value", "draft_value", "published_value", "status", "actor", "actor_id", "actor_role", "reason", "legal_ack", "terms_version", "created_at"],
  web_page_layout_revisions: ["id", "lang", "page", "action", "layout", "draft_layout", "published_layout", "status", "actor", "actor_id", "actor_role", "reason", "legal_ack", "terms_version", "created_at"],
  web_page_layouts: ["lang", "page", "draft_layout", "published_layout", "status", "legal", "terms_version", "draft_by", "draft_author_id", "published_by", "published_at", "updated_by", "updated_at", "created_at"],
  web_blocks: ["key", "lang", "page", "section", "kind", "label", "selector", "occurrence", "default_value", "draft_value", "published_value", "status", "legal", "terms_version", "draft_by", "draft_author_id", "published_by", "published_at", "decision_reason", "updated_by", "updated_at", "created_at"],
  volunteer_agreements: ["id", "user_id", "doc_version", "language", "document_hash", "accepted_at", "revoked_at", "ip_hash", "status", "decided_at", "decided_by", "decision_reason"],
  volunteer_comms_messages: ["id", "room_key", "thread_id", "author_id", "author_role", "audience_min_role", "body", "hidden_at", "hidden_by", "deleted_at", "created_at"],
  volunteer_comms_reports: ["id", "message_id", "reporter_id", "reason", "status", "resolved_by", "resolved_at", "created_at"],
  volunteer_comms_threads: ["id", "room_key", "title", "author_id", "created_at"],
  volunteer_identity_verifications: ["id", "user_id", "method", "verified_at", "expires_at", "verified_by", "created_at"],
  volunteer_permission_overrides: ["id", "user_id", "permission", "effect", "set_by", "set_at", "cleared_by", "cleared_at"],
  volunteer_roles: ["id", "user_id", "role", "granted_by", "granted_at", "revoked_by", "revoked_at", "revoke_reason"],
  volunteer_training_records: ["id", "user_id", "module", "training_version", "completed_at", "expires_at", "recorded_by", "created_at"],
};

/** Tabulky zavedené jednotlivými verzemi schématu 1–9. */
const LEGACY_TABLES_BY_VERSION = {
  1: ["admin_audit_log"],
  2: ["consent_records", "sync_documents"],
  3: ["feature_flags"],
  4: ["licenses", "license_keys"],
  5: ["call_log_reports"],
  6: ["vault_meta", "vault_records", "vault_pairing", "gdpr_audit",
      "event_daily_summaries"],
  7: ["volunteer_agreements"],
  8: ["volunteer_permission_overrides", "volunteer_comms_threads",
      "volunteer_comms_messages", "volunteer_comms_reports"],
  9: ["license_requests", "organizations", "organization_members",
      "profile_limit_requests"],
};

/**
 * Povinné tabulky/sloupce pro danou user_version. Pro 10–12
 * plné schéma dané verze; pro 0–9 jádro + tabulky zavedené
 * do dané verze (u nich stačí existence tabulky, sloupce
 * doplní migrace serveru — staré sloupce se zpětně přesně
 * rekonstruovat nedají).
 */
export function requiredSchemaForVersion(version) {
  if (version >= 10) {
    const schema = {};
    for (const [table, columns] of Object.entries(REQUIRED_SCHEMA)) {
      if (version === 10 && table.startsWith("ai_safety_")) continue;
      if (version < 14 && table.startsWith("web_block")) continue;
      if (version < 15 && table.startsWith("web_page_layout")) continue;
      if (version < 16 && table === "feature_flag_overrides") continue;
      if (version < 17 && table === "ticket_reply_templates") continue;
      schema[table] = version < 12
        ? columns.filter((col) => col !== "s1_codes")
        : [...columns];
    }
    return schema;
  }
  const schema = {
    events: ["id", "type", "scenario_id", "app_version", "created_at"],
    feedback: ["id", "text", "contact", "publish_consent", "status", "created_at"],
  };
  for (let v = 1; v <= version; v += 1) {
    for (const table of LEGACY_TABLES_BY_VERSION[v] ?? []) {
      schema[table] = [];
    }
  }
  return schema;
}

class UsageError extends Error {}
class RestoreError extends Error {}

const USAGE = [
  "Použití:",
  "  node scripts/backup.mjs [cesta-k-zaloze]",
  "  node scripts/backup.mjs --restore <zaloha> [cilova-db] [--force]",
].join("\n");

/**
 * Striktní parsování argumentů. Vrací { mode, source, target, force }
 * nebo vyhazuje UsageError. Flag nikdy neskončí jako cesta:
 * `--force` smí být jen u obnovy, pozičních argumentů je přesně
 * tolik, kolik režim dovoluje, cesta začínající pomlčkou jen za `--`.
 */
export function parseArgs(argv) {
  const positional = [];
  let restore = false;
  let force = false;
  let onlyPositional = false;
  for (const arg of argv) {
    if (!onlyPositional && arg === "--") {
      onlyPositional = true;
    } else if (!onlyPositional && arg === "--restore") {
      if (restore) throw new UsageError("Flag --restore je uvedený dvakrát.");
      restore = true;
    } else if (!onlyPositional && arg === "--force") {
      if (force) throw new UsageError("Flag --force je uvedený dvakrát.");
      force = true;
    } else if (!onlyPositional && (arg === "--help" || arg === "-h")) {
      throw new UsageError(USAGE);
    } else if (!onlyPositional && arg.startsWith("-") && arg !== "-") {
      throw new UsageError(`Neznámý flag: ${arg}\n${USAGE}`);
    } else {
      positional.push(arg);
    }
  }
  if (restore) {
    if (positional.length < 1 || positional.length > 2) {
      throw new UsageError(
        `Obnova potřebuje zálohu a volitelně cílovou databázi.\n${USAGE}`,
      );
    }
    return {
      mode: "restore",
      source: positional[0],
      target: positional[1] ?? DB_PATH,
      force,
    };
  }
  if (force) {
    throw new UsageError(`Flag --force dává smysl jen s --restore.\n${USAGE}`);
  }
  if (positional.length > 1) {
    throw new UsageError(`Záloha bere nejvýš jednu cestu.\n${USAGE}`);
  }
  return {
    mode: "backup",
    source: DB_PATH,
    target: positional[0] ?? join(DATA_DIR, `maly-zachranar-${today()}.db`),
    force: false,
  };
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function counts(db) {
  const events = db.prepare("SELECT COUNT(*) AS n FROM events").get()?.n ?? 0;
  const feedback = db.prepare("SELECT COUNT(*) AS n FROM feedback").get()?.n ?? 0;
  return { events, feedback };
}

/** SQL literál pro cestu (VACUUM INTO nebere vázané parametry). */
function sqlLiteral(value) {
  return `'${value.replace(/'/g, "''")}'`;
}

/** lstat, nebo null, když cesta neexistuje (i visící symlink vrátí stat). */
function lstatOrNull(path) {
  try {
    return lstatSync(path);
  } catch (err) {
    if (err?.code === "ENOENT" || err?.code === "ENOTDIR") return null;
    throw err;
  }
}

/**
 * Jsou to dva názvy téhož souboru? Porovná absolutní cestu,
 * realpath (symlinky) i dev+ino (hardlinky). Neexistující cesta
 * se porovná jen podle absolutního tvaru.
 */
function isSameFile(a, b) {
  if (resolve(a) === resolve(b)) return true;
  try {
    if (realpathSync(a) === realpathSync(b)) return true;
  } catch {
    // Aspoň jedna cesta neexistuje — rozhodne stat níže.
  }
  try {
    const sa = statSync(a);
    const sb = statSync(b);
    return sa.dev === sb.dev && sa.ino === sb.ino;
  } catch {
    return false;
  }
}

function fsyncFile(path) {
  const fd = openSync(path, "r");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

/** fsync adresáře, aby rename přežil pád systému (best-effort). */
function fsyncDir(dir) {
  try {
    const fd = openSync(dir, "r");
    try {
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
  } catch {
    // Některé filesystémy fsync adresáře neumí — rename platí i tak.
  }
}

/**
 * Ověří soubor jako databázi téhle aplikace, aniž by ho měnil:
 * SQLite hlavička, integrity_check = ok, jádrové schéma,
 * user_version v rozsahu 0..KNOWN_SCHEMA_VERSION. Vrací počty
 * řádků; při jakémkoli problému vyhazuje RestoreError s důvodem.
 */
function verifyDatabase(path, label) {
  let header;
  try {
    const fd = openSync(path, "r");
    try {
      header = Buffer.alloc(16);
      const read = readSync(fd, header, 0, 16, 0);
      header = header.subarray(0, read);
    } finally {
      closeSync(fd);
    }
  } catch (err) {
    throw new RestoreError(`${label} nejde přečíst: ${path} (${err.message})`);
  }
  if (header.toString("latin1") !== "SQLite format 3\0") {
    throw new RestoreError(`${label} není SQLite databáze: ${path}`);
  }
  let db;
  try {
    db = new DatabaseSync(path, { readOnly: true });
  } catch (err) {
    throw new RestoreError(`${label} nejde otevřít: ${path} (${err.message})`);
  }
  try {
    const integrity = db.prepare("PRAGMA integrity_check").all();
    const verdicts = integrity.map((row) => Object.values(row)[0]);
    if (verdicts.length !== 1 || verdicts[0] !== "ok") {
      throw new RestoreError(
        `${label} neprošla kontrolou integrity (integrity_check): ${path} — ${verdicts.slice(0, 3).join("; ")}`,
      );
    }
    const fk = db.prepare("PRAGMA foreign_key_check").all();
    if (fk.length > 0) {
      throw new RestoreError(
        `${label} má porušené cizí klíče (foreign_key_check, ${fk.length} řádků): ${path}`,
      );
    }
    const version = Number(
      db.prepare("PRAGMA user_version").get()?.user_version ?? 0,
    );
    if (!Number.isInteger(version) || version < 0 || version > KNOWN_SCHEMA_VERSION) {
      throw new RestoreError(
        `${label} má user_version ${version}, tenhle kód zná nejvýš ${KNOWN_SCHEMA_VERSION} — obnovu odmítám, ať novější databázi nepřepíše starší kód: ${path}`,
      );
    }
    for (const [table, columns] of Object.entries(requiredSchemaForVersion(version))) {
      const present = db
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .map((row) => row.name);
      if (present.length === 0) {
        throw new RestoreError(
          `${label} (schéma ${version}) nemá tabulku ${table} — není to úplná databáze téhle aplikace, obnovu odmítám: ${path}`,
        );
      }
      const missing = columns.filter((col) => !present.includes(col));
      if (missing.length > 0) {
        throw new RestoreError(
          `${label} (schéma ${version}): tabulce ${table} chybí sloupce ${missing.join(", ")}: ${path}`,
        );
      }
    }
    return { ...counts(db), userVersion: version };
  } catch (err) {
    if (err instanceof RestoreError) throw err;
    throw new RestoreError(`${label} nejde ověřit: ${path} (${err.message})`);
  } finally {
    db.close();
  }
}

/**
 * Konzistentní kopie databáze `source` do nového souboru `temp`
 * přes VACUUM INTO (včetně WAL transakcí zdroje). `temp` nesmí
 * existovat. Výsledek se ověří a nastaví se mu práva 0600
 * (databáze obsahuje e-maily a tokeny).
 */
function vacuumCopy(source, temp, label) {
  const db = new DatabaseSync(source, { readOnly: true });
  try {
    db.exec(`VACUUM INTO ${sqlLiteral(temp)}`);
  } catch (err) {
    throw new RestoreError(`${label} se nepodařilo zkopírovat: ${err.message}`);
  } finally {
    db.close();
  }
  chmodSync(temp, 0o600);
  fsyncFile(temp);
  return verifyDatabase(temp, label);
}

/** Jedinečný dočasný adresář vedle cíle (stejný filesystém = atomický rename). */
function tempDirBeside(target) {
  const dir = dirname(resolve(target));
  mkdirSync(dir, { recursive: true });
  return mkdtempSync(join(dir, `.${basename(target)}.tmp-`));
}

/** P2-09: stará záloha projde jen s výslovným varováním, ne tiše. */
function warnLegacySchema(info, label) {
  if (info.userVersion < KNOWN_SCHEMA_VERSION) {
    console.log(
      `Pozor: ${label} má schéma ${info.userVersion} (aktuální je ${KNOWN_SCHEMA_VERSION}). ` +
      "Po obnově server při startu provede migraci; ověřte prosím, že jde o očekávanou starou zálohu.",
    );
  }
}

function backup(target) {
  const sourceStat = lstatOrNull(DB_PATH);
  if (!sourceStat) {
    throw new RestoreError(`Databáze neexistuje: ${DB_PATH}`);
  }
  if (isSameFile(DB_PATH, target)) {
    throw new RestoreError(
      `Cíl zálohy je samotná databáze (${target}) — záloha musí být jiný soubor.`,
    );
  }
  if (lstatOrNull(target)) {
    throw new RestoreError(
      `Záloha už existuje: ${target} — smažte ji, nebo zadejte jinou cestu.`,
    );
  }
  warnLegacySchema(verifyDatabase(DB_PATH, "Databáze"), "databáze");
  const tmpDir = tempDirBeside(target);
  try {
    const temp = join(tmpDir, "backup.db");
    const info = vacuumCopy(DB_PATH, temp, "Záloha");
    // link místo rename: když cíl mezitím vznikl, selže místo přepsání.
    try {
      linkSync(temp, target);
    } catch (err) {
      if (err?.code === "EEXIST") {
        throw new RestoreError(`Záloha už existuje: ${target}`);
      }
      throw err;
    }
    fsyncDir(dirname(resolve(target)));
    console.log(`Záloha hotová: ${target}`);
    console.log(`Událostí: ${info.events}, podnětů: ${info.feedback}`);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Záloha dosavadního cíle před přepsáním: bajtová kopie hlavního
 * souboru i -wal/-shm (i poškozený cíl se zachová tak, jak byl).
 * Vrací cestu zálohy, nebo null, když cíl ani sidecary neexistují.
 */
function backupExistingTarget(target) {
  const parts = ["", "-wal", "-shm"].filter((suffix) =>
    lstatOrNull(`${target}${suffix}`),
  );
  if (parts.length === 0) return null;
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace("T", "-")
    .slice(0, 15);
  const backupPath = `${target}.pred-obnovou-${stamp}-${randomUUID().slice(0, 8)}.db`;
  for (const suffix of parts) {
    copyFileSync(`${target}${suffix}`, `${backupPath}${suffix}`);
    chmodSync(`${backupPath}${suffix}`, 0o600);
    fsyncFile(`${backupPath}${suffix}`);
  }
  fsyncDir(dirname(resolve(target)));
  return backupPath;
}

function restore(source, target, force) {
  // 1) Zdroj: existuje, je to běžný soubor, není to cíl.
  const sourceStat = lstatOrNull(source);
  if (!sourceStat) {
    throw new RestoreError(`Záloha neexistuje: ${source}`);
  }
  let sourceRealStat;
  try {
    sourceRealStat = statSync(source);
  } catch (err) {
    throw new RestoreError(`Záloha nejde přečíst: ${source} (${err.message})`);
  }
  if (!sourceRealStat.isFile()) {
    throw new RestoreError(`Záloha není běžný soubor: ${source}`);
  }
  if (isSameFile(source, target)) {
    throw new RestoreError(
      `Zdroj a cíl obnovy jsou tentýž soubor (${source} = ${target}) — obnova odmítnuta, nic se nezměnilo.`,
    );
  }
  // 2) Cíl: symlink ani adresář se nepřepisuje; existující cíl
  //    (včetně osamělých -wal/-shm) vyžaduje --force.
  const targetStat = lstatOrNull(target);
  if (targetStat?.isSymbolicLink()) {
    throw new RestoreError(
      `Cíl obnovy je symlink: ${target} — obnovte přímo do souboru, na který odkazuje, nebo symlink odstraňte.`,
    );
  }
  if (targetStat && !targetStat.isFile()) {
    throw new RestoreError(`Cíl obnovy není běžný soubor: ${target}`);
  }
  const targetExists =
    targetStat !== null ||
    lstatOrNull(`${target}-wal`) !== null ||
    lstatOrNull(`${target}-shm`) !== null;
  if (targetExists && !force) {
    throw new RestoreError(
      `Cíl už existuje: ${target} — obnova by ho přepsala. Použij --force, nebo jiný cíl.`,
    );
  }
  // 3) Ověřit zdroj DŘÍV, než se sáhne na cíl.
  warnLegacySchema(verifyDatabase(source, "Záloha"), "záloha");

  const tmpDir = tempDirBeside(target);
  const aside = [];
  let preBackup = null;
  try {
    // 4) Konzistentní kopie zdroje (vč. jeho WAL) do temp souboru
    //    vedle cíle + ověření kopie.
    const temp = join(tmpDir, "restore.db");
    const info = vacuumCopy(source, temp, "Obnovená databáze");
    // 5) Záloha dosavadního cíle (chyba tady = cíl nedotčený).
    if (targetExists) {
      preBackup = backupExistingTarget(target);
    }
    // 6) Stale -wal/-shm odsunout stranou (ne mazat), ať je nová
    //    databáze nikdy neuvidí a při chybě jdou vrátit.
    for (const suffix of ["-wal", "-shm"]) {
      const sidecar = `${target}${suffix}`;
      if (lstatOrNull(sidecar)) {
        const asidePath = join(tmpDir, `stale${suffix}`);
        renameSync(sidecar, asidePath);
        aside.push({ from: sidecar, asidePath });
      }
    }
    // 7) Atomický rename temp → cíl.
    try {
      renameSync(temp, target);
    } catch (err) {
      // Vrátit sidecary zpět; hlavní soubor cíle se nezměnil.
      for (const { from, asidePath } of aside) {
        try {
          renameSync(asidePath, from);
        } catch {
          // Záloha cíle z kroku 5 existuje, cesta se vypíše níže.
        }
      }
      aside.length = 0;
      throw new RestoreError(
        `Obnova selhala při nahrazení cíle (${err.message}); původní databáze zůstala na místě.` +
          (preBackup ? ` Její záloha: ${preBackup}` : ""),
      );
    }
    fsyncDir(dirname(resolve(target)));
    // 8) Ověřit, co je teď na cíli. Když to nesedí, vrátit původní.
    let verified;
    try {
      verified = verifyDatabase(target, "Obnovená databáze");
      if (verified.events !== info.events || verified.feedback !== info.feedback) {
        throw new RestoreError(
          "Počty řádků po obnově nesedí s ověřenou kopií zdroje.",
        );
      }
    } catch (err) {
      rollback(target, preBackup, aside, tmpDir);
      throw new RestoreError(
        `Obnova se neověřila (${err.message}); původní databáze byla vrácena zpět.` +
          (preBackup ? ` Její záloha: ${preBackup}` : ""),
      );
    }
    console.log(`Obnova hotová: ${target}`);
    console.log(`Událostí: ${verified.events}, podnětů: ${verified.feedback}`);
    if (preBackup) {
      console.log(`Záloha předchozí databáze: ${preBackup}`);
    }
  } finally {
    // Temp adresář vč. odsunutých stale sidecarů; po úspěchu už
    // nejsou potřeba (původní stav drží záloha z kroku 5).
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Vrátí původní cíl ze zálohy po neúspěšném ověření obnovené DB:
 * vadný nový soubor se odsuneme do temp adresáře, záloha se
 * zkopíruje zpět přes temp + rename a sidecary se vrátí.
 * Best-effort: když ani to nejde, záloha zůstává na disku a její
 * cesta je v chybové hlášce volajícího.
 */
function rollback(target, preBackup, aside, tmpDir) {
  try {
    if (lstatOrNull(target)) {
      renameSync(target, join(tmpDir, "failed-restore.db"));
    }
    if (preBackup && existsSync(preBackup)) {
      const temp = join(tmpDir, "rollback.db");
      copyFileSync(preBackup, temp);
      chmodSync(temp, 0o600);
      fsyncFile(temp);
      renameSync(temp, target);
    }
    for (const { from, asidePath } of aside) {
      if (existsSync(asidePath)) renameSync(asidePath, from);
    }
    aside.length = 0;
    fsyncDir(dirname(resolve(target)));
  } catch {
    // Záloha preBackup zůstává; operátor ji může obnovit ručně.
  }
}

function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (err) {
    if (err instanceof UsageError) {
      console.error(err.message);
      process.exit(2);
    }
    throw err;
  }
  try {
    if (parsed.mode === "restore") {
      restore(parsed.source, parsed.target, parsed.force);
    } else {
      backup(parsed.target);
    }
  } catch (err) {
    console.error(`Chyba: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

// Spustit jen jako skript, ne při importu z testů.
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
