/**
 * Vzdálené přepínače funkcí (1.19.0, QA-001 v 1.19.2) —
 * klientská vrstva. Backend Feature Resolver je autorita
 * účinného stavu (místní přepínače AND Synthesis Control).
 * Bez čerstvého ověření platí fail-closed pro citlivé funkce:
 * SAFETY_EXIT, serverová AI a registrace jsou výchozí vypnuté
 * a z mezipaměti platí jen po dobu TTL; necitlivé funkce drží
 * poslední známý stav (vypnutí se offline nezruší).
 */
import { fetchOrNetworkError, getSessionToken } from "./serverAi";

export type FeatureFlagKey =
  | "safetyExit"
  | "freeCall"
  | "serverAi"
  | "sync"
  | "feedback"
  | "registration"
  // Plná synchronizace 1.20.0: E2E trezor a rozšířené dokumenty
  // (coloring/ui_state). Citlivé, výchozí vypnuté, fail closed —
  // bez čerstvého ověření ze serveru/Controlu se nezapnou.
  | "vault"
  | "extendedSync"
  // Chat se Sofií (15. 12. 2026): citlivý, výchozí vypnutý.
  // Jiří si ho odemyká jen pro svůj admin účet (override níže),
  // pro ostatní platí místní přepínače a Synthesis Control.
  | "sofieChat";

export interface FeatureFlag {
  key: FeatureFlagKey;
  name: string;
  description: string;
  defaultEnabled: boolean;
  sensitive: boolean;
  enabled: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface FeatureFlagAuditEntry {
  id: number;
  actor: string;
  action: string;
  target: string | null;
  detail: string | null;
  createdAt: string;
}

// Volný hovor je citlivý (P0 14. 12. 2026): bez čerstvého
// ověření ze serveru/Controlu je vypnutý, stejně jako serverAi.
export const SENSITIVE_FEATURE_KEYS: FeatureFlagKey[] = ["safetyExit", "freeCall", "serverAi", "registration", "vault", "extendedSync", "sofieChat"];

/**
 * Jednotná hláška vypnuté funkce (1.19.3, Jiří 13. 12. 2026):
 * když správce funkci vypne, její vstupní pole zešedne a hned
 * u něj stojí tahle věta — uživatel se to nedozví až po kliknutí.
 * Slovenský překlad je ve slovníku frází (lib/i18n.ts).
 */
export const FEATURE_DISABLED_MESSAGE = "Dočasně vypnuté — probíhá údržba. Zkuste to prosím později.";
/** CSS třída zešednutí vypnuté funkce (styles.css). */
export const FEATURE_DISABLED_CLASS = "feature-disabled";
/** Třída zešednutí, nebo prázdný řetězec pro zapnutou funkci. */
export function featureDisabledClassName(enabled: boolean): string {
  return enabled ? "" : FEATURE_DISABLED_CLASS;
}
/** Jak dlouho smí klient věřit uložené konfiguraci pro citlivé funkce. */
export const FEATURE_FLAGS_STALE_TTL_MS = 5 * 60 * 1000;

export const DEFAULT_FEATURE_FLAGS: Record<FeatureFlagKey, boolean> = {
  safetyExit: false,
  // Citlivé funkce fail-closed: bez ověření ze serveru vypnuté.
  freeCall: false,
  serverAi: false,
  sync: true,
  feedback: true,
  registration: false,
  // Trezor a rozšířená synchronizace fail-closed (1.20.0).
  vault: false,
  extendedSync: false,
  // Chat se Sofií fail-closed (15. 12. 2026).
  sofieChat: false,
};

export interface FeatureResolverMeta {
  mode: "control" | "last-verified" | "fail-closed" | "local-only" | string;
  source: string | null;
  verifiedAt: string | null;
  ageSeconds: number | null;
  stale: boolean;
  cacheSeconds?: number;
  ttlSeconds?: number;
  bases?: string[];
  lastError?: string | null;
  lastAttemptAt?: string | null;
}

/** Po expiraci TTL citlivé funkce zavřít, necitlivé ponechat. */
export function expireSensitiveFlags(
  flags: Record<FeatureFlagKey, boolean>,
  fetchedAtMs: number | null,
  nowMs: number = Date.now(),
): Record<FeatureFlagKey, boolean> {
  if (fetchedAtMs !== null && nowMs - fetchedAtMs <= FEATURE_FLAGS_STALE_TTL_MS) {
    return { ...flags, safetyExit: false };
  }
  const out = { ...flags, safetyExit: false };
  for (const key of SENSITIVE_FEATURE_KEYS) out[key] = false;
  return out;
}

/**
 * Počáteční stav před ověřením přepínačů (P0 14. 12. 2026):
 * volný hovor je zakázaný, dokud čerstvá odpověď backendu
 * a Controlu nepotvrdí zapnutí — ani čerstvá mezipaměť sama
 * tlačítko při startu neaktivuje.
 */
export function initialFeatureFlags(
  cached: Record<FeatureFlagKey, boolean>,
  control: Record<FeatureFlagKey, boolean> | null,
): Record<FeatureFlagKey, boolean> {
  // Stejně jako volný hovor: trezor, rozšířená synchronizace ani
  // chat se Sofií se při startu neaktivují z mezipaměti, až
  // čerstvou odpovědí serveru.
  return { ...mergeFeatureFlags(cached, control), freeCall: false, vault: false, extendedSync: false, sofieChat: false };
}

const CACHE_KEY = "mz_feature_flags";

export function normalizeFeatureFlags(value: unknown): Record<FeatureFlagKey, boolean> {
  const out = { ...DEFAULT_FEATURE_FLAGS };
  const flags = (value as { flags?: unknown } | null)?.flags;
  if (Array.isArray(flags)) {
    for (const item of flags) {
      const f = item as { key?: unknown; enabled?: unknown };
      if (typeof f.key === "string" && f.key in out && typeof f.enabled === "boolean") {
        out[f.key as FeatureFlagKey] = f.enabled;
      }
    }
  } else if (flags && typeof flags === "object") {
    for (const [key, enabled] of Object.entries(flags as Record<string, unknown>)) {
      if (key in out && typeof enabled === "boolean") out[key as FeatureFlagKey] = enabled;
    }
  }
  return out;
}

/**
 * Sloučení přepínačů backendu a Synthesis Controlu (1.19.1):
 * funkce je zapnutá, jen když ji povolují OBA zdroje. Vypnutí
 * v Controlu tak platí hned, i když backend hlásí zapnuto —
 * a naopak. null = zdroj teď nerozhoduje (offline/nenasazený).
 */
export function mergeFeatureFlags(
  a: Record<FeatureFlagKey, boolean> | null,
  b: Record<FeatureFlagKey, boolean> | null,
): Record<FeatureFlagKey, boolean> {
  const out = { ...DEFAULT_FEATURE_FLAGS };
  for (const key of Object.keys(out) as FeatureFlagKey[]) {
    out[key] = (a ? a[key] : true) && (b ? b[key] : true);
    if (!a && !b) out[key] = DEFAULT_FEATURE_FLAGS[key];
  }
  out.safetyExit = false; // SAFETY_EXIT je v kódu neaktivní vždy.
  return out;
}

/**
 * Osobní odemčení jen pro přihlášený admin účet (Jiří
 * 15. 12. 2026): backend vrací účinné přepínače vč. override
 * a seznam klíčů, které má admin odemčené/zamčené jen pro
 * sebe. Pro tyhle klíče platí hodnota z backendu a Synthesis
 * Control je nezavře ani neotevře; ostatní klíče se slučují
 * jako dosud (AND obou zdrojů). SAFETY_EXIT je v kódu
 * neaktivní vždy, ani uložené odemčení ho nezapne.
 */
export interface AdminOverrideState {
  active: boolean;
  keys: FeatureFlagKey[];
}

export interface FeatureFlagsState {
  flags: Record<FeatureFlagKey, boolean>;
  /** Klíče osobního nastavení přihlášeného admina (necachují se). */
  overrideKeys: FeatureFlagKey[];
}

function normalizeOverrideKeys(value: unknown): FeatureFlagKey[] {
  if (!Array.isArray(value)) return [];
  const out: FeatureFlagKey[] = [];
  for (const key of value) {
    if (typeof key === "string" && key in DEFAULT_FEATURE_FLAGS && !out.includes(key as FeatureFlagKey)) {
      out.push(key as FeatureFlagKey);
    }
  }
  return out;
}

function normalizeAdminOverride(value: unknown): AdminOverrideState {
  const v = value as { active?: unknown; keys?: unknown } | null;
  return { active: v?.active === true, keys: normalizeOverrideKeys(v?.keys) };
}

export function mergeFeatureFlagsWithOverride(
  backend: Record<FeatureFlagKey, boolean> | null,
  control: Record<FeatureFlagKey, boolean> | null,
  overrideKeys: FeatureFlagKey[],
): Record<FeatureFlagKey, boolean> {
  const out = mergeFeatureFlags(backend, control);
  if (backend) {
    for (const key of overrideKeys) {
      if (key in out) out[key] = backend[key];
    }
  }
  out.safetyExit = false; // SAFETY_EXIT je v kódu neaktivní vždy.
  return out;
}

export function cachedFeatureFlags(nowMs: number = Date.now()): Record<FeatureFlagKey, boolean> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return { ...DEFAULT_FEATURE_FLAGS };
    const parsed = JSON.parse(raw) as { fetchedAt?: unknown } | null;
    const fetchedAtMs =
      typeof parsed?.fetchedAt === "string" ? Date.parse(parsed.fetchedAt) : null;
    // Stará mezipaměť bez času = neověřená: citlivé funkce zavřít.
    return expireSensitiveFlags(
      normalizeFeatureFlags(parsed),
      fetchedAtMs !== null && Number.isNaN(fetchedAtMs) ? null : fetchedAtMs,
      nowMs,
    );
  } catch {
    return { ...DEFAULT_FEATURE_FLAGS };
  }
}

/**
 * Účinné přepínače z backendu vč. osobního odemčení admina.
 * S přihlášenou session se posílá Authorization, aby backend
 * poznal admin účet; anonym dostane jen globální stav.
 * Odemčené klíče se do mezipaměti NEUKLÁDAJÍ jako zapnuté
 * (v cache jsou vypnuté) a seznam override klíčů se necachuje
 * vůbec — odemčení tak nezůstane na sdíleném zařízení po
 * odhlášení ani při startu z mezipaměti.
 */
export async function fetchFeatureFlagsState(apiBase: string): Promise<FeatureFlagsState> {
  try {
    const token = getSessionToken();
    const res = await fetchOrNetworkError(
      `${apiBase}/api/features`,
      token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
    );
    const data = (await res.json().catch(() => null)) as unknown;
    if (!res.ok || !data) return { flags: cachedFeatureFlags(), overrideKeys: [] };
    const flags = normalizeFeatureFlags(data);
    const adminOverride = normalizeAdminOverride(
      (data as { adminOverride?: unknown }).adminOverride,
    );
    const overrideKeys = adminOverride.active ? adminOverride.keys : [];
    const resolver = (data as { resolver?: unknown }).resolver ?? null;
    try {
      const cacheFlags = { ...flags };
      for (const key of overrideKeys) cacheFlags[key] = false;
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ flags: cacheFlags, fetchedAt: new Date().toISOString(), resolver }),
      );
    } catch { /* mezipaměť není povinná */ }
    return { flags: { ...flags, safetyExit: false }, overrideKeys };
  } catch {
    return { flags: cachedFeatureFlags(), overrideKeys: [] };
  }
}

export async function fetchFeatureFlags(apiBase: string): Promise<Record<FeatureFlagKey, boolean>> {
  return (await fetchFeatureFlagsState(apiBase)).flags;
}

async function adminFlagsFetch<T>(apiBase: string, path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejdřív se přihlaste.");
  const res = await fetchOrNetworkError(`${apiBase}${path}`, {
    method: options.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json().catch(() => ({ ok: false, error: "Neplatná odpověď serveru." }))) as T & {
    ok?: boolean; error?: string; code?: string; feature?: FeatureFlag;
  };
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error ?? "Požadavek se nezdařil.") as Error & {
      code?: string; feature?: FeatureFlag; status?: number;
    };
    err.code = data.code;
    err.feature = data.feature;
    err.status = res.status;
    throw err;
  }
  return data;
}

/** Osobní nastavení přepínače jen pro můj admin účet. */
export interface AdminFeatureOverride {
  key: FeatureFlagKey;
  /** true = odemčeno, false = zamčeno, null = výchozí bez osobního nastavení. */
  enabled: boolean | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface AdminFeatureOverrideResult {
  override: AdminFeatureOverride | null;
  myOverrides: AdminFeatureOverride[];
  /** Účinný stav pro můj účet vč. osobního odemčení. */
  effectiveForMe: Record<FeatureFlagKey, boolean> | null;
  adminOverride: AdminOverrideState;
}

function normalizeMyOverrides(value: unknown): AdminFeatureOverride[] {
  if (!Array.isArray(value)) return [];
  const out: AdminFeatureOverride[] = [];
  for (const item of value) {
    const o = item as { key?: unknown; enabled?: unknown; updatedAt?: unknown; updatedBy?: unknown } | null;
    if (!o || typeof o.key !== "string" || !(o.key in DEFAULT_FEATURE_FLAGS)) continue;
    out.push({
      key: o.key as FeatureFlagKey,
      enabled: typeof o.enabled === "boolean" ? o.enabled : null,
      updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : null,
      updatedBy: typeof o.updatedBy === "string" ? o.updatedBy : null,
    });
  }
  return out;
}

function normalizeEffectiveForMe(value: unknown): Record<FeatureFlagKey, boolean> | null {
  if (!value || typeof value !== "object") return null;
  return { ...normalizeFeatureFlags({ flags: value }), safetyExit: false };
}

function normalizeOverrideResult(data: {
  override?: unknown;
  myOverrides?: unknown;
  effectiveForMe?: unknown;
  adminOverride?: unknown;
}): AdminFeatureOverrideResult {
  const single = normalizeMyOverrides(
    data.override && typeof data.override === "object" ? [data.override] : [],
  );
  return {
    override: single[0] ?? null,
    myOverrides: normalizeMyOverrides(data.myOverrides),
    effectiveForMe: normalizeEffectiveForMe(data.effectiveForMe),
    adminOverride: normalizeAdminOverride(data.adminOverride),
  };
}

export interface AdminFeatureFlagsState {
  flags: FeatureFlag[];
  audit: FeatureFlagAuditEntry[];
  /** Účinný stav z backend resolveru (místní AND Control). */
  effective: Record<FeatureFlagKey, boolean> | null;
  resolver: FeatureResolverMeta | null;
  serverTime: string | null;
  /** Osobní nastavení jen pro můj admin účet (15. 12. 2026). */
  myOverrides: AdminFeatureOverride[];
  /** Účinný stav pro můj účet vč. osobního odemčení. */
  effectiveForMe: Record<FeatureFlagKey, boolean> | null;
  adminOverride: AdminOverrideState;
}

export async function fetchAdminFeatureFlags(apiBase: string): Promise<AdminFeatureFlagsState> {
  const data = await adminFlagsFetch<{
    features: FeatureFlag[];
    audit?: FeatureFlagAuditEntry[];
    effective?: Record<FeatureFlagKey, boolean>;
    resolver?: FeatureResolverMeta;
    serverTime?: string;
    myOverrides?: unknown;
    effectiveForMe?: unknown;
    adminOverride?: unknown;
  }>(apiBase, "/api/admin/features");
  const overrideState = normalizeOverrideResult(data);
  return {
    flags: data.features,
    audit: data.audit ?? [],
    effective: data.effective ?? null,
    resolver: data.resolver ?? null,
    serverTime: data.serverTime ?? null,
    myOverrides: overrideState.myOverrides,
    effectiveForMe: overrideState.effectiveForMe,
    adminOverride: overrideState.adminOverride,
  };
}

export async function setAdminFeatureFlag(
  apiBase: string,
  key: FeatureFlagKey,
  enabled: boolean,
  confirm = false,
  expectedEnabled?: boolean,
): Promise<FeatureFlag> {
  const data = await adminFlagsFetch<{ feature: FeatureFlag }>(apiBase, `/api/admin/features/${key}`, {
    method: "POST",
    body: { enabled, confirm, expectedEnabled },
  });
  return data.feature;
}


/**
 * Odemknout/zamknout funkci jen pro můj admin účet. Citlivé
 * funkce backend bez potvrzení odmítne (409), stejně jako
 * globální přepínače. Pro ostatní uživatele se nic nemění.
 */
export async function setAdminFeatureOverride(
  apiBase: string,
  key: FeatureFlagKey,
  enabled: boolean,
  confirm = false,
): Promise<AdminFeatureOverrideResult> {
  const data = await adminFlagsFetch<Record<string, unknown>>(
    apiBase,
    `/api/admin/features/override/${key}`,
    { method: "POST", body: { enabled, confirm } },
  );
  return normalizeOverrideResult(data);
}

/** Odemknout/zamknout všechny funkce jen pro můj admin účet. */
export async function setAdminFeatureOverrideAll(
  apiBase: string,
  enabled: boolean,
  confirm: boolean,
): Promise<AdminFeatureOverrideResult> {
  const data = await adminFlagsFetch<Record<string, unknown>>(
    apiBase,
    "/api/admin/features/override-all",
    { method: "POST", body: { enabled, confirm } },
  );
  return normalizeOverrideResult(data);
}

/**
 * Rozhodnutí o plné automatické synchronizaci jen pro admin
 * účet (Jiří 15. 12. 2026): když má přihlášený admin osobně
 * odemčené sync i extendedSync a účinně jsou zapnuté,
 * synchronizace se na zařízení sama zapne v režimu sloučení
 * bez ručního potvrzování (souhlas eviduje backend). Ruční
 * vypnutí na tomto zařízení pro tentýž účet auto-zapnutí
 * blokuje, dokud uživatel synchronizaci znovu nezapne ručně.
 * Čistá funkce — vlastní zapnutí dělá lib/sync.
 */
export interface AdminAutoSyncInput {
  /** Klíče aktivního osobního odemčení (prázdné = žádné). */
  overrideKeys: FeatureFlagKey[];
  /** Účinné přepínače pro přihlášený účet vč. override. */
  flags: Record<FeatureFlagKey, boolean>;
  accountEmail: string | null;
  /** Účet, pro který uživatel synchronizaci na zařízení ručně vypnul. */
  manuallyDisabledFor: string | null;
}

export interface AdminAutoSyncDecision {
  enable: boolean;
  extendedSync: boolean;
}

export function decideAdminAutoSync(input: AdminAutoSyncInput): AdminAutoSyncDecision {
  const overrideActive =
    input.overrideKeys.includes("sync") && input.overrideKeys.includes("extendedSync");
  const email = input.accountEmail?.trim().toLowerCase() || null;
  const manuallyOffFor = input.manuallyDisabledFor?.trim().toLowerCase() || null;
  // Ruční vypnutí platí pro účet, pro který bylo uložené; když
  // účet neznáme, raději nezapínáme proti možné vůli uživatele.
  const manuallyOff = manuallyOffFor !== null && (email === null || manuallyOffFor === email);
  const enable =
    overrideActive && input.flags.sync && input.flags.extendedSync && !manuallyOff;
  return { enable, extendedSync: enable && input.flags.extendedSync };
}
