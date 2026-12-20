import { normalizeSafetyExit } from "./safetyExit";
import type {
  AccessInfo,
  Audience,
  AvatarId,
  ChildProfile,
  Progress,
  ScenarioProgress,
  Settings,
  SkillId,
} from "../types";
import { ACCESS_LABELS, AVATAR_IDS, SKILL_LABELS } from "../types";
import { isValidAudience } from "./audience";
import { DEFAULT_THEME, hexToRgb, LIGHT_COLORS, normalizeTheme } from "./theme";
import type { ThemeSettings } from "./theme";
import { DEFAULT_AI_SETTINGS, GEMINI_MODEL, GROQ_MODEL, OPENROUTER_MODEL } from "./ai";
import type { AiSettings } from "./ai";
import {
  ALL_LEARNING_IDS,
} from "../data/learning185";
import type { TopicPreferences } from "../data/learning185";
import {
  CLOUDFLARE_MODEL,
  COHERE_MODEL,
  NVIDIA_MODEL,
  OVH_MODEL,
  SAMBANOVA_MODEL,
  ZAI_MODEL,
} from "./ai";
import { providerInfo } from "./aiProviderCatalog";
import type { AiProvider } from "./ai";
import { newSynthesisId } from "./ids";

/**
 * Migrace uloženého modelu (1.18.8, kritický nález 3 z auditu §72):
 * model uložený starší verzí, který už není v katalogu poskytovatele
 * (např. gemini-2.5-flash — pro nové klíče vrací 404), se při načtení
 * nahradí výchozím modelem poskytovatele. Platný model z katalogu
 * zůstává. Vlastní endpoint (custom) má model volný text — nemigruje se.
 * Uloží se zpět při příštím uložení nastavení (validate běží při načtení).
 */
export function migrateStoredModel(
  provider: Exclude<AiProvider, "off">,
  stored: unknown,
  fallback: string,
): string {
  const info = providerInfo(provider);
  const value = typeof stored === "string" ? stored.trim().slice(0, MAX_SHORT_TEXT) : "";
  if (!value) return info?.defaultModel || fallback;
  if (!info || info.models.length === 0) return value;
  return info.models.includes(value) ? value : info.defaultModel || fallback;
}

/**
 * Validace lokálních dat při načtení (1.10.1, nález 8 z auditu).
 *
 * - Neznámá nebo poškozená hodnota → bezpečný výchozí stav, nikdy pád.
 * - Žádná funkce v tomto modulu nevyhazuje výjimky: poškozený vstup
 *   vrátí výchozí hodnotu (nebo její bezpečnou opravenou podobu).
 * - `validateSettings` bere výchozí nastavení jako parametr, aby modul
 *   nemusel importovat `storage.ts` (cyklická závislost).
 */

/** Id vestavěných scénářů — pokrok se smí načíst jen pro známá id. */
export const BUILT_IN_SCENARIO_IDS = [
  "pozar",
  "uraz",
  "bezvedomi",
  "ztraceny",
  "nehoda",
  "cizinec",
  "popalenina",
  "krvaceni",
  "plyn",
  "rodic-nedoma",
  // Nové scénáře 1.18.7 (11–23).
  "dusi-se",
  "topi-se",
  "alergie",
  "zlomenina",
  "zachvat",
  "otrava",
  "kousnuti",
  "porezani",
  "vloupani",
  "cizinec-odvoz",
  "sikana",
  "bourka",
  "dite-samo-doma",
];

/** Nové jedinečné ID profilu SYN-SAM-PROFILE-<uuid> (náhrada za chybějící/poškozené id). */
function newProfileId(): string {
  return newSynthesisId("PROFILE");
}

/**
 * Limity a shape-first guardy (P2-02): data přicházejí z
 * localStorage i synchronizace, tvaru se nevěří. Řetězce se
 * ořezávají na rozumnou délku, kolekce mají strop počtu záznamů
 * a každá funkce vrací bezpečnou hodnotu místo výjimky.
 */
const MAX_SHORT_TEXT = 500;
const MAX_LONG_TEXT = 10_000;
const MAX_KEY_TEXT = 4_096;
const MAX_ID_TEXT = 200;
const MAX_COLLECTION = 512;
const MAX_COUNT = 10_000_000;

type RecordLike = Record<string, unknown>;

function isRecord(value: unknown): value is RecordLike {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Vlastní klíč (ne zděděný: „constructor" v ACCESS_LABELS není stav). */
function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/**
 * Vlastní položky objektu do stropu, s izolací per záznam:
 * getter, který hází, přeskočí jen svou položku.
 */
function ownEntries(
  value: RecordLike,
  max = MAX_COLLECTION,
): [string, unknown][] {
  const out: [string, unknown][] = [];
  try {
    for (const key of Object.keys(value)) {
      if (out.length >= max) break;
      if (key.length > MAX_ID_TEXT) continue;
      try {
        out.push([key, value[key]]);
      } catch {
        // Poškozená položka se přeskočí, ostatní projdou.
      }
    }
  } catch {
    return out;
  }
  return out;
}

function asString(value: unknown, fallback = "", max = MAX_LONG_TEXT): string {
  return typeof value === "string" ? value.slice(0, max) : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

/** Nezáporné celé číslo, nebo fallback. */
function asNonNegativeInt(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(MAX_COUNT, Math.max(0, Math.floor(value)));
}

/** Avatar jen z povoleného seznamu, jinak fallback (a když je vadný i ten, „sam"). */
export function validateAvatar(value: unknown, fallback: AvatarId = "sam"): AvatarId {
  if (typeof value === "string" && (AVATAR_IDS as readonly string[]).includes(value)) {
    return value as AvatarId;
  }
  if ((AVATAR_IDS as readonly string[]).includes(fallback)) return fallback;
  return "sam";
}

/** Motiv: jen známý režim, velikost a platné hex barvy, jinak výchozí. */
export function validateTheme(value: unknown): ThemeSettings {
  if (!isRecord(value)) return { ...DEFAULT_THEME };
  const t = value as Partial<ThemeSettings>;
  const normalized = normalizeTheme(t);
  if (!t.custom || typeof t.custom !== "object") return { ...normalized, custom: null };
  const c = t.custom as Partial<Record<"primary" | "accent" | "bg" | "surface" | "ink", unknown>>;
  const color = (key: "primary" | "accent" | "bg" | "surface" | "ink", fallback: string): string => {
    const v = c[key];
    return typeof v === "string" && hexToRgb(v) ? v : fallback;
  };
  return {
    ...normalized,
    // Vlastní barvy mají přednost před barevným provedením (1.18.21).
    colorScheme: null,
    custom: {
      primary: color("primary", LIGHT_COLORS.blue),
      accent: color("accent", LIGHT_COLORS.accent),
      bg: color("bg", LIGHT_COLORS.bg),
      surface: color("surface", LIGHT_COLORS.surface),
      ink: color("ink", LIGHT_COLORS.ink),
    },
  };
}

/** Typ profilu (kluk/holka/dospělý), nebo undefined = neurčeno. */
export function validateAudience(value: unknown): Audience | undefined {
  return isValidAudience(value) ? value : undefined;
}

/** Režim učení podle potřeb (1.20.0), nebo undefined = neurčeno. */
export function validateLearningMode(
  value: unknown,
): ChildProfile["learningMode"] {
  return value === "preschool" ||
    value === "school" ||
    value === "simple" ||
    value === "adult" ||
    value === "senior"
    ? value
    : undefined;
}

/** Přístup do domu pro krizovou kartu: jen známý stav, jinak „neuvedeno". */
function validateAccess(value: unknown): AccessInfo {
  const fallback: AccessInfo = { state: "neuvedeno", note: "" };
  if (!isRecord(value)) return fallback;
  const a = value as Partial<AccessInfo>;
  const state =
    typeof a.state === "string" && hasOwn(ACCESS_LABELS, a.state)
      ? (a.state as AccessInfo["state"])
      : "neuvedeno";
  return { state, note: asString(a.note, "", MAX_SHORT_TEXT) };
}

/** Věk dítěte: celé číslo 3–18, jinak null (věk není povinný). */
function validateAge(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const age = Math.floor(value);
  return age >= 3 && age <= 18 ? age : null;
}

/**
 * Profil dítěte: jméno neprázdný string, věk 3–18 (nebo null),
 * avatar z povoleného seznamu, platný motiv. Poškozený profil →
 * výchozí profil („Dítě", avatar „sam").
 */
export function validateProfile(value: unknown): ChildProfile {
  try {
    return validateProfileInner(value);
  } catch {
    return validateProfileInner(null);
  }
}

function validateProfileInner(value: unknown): ChildProfile {
  const blank: ChildProfile = {
    id: newProfileId(),
    name: "Dítě",
    age: null,
    avatar: "sam",
    audience: undefined,
    street: "",
    houseNumber: "",
    city: "",
    placeNote: "",
    access: { state: "neuvedeno", note: "" },
    healthNotes: "",
    healthNotesAllowed: false,
    adultsAtHome: "",
    closeContact: "",
    theme: { ...DEFAULT_THEME },
  };
  if (!isRecord(value)) return blank;
  const p = value as Partial<ChildProfile>;
  const healthNotesAllowed = asBoolean(p.healthNotesAllowed, false);
  const profile: ChildProfile = {
    ...blank,
    id:
      typeof p.id === "string" && p.id.trim() && p.id.length <= MAX_ID_TEXT
        ? p.id
        : newProfileId(),
    name:
      typeof p.name === "string" && p.name.trim()
        ? p.name.slice(0, MAX_SHORT_TEXT)
        : "Dítě",
    age: validateAge(p.age),
    // Rok narození (Synthesis ID fáze 3): jen celý rok 1900–letos,
    // přesné datum ani jiný tvar se nepropustí.
    birthYear:
      typeof p.birthYear === "number" &&
      Number.isInteger(p.birthYear) &&
      p.birthYear >= 1900 &&
      p.birthYear <= new Date().getFullYear()
        ? p.birthYear
        : null,
    avatar: validateAvatar(p.avatar, "sam"),
    street: asString(p.street, "", MAX_SHORT_TEXT),
    houseNumber: asString(p.houseNumber, "", MAX_SHORT_TEXT),
    city: asString(p.city, "", MAX_SHORT_TEXT),
    placeNote: asString(p.placeNote, "", MAX_LONG_TEXT),
    access: validateAccess(p.access),
    healthNotes: healthNotesAllowed ? asString(p.healthNotes, "") : "",
    healthNotesAllowed,
    adultsAtHome: asString(p.adultsAtHome, "", MAX_LONG_TEXT),
    closeContact: asString(p.closeContact, "", MAX_SHORT_TEXT),
    theme: validateTheme(p.theme),
  };
  const audience = validateAudience(p.audience);
  if (audience) profile.audience = audience;
  const learningMode = validateLearningMode(p.learningMode);
  if (learningMode) profile.learningMode = learningMode;
  if (
    p.ageCategory === "preschool" ||
    p.ageCategory === "school" ||
    p.ageCategory === "adult" ||
    p.ageCategory === "senior"
  ) {
    profile.ageCategory = p.ageCategory;
  }
  if (typeof p.updatedAt === "string") profile.updatedAt = p.updatedAt.slice(0, 64);
  if (typeof p.deletedAt === "string") profile.deletedAt = p.deletedAt.slice(0, 64);
  return profile;
}

/** AI nastavení: jen známý poskytovatel, klíč jako string, správné typy. */
function validateAi(value: unknown): AiSettings {
  if (!isRecord(value)) return { ...DEFAULT_AI_SETTINGS };
  const a = value as Partial<AiSettings>;
  // Čas ověření (1.15.3): jen konečné kladné číslo, jinak null —
  // poškozená nebo stará hodnota se nesmí tvářit jako ověřeno.
  const lastVerifiedAt =
    typeof a.lastVerifiedAt === "number" &&
    Number.isFinite(a.lastVerifiedAt) &&
    a.lastVerifiedAt > 0
      ? a.lastVerifiedAt
      : null;
  // Poskytovatel (1.17.0): gemini / groq / cloudflare / openrouter /
  // zai / sambanova / nvidia / cohere / ovh / custom / off; stará
  // hodnota bez providera = gemini (zpětná kompatibilita s 1.15.6).
  const provider =
    a.provider === "gemini" ||
    a.provider === "groq" ||
    a.provider === "cloudflare" ||
    a.provider === "openrouter" ||
    a.provider === "zai" ||
    a.provider === "sambanova" ||
    a.provider === "nvidia" ||
    a.provider === "cohere" ||
    a.provider === "ovh" ||
    a.provider === "custom" ||
    a.provider === "off"
      ? a.provider
      : "groq";
  const lastVerifiedProvider =
    a.lastVerifiedProvider === "groq" ||
    a.lastVerifiedProvider === "cloudflare" ||
    a.lastVerifiedProvider === "openrouter" ||
    a.lastVerifiedProvider === "zai" ||
    a.lastVerifiedProvider === "sambanova" ||
    a.lastVerifiedProvider === "nvidia" ||
    a.lastVerifiedProvider === "cohere" ||
    a.lastVerifiedProvider === "ovh" ||
    a.lastVerifiedProvider === "custom" ||
    a.lastVerifiedProvider === "gemini" ||
    a.lastVerifiedProvider === "off"
      ? a.lastVerifiedProvider
      : null;
  const serverProvider =
    a.serverProvider === "groq" ||
    a.serverProvider === "cloudflare" ||
    a.serverProvider === "nvidia" ||
    a.serverProvider === "openrouter" ||
    a.serverProvider === "gemini" ||
    a.serverProvider === "chatgpt"
      ? a.serverProvider
      : "groq";
  // Potvrzení o trénování (1.17.0): jen známí poskytovatelé, jinak se zahodí.
  const trainingAckProviders = Array.isArray(a.trainingAckProviders)
    ? (a.trainingAckProviders as unknown[]).slice(0, 64).filter(
        (p): p is NonNullable<typeof a.provider> =>
          p === "gemini" ||
          p === "groq" ||
          p === "cloudflare" ||
          p === "openrouter" ||
          p === "zai" ||
          p === "sambanova" ||
          p === "nvidia" ||
          p === "cohere" ||
          p === "ovh" ||
          p === "custom",
      )
    : [];
  const trainingAckAt: Partial<Record<NonNullable<typeof a.provider>, number>> = {};
  if (isRecord(a.trainingAckAt)) {
    for (const p of trainingAckProviders) {
      const v = (a.trainingAckAt as Record<string, unknown>)[p];
      if (typeof v === "number" && Number.isFinite(v) && v > 0) trainingAckAt[p] = v;
    }
  }
  return {
    provider,
    apiKey: asString(a.apiKey, "", MAX_KEY_TEXT),
    groqApiKey: asString(a.groqApiKey, "", MAX_KEY_TEXT),
    openRouterApiKey: asString(a.openRouterApiKey, "", MAX_KEY_TEXT),
    cloudflareAccountId: asString(a.cloudflareAccountId, "", MAX_KEY_TEXT),
    cloudflareApiKey: asString(a.cloudflareApiKey, "", MAX_KEY_TEXT),
    zaiApiKey: asString(a.zaiApiKey, "", MAX_KEY_TEXT),
    sambanovaApiKey: asString(a.sambanovaApiKey, "", MAX_KEY_TEXT),
    nvidiaApiKey: asString(a.nvidiaApiKey, "", MAX_KEY_TEXT),
    cohereApiKey: asString(a.cohereApiKey, "", MAX_KEY_TEXT),
    ovhApiKey: asString(a.ovhApiKey, "", MAX_KEY_TEXT),
    customBaseUrl: asString(a.customBaseUrl, "", MAX_KEY_TEXT),
    customApiKey: asString(a.customApiKey, "", MAX_KEY_TEXT),
    enabled: asBoolean(a.enabled, false),
    model: migrateStoredModel("gemini", a.model, GEMINI_MODEL),
    groqModel: migrateStoredModel("groq", a.groqModel, GROQ_MODEL),
    openRouterModel: migrateStoredModel("openrouter", a.openRouterModel, OPENROUTER_MODEL),
    cloudflareModel: migrateStoredModel("cloudflare", a.cloudflareModel, CLOUDFLARE_MODEL),
    zaiModel: migrateStoredModel("zai", a.zaiModel, ZAI_MODEL),
    sambanovaModel: migrateStoredModel("sambanova", a.sambanovaModel, SAMBANOVA_MODEL),
    nvidiaModel: migrateStoredModel("nvidia", a.nvidiaModel, NVIDIA_MODEL),
    cohereModel: migrateStoredModel("cohere", a.cohereModel, COHERE_MODEL),
    ovhModel: migrateStoredModel("ovh", a.ovhModel, OVH_MODEL),
    customModel: asString(a.customModel, "", MAX_SHORT_TEXT),
    trainingAckProviders,
    trainingAckAt,
    lastVerifiedAt,
    lastVerifiedProvider,
    serverMode: asBoolean(a.serverMode, false),
    serverProvider,
    apiBase: asString(a.apiBase, "", MAX_KEY_TEXT),
    serverConsent: asBoolean(a.serverConsent, false),
    chatgptConnected: asBoolean(a.chatgptConnected, false),
    accountEmailVerified: asBoolean(a.accountEmailVerified, false),
  };
}

/**
 * Preference témat výuky (1.18.5): jen známá id položek (N01–N30,
 * R01–R30, S01–S30) a jen pravdivostní hodnoty. Neznámá id a poškozené
 * hodnoty se zahodí; chybějící přepínač = výchozí viditelnost.
 */
export function validateTopics(value: unknown): TopicPreferences {
  if (!isRecord(value)) return {};
  const known = new Set(ALL_LEARNING_IDS);
  const out: TopicPreferences = {};
  for (const [id, v] of ownEntries(value)) {
    if (known.has(id) && typeof v === "boolean") out[id] = v;
  }
  return out;
}

/**
 * Nastavení: jen známé klíče a správné typy, jinak výchozí hodnoty
 * z `defaults` (stejný objekt jako DEFAULT_SETTINGS ve storage.ts).
 * Když je opt-in zdravotních poznámek vypnutý, text poznámek se neobnoví.
 */

/** Hlas předčítání (1.18.7): jen známé hodnoty, jinak výchozí. */
function validateVoice(value: unknown): Settings["voice"] {
  const fallback = {
    source: "system" as const,
    gender: "female" as const,
    geminiVoice: "Kore",
    speed: "normal" as const,
    tone: "calm" as const,
  };
  if (!isRecord(value)) return fallback;
  const v = value as Partial<NonNullable<Settings["voice"]>>;
  return {
    source: v.source === "ai" ? "ai" : "system",
    gender: v.gender === "male" ? "male" : "female",
    geminiVoice: asString(v.geminiVoice, fallback.geminiVoice, MAX_SHORT_TEXT),
    ...(typeof v.systemVoiceName === "string"
      ? { systemVoiceName: v.systemVoiceName.slice(0, MAX_SHORT_TEXT) }
      : {}),
    speed: v.speed === "slow" || v.speed === "fast" ? v.speed : "normal",
    tone: v.tone === "cheerful" || v.tone === "serious" ? v.tone : "calm",
  };
}

export function validateSettings(value: unknown, defaults: Settings): Settings {
  try {
    return validateSettingsInner(value, defaults);
  } catch {
    return validateSettingsInner(null, defaults);
  }
}

function validateSettingsInner(value: unknown, defaults: Settings): Settings {
  if (!isRecord(value)) {
    return {
      ...defaults,
      ai: { ...defaults.ai },
      access: { ...defaults.access },
      theme: { ...defaults.theme },
    };
  }
  const v = value as Partial<Settings>;
  const healthNotesAllowed = asBoolean(v.healthNotesAllowed, false);
  /**
   * Migrace předčítání 1.18.2: stará instalace bez příznaku
   * `ttsMigrated182` měla uložené „vypnuto" jen jako starý výchozí
   * stav — jednou se zapne na true (rozhodnutí Jiřího 10. 12. 2026).
   * Příznak se vrátí true, takže při příštím uložení nastavení
   * zůstane a migrace se neopakuje; uživatel si pak hlas může
   * zase vypnout a vypnutý zůstane.
   */
  const ttsMigrated182 = asBoolean(v.ttsMigrated182, false);
  const tts = ttsMigrated182 ? asBoolean(v.tts, defaults.tts) : true;
  return {
    ...defaults,
    childName: asString(v.childName, defaults.childName, MAX_SHORT_TEXT),
    childAge: v.childAge === null || v.childAge === undefined ? null : validateAge(v.childAge),
    street: asString(v.street, defaults.street, MAX_SHORT_TEXT),
    houseNumber: asString(v.houseNumber, defaults.houseNumber, MAX_SHORT_TEXT),
    city: asString(v.city, defaults.city, MAX_SHORT_TEXT),
    tts,
    ttsMigrated182: true,
    calmMode: asBoolean(v.calmMode, defaults.calmMode),
    ai: validateAi(v.ai),
    placeNote: asString(v.placeNote, defaults.placeNote, MAX_LONG_TEXT),
    access: v.access === undefined ? { ...defaults.access } : validateAccess(v.access),
    healthNotes: healthNotesAllowed ? asString(v.healthNotes, "") : "",
    healthNotesAllowed,
    adultsAtHome: asString(v.adultsAtHome, defaults.adultsAtHome, MAX_LONG_TEXT),
    closeContact: asString(v.closeContact, defaults.closeContact, MAX_SHORT_TEXT),
    rescueButton: asBoolean(v.rescueButton, defaults.rescueButton),
    sttEnabled: asBoolean(v.sttEnabled, defaults.sttEnabled),
    pictograms: asBoolean(v.pictograms, defaults.pictograms),
    statsEnabled: asBoolean(v.statsEnabled, defaults.statsEnabled),
    safetyExit: normalizeSafetyExit(v.safetyExit),
    theme: validateTheme(v.theme),
    topics: validateTopics(v.topics),
    // Jazyk a hlas předčítání (1.18.7) — jen známé hodnoty.
    language: v.language === "sk" ? "sk" : "cs",
    voice: validateVoice(v.voice),
    // Hudba na pozadí (1.18.8) — výchozí vypnuto, jen známé hodnoty.
    musicEnabled: asBoolean(v.musicEnabled, defaults.musicEnabled ?? false),
    musicTrack:
      v.musicTrack === "anthem" || v.musicTrack === "calm" || v.musicTrack === "march"
        ? v.musicTrack
        : "dream",
    musicVolume:
      typeof v.musicVolume === "number" && Number.isFinite(v.musicVolume)
        ? Math.min(1, Math.max(0, v.musicVolume))
        : (defaults.musicVolume ?? 0.25),
    activityImageSource:
      v.activityImageSource === "arasaac" || v.activityImageSource === "none"
        ? v.activityImageSource
        : "generated",
    ...(typeof v.christmasTheme === "boolean"
      ? { christmasTheme: v.christmasTheme }
      : {}),
  };
}

/** Jeden záznam pokroku: hvězdy 0–3, pokusy ≥ 0, jen známé dovednosti. */
function validateScenarioProgress(value: unknown): ScenarioProgress {
  const fallback: ScenarioProgress = { stars: 0, count: 0, skills: {} };
  if (!isRecord(value)) return fallback;
  const p = value as Partial<ScenarioProgress>;
  const stars = asNonNegativeInt(p.stars, 0);
  const skills: Partial<Record<SkillId, number>> = {};
  if (isRecord(p.skills)) {
    for (const [key, count] of ownEntries(p.skills as RecordLike, 64)) {
      if (hasOwn(SKILL_LABELS, key)) {
        skills[key as SkillId] = asNonNegativeInt(count, 0);
      }
    }
  }
  return { stars: Math.min(3, stars), count: asNonNegativeInt(p.count, 0), skills };
}

/**
 * Pokrok: jen známá id scénářů (vestavěná + `extraKnownIds`, např.
 * vlastní situace od rodičů), hvězdy 0–3, pokusy ≥ 0. Neznámá id
 * a poškozené záznamy se zahodí.
 */
export function validateProgress(
  value: unknown,
  extraKnownIds: readonly string[] = [],
): Progress {
  if (!isRecord(value)) return {};
  const extra = Array.isArray(extraKnownIds)
    ? extraKnownIds
        .slice(0, MAX_COLLECTION)
        .filter((id): id is string => typeof id === "string" && id.length <= MAX_ID_TEXT)
    : [];
  const known = new Set([...BUILT_IN_SCENARIO_IDS, ...extra]);
  const out: Progress = {};
  for (const [id, p] of ownEntries(value)) {
    if (!known.has(id)) continue;
    try {
      out[id] = validateScenarioProgress(p);
    } catch {
      // Poškozený záznam pokroku se přeskočí, ostatní zůstanou.
    }
  }
  return out;
}

/**
 * Odznaky per profil: jen známé id odznaků, bez duplicit, jen pole.
 * Neznámé odznaky a poškozené seznamy se zahodí.
 */
export function validateBadgesByProfile<T extends string>(
  value: unknown,
  allowedIds: readonly T[],
): Record<string, T[]> {
  if (!isRecord(value) || !Array.isArray(allowedIds)) return {};
  const allowed = new Set(allowedIds.slice(0, MAX_COLLECTION));
  const out: Record<string, T[]> = {};
  for (const [id, list] of ownEntries(value, 128)) {
    if (!Array.isArray(list)) continue;
    try {
      const kept = [
        ...new Set(
          list
            .slice(0, MAX_COLLECTION)
            .filter((b): b is T => typeof b === "string" && allowed.has(b as T)),
        ),
      ];
      out[id] = kept;
    } catch {
      // Poškozený seznam odznaků jednoho profilu nesmí shodit ostatní.
    }
  }
  return out;
}
