/**
 * Bezplatné licence Bezpečně se Samem (1.19.0).
 *
 * Jeden licenční model podle Synthesis kontraktu: rozdíl mezi
 * produkty řeší product_id a entitlementy, ne druhý systém.
 * Všechny edice jsou zdarma (0 Kč): COMMUNITY pro rodiče a
 * veřejnost bez expirace, GRANTED_PARTNER pro školy (kind=school)
 * a sponzory (kind=sponsor). COMMERCIAL se zatím nepoužívá.
 * Licence je podepsaný token (Ed25519), který aplikace ověří
 * offline veřejným klíčem; server navíc zná zneplatnění
 * (revoked_at) a expiraci včetně 30denní grace lhůty. Po grace
 * se nedestruktivně vrací COMMUNITY — data dětí se nikdy mažou
 * a bezpečnostní obsah se nikdy nepaywalluje.
 *
 * Entitlement sam.safety_exit sám o sobě nic nezapíná: nadřazený
 * je globální přepínač SAFETY_EXIT (server/featureFlags.mjs,
 * výchozí vypnutý) a po něm rodičovské povolení za PINem.
 *
 * Podpisový klíč: privátní Ed25519 klíč z prostředí
 * LICENSE_PRIVATE_KEY (PEM), jinak se při prvním startu
 * vygeneruje a uloží do tabulky license_keys v databázi serveru.
 * Záloha databáze pak obsahuje i podpisový klíč a musí se
 * chránit stejně jako .env; pro produkci je vhodnější env.
 * Privátní klíč se nikdy nevrací žádným endpointem — veřejný
 * klíč vydává GET /api/licenses/public-key jako JWK.
 */
import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomUUID,
  sign,
  verify,
} from "node:crypto";
import { isValidEmail } from "./auth.mjs";
import { normalizeUsageTypes, parseUsageTypes } from "./usageTypes.mjs";

export const LICENSE_PRODUCT_ID = "BEZPECNE_SE_SAMEM";
export const LICENSE_EDITIONS = ["COMMUNITY", "GRANTED_PARTNER"];
export const LICENSE_KINDS = ["school", "sponsor"];
/** Grace lhůta po expiraci partnera: entitlementy ještě platí. */
export const LICENSE_GRACE_DAYS = 30;

const CORE_ENTITLEMENTS = ["sam.training.core"];

/**
 * Entitlementy podle edice a druhu partnera. COMMUNITY má jen
 * jádro tréninku, škola navíc školní režim, tiskové balíčky a
 * (podmíněný) safety exit, sponzor jen branding partnera.
 */
export function entitlementsFor(edition, kind) {
  if (edition === "GRANTED_PARTNER" && kind === "school") {
    return [...CORE_ENTITLEMENTS, "sam.school.mode", "sam.print.pack", "sam.safety_exit"];
  }
  if (edition === "GRANTED_PARTNER" && kind === "sponsor") {
    return [...CORE_ENTITLEMENTS, "branding.partner"];
  }
  return [...CORE_ENTITLEMENTS];
}

export function createLicenseTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS licenses (
      license_id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      edition TEXT NOT NULL CHECK (edition IN ('COMMUNITY', 'GRANTED_PARTNER')),
      kind TEXT CHECK (kind IS NULL OR kind IN ('school', 'sponsor')),
      holder_name TEXT NOT NULL,
      holder_email TEXT,
      entitlements TEXT NOT NULL,
      issued_at TEXT NOT NULL,
      expires_at TEXT,
      revoked_at TEXT,
      created_by TEXT,
      usage_types TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_licenses_issued ON licenses(issued_at);
    CREATE TABLE IF NOT EXISTS license_keys (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      private_key_pem TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  const licCols = new Set(db.prepare("PRAGMA table_info(licenses)").all().map((c) => c.name));
  if (!licCols.has("usage_types")) db.exec("ALTER TABLE licenses ADD COLUMN usage_types TEXT");
  // Klíč připravit hned při startu, aby byl veřejný klíč stabilní
  // a případná chyba konfigurace vidět v logu. Chyba klíče nesmí
  // shodit celý backend (účty, synchronizace): licenční endpointy
  // pak poctivě vrátí 500 a COMMUNITY jádro běží dál bez licence.
  try {
    licenseKeyPair(db);
  } catch {
    console.warn("Licence: podpisový klíč není použitelný, licenční endpointy vrátí chybu.");
  }
}

// Klíčový pár se drží v paměti procesu; databáze/env je zdroj
// pravdy při startu. Cache je per databáze (testy mají vlastní).
const keyPairCache = new WeakMap();

function parseEd25519PrivateKey(pem) {
  const key = createPrivateKey(pem);
  if (key.asymmetricKeyType !== "ed25519") {
    throw new Error("LICENSE_PRIVATE_KEY není Ed25519 klíč.");
  }
  return key;
}

function licenseKeyPair(db) {
  const cached = keyPairCache.get(db);
  if (cached) return cached;
  let privateKey;
  const envPem = process.env.LICENSE_PRIVATE_KEY ?? "";
  if (envPem.trim() !== "") {
    // V .env bývá PEM na jednom řádku s doslovnými \n.
    const pem = envPem.includes("\n") ? envPem : envPem.replace(/\\n/g, "\n");
    // Neplatný env klíč je chyba konfigurace: nikdy tiše
    // negenerovat náhradní, zneplatnil by vydané tokeny.
    privateKey = parseEd25519PrivateKey(pem);
  } else {
    const row = db.prepare("SELECT private_key_pem FROM license_keys WHERE id = 1").get();
    if (row) {
      // Poškozený uložený klíč taky nepřepisovat novým — vydané
      // tokeny by přestaly platit bez vědomí admina.
      privateKey = parseEd25519PrivateKey(row.private_key_pem);
    } else {
      const generated = generateKeyPairSync("ed25519");
      const pem = generated.privateKey.export({ type: "pkcs8", format: "pem" });
      // OR IGNORE + zpětné čtení: kdyby mezitím klíč uložil jiný
      // proces nad stejnou databází, použije se ten uložený.
      db.prepare("INSERT OR IGNORE INTO license_keys (id, private_key_pem) VALUES (1, ?)").run(pem);
      const stored = db.prepare("SELECT private_key_pem FROM license_keys WHERE id = 1").get();
      privateKey = parseEd25519PrivateKey(stored.private_key_pem);
    }
  }
  const pair = { privateKey, publicKey: createPublicKey(privateKey) };
  keyPairCache.set(db, pair);
  return pair;
}

/** Veřejný klíč jako JWK pro offline ověření v aplikaci. */
export function getLicensePublicKeyJwk(db) {
  return licenseKeyPair(db).publicKey.export({ format: "jwk" });
}

function rowToLicense(row) {
  if (!row) return null;
  let entitlements = [...CORE_ENTITLEMENTS];
  try {
    const parsed = JSON.parse(row.entitlements);
    if (Array.isArray(parsed) && parsed.every((e) => typeof e === "string")) {
      entitlements = parsed;
    }
  } catch {
    // Poškozený JSON v DB: bezpečný návrat na jádro, ne pád.
  }
  return {
    licenseId: row.license_id,
    productId: row.product_id,
    edition: row.edition,
    kind: row.kind,
    holderName: row.holder_name,
    holderEmail: row.holder_email,
    usageTypes: parseUsageTypes(row.usage_types),
    entitlements,
    issuedAt: row.issued_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    createdBy: row.created_by,
  };
}

export function listLicenses(db) {
  return db
    .prepare("SELECT * FROM licenses ORDER BY issued_at DESC, license_id DESC")
    .all()
    .map(rowToLicense);
}

export function getLicense(db, licenseId) {
  return rowToLicense(
    db.prepare("SELECT * FROM licenses WHERE license_id = ?").get(String(licenseId)),
  );
}

/**
 * Validace vstupu pro vydání licence (jen admin endpoint).
 * Vrací { error } s českou zprávou, nebo normalizované hodnoty.
 * COMMUNITY nikdy neexpiruje a nemá druh partnera; partner má
 * výchozí expiraci +1 rok. Expirace v minulosti se adminovi
 * nezakazuje (např. zpětné vydání), ověření ji vyhodnotí jako
 * grace/expired podle skutečného data.
 */
export function validateLicenseInput(body, now = new Date()) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Neplatný požadavek." };
  }
  const { edition } = body;
  if (!LICENSE_EDITIONS.includes(edition)) {
    return { error: "edition musí být COMMUNITY nebo GRANTED_PARTNER." };
  }
  let kind = body.kind ?? null;
  if (edition === "COMMUNITY") {
    if (kind !== null) return { error: "Komunitní licence nemá druh partnera (kind)." };
  } else if (!LICENSE_KINDS.includes(kind)) {
    return { error: "kind musí být school nebo sponsor." };
  }
  if (typeof body.holderName !== "string" || body.holderName.trim() === "" || body.holderName.trim().length > 200) {
    return { error: "holderName je povinné jméno držitele (1–200 znaků)." };
  }
  const holderName = body.holderName.trim();
  let holderEmail = null;
  if (body.holderEmail !== undefined && body.holderEmail !== null && body.holderEmail !== "") {
    if (typeof body.holderEmail !== "string" || body.holderEmail.trim().length > 254 || !isValidEmail(body.holderEmail.trim())) {
      return { error: "Neplatná e-mailová adresa držitele." };
    }
    holderEmail = body.holderEmail.trim();
  }
  let expiresAt = null;
  if (edition === "COMMUNITY") {
    if (body.expiresAt !== undefined && body.expiresAt !== null) {
      return { error: "Komunitní licence neexpiruje, expiresAt se neuvádí." };
    }
  } else if (body.expiresAt !== undefined && body.expiresAt !== null) {
    const parsed = typeof body.expiresAt === "string" ? new Date(body.expiresAt) : new Date(NaN);
    if (Number.isNaN(parsed.getTime())) {
      return { error: "expiresAt musí být platné datum." };
    }
    expiresAt = parsed.toISOString();
  } else {
    const plusYear = new Date(now);
    plusYear.setUTCFullYear(plusYear.getUTCFullYear() + 1);
    expiresAt = plusYear.toISOString();
  }
  let usageTypes = null;
  if (body.usageTypes !== undefined && body.usageTypes !== null) {
    usageTypes = normalizeUsageTypes(body.usageTypes);
    if (!usageTypes) return { error: "usageTypes musí být pole známých způsobů užívání." };
  }
  return { edition, kind, holderName, holderEmail, expiresAt, usageTypes };
}

/**
 * Vydání licence: záznam do DB + podepsaný token pro držitele.
 * Token nese jen minimum podle Synthesis kontraktu (držitel ano,
 * e-mail držitele ne). Podpis je Ed25519 nad base64url segmentem
 * payloadu, stejně jako u JWT signing inputu.
 */
export function issueLicense(db, input, createdBy, now = new Date()) {
  // Klíč ověřit před zápisem: licence bez tokenu nemá vzniknout.
  const { privateKey } = licenseKeyPair(db);
  const licenseId = `SYN-SAM-LICENSE-${randomUUID()}`;
  const entitlements = entitlementsFor(input.edition, input.kind);
  const issuedAt = now.toISOString();
  db.prepare(
    `INSERT INTO licenses
       (license_id, product_id, edition, kind, holder_name, holder_email,
        entitlements, issued_at, expires_at, revoked_at, created_by, usage_types)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
  ).run(
    licenseId,
    LICENSE_PRODUCT_ID,
    input.edition,
    input.kind,
    input.holderName,
    input.holderEmail,
    JSON.stringify(entitlements),
    issuedAt,
    input.expiresAt ?? null,
    createdBy ?? null,
    // Evidence způsobu užívání: výslovná, nebo z účtu držitele.
    input.usageTypes ? JSON.stringify(input.usageTypes)
      : input.holderEmail
        ? (db.prepare("SELECT usage_types AS u FROM users WHERE email = ?").get(String(input.holderEmail).toLowerCase())?.u ?? null)
        : null,
  );
  const payload = {
    license_id: licenseId,
    instance_id: null,
    product_id: LICENSE_PRODUCT_ID,
    edition: input.edition,
    kind: input.kind,
    holder: input.holderName,
    usage_types: input.usageTypes ?? null,
    entitlements,
    issued_at: issuedAt,
    expires_at: input.expiresAt ?? null,
  };
  const payloadSegment = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = sign(null, Buffer.from(payloadSegment, "utf8"), privateKey);
  const token = `${payloadSegment}.${signature.toString("base64url")}`;
  return { license: getLicense(db, licenseId), token };
}

/**
 * Zneplatnění licence. Idempotentní: opakované zneplatnění vrátí
 * původní záznam s alreadyRevoked=true a audit se nezapisuje
 * dvakrát. Neexistující licence vrací null.
 */
export function revokeLicense(db, licenseId, now = new Date()) {
  const existing = getLicense(db, licenseId);
  if (!existing) return null;
  if (existing.revokedAt) return { license: existing, alreadyRevoked: true };
  db.prepare("UPDATE licenses SET revoked_at = ? WHERE license_id = ? AND revoked_at IS NULL")
    .run(now.toISOString(), existing.licenseId);
  return { license: getLicense(db, existing.licenseId), alreadyRevoked: false };
}

function downgrade(status, expiresAt = null) {
  return { status, edition: "COMMUNITY", entitlements: [...CORE_ENTITLEMENTS], expiresAt };
}

/**
 * Ověření tokenu na serveru. Podpis i shoda s databází musí
 * sedět; databáze je autorita pro zneplatnění, expiraci a
 * entitlementy. Neznámá (byť správně podepsaná) licence je
 * invalid — server nemůže potvrdit, že nebyla zneplatněná.
 * Výsledek nikdy nenese osobní údaje držitele.
 * Stavy: valid | grace (30 dní po expiraci, entitlementy platí)
 * | expired | revoked | invalid (poslední tři jen jádro).
 */
export function verifyLicenseToken(db, token, now = new Date()) {
  if (typeof token !== "string" || token.length === 0 || token.length > 4096) {
    return downgrade("invalid");
  }
  const parts = token.split(".");
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]+$/.test(parts[1])) {
    return downgrade("invalid");
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  } catch {
    return downgrade("invalid");
  }
  if (
    !payload || typeof payload !== "object" ||
    typeof payload.license_id !== "string" ||
    payload.product_id !== LICENSE_PRODUCT_ID ||
    !LICENSE_EDITIONS.includes(payload.edition) ||
    !(payload.kind === null || LICENSE_KINDS.includes(payload.kind)) ||
    !Array.isArray(payload.entitlements) ||
    !payload.entitlements.every((e) => typeof e === "string")
  ) {
    return downgrade("invalid");
  }
  const signature = Buffer.from(parts[1], "base64url");
  // Nepoužitelný klíč serveru není chyba tokenu: chyba se
  // propaguje, endpoint vrátí 500 a klient si nechá offline
  // výsledek, místo aby všichni spadli na COMMUNITY.
  const { publicKey } = licenseKeyPair(db);
  let signatureOk = false;
  try {
    signatureOk = signature.length === 64 &&
      verify(null, Buffer.from(parts[0], "utf8"), publicKey, signature);
  } catch {
    return downgrade("invalid");
  }
  if (!signatureOk) return downgrade("invalid");

  const license = getLicense(db, payload.license_id);
  if (!license || license.productId !== LICENSE_PRODUCT_ID) return downgrade("invalid");
  // Payload musí odpovídat záznamu; jinak token nepatří k této DB.
  if (
    license.edition !== payload.edition ||
    license.kind !== payload.kind ||
    license.expiresAt !== (payload.expires_at ?? null) ||
    JSON.stringify(license.entitlements) !== JSON.stringify(payload.entitlements)
  ) {
    return downgrade("invalid");
  }
  if (license.revokedAt) return downgrade("revoked", license.expiresAt);
  if (!license.expiresAt) {
    return { status: "valid", edition: license.edition, entitlements: license.entitlements, expiresAt: null };
  }
  const expiresMs = new Date(license.expiresAt).getTime();
  const nowMs = now.getTime();
  if (nowMs <= expiresMs) {
    return { status: "valid", edition: license.edition, entitlements: license.entitlements, expiresAt: license.expiresAt };
  }
  if (nowMs <= expiresMs + LICENSE_GRACE_DAYS * 24 * 60 * 60 * 1000) {
    return { status: "grace", edition: license.edition, entitlements: license.entitlements, expiresAt: license.expiresAt };
  }
  return downgrade("expired", license.expiresAt);
}
