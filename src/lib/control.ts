/**
 * Synthesis Control (1.19.0) — klientská vrstva univerzální
 * služby licencí a přepínačů funkcí pro všechny aplikace Synthesis.
 *
 * Při prvním online startu si instalace sama a zdarma aktivuje
 * pseudonymní COMMUNITY klíč: server dostane jen náhodné UUID
 * instalace, verzi aplikace a platformu. Žádné údaje dítěte,
 * žádná poloha, žádný účet. Země (CZ/SK) se posílá jen tehdy,
 * když ji rodič výslovně zvolil na stránce Licence
 * (countryChosen) — výchozí země v nastavení skutečného volání
 * výslovná volba není a nikdy se sama neposílá.
 *
 * Zásady:
 * - Základní funkce se tímto nikdy neblokují. Když Control není
 *   nasazený (404), server neodpovídá nebo je zařízení offline,
 *   aplikace běží jako dosud a dítěti se žádná chyba neukazuje.
 * - Heartbeat nejvýš jednou za 24 hodin, nebo při změně verze
 *   aplikace (force jen z výslovné akce rodiče v nastavení).
 * - Přepínače funkcí z odpovědi Controlu mají přednost před
 *   /api/features a ukládají se do stejné mezipaměti
 *   (mz_feature_flags), jen známé klíče.
 * - Rodič může vše vypnout (opt-out): pak se nic neposílá ani
 *   negeneruje a klíč jde smazat i na serveru.
 *
 * Služba běží na vlastní subdoméně https://control.tatovacesta.cz
 * (CONTROL_BASE_URL, přepsatelná parametrem pro testy), cesty
 * /v1/installations/... bez prefixu. S adresou backendu Sama
 * (settings.ai.apiBase) nesouvisí.
 */
import { loadLocalUsageTypes } from "./usageTypes";
import { APP_VERSION } from "../data/version";
import { DEFAULT_FEATURE_FLAGS, expireSensitiveFlags, type FeatureFlagKey } from "./featureFlags";
import { fetchOrNetworkError } from "./serverAi";
import { clientPlatform } from "./androidShell";

export const CONTROL_PRODUCT_ID = "BEZPECNE_SE_SAMEM";
/** Výchozí adresa služby Synthesis Control (vlastní subdoména). */
export const CONTROL_BASE_URL = "https://control.tatovacesta.cz";
export const CONTROL_INSTALLATION_KEY = "mz_control_installation";
export const CONTROL_LICENSE_KEY_KEY = "mz_control_license_key";
export const CONTROL_LICENSE_KEY = "mz_control_license";
export const CONTROL_OPT_OUT_KEY = "mz_control_opt_out";
/** Stejná mezipaměť přepínačů jako lib/featureFlags. */
const FEATURE_FLAGS_CACHE_KEY = "mz_feature_flags";
export const CONTROL_HEARTBEAT_INTERVAL_MS = 24 * 60 * 60 * 1000;

export type ControlCountry = "CZ" | "SK";

export interface ControlLicenseMeta {
  licenseId: string | null;
  edition: string | null;
  entitlements: string[];
  /** Stav ze serveru (např. "active", "revoked"); null = neznámý. */
  status: string | null;
  issuedAt: string | null;
  lastSyncAt: string | null;
  /** Verze aplikace při posledním úspěšném spojení. */
  appVersion: string | null;
  /** Výslovně zvolená země rodičem; bez volby null. */
  country: ControlCountry | null;
  /** true jen po výslovné volbě země na stránce Licence. */
  countryChosen: boolean;
  publicKeyJwk: JsonWebKey | null;
  /**
   * Přepínače z posledního spojení s Controlem. Drží se i tady,
   * aby je /api/features nepřepsalo v sdílené mezipaměti
   * mz_feature_flags — přednost Controlu platí i mezi heartbeaty.
   */
  features: Record<FeatureFlagKey, boolean> | null;
  /** Kdy byly přepínače naposledy ověřeny u Controlu (QA-001 TTL). */
  featuresUpdatedAt: string | null;
}

export interface ControlSyncResult {
  status: string | null;
  license: ControlLicenseMeta;
  /**
   * Přepínače funkcí z Controlu (z odpovědi, nebo z mezipaměti
   * při throttlingu). null = Control teď nerozhoduje (offline,
   * nenasazený, zneplatněný) a platí /api/features jako dosud.
   */
  features: Record<FeatureFlagKey, boolean> | null;
  /** true = požadavek se kvůli throttlingu vůbec neposlal. */
  throttled: boolean;
}

function storageGet(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    /* uložení není povinné, aplikace běží dál */
  }
}

function storageRemove(key: string): void {
  try {
    globalThis.localStorage?.removeItem(key);
  } catch {
    /* úložiště nedostupné */
  }
}

export function isControlOptOut(): boolean {
  return storageGet(CONTROL_OPT_OUT_KEY) === "1";
}

/**
 * Zapne/vypne opt-out. Samotné vypnutí klíče na serveru řeší
 * deleteControlInstallation — pořadí v UI: nejdřív DELETE
 * (potřebuje uložený klíč), pak opt-out.
 */
export function setControlOptOut(optOut: boolean): void {
  if (optOut) storageSet(CONTROL_OPT_OUT_KEY, "1");
  else storageRemove(CONTROL_OPT_OUT_KEY);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function newUuid(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Pseudonymní ID této instalace (UUID). Vygeneruje se jednou a
 * drží v zařízení; neobsahuje žádné údaje dítěte ani polohu.
 * Při opt-outu vrací null a nic negeneruje.
 */
export function controlInstallationId(): string | null {
  if (isControlOptOut()) return null;
  const existing = storageGet(CONTROL_INSTALLATION_KEY);
  if (existing && UUID_RE.test(existing)) return existing;
  const id = newUuid();
  storageSet(CONTROL_INSTALLATION_KEY, id);
  return id;
}

function emptyMeta(): ControlLicenseMeta {
  return {
    licenseId: null,
    edition: null,
    entitlements: [],
    status: null,
    issuedAt: null,
    lastSyncAt: null,
    appVersion: null,
    country: null,
    countryChosen: false,
    publicKeyJwk: null,
    features: null,
    featuresUpdatedAt: null,
  };
}

/** Uložená metadata klíče instalace; null, když zatím žádná nejsou. */
export function loadControlLicense(): ControlLicenseMeta | null {
  const raw = storageGet(CONTROL_LICENSE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ControlLicenseMeta> | null;
    if (!parsed || typeof parsed !== "object") return null;
    const meta = { ...emptyMeta(), ...parsed };
    meta.country = meta.country === "CZ" || meta.country === "SK" ? meta.country : null;
    meta.countryChosen = meta.countryChosen === true && meta.country !== null;
    if (!meta.countryChosen) meta.country = null;
    meta.features = normalizeControlFeatures(meta.features);
    meta.featuresUpdatedAt =
      typeof meta.featuresUpdatedAt === "string" ? meta.featuresUpdatedAt : null;
    meta.entitlements = Array.isArray(meta.entitlements)
      ? meta.entitlements.filter((e): e is string => typeof e === "string")
      : [];
    return meta;
  } catch {
    return null;
  }
}

function saveControlLicense(meta: ControlLicenseMeta): void {
  storageSet(CONTROL_LICENSE_KEY, JSON.stringify(meta));
}

export function loadControlLicenseKey(): string | null {
  const key = storageGet(CONTROL_LICENSE_KEY_KEY);
  return key && key.length > 0 ? key : null;
}

/**
 * Výslovná volba země rodičem (stránka Licence). null = Neuvedeno:
 * země se dál neposílá. Volba se ukládá do metadat i před první
 * aktivací, aby se při ní mohla poslat.
 */
export function setControlCountry(country: ControlCountry | null): ControlLicenseMeta {
  const meta = loadControlLicense() ?? emptyMeta();
  meta.country = country;
  meta.countryChosen = country !== null;
  saveControlLicense(meta);
  return meta;
}

/**
 * Normalizace přepínačů z odpovědi Controlu. Snáší tvar
 * {safetyExit: true, ...}, {flags: {...}}, {flags: [{key, enabled}]}
 * i pole [{key, enabled}]. Berou se jen známé klíče s boolean
 * hodnotou; chybějící klíče dostanou bezpečné výchozí hodnoty.
 * null = v odpovědi žádné použitelné přepínače nejsou.
 */
export function normalizeControlFeatures(
  value: unknown,
): Record<FeatureFlagKey, boolean> | null {
  if (!value || typeof value !== "object") return null;
  const out = { ...DEFAULT_FEATURE_FLAGS };
  let seen = false;
  const applyEntry = (key: unknown, enabled: unknown) => {
    if (typeof key === "string" && key in out && typeof enabled === "boolean") {
      out[key as FeatureFlagKey] = enabled;
      seen = true;
    }
  };
  const applyObject = (obj: Record<string, unknown>) => {
    for (const [key, enabled] of Object.entries(obj)) applyEntry(key, enabled);
  };
  const applyArray = (arr: unknown[]) => {
    for (const item of arr) {
      const f = item as { key?: unknown; enabled?: unknown } | null;
      if (f && typeof f === "object") applyEntry(f.key, f.enabled);
    }
  };
  if (Array.isArray(value)) {
    applyArray(value);
  } else {
    const obj = value as Record<string, unknown>;
    if (Array.isArray(obj.flags)) applyArray(obj.flags);
    else if (obj.flags && typeof obj.flags === "object") {
      applyObject(obj.flags as Record<string, unknown>);
    } else {
      applyObject(obj);
    }
  }
  return seen ? out : null;
}

function storeFeatureFlagsCache(
  flags: Record<FeatureFlagKey, boolean>,
  fetchedAt: Date = new Date(),
): void {
  storageSet(
    FEATURE_FLAGS_CACHE_KEY,
    JSON.stringify({ flags, fetchedAt: fetchedAt.toISOString() }),
  );
}

interface ControlResponse {
  ok?: boolean;
  license?: {
    licenseId?: unknown;
    edition?: unknown;
    entitlements?: unknown;
    status?: unknown;
    issuedAt?: unknown;
  } | null;
  licenseKey?: unknown;
  publicKeyJwk?: unknown;
  features?: unknown;
  status?: unknown;
  serverTime?: unknown;
}

function controlBase(baseUrl?: string): string {
  const base = (baseUrl ?? "").trim().replace(/\/+$/, "");
  return base || CONTROL_BASE_URL;
}

async function controlFetch(
  baseUrl: string | undefined,
  path: string,
  init: RequestInit,
  timeoutMs = 8000,
): Promise<{ status: number; data: ControlResponse | null }> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetchOrNetworkError(`${controlBase(baseUrl)}${path}`, {
      ...init,
      signal: controller?.signal,
    });
    const data = (await res.json().catch(() => null)) as ControlResponse | null;
    return { status: res.status, data };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function applyResponse(
  data: ControlResponse,
  previous: ControlLicenseMeta,
  appVersion: string,
  now: Date,
): ControlSyncResult {
  const license = data.license ?? {};
  const meta: ControlLicenseMeta = {
    ...previous,
    licenseId:
      typeof license.licenseId === "string" && license.licenseId
        ? license.licenseId
        : previous.licenseId,
    edition:
      typeof license.edition === "string" && license.edition ? license.edition : previous.edition,
    entitlements: Array.isArray(license.entitlements)
      ? license.entitlements.filter((e): e is string => typeof e === "string")
      : previous.entitlements,
    status:
      typeof license.status === "string" && license.status
        ? license.status
        : typeof data.status === "string" && data.status
          ? data.status
          : (previous.status ?? "active"),
    issuedAt:
      typeof license.issuedAt === "string" && license.issuedAt
        ? license.issuedAt
        : (previous.issuedAt ?? now.toISOString()),
    lastSyncAt: now.toISOString(),
    appVersion,
    publicKeyJwk:
      data.publicKeyJwk && typeof data.publicKeyJwk === "object"
        ? (data.publicKeyJwk as JsonWebKey)
        : previous.publicKeyJwk,
  };
  if (typeof data.licenseKey === "string" && data.licenseKey) {
    storageSet(CONTROL_LICENSE_KEY_KEY, data.licenseKey);
  }
  const features = normalizeControlFeatures(data.features);
  if (features) {
    meta.features = features;
    meta.featuresUpdatedAt = now.toISOString();
    storeFeatureFlagsCache(features, now);
  }
  saveControlLicense(meta);
  return { status: meta.status, license: meta, features, throttled: false };
}

function markRevoked(previous: ControlLicenseMeta, appVersion: string, now: Date): ControlSyncResult {
  // Zneplatněný klíč dál nepoužívat; základní funkce běží dál
  // v COMMUNITY. Další pokus nejdřív za 24 hodin (throttling
  // podle lastSyncAt), kdyby administrátor zneplatnění zrušil.
  storageRemove(CONTROL_LICENSE_KEY_KEY);
  const meta: ControlLicenseMeta = {
    ...previous,
    status: "revoked",
    lastSyncAt: now.toISOString(),
    appVersion,
  };
  saveControlLicense(meta);
  return { status: "revoked", license: meta, features: null, throttled: false };
}

/**
 * Přepínače z posledního úspěšného spojení s Controlem, nebo
 * null, když Control nerozhoduje (opt-out, zatím nespojený,
 * zneplatněný klíč) — pak platí /api/features jako dosud.
 */
export function cachedControlFeatures(
  nowMs: number = Date.now(),
): Record<FeatureFlagKey, boolean> | null {
  if (isControlOptOut()) return null;
  const meta = loadControlLicense();
  if (!meta?.lastSyncAt || meta.status === "revoked" || !meta.features) return null;
  // QA-001: po expiraci TTL citlivé funkce zavřít; necitlivé
  // vypnutí z Controlu drží dál (kill switch se nezruší stářím).
  const verifiedAt = meta.featuresUpdatedAt ?? meta.lastSyncAt;
  const verifiedMs = Date.parse(verifiedAt);
  return expireSensitiveFlags(
    meta.features,
    Number.isNaN(verifiedMs) ? null : verifiedMs,
    nowMs,
  );
}

/**
 * Veřejné přepínače produktu z Controlu (1.19.1) — bez klíče
 * instalace a bez throttlingu heartbeatu, takže vypnutí funkce
 * v administraci Controlu platí při nejbližší obnově (start,
 * návrat do popředí, online, každých 15 minut), ne až za 24 h.
 * null = Control nedostupný/nenasazený, rozhoduje backend.
 */
export async function fetchControlFeatures(
  baseUrl?: string,
): Promise<Record<FeatureFlagKey, boolean> | null> {
  try {
    const { status, data } = await controlFetch(
      baseUrl,
      `/v1/products/${CONTROL_PRODUCT_ID}/features`,
      { method: "GET" },
    );
    if (status < 200 || status >= 300 || !data || data.ok === false) return null;
    const features = normalizeControlFeatures(data.features);
    if (features) {
      const now = new Date();
      storeFeatureFlagsCache(features, now);
      const meta = loadControlLicense();
      if (meta) {
        meta.features = features;
        meta.featuresUpdatedAt = now.toISOString();
        saveControlLicense(meta);
      }
    }
    return features;
  } catch {
    return null;
  }
}

export interface ActivateOrHeartbeatOptions {
  /**
   * Země navržená volajícím. Posílá se jen tehdy, když ji rodič
   * výslovně zvolil (countryChosen v metadatech); jinak se
   * ignoruje a země se neposílá vůbec.
   */
  country?: ControlCountry;
  /** Obchází throttling — jen výslovná akce rodiče v nastavení. */
  force?: boolean;
  /** Pro testy. */
  now?: Date;
  appVersion?: string;
}

/**
 * Aktivace při prvním online startu, jinak heartbeat nejvýš
 * jednou za 24 hodin nebo při změně verze. Nikdy nehází a nikdy
 * nic neblokuje: při opt-outu, offline, 404 (Control nenasazený)
 * i jiné chybě vrací null a aplikace běží jako dosud.
 */
export async function activateOrHeartbeat(
  baseUrl?: string,
  options: ActivateOrHeartbeatOptions = {},
): Promise<ControlSyncResult | null> {
  try {
    if (isControlOptOut()) return null;
    const now = options.now ?? new Date();
    const appVersion = options.appVersion ?? APP_VERSION;
    const meta = loadControlLicense() ?? emptyMeta();
    const licenseKey = loadControlLicenseKey();

    // Throttling: platný (i zneplatněný) klíč se hlásí nejvýš
    // jednou za 24 hodin, ledaže se změnila verze aplikace.
    if (!options.force && meta.lastSyncAt && meta.appVersion === appVersion) {
      const last = Date.parse(meta.lastSyncAt);
      if (!Number.isNaN(last) && now.getTime() - last < CONTROL_HEARTBEAT_INTERVAL_MS) {
        return {
          status: meta.status,
          license: meta,
          // Přepínače z posledního spojení s Controlem drží
          // přednost před /api/features i mezi heartbeaty;
          // zneplatněný klíč ale nic nerozhoduje.
          features:
            meta.status === "revoked" || !meta.features
              ? null
              : expireSensitiveFlags(
                  meta.features,
                  (() => {
                    const t = Date.parse(meta.featuresUpdatedAt ?? meta.lastSyncAt ?? "");
                    return Number.isNaN(t) ? null : t;
                  })(),
                  now.getTime(),
                ),
          throttled: true,
        };
      }
    }

    const country: ControlCountry | undefined =
      meta.countryChosen && meta.country
        ? options.country === "CZ" || options.country === "SK"
          ? options.country
          : meta.country
        : undefined;

    const activate = async (): Promise<ControlSyncResult | null> => {
      const installationId = controlInstallationId();
      if (!installationId) return null;
      const { status, data } = await controlFetch(baseUrl, "/v1/installations/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: CONTROL_PRODUCT_ID,
          installationId,
          appVersion,
          platform: clientPlatform(),
          ...(country ? { country } : {}),
          // Typ užívání jen po výběru uživatele (evidence licence).
          usageTypes: loadLocalUsageTypes(),
        }),
      });
      if (status === 403 && (data?.status === "revoked" || data?.license?.status === "revoked")) {
        return markRevoked(meta, appVersion, now);
      }
      if (status < 200 || status >= 300 || !data || data.ok === false) return null;
      return applyResponse(data, meta, appVersion, now);
    };

    if (!licenseKey) return await activate();

    const { status, data } = await controlFetch(baseUrl, "/v1/installations/heartbeat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${licenseKey}`,
      },
      body: JSON.stringify({
        appVersion,
        platform: clientPlatform(),
        ...(country ? { country } : {}),
        usageTypes: loadLocalUsageTypes(),
      }),
    });
    if (status === 403 && (data?.status === "revoked" || data?.license?.status === "revoked")) {
      return markRevoked(meta, appVersion, now);
    }
    if (status === 401 || status === 403) {
      // Klíč server nezná (např. záznam smazaný v administraci) —
      // jednou zkusit novou aktivaci téže instalace.
      storageRemove(CONTROL_LICENSE_KEY_KEY);
      return await activate();
    }
    if (status < 200 || status >= 300 || !data || data.ok === false) return null;
    return applyResponse(data, meta, appVersion, now);
  } catch {
    // Offline / síť / timeout: tichý režim, žádná chyba dítěti.
    return null;
  }
}

/**
 * Výmaz instalace na serveru (DELETE /v1/installations/me)
 * a lokální smazání klíčů Controlu včetně ID instalace a volby
 * země. Opt-out příznak nemaže (ten řídí volající). Nikdy nehází;
 * vrací true, když server výmaz potvrdil (nebo nebylo co mazat).
 */
export async function deleteControlInstallation(
  baseUrl?: string,
  options: { timeoutMs?: number } = {},
): Promise<boolean> {
  const licenseKey = loadControlLicenseKey();
  let serverDeleted = !licenseKey;
  if (licenseKey) {
    try {
      const { status } = await controlFetch(
        baseUrl,
        "/v1/installations/me",
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${licenseKey}` },
        },
        options.timeoutMs ?? 8000,
      );
      serverDeleted = status >= 200 && status < 300;
    } catch {
      serverDeleted = false;
    }
  }
  storageRemove(CONTROL_LICENSE_KEY_KEY);
  storageRemove(CONTROL_LICENSE_KEY);
  storageRemove(CONTROL_INSTALLATION_KEY);
  return serverDeleted;
}
