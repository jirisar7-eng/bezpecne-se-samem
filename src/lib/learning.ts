/**
 * Učební architektura 1.20.0 — režimy podle potřeb, dovednosti,
 * klidné opakování a pokrok slučitelný se sync `progress.byProfile`.
 *
 * Návrh: navrh-siroka-naucna-aplikace-2026-12-14.md, kap. 2–6 a 11.
 * Pevné zásady, které tento modul drží v datech i logice:
 * - žádná horní věková hranice; věk je jen orientační doporučení
 *   konkrétní aktivity, nikdy zámek podle data narození;
 * - předškolní režim jen s dospělým, obrázkový, bez AI a bez
 *   skutečného volání;
 * - jedna věc najednou, max. 3 odpovědi + „Nevím" jako platná cesta,
 *   žádný časový tlak, žádné streaky, žádná prohra ani srovnávání;
 * - dospělý a senior režim důstojný, věcný, bez zdětinštění;
 * - obsah modulů čeká na odbornou revizi a tak je i označený.
 *
 * Pokrok: klíče `learning:<moduleId>:<skillId>` v mapě per profil,
 * tedy stejný tvar jako sync `progress.byProfile`
 * (`Record<profileId, Progress>`). Převod do/z `Progress`
 * (stars = úroveň dovednosti 0–3, count = počet pokusů) dělají
 * `toSyncProgress` / `fromSyncProgress`; slučování je vždy max,
 * úroveň nikdy neklesá. Integrace do sync dokumentu (povolení
 * klíčů `learning:` ve validátoru pokroku) je věc koordinátora —
 * tady se ukládá jen lokálně, nic se neodesílá.
 */

import type { AppLanguage, Progress } from "../types";
import { optionOrder } from "./optionOrder";

/** Text v češtině i slovenštině — SK překlad je součástí dat modulu. */
export interface LocalizedText {
  cs: string;
  sk: string;
}

export function localized(text: LocalizedText, language: AppLanguage): string {
  return language === "sk" ? text.sk : text.cs;
}

/** Režim podle potřeb, ne podle věkového stropu (návrh kap. 3). */
export type LearningMode = "preschool" | "school" | "simple" | "adult" | "senior";

export const LEARNING_MODES: readonly LearningMode[] = [
  "preschool",
  "school",
  "simple",
  "adult",
  "senior",
];

export interface LearningModeConfig {
  mode: LearningMode;
  label: LocalizedText;
  description: LocalizedText;
  /** Orientační doporučení, nikdy zámek; horní hranice neexistuje. */
  ageHint: LocalizedText;
  /** Používání jen společně s dospělým. */
  withAdult: boolean;
  /** Obrázkový režim: málo textu, velké cíle, předčítání. */
  pictureFirst: boolean;
  /** Volná AI je v těchto modulech vypnutá pro všechny režimy. */
  aiAllowed: boolean;
  /** Skutečné volání z modulu není nikdy součástí aktivity. */
  realCallAllowed: boolean;
  /** Max. počet odpovědí u aktivity (bez cesty „Nevím"). */
  maxAnswers: number;
  /** Velké dotykové cíle (min. 56 px) a větší text. */
  largeTargets: boolean;
  /** Důstojný věcný tón bez zdětinštění a bez hvězdiček. */
  dignifiedTone: boolean;
}

export const LEARNING_MODE_CONFIGS: Record<LearningMode, LearningModeConfig> = {
  preschool: {
    mode: "preschool",
    label: { cs: "Předškolní, s dospělým", sk: "Predškolský, s dospelým" },
    description: {
      cs: "Obrázkový režim pro společné používání s dospělým. Bez AI a bez skutečného volání.",
      sk: "Obrázkový režim na spoločné používanie s dospelým. Bez AI a bez skutočného volania.",
    },
    ageHint: {
      cs: "Obvykle s dospělým od 3 let. Horní věková hranice není.",
      sk: "Zvyčajne s dospelým od 3 rokov. Horná veková hranica nie je.",
    },
    withAdult: true,
    pictureFirst: true,
    aiAllowed: false,
    realCallAllowed: false,
    maxAnswers: 3,
    largeTargets: true,
    dignifiedTone: false,
  },
  school: {
    mode: "school",
    label: { cs: "Školní", sk: "Školský" },
    description: {
      cs: "Krátké výklady a aktivity pro samostatné učení s dohledem podle potřeby.",
      sk: "Krátke výklady a aktivity na samostatné učenie s dohľadom podľa potreby.",
    },
    ageHint: {
      cs: "Samostatně obvykle od 6 let. Horní věková hranice není.",
      sk: "Samostatne zvyčajne od 6 rokov. Horná veková hranica nie je.",
    },
    withAdult: false,
    pictureFirst: false,
    aiAllowed: false,
    realCallAllowed: false,
    maxAnswers: 3,
    largeTargets: true,
    dignifiedTone: false,
  },
  simple: {
    mode: "simple",
    label: { cs: "Jednoduchý", sk: "Jednoduchý" },
    description: {
      cs: "Velký text a ovládání, málo položek najednou, předčítání a klidné tempo.",
      sk: "Veľký text a ovládanie, málo položiek naraz, predčítanie a pokojné tempo.",
    },
    ageHint: {
      cs: "Podle potřeb, bez věkové hranice.",
      sk: "Podľa potrieb, bez vekovej hranice.",
    },
    withAdult: false,
    pictureFirst: true,
    aiAllowed: false,
    realCallAllowed: false,
    maxAnswers: 3,
    largeTargets: true,
    dignifiedTone: true,
  },
  adult: {
    mode: "adult",
    label: { cs: "Dospělý", sk: "Dospelý" },
    description: {
      cs: "Věcný jazyk a praktické situace, bez zdětinštění a bez hvězdiček.",
      sk: "Vecný jazyk a praktické situácie, bez zdetinštenia a bez hviezdičiek.",
    },
    ageHint: {
      cs: "Obsah pro dospělé, bez horní věkové hranice.",
      sk: "Obsah pre dospelých, bez hornej vekovej hranice.",
    },
    withAdult: false,
    pictureFirst: false,
    aiAllowed: false,
    realCallAllowed: false,
    maxAnswers: 3,
    largeTargets: true,
    dignifiedTone: true,
  },
  senior: {
    mode: "senior",
    label: { cs: "Senior", sk: "Senior" },
    description: {
      cs: "Jednoduchý režim s velkým ovládáním, předčítáním a důstojným věcným tónem.",
      sk: "Jednoduchý režim s veľkým ovládaním, predčítaním a dôstojným vecným tónom.",
    },
    ageHint: {
      cs: "Podle potřeb, bez věkové hranice.",
      sk: "Podľa potrieb, bez vekovej hranice.",
    },
    withAdult: false,
    pictureFirst: true,
    aiAllowed: false,
    realCallAllowed: false,
    maxAnswers: 3,
    largeTargets: true,
    dignifiedTone: true,
  },
};

export function isLearningMode(value: unknown): value is LearningMode {
  return (
    value === "preschool" ||
    value === "school" ||
    value === "simple" ||
    value === "adult" ||
    value === "senior"
  );
}

/**
 * Vynucení předškolního režimu (P1-3 auditu 14. 12. 2026):
 * volný AI hovor i skutečné volání jsou v předškolním režimu
 * nedostupné bez ohledu na globální přepínače správce.
 * Ostatní režimy rozhoduje globální přepínač (a u skutečného
 * volání navíc jeho vlastní, dosud vždy vypnutá brána).
 */
export function canUseFreeCall(mode: LearningMode, globalEnabled: boolean): boolean {
  return globalEnabled && mode !== "preschool" && LEARNING_MODE_CONFIGS[mode].withAdult === false;
}

export function canUseRealCall(mode: LearningMode, globalEnabled: boolean): boolean {
  return globalEnabled && mode !== "preschool";
}

/**
 * Pořadí odpovědí aktivity (P1-1 auditu): deterministické podle
 * aktivity a profilu, takže je při opakování stejné a
 * předvídatelné, ale správná odpověď není vždy první a pozice
 * se mezi aktivitami liší. Cestu „Nevím" přidává rozhraní vždy
 * poslední, odděleně od odpovědí.
 */
export function orderedActivityOptions(
  activity: LearningActivity,
  profileId: string,
  maxAnswers: number,
): LearningOption[] {
  const shown = activity.options.slice(0, Math.max(1, maxAnswers));
  return optionOrder(`${profileId}:${activity.id}`, 0, shown.length).map(
    (index) => shown[index],
  );
}

/**
 * Druhý pokus po chybě (P2-5 auditu): první špatná volba
 * nezamyká aktivitu ani nezapisuje výsledek — ukáže se klidná
 * zpětná vazba a nápověda a lze zkusit znovu bez trestu.
 * Teprve druhá špatná volba (nebo „Nevím") aktivitu uzavře
 * a ukáže správnou odpověď. Úroveň nikdy neklesá.
 */
export interface ActivityAnswerResolution {
  /** Výsledek k zápisu; null = aktivita ještě běží (druhý pokus). */
  outcome: LearningOutcome | null;
  /** Umožnit další pokus. */
  allowRetry: boolean;
  /** Ukázat správnou odpověď. */
  showCorrect: boolean;
}

export function resolveActivityAnswer(input: {
  correct: boolean;
  hintShown: boolean;
  /** Už proběhl jeden špatný pokus. */
  secondAttempt: boolean;
}): ActivityAnswerResolution {
  if (input.correct) {
    return {
      outcome:
        input.hintShown || input.secondAttempt
          ? "correct-with-help"
          : "correct-independent",
      allowRetry: false,
      showCorrect: false,
    };
  }
  if (!input.secondAttempt) {
    return { outcome: null, allowRetry: true, showCorrect: false };
  }
  return { outcome: "incorrect", allowRetry: false, showCorrect: true };
}

/** Stav dovednosti (návrh kap. 4.3). Rychlost se neznámkuje. */
export type SkillLevel = 0 | 1 | 2 | 3;

export const SKILL_LEVEL_LABELS: Record<SkillLevel, LocalizedText> = {
  0: { cs: "Nezačato", sk: "Nezačaté" },
  1: { cs: "S pomocí", sk: "S pomocou" },
  2: { cs: "Samostatně", sk: "Samostatne" },
  3: { cs: "Jistě i po čase", sk: "Isto aj po čase" },
};

/** Jedna pozorovatelná dovednost modulu (3–7 na modul). */
export interface LearningSkill {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
}

export interface LearningOption {
  id: string;
  text: LocalizedText;
  /** Právě jedna možnost aktivity je bezpečná/správná cesta. */
  correct: boolean;
  /** Klidná zpětná vazba; nikdy netvrdí, že je pomoc na cestě. */
  feedback: LocalizedText;
}

/**
 * Přesný informační prvek aktivity kreslený kódem (Jiří
 * 14. 12. 2026): kde otázka závisí na počtu/tvaru/čase/scéně,
 * generovaná ilustrace informaci zkreslovala (např. 6 kruhů
 * u otázky na 3 tečky). Vizuál se vykresluje deterministicky
 * přesně podle dat, funguje i při volbě ARASAAC/bez obrázků
 * a ilustrace se u těchto aktivit nezobrazuje.
 */
export type LearningVisual =
  | { kind: "dots"; count: number }
  | { kind: "compare"; left: number; right: number }
  | { kind: "shape"; shape: "circle" | "square" }
  | { kind: "pattern"; sequence: ("circle" | "square")[] }
  | { kind: "number-sequence"; numbers: number[] }
  | { kind: "clock"; hour: number; minute: number }
  | { kind: "warning-bottle" }
  | { kind: "candle-curtain" }
  | { kind: "gas-leave" };

export interface LearningActivity {
  id: string;
  skillId: string;
  /** Přesný kódem kreslený prvek místo ilustrace (viz výše). */
  visual?: LearningVisual;
  /** Krátká situace před otázkou (volitelná). */
  situation?: LocalizedText;
  prompt: LocalizedText;
  /** 2–3 odpovědi; cestu „Nevím" přidává vždy rozhraní. */
  options: LearningOption[];
  /** Nápověda je vždy dostupná a její použití není chyba. */
  hint: LocalizedText;
  /** Vysvětlení po volbě „Nevím" — výklad, ne hodnocení. */
  unknownFeedback: LocalizedText;
}

export interface LearningLesson {
  id: string;
  title: LocalizedText;
  /** Krátký výklad, jeden odstavec = jedna myšlenka. */
  body: LocalizedText[];
  skillIds: string[];
}

export type LearningReviewStatus = "pending-review";

/**
 * Budoucí taxonomie osmi světů (architektura, ne rozsah 1.20.0):
 * bezpečnost je vždy první. Žádné AAC, laboratoř, studio ani
 * třídy se tímto nezavádějí.
 */
export const LEARNING_WORLDS = [
  "bezpecnost-a-pomoc",
  "zivotni-dovednosti",
  "emoce-a-vztahy",
  "priroda",
  "veda-a-technika",
  "matematika-a-logika",
  "jazyk-a-komunikace",
  "digitalni-gramotnost",
] as const;
export type LearningWorld = (typeof LEARNING_WORLDS)[number];

/** Jednoduchý individuální cíl/plán: jedna dovednost, klidné opakování. */
export interface LearningGoal {
  moduleId: string;
  skillId: string;
  /** Kdy se má dovednost znovu nabídnout (přenos/zapamatování). */
  reviewAfterDays: number;
}

export interface LearningModule {
  id: string;
  /** Svět z taxonomie; bezpečnostní moduly patří do prvního. */
  world?: LearningWorld;
  /** Piktogram/ikona pro kartu; doplněk textu, ne náhrada. */
  icon: string;
  title: LocalizedText;
  subtitle: LocalizedText;
  goal: LocalizedText;
  /** Orientační doporučení aktivity; žádná horní hranice. */
  ageHint: LocalizedText;
  /** Věcná poznámka pro dospělý/senior režim (bez zdětinštění). */
  adultNote: LocalizedText;
  /** Obsah čeká na odbornou revizi — nikdy se nevydává za schválený. */
  reviewStatus: LearningReviewStatus;
  reviewNote: LocalizedText;
  modes: LearningMode[];
  skills: LearningSkill[];
  lessons: LearningLesson[];
  activities: LearningActivity[];
}

/** Klíč pokroku dovednosti: `learning:<moduleId>:<skillId>`. */
export function learningProgressKey(moduleId: string, skillId: string): string {
  return `learning:${moduleId}:${skillId}`;
}

export function parseLearningProgressKey(
  key: string,
): { moduleId: string; skillId: string } | null {
  const match = /^learning:([a-z0-9-]+):([a-z0-9-]+)$/.exec(key);
  if (!match) return null;
  return { moduleId: match[1], skillId: match[2] };
}

export type LearningOutcome =
  | "correct-independent"
  | "correct-with-help"
  | "unsure"
  | "incorrect";

export interface LearningProgressRecord {
  level: SkillLevel;
  attempts: number;
  correct: number;
  /** Poslední výsledek — podklad pro klidné opakování. */
  lastOutcome: LearningOutcome | null;
  /** ISO čas poslední aktivity; jen pro pořadí opakování, ne tlak. */
  lastAt: string | null;
}

/** Pokrok jednoho profilu: klíč `learning:<module>:<skill>` → záznam. */
export type LearningProfileProgress = Record<string, LearningProgressRecord>;

/** Pokrok per profil — stejný tvar jako sync `progress.byProfile`. */
export type LearningProgressByProfile = Record<string, LearningProfileProgress>;

export function emptyLearningRecord(): LearningProgressRecord {
  return { level: 0, attempts: 0, correct: 0, lastOutcome: null, lastAt: null };
}

function clampLevel(value: unknown): SkillLevel {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : 0;
  return Math.min(3, Math.max(0, n)) as SkillLevel;
}

function safeCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(10_000_000, Math.max(0, Math.floor(value)))
    : 0;
}

const OUTCOMES: readonly string[] = [
  "correct-independent",
  "correct-with-help",
  "unsure",
  "incorrect",
];

/** Normalizace záznamu z libovolného (i poškozeného) vstupu. */
export function normalizeLearningRecord(value: unknown): LearningProgressRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return emptyLearningRecord();
  }
  const rec = value as Record<string, unknown>;
  return {
    level: clampLevel(rec.level),
    attempts: safeCount(rec.attempts),
    correct: safeCount(rec.correct),
    lastOutcome:
      typeof rec.lastOutcome === "string" && OUTCOMES.includes(rec.lastOutcome)
        ? (rec.lastOutcome as LearningOutcome)
        : null,
    lastAt: typeof rec.lastAt === "string" && rec.lastAt ? rec.lastAt : null,
  };
}

/** Normalizace pokroku profilu; neznámé/poškozené klíče se zahodí. */
export function normalizeLearningProgress(value: unknown): LearningProfileProgress {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const out: LearningProfileProgress = {};
  for (const [key, record] of Object.entries(value as Record<string, unknown>)) {
    if (!parseLearningProgressKey(key)) continue;
    out[key] = normalizeLearningRecord(record);
  }
  return out;
}

export function skillRecord(
  progress: LearningProfileProgress,
  moduleId: string,
  skillId: string,
): LearningProgressRecord {
  return progress[learningProgressKey(moduleId, skillId)] ?? emptyLearningRecord();
}

function sameDay(a: string | null, b: string): boolean {
  return a !== null && a.slice(0, 10) === b.slice(0, 10);
}

/**
 * Zápis výsledku aktivity. Úroveň nikdy neklesá a „Nevím" není
 * chyba: správně samostatně → aspoň „samostatně" (při opakování
 * v jiný den „jistě i po čase"), správně s pomocí i „Nevím"
 * s vysvětlením → aspoň „s pomocí", jiná volba úroveň nemění.
 */
export function recordActivityResult(
  progress: LearningProfileProgress,
  moduleId: string,
  skillId: string,
  outcome: LearningOutcome,
  nowIso: string = new Date().toISOString(),
): LearningProfileProgress {
  const key = learningProgressKey(moduleId, skillId);
  const prev = normalizeLearningRecord(progress[key]);
  let level = prev.level;
  if (outcome === "correct-independent") {
    level = (prev.level >= 2 && !sameDay(prev.lastAt, nowIso)
      ? 3
      : Math.max(prev.level, 2)) as SkillLevel;
  } else if (outcome === "correct-with-help" || outcome === "unsure") {
    level = Math.max(prev.level, 1) as SkillLevel;
  }
  return {
    ...progress,
    [key]: {
      level,
      attempts: prev.attempts + 1,
      correct:
        prev.correct +
        (outcome === "correct-independent" || outcome === "correct-with-help" ? 1 : 0),
      lastOutcome: outcome,
      lastAt: nowIso,
    },
  };
}

/**
 * Slučování dvou záznamů: úroveň i počty max, poslední výsledek
 * podle pozdějšího času. Stejná zásada jako sync mergeProgress.
 */
export function mergeLearningRecord(
  a: LearningProgressRecord,
  b: LearningProgressRecord,
): LearningProgressRecord {
  const later =
    (a.lastAt ?? "") >= (b.lastAt ?? "") ? a : b;
  return {
    level: Math.max(a.level, b.level) as SkillLevel,
    attempts: Math.max(a.attempts, b.attempts),
    correct: Math.max(a.correct, b.correct),
    lastOutcome: later.lastOutcome,
    lastAt: later.lastAt,
  };
}

export function mergeLearningProgress(
  a: LearningProfileProgress,
  b: LearningProfileProgress,
): LearningProfileProgress {
  const left = normalizeLearningProgress(a);
  const right = normalizeLearningProgress(b);
  const out: LearningProfileProgress = { ...left };
  for (const [key, record] of Object.entries(right)) {
    out[key] = out[key] ? mergeLearningRecord(out[key], record) : record;
  }
  return out;
}

export function mergeLearningProgressByProfile(
  a: LearningProgressByProfile,
  b: LearningProgressByProfile,
): LearningProgressByProfile {
  const out: LearningProgressByProfile = {};
  for (const profileId of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) {
    out[profileId] = mergeLearningProgress(a?.[profileId] ?? {}, b?.[profileId] ?? {});
  }
  return out;
}

/**
 * Převod do tvaru sync `Progress` jednoho profilu: klíč
 * `learning:<module>:<skill>`, stars = úroveň 0–3, count = pokusy.
 * Sync slučování (mergeProgress) nad tímto tvarem bere max,
 * takže se úroveň ani počet pokusů synchronizací nesníží.
 * Pozn.: validátor pokroku musí klíče `learning:` povolit —
 * to je integrační krok koordinátora, tady se nic neodesílá.
 */
export function toSyncProgress(progress: LearningProfileProgress): Progress {
  const out: Progress = {};
  for (const [key, record] of Object.entries(normalizeLearningProgress(progress))) {
    out[key] = { stars: record.level, count: record.attempts, skills: {} };
  }
  return out;
}

/** Zpětný převod ze sync `Progress`; cizí klíče (scénáře) ignoruje. */
export function fromSyncProgress(progress: Progress): LearningProfileProgress {
  const out: LearningProfileProgress = {};
  if (typeof progress !== "object" || progress === null) return out;
  for (const [key, record] of Object.entries(progress)) {
    if (!parseLearningProgressKey(key)) continue;
    const rec = (record ?? {}) as { stars?: unknown; count?: unknown };
    out[key] = {
      level: clampLevel(rec.stars),
      attempts: safeCount(rec.count),
      correct: 0,
      lastOutcome: null,
      lastAt: null,
    };
  }
  return out;
}

/** Lokální úložiště pokroku učení (jen zařízení, žádný server). */
export const LEARNING_PROGRESS_KEY = "mz_learning_progress";

export interface LearningStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): LearningStorageLike | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadLearningProgressByProfile(
  storage: LearningStorageLike | null = defaultStorage(),
): LearningProgressByProfile {
  if (!storage) return {};
  try {
    const raw = storage.getItem(LEARNING_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    const out: LearningProgressByProfile = {};
    for (const [profileId, progress] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      out[profileId] = normalizeLearningProgress(progress);
    }
    return out;
  } catch {
    return {};
  }
}

export function saveLearningProgressByProfile(
  byProfile: LearningProgressByProfile,
  storage: LearningStorageLike | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(LEARNING_PROGRESS_KEY, JSON.stringify(byProfile));
  } catch {
    // Plné/blokované úložiště nesmí shodit učení.
  }
}

export function loadLearningProgress(
  profileId: string,
  storage: LearningStorageLike | null = defaultStorage(),
): LearningProfileProgress {
  return loadLearningProgressByProfile(storage)[profileId] ?? {};
}

/** Uloží pokrok profilu lokálně a oznámí změnu (pro integraci syncu). */
export function saveLearningProgress(
  profileId: string,
  progress: LearningProfileProgress,
  storage: LearningStorageLike | null = defaultStorage(),
): void {
  const byProfile = loadLearningProgressByProfile(storage);
  byProfile[profileId] = normalizeLearningProgress(progress);
  saveLearningProgressByProfile(byProfile, storage);
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("mz-learning-progress", { detail: { profileId } }),
      );
    }
  } catch {
    // Oznámení je jen pomůcka pro integraci, ne podmínka uložení.
  }
}

/** Rozpracovaný krok modulu (QA C-20261214-03, FAIL-2). */
export interface LearningResumeState {
  /** Krok v modulu (0 = úvod, pak výklady, aktivity, závěr). */
  step: number;
  /** Zvolená odpověď aktivity, aby se po návratu nepočítala znovu. */
  selected: string | null;
  hintShown: boolean;
}

export const LEARNING_RESUME_KEY = "mz_learning_resume";

type LearningResumeByProfile = Record<
  string,
  Record<string, LearningResumeState>
>;

function normalizeResume(value: unknown): LearningResumeState | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as { step?: unknown; selected?: unknown; hintShown?: unknown };
  if (typeof v.step !== "number" || !Number.isInteger(v.step) || v.step < 0) {
    return null;
  }
  return {
    step: v.step,
    selected: typeof v.selected === "string" ? v.selected : null,
    hintShown: v.hintShown === true,
  };
}

function loadResumeByProfile(
  storage: LearningStorageLike | null,
): LearningResumeByProfile {
  if (!storage) return {};
  try {
    const raw = storage.getItem(LEARNING_RESUME_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    const out: LearningResumeByProfile = {};
    for (const [profileId, modules] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (typeof modules !== "object" || modules === null) continue;
      out[profileId] = {};
      for (const [moduleId, state] of Object.entries(
        modules as Record<string, unknown>,
      )) {
        const normalized = normalizeResume(state);
        if (normalized) out[profileId][moduleId] = normalized;
      }
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Rozpracovaný krok modulu pro profil — jen lokálně v zařízení
 * (klíč mz_* smaže i „Smazat všechna data"), nesynchronizuje se.
 * Po dokončení modulu se maže (saveLearningResume se stepem
 * závěru volající neukládá, místo toho clearLearningResume).
 */
export function loadLearningResume(
  profileId: string,
  moduleId: string,
  storage: LearningStorageLike | null = defaultStorage(),
): LearningResumeState | null {
  return loadResumeByProfile(storage)[profileId]?.[moduleId] ?? null;
}

export function saveLearningResume(
  profileId: string,
  moduleId: string,
  state: LearningResumeState,
  storage: LearningStorageLike | null = defaultStorage(),
): void {
  if (!storage) return;
  const normalized = normalizeResume(state);
  if (!normalized) return;
  try {
    const byProfile = loadResumeByProfile(storage);
    byProfile[profileId] = { ...(byProfile[profileId] ?? {}), [moduleId]: normalized };
    storage.setItem(LEARNING_RESUME_KEY, JSON.stringify(byProfile));
  } catch {
    // Plné/blokované úložiště nesmí shodit učení.
  }
}

export function clearLearningResume(
  profileId: string,
  moduleId: string,
  storage: LearningStorageLike | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    const byProfile = loadResumeByProfile(storage);
    if (!byProfile[profileId]?.[moduleId]) return;
    delete byProfile[profileId][moduleId];
    storage.setItem(LEARNING_RESUME_KEY, JSON.stringify(byProfile));
  } catch {
    // Viz saveLearningResume.
  }
}

export type RecommendationKind =
  | "repeat-unsure"
  | "repeat-with-help"
  | "new"
  | "strengthen"
  | "review-confident";

export interface LearningRecommendation {
  moduleId: string;
  activityId: string;
  skillId: string;
  kind: RecommendationKind;
  /** Průhledné vysvětlení, proč právě tato aktivita (návrh kap. 5). */
  reason: LocalizedText;
}

interface SkillCandidate {
  module: LearningModule;
  skill: LearningSkill;
  record: LearningProgressRecord;
  order: number;
}

function pickActivity(
  module: LearningModule,
  skillId: string,
  attempts: number,
): LearningActivity | null {
  const activities = module.activities.filter((a) => a.skillId === skillId);
  if (activities.length === 0) return null;
  // Nejdřív stejný příklad, potom obměna — střídání podle pokusů.
  return activities[attempts % activities.length];
}

/**
 * Odstup opakování podle úrovně (dny): nejistá/s pomocí 1 den,
 * samostatně 3 dny, jistě 7 dní. Jednoduchý návrh k otestování,
 * ne vědecký algoritmus; pauza nikdy netrestá a nic se neresetuje.
 */
export function reviewIntervalDays(record: LearningProgressRecord): number {
  if (record.level >= 3) return 7;
  if (record.level === 2) return 3;
  return 1;
}

/** Dovednost je zralá k opakování po odstupu (viz reviewAfterDays cíle). */
export function isReviewDue(
  record: LearningProgressRecord,
  nowMs: number = Date.now(),
): boolean {
  if (!record.lastAt || record.attempts === 0) return false;
  const last = Date.parse(record.lastAt);
  if (!Number.isFinite(last)) return false;
  return nowMs - last >= reviewIntervalDays(record) * 24 * 60 * 60 * 1000;
}

/** Individuální cíl opakování dovednosti (reviewAfterDays podle úrovně). */
export function learningGoalFor(
  moduleId: string,
  skillId: string,
  record: LearningProgressRecord,
): LearningGoal {
  return { moduleId, skillId, reviewAfterDays: reviewIntervalDays(record) };
}

/**
 * Klidné opakování s odstupem, bez tlaku: dovednost zralá
 * k zopakování po odstupu (1/3/7 dní podle úrovně) má přednost
 * před novou; čerstvě procvičená se hned znovu nenabízí, takže
 * se doporučení při opakovaném „Nevím" nezacyklí — mezitím
 * nabídne novou dovednost. Dovednost, kde opakovaně (3+ pokusů)
 * nepomohlo ani vysvětlení, ustoupí nové dovednosti a vrátí se
 * až po ní (s nápovědou v aktivitě). Bez streaků a ztrát;
 * doporučení je nabídka s vysvětlením, ne povinnost.
 */
export function recommendNextActivity(
  modules: readonly LearningModule[],
  progress: LearningProfileProgress,
  nowMs: number = Date.now(),
): LearningRecommendation | null {
  const candidates: SkillCandidate[] = [];
  let order = 0;
  for (const module of modules) {
    for (const skill of module.skills) {
      candidates.push({
        module,
        skill,
        record: skillRecord(progress, module.id, skill.id),
        order: order++,
      });
    }
  }
  if (candidates.length === 0) return null;

  const byOldest = (a: SkillCandidate, b: SkillCandidate) =>
    (a.record.lastAt ?? "").localeCompare(b.record.lastAt ?? "") || a.order - b.order;
  const unsure = (c: SkillCandidate) =>
    c.record.lastOutcome === "unsure" || c.record.lastOutcome === "incorrect";
  const due = (c: SkillCandidate) => isReviewDue(c.record, nowMs);
  // Opakované „Nevím" bez jediného úspěchu nesmí donekonečna
  // blokovat nové dovednosti.
  const stuck = (c: SkillCandidate) =>
    unsure(c) && c.record.attempts >= 3 && c.record.correct === 0;
  const kindOf = (c: SkillCandidate): RecommendationKind =>
    unsure(c)
      ? "repeat-unsure"
      : c.record.level === 1
        ? "repeat-with-help"
        : c.record.level === 2
          ? "strengthen"
          : "review-confident";

  const groups: { kind: RecommendationKind | null; items: SkillCandidate[] }[] = [
    // 1) Zralé k opakování po odstupu, nejistá nejdřív.
    {
      kind: null,
      items: candidates
        .filter((c) => c.record.attempts > 0 && due(c) && !stuck(c))
        .sort((a, b) => Number(unsure(b)) - Number(unsure(a)) || byOldest(a, b)),
    },
    // 2) Nová dovednost.
    {
      kind: "new",
      items: candidates
        .filter((c) => c.record.level === 0 && c.record.attempts === 0)
        .sort((a, b) => a.order - b.order),
    },
    // 3) Zaseknutá nejistá (až po nové) a ostatní procvičené,
    //    i když odstup ještě neuplynul — jen když není nic jiného.
    {
      kind: null,
      items: candidates
        .filter((c) => c.record.attempts > 0 && (stuck(c) || !due(c)))
        .sort(byOldest),
    },
  ];

  for (const group of groups) {
    for (const candidate of group.items) {
      const activity = pickActivity(
        candidate.module,
        candidate.skill.id,
        candidate.record.attempts,
      );
      if (!activity) continue;
      const kind = group.kind ?? kindOf(candidate);
      return {
        moduleId: candidate.module.id,
        activityId: activity.id,
        skillId: candidate.skill.id,
        kind,
        reason: recommendationReason(kind, candidate.skill),
      };
    }
  }
  return null;
}

function recommendationReason(
  kind: RecommendationKind,
  skill: LearningSkill,
): LocalizedText {
  switch (kind) {
    case "repeat-unsure":
      return {
        cs: `Opakujeme „${skill.title.cs}" po odstupu, protože minule pomohlo vysvětlení. Klidně znovu, bez spěchu.`,
        sk: `Opakujeme „${skill.title.sk}" po odstupe, pretože minule pomohlo vysvetlenie. Pokojne znova, bez náhlenia.`,
      };
    case "repeat-with-help":
      return {
        cs: `Opakujeme „${skill.title.cs}", protože minule pomohla nápověda.`,
        sk: `Opakujeme „${skill.title.sk}", pretože minule pomohla nápoveda.`,
      };
    case "new":
      return {
        cs: `Nová dovednost „${skill.title.cs}" — další klidný krok.`,
        sk: `Nová zručnosť „${skill.title.sk}" — ďalší pokojný krok.`,
      };
    case "strengthen":
      return {
        cs: `Zopakujeme „${skill.title.cs}", aby dovednost zůstala jistá i po čase.`,
        sk: `Zopakujeme „${skill.title.sk}", aby zručnosť zostala istá aj po čase.`,
      };
    case "review-confident":
      return {
        cs: `Vše je zatím jisté. Nabízíme klidné zopakování „${skill.title.cs}", kdykoli se hodí.`,
        sk: `Všetko je zatiaľ isté. Ponúkame pokojné zopakovanie „${skill.title.sk}", kedykoľvek sa hodí.`,
      };
  }
}

export interface ModulePortfolio {
  moduleId: string;
  /** Počty dovedností podle úrovně 0–3. */
  byLevel: Record<SkillLevel, number>;
  totalSkills: number;
  /** Všechny dovednosti aspoň samostatně. */
  completed: boolean;
  skills: { skillId: string; level: SkillLevel; attempts: number }[];
}

export interface LearningPortfolio {
  modules: ModulePortfolio[];
  totalSkills: number;
  byLevel: Record<SkillLevel, number>;
  completedModules: number;
}

/** Přehled portfolia bez žebříčků a srovnávání (návrh kap. 6). */
export function portfolioSummary(
  modules: readonly LearningModule[],
  progress: LearningProfileProgress,
): LearningPortfolio {
  const byLevel: Record<SkillLevel, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  let totalSkills = 0;
  let completedModules = 0;
  const modulePortfolios = modules.map((module) => {
    const moduleByLevel: Record<SkillLevel, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
    const skills = module.skills.map((skill) => {
      const record = skillRecord(progress, module.id, skill.id);
      moduleByLevel[record.level] += 1;
      byLevel[record.level] += 1;
      totalSkills += 1;
      return { skillId: skill.id, level: record.level, attempts: record.attempts };
    });
    const completed =
      module.skills.length > 0 && skills.every((s) => s.level >= 2);
    if (completed) completedModules += 1;
    return {
      moduleId: module.id,
      byLevel: moduleByLevel,
      totalSkills: module.skills.length,
      completed,
      skills,
    };
  });
  return { modules: modulePortfolios, totalSkills, byLevel, completedModules };
}

/** Zakázané konkrétní osoby ve scénářích (trvalé pravidlo 10. 12. 2026). */
export const FORBIDDEN_PERSON_PATTERN =
  /brášk|bratříč|sestřič|babičk|dědeč|mamk|mamin|taťk|tatín|sourozen|braček|babk|mamičk|ocko/i;

/** Simulace nikdy netvrdí, že je pomoc na cestě (trvalé pravidlo 10. 12. 2026). */
export const HELP_ARRIVING_PATTERN =
  /pomoc (už )?(jede|jedou)|sanitka (už )?jede|hasiči (už )?jedou|policie (už )?jede|pomoc (už )?(ide|idú)|sanitka (už )?ide|hasiči (už )?idú/i;

function localizedTexts(module: LearningModule): LocalizedText[] {
  const texts: LocalizedText[] = [
    module.title,
    module.subtitle,
    module.goal,
    module.ageHint,
    module.adultNote,
    module.reviewNote,
  ];
  for (const skill of module.skills) texts.push(skill.title, skill.description);
  for (const lesson of module.lessons) {
    texts.push(lesson.title, ...lesson.body);
  }
  for (const activity of module.activities) {
    if (activity.situation) texts.push(activity.situation);
    texts.push(activity.prompt, activity.hint, activity.unknownFeedback);
    for (const option of activity.options) texts.push(option.text, option.feedback);
  }
  return texts;
}

/**
 * Validace dat modulů — vrací seznam chyb (prázdný = v pořádku).
 * Hlídá tvar, SK překlady, max. 3 odpovědi, právě jednu správnou
 * cestu, obecné osoby, zákaz tvrzení o pomoci na cestě a označení revize.
 */
export function validateLearningModules(
  modules: readonly LearningModule[],
): string[] {
  const errors: string[] = [];
  const moduleIds = new Set<string>();
  for (const module of modules) {
    if (moduleIds.has(module.id)) errors.push(`${module.id}: duplicitní id modulu`);
    moduleIds.add(module.id);
    if (!/^[a-z0-9-]+$/.test(module.id)) errors.push(`${module.id}: id není slug`);
    if (module.reviewStatus !== "pending-review") {
      errors.push(`${module.id}: chybí označení „čeká na odbornou revizi"`);
    }
    if (module.modes.length === 0) errors.push(`${module.id}: žádné režimy`);
    for (const mode of module.modes) {
      if (!isLearningMode(mode)) errors.push(`${module.id}: neznámý režim ${mode}`);
    }
    if (module.skills.length < 3 || module.skills.length > 7) {
      errors.push(`${module.id}: dovedností má být 3–7, je ${module.skills.length}`);
    }
    if (module.lessons.length === 0) errors.push(`${module.id}: chybí výklad`);
    if (module.activities.length === 0) errors.push(`${module.id}: chybí aktivity`);

    const skillIds = new Set<string>();
    for (const skill of module.skills) {
      if (skillIds.has(skill.id)) errors.push(`${module.id}: duplicitní dovednost ${skill.id}`);
      skillIds.add(skill.id);
      if (!/^[a-z0-9-]+$/.test(skill.id)) {
        errors.push(`${module.id}/${skill.id}: id dovednosti není slug`);
      }
    }
    for (const lesson of module.lessons) {
      if (lesson.body.length === 0) errors.push(`${module.id}/${lesson.id}: prázdný výklad`);
      for (const skillId of lesson.skillIds) {
        if (!skillIds.has(skillId)) {
          errors.push(`${module.id}/${lesson.id}: neznámá dovednost ${skillId}`);
        }
      }
    }
    const activityIds = new Set<string>();
    const coveredSkills = new Set<string>();
    for (const activity of module.activities) {
      if (activityIds.has(activity.id)) {
        errors.push(`${module.id}: duplicitní aktivita ${activity.id}`);
      }
      activityIds.add(activity.id);
      if (!skillIds.has(activity.skillId)) {
        errors.push(`${module.id}/${activity.id}: neznámá dovednost ${activity.skillId}`);
      }
      coveredSkills.add(activity.skillId);
      if (activity.options.length < 2 || activity.options.length > 3) {
        errors.push(
          `${module.id}/${activity.id}: odpovědí má být 2–3, je ${activity.options.length}`,
        );
      }
      if (activity.visual) {
        const v = activity.visual;
        if (v.kind === "dots" && !(v.count >= 1 && v.count <= 20)) {
          errors.push(`${module.id}/${activity.id}: vizuál teček mimo rozsah`);
        }
        if (v.kind === "compare" && !(v.left >= 1 && v.right >= 1 && v.left !== v.right)) {
          errors.push(`${module.id}/${activity.id}: vizuál porovnání musí mít různé počty`);
        }
        if (v.kind === "clock" && !(v.hour >= 1 && v.hour <= 12 && v.minute >= 0 && v.minute < 60)) {
          errors.push(`${module.id}/${activity.id}: vizuál hodin mimo rozsah`);
        }
        if (v.kind === "pattern" && v.sequence.length < 3) {
          errors.push(`${module.id}/${activity.id}: vizuál vzoru je krátký`);
        }
        if (v.kind === "number-sequence" && v.numbers.length < 2) {
          errors.push(`${module.id}/${activity.id}: vizuál řady je krátký`);
        }
      }
      const correct = activity.options.filter((o) => o.correct).length;
      if (correct !== 1) {
        errors.push(`${module.id}/${activity.id}: správná cesta má být právě jedna, je ${correct}`);
      }
    }
    for (const skillId of skillIds) {
      if (!coveredSkills.has(skillId)) {
        errors.push(`${module.id}/${skillId}: dovednost nemá aktivitu`);
      }
    }
    for (const text of localizedTexts(module)) {
      if (!text.cs.trim()) errors.push(`${module.id}: prázdný český text`);
      if (!text.sk.trim()) errors.push(`${module.id}: chybí slovenský překlad u „${text.cs}"`);
      for (const value of [text.cs, text.sk]) {
        if (FORBIDDEN_PERSON_PATTERN.test(value)) {
          errors.push(`${module.id}: zakázaná konkrétní osoba v textu „${value}"`);
        }
        if (HELP_ARRIVING_PATTERN.test(value)) {
          errors.push(`${module.id}: zakázaná formulace o jedoucí pomoci „${value}"`);
        }
      }
    }
  }
  return errors;
}

/**
 * Měření přenosu/zapamatování: dovednost je „jistě i po čase",
 * když byla samostatně zvládnutá a od posledního úspěchu uplynul
 * odstup. Jen lokální výpočet z pokroku, žádná telemetrie navíc.
 */
export function retainedSkills(
  progress: LearningProfileProgress,
  nowMs: number = Date.now(),
  minGapDays = 7,
): string[] {
  return Object.entries(normalizeLearningProgress(progress))
    .filter(([, r]) => r.level >= 2 && r.lastAt !== null &&
      nowMs - Date.parse(r.lastAt) >= minGapDays * 24 * 60 * 60 * 1000)
    .map(([key]) => key);
}
