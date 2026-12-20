/**
 * Systémové „zpět" v SPA (1.18.18, P2 z auditu 1.18.17).
 *
 * Aplikace je jedna stránka a obrazovky se přepínají stavem, takže
 * bez historie prohlížeče vedlo systémové zpět (tlačítko/gesto na
 * mobilu, šipka v prohlížeči) rovnou ven z aplikace — rozehraný
 * trénink se ztratil do prázdna. App proto každou změnu obrazovky
 * zapisuje do historie (`pushState` se stejným URL, obrazovka
 * v `history.state`) a na `popstate` obrazovku obnoví: zpět
 * z hovoru vede na číselník, z číselníku na seznam situací,
 * ze seznamu domů.
 *
 * Bezpečnost:
 * - URL se nemění, takže deep linky `?ucet=1`, `?reset=<token>`
 *   a `#overeni=<token>` fungují dál; tokeny se do historie
 *   nezapisují (App historii zakládá až po úklidu adresy
 *   a stav nese jen obrazovku).
 * - Obrazovky rodičovské části (za PINem) se ze zpět neobnoví
 *   bez odemčené relace — App místo toho znovu nabídne PIN,
 *   stejně jako při běžném vstupu přes `goParent`.
 * - Cizí/chybějící stav (jiná stránka, starý záznam) se neobnovuje
 *   naslepo: `parseHistoryScreen` vrací null a App zůstane doma.
 *
 * Čisté funkce bez DOM, aby šly testovat v node
 * (tests/audit1818.test.ts).
 */
import type { Screen } from "../types";

/** Značka záznamu historie patřícího aplikaci. */
export const HISTORY_MARKER = "mz-screen-v1";

export interface HistoryEntry {
  marker: typeof HISTORY_MARKER;
  screen: Screen;
}

/** Všechny známé obrazovky — cizí jméno ze stavu se neobnoví. */
const SCREEN_NAMES = new Set([
  "landing",
  "installPwa",
  "home",
  "train",
  "settings",
  "whichNumber",
  "songs",
  "coloring",
  "linkaBezpeci",
  "address",
  "custom",
  "customEditor",
  "dial",
  "call",
  "freeCall",
  "score",
  "crisisCard",
  "parents",
  "profiles",
  "badges",
  "profileEditor",
  "spotDanger",
  "spotDangerDetail",
  "decisionStories",
  "decisionDetail",
  "socialStories",
  "socialDetail",
]);

/**
 * Obrazovky rodičovské části za PINem (stejný rozsah, kam App
 * vstupuje přes `goParent`). Dětské obrazovky vč. celého tréninku
 * (seznam, číselník, hovor, hodnocení) chráněné nejsou.
 */
const PARENT_PROTECTED = new Set([
  "custom",
  "customEditor",
  "parents",
  "profileEditor",
]);

export function isParentProtectedScreen(screen: Screen): boolean {
  if (screen.name === "profiles") return screen.mode === "parent";
  if (screen.name === "settings") {
    // Hub Nastavení (bez sekce) i běžné sekce jsou bez PINu; citlivé
    // kategorie se zamykají až uvnitř hubu (revize PIN bran 17. 12.
    // 2026, oprava 1.20.8). Chráněné jsou jen citlivé sekce.
    if (!screen.section) return false;
    // Účet rodiče je bez PINu (přihlášení); správa účtu se
    // zamyká až uvnitř stránky účtu (kontrakt 18. 12. 2026).
    return !["appearance", "sound", "voice", "language", "updates", "account"].includes(screen.section);
  }
  return PARENT_PROTECTED.has(screen.name);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Scénář v záznamu musí nést aspoň id a kroky, jinak se neobnoví. */
function hasScenario(screen: Record<string, unknown>): boolean {
  const scenario = screen.scenario;
  return (
    isRecord(scenario) &&
    typeof scenario.id === "string" &&
    Array.isArray(scenario.steps)
  );
}

function isValidScreen(value: unknown): value is Screen {
  if (!isRecord(value) || typeof value.name !== "string") return false;
  if (!SCREEN_NAMES.has(value.name)) return false;
  if (value.name === "dial" || value.name === "call" || value.name === "score") {
    if (!hasScenario(value)) return false;
  }
  if (value.name === "score" && !Array.isArray(value.results)) return false;
  if (
    (value.name === "spotDangerDetail" && typeof value.sceneId !== "string") ||
    (value.name === "decisionDetail" && typeof value.storyId !== "string") ||
    (value.name === "socialDetail" && typeof value.storyId !== "string")
  ) {
    return false;
  }
  if (value.name === "crisisCard") return isValidScreen(value.returnTo);
  return true;
}

/** Záznam historie pro danou obrazovku (pro pushState/replaceState). */
export function historyEntryFor(screen: Screen): HistoryEntry {
  return { marker: HISTORY_MARKER, screen };
}

/**
 * Obrazovka ze stavu historie, nebo null pro cizí/poškozený záznam.
 * Nikdy nehází.
 */
export function parseHistoryScreen(state: unknown): Screen | null {
  if (!isRecord(state) || state.marker !== HISTORY_MARKER) return null;
  return isValidScreen(state.screen) ? state.screen : null;
}

/**
 * Co má App udělat po `popstate`:
 * - "restore": obrazovku obnovit (dětská, nebo rodičovská
 *   s odemčenou relací),
 * - "pin": rodičovská obrazovka bez odemčené relace — nejdřív PIN,
 * - "home": cizí/chybějící záznam — zůstat v aplikaci doma.
 */
export type PopStateAction =
  | { kind: "restore"; screen: Screen }
  | { kind: "pin"; screen: Screen }
  | { kind: "home" };

export function resolvePopState(state: unknown, sessionUnlocked: boolean): PopStateAction {
  const screen = parseHistoryScreen(state);
  if (!screen) return { kind: "home" };
  if (isParentProtectedScreen(screen) && !sessionUnlocked) {
    return { kind: "pin", screen };
  }
  return { kind: "restore", screen };
}
