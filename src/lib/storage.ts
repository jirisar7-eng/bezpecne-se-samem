import type { Progress, Scenario, Settings } from "../types";
import { DEFAULT_AI_SETTINGS } from "./ai";
import { DEFAULT_THEME } from "./theme";
import { validateScenario } from "./scenarioValidator";
import { BUILT_IN_SCENARIO_IDS, validateProgress, validateSettings } from "./storageValidator";

const SETTINGS_KEY = "mz_settings";
const PROGRESS_KEY = "mz_progress";
const CUSTOM_KEY = "mz_custom_scenarios";

/** Název složky podle čísla (stejně jako v Android aplikaci). */
export function numberName(number: string): string {
  switch (number) {
    case "150":
      return "hasiči";
    case "155":
      return "záchranka";
    case "158":
      return "policie";
    default:
      return "tísňová linka";
  }
}

export function loadCustomScenarios(): Scenario[] {
  try {
    const raw = localStorage.getItem(CUSTOM_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    // Vlastní scénáře od rodičů projdou stejnou validací jako vestavěné
    // (1.10.1): neplatný scénář se přeskočí, aplikace nespadne.
    // Izolace per záznam (P2-02): jeden poškozený záznam nesmí
    // zahodit ostatní; duplicitní id vyhrává první záznam a
    // numberName se normalizuje z čísla (P2-01), uložené hodnotě
    // se nevěří.
    const out: Scenario[] = [];
    const seen = new Set<string>();
    for (const record of parsed.slice(0, 512)) {
      try {
        if (
          !record ||
          typeof record !== "object" ||
          Array.isArray(record) ||
          (record as Scenario).custom !== true ||
          validateScenario(record).length !== 0
        ) {
          continue;
        }
        const scenario = record as Scenario;
        if (seen.has(scenario.id)) continue;
        seen.add(scenario.id);
        out.push({ ...scenario, numberName: numberName(scenario.number) });
      } catch {
        // Poškozený záznam se přeskočí.
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function saveCustomScenarios(list: Scenario[]): void {
  try {
    const prevRaw = localStorage.getItem(CUSTOM_KEY);
    const prevParsed = prevRaw ? (JSON.parse(prevRaw) as unknown) : [];
    const prev = (Array.isArray(prevParsed) ? prevParsed : []).filter(
      (s): s is Scenario =>
        !!s && typeof s === "object" && typeof (s as Scenario).id === "string",
    );
    const prevById = new Map(prev.map((s) => [s.id, s]));
    const stamped = list.map((s) => {
      const before = prevById.get(s.id);
      const { updatedAt: _u, ...rest } = s;
      const { updatedAt: _bu, ...beforeRest } = before ?? ({} as Scenario);
      return before && JSON.stringify(rest) === JSON.stringify(beforeRest)
        ? s
        : { ...s, updatedAt: new Date().toISOString() };
    });
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(stamped));
  } catch {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(list));
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("mz-sync-dirty", { detail: "custom_scenarios" }),
    );
  }
}

export const DEFAULT_SETTINGS: Settings = {
  childName: "",
  childAge: null,
  street: "",
  houseNumber: "",
  city: "",
  /** Předčítání (1.18.2) — výchozí ZAPNUTO: dispečer mluví sám. */
  tts: true,
  calmMode: true,
  /** Migrace 1.18.2 už proběhla (čerstvá instalace = zapnutý hlas). */
  ttsMigrated182: true,
  ai: { ...DEFAULT_AI_SETTINGS },
  placeNote: "",
  access: { state: "neuvedeno", note: "" },
  healthNotes: "",
  healthNotesAllowed: false,
  adultsAtHome: "",
  closeContact: "",
  rescueButton: true,
  /** Hlasový vstup STT (1.5.0) — opt-in, výchozí vypnuto. */
  sttEnabled: false,
  /** Piktogramy u odpovědí (1.5.0, výchozí zapnuto). */
  pictograms: true,
  /** Souhlas s unikátním připojením (otisk IP) — opt-in, výchozí vypnuto. */
  statsEnabled: false,
  /** SAFETY_EXIT (1.19.0) — neaktivní, výchozí vypnuté. */
  safetyExit: { parentEnabled: false, country: "cz" },
  /** Motiv (1.6.0) — výchozí světlý modrý. */
  theme: { ...DEFAULT_THEME },
  /** Preference témat výuky (1.18.5) — prázdné = výchozí viditelnost. */
  topics: {},
  /** Jazyk aplikace (1.18.7) — výchozí čeština. */
  language: "cs",
  /** Hlas předčítání (1.18.7) — výchozí systémový. */
  voice: { source: "system", gender: "female", geminiVoice: "Kore", speed: "normal", tone: "calm" },
  /** Hudba na pozadí (1.18.8) — výchozí VYPNUTO, klidné místo bez zpěvu. */
  musicEnabled: false,
  musicTrack: "dream",
  /** Hlasitost písniček (1.18.8) — výchozí tiše 25 %. */
  musicVolume: 0.25,
  activityImageSource: "generated",
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, ai: { ...DEFAULT_AI_SETTINGS }, access: { ...DEFAULT_SETTINGS.access }, theme: { ...DEFAULT_THEME } };
    const parsed = JSON.parse(raw) as unknown;
    // Validace (1.10.1): jen známé klíče a správné typy, jinak výchozí.
    // Migrace je součástí validace: staré nastavení bez ai = AI vypnuté,
    // částečné ai se doplní výchozími hodnotami, nová pole pro krizovou
    // kartu (1.4.0), záchrannou brzdu a motiv (1.6.0) se doplní.
    // Když je opt-in zdravotních poznámek vypnutý, text poznámek se nesmí obnovit.
    const validated = validateSettings(parsed, DEFAULT_SETTINGS);
    // Migrace uloženého AI modelu (1.18.8): když validace model
    // nahradila výchozím z katalogu, uloží se zpět hned, ne až při
    // příští změně nastavení.
    const rawAi = (parsed as { ai?: Record<string, unknown> } | null)?.ai;
    const modelFields = [
      "model", "groqModel", "openRouterModel", "cloudflareModel", "zaiModel",
      "sambanovaModel", "nvidiaModel", "cohereModel", "ovhModel",
    ] as const;
    if (
      rawAi &&
      modelFields.some(
        (f) => typeof rawAi[f] === "string" && rawAi[f] !== validated.ai[f],
      )
    ) {
      saveSettings(validated);
    }
    return validated;
  } catch {
    return { ...DEFAULT_SETTINGS, ai: { ...DEFAULT_AI_SETTINGS }, access: { ...DEFAULT_SETTINGS.access }, theme: { ...DEFAULT_THEME } };
  }
}

export function saveSettings(settings: Settings): void {
  // Bezpečnost: když je opt-in zdravotních poznámek vypnutý, text se neukládá vůbec.
  const toSave: Settings = settings.healthNotesAllowed
    ? settings
    : { ...settings, healthNotes: "" };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(toSave));
  // Razítko LWW nastavení (Synthesis ID fáze 3): nastavuje se při
  // každé lokální úpravě, ne až při aplikování ze serveru —
  // jinak by čerstvá lokální změna prohrála se starším serverovým
  // dokumentem. Aplikování ze serveru (applyDocuments v lib/sync)
  // razítko vzápětí přepíše časem dokumentu, takže se cizí úprava
  // netváří jako lokální. Sync stav tu jen aktualizujeme, když
  // existuje; jeho tvar vlastní lib/sync (mz_sync_state).
  try {
    const rawState = localStorage.getItem("mz_sync_state");
    if (rawState) {
      const state = JSON.parse(rawState) as Record<string, unknown>;
      if (state && typeof state === "object" && !Array.isArray(state)) {
        state.settingsUpdatedAt = new Date().toISOString();
        localStorage.setItem("mz_sync_state", JSON.stringify(state));
      }
    }
  } catch {
    // Poškozený sync stav nesmí shodit uložení nastavení.
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("mz-sync-dirty", { detail: "settings" }));
  }
}

/** Id scénářů, jejichž pokrok se smí načíst: vestavěné + vlastní od rodičů. */
export function knownProgressIds(): string[] {
  return [...BUILT_IN_SCENARIO_IDS, ...loadCustomScenarios().map((s) => s.id)];
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    // Validace (1.10.1): jen známá id scénářů, hvězdy 0–3, pokusy ≥ 0.
    // Migrace 1.4.0: starý pokrok nemá skills — doplní se prázdným objektem.
    return validateProgress(parsed, knownProgressIds());
  } catch {
    return {};
  }
}

export function saveProgress(progress: Progress): void {
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
}

/* Smazání všech lokálních dat je centrálně v lib/localData.ts
   (ROD-294/295/299/309) — tady už žádná částečná varianta není,
   aby PIN/intro/session po smazání nezůstávaly. */

/** Domácí adresa z nastavení, nebo ukázková adresa. */
export function homeAddress(settings: Settings): string {
  if (settings.street && settings.houseNumber && settings.city) {
    return `${settings.street} ${settings.houseNumber}, ${settings.city}`;
  }
  return "Ulice Slunečná 12, Pardubice";
}

/** Nahradí zástupný text `{ADDR}` v textech scénářů adresou. */
export function fillAddress(text: string, settings: Settings): string {
  return text.replaceAll("{ADDR}", homeAddress(settings));
}
