/**
 * Nové výukové funkce 1.18.5 — sdílené typy a logika viditelnosti.
 *
 * Tři funkce, každá 30 položek (celkem 90):
 * - Najdi nebezpečí (N01–N30): scéna + přesně 4 nebezpečná místa.
 * - Rozhodovací příběhy (R01–R30): větvený graf, 3 hlavní kroky,
 *   riziková volba vede na odbočku s jemným návratem (1.18.24).
 * - Sociální příběhy (S01–S30): 5–8 kroků, jeden krok = jedna
 *   obrazovka, žádný test ani hodnocení.
 *
 * Texty jsou doslova z návrhu obsahu 1.18.5; datové soubory jsou
 * spotDanger185.ts, decisionStories185.ts a socialStories185.ts.
 */

/** Oblast odborné revize: zdraví (lékař / záchranář) nebo požární bezpečnost (HZS). */
export type ReviewKind = "health" | "fire";

/** Text odznaku u položek, které čekají na odbornou revizi. */
export const REVIEW_BADGE_TEXT = "Čeká na odborné schválení";

/** Popisky oblastí revize pro detail položky. */
export const REVIEW_LABELS: Record<ReviewKind, string> = {
  health: "zdraví",
  fire: "požární bezpečnost",
};

/** Jedno nebezpečné místo ve scéně „Najdi nebezpečí". */
export interface SpotDangerSpot {
  /** Popisek místa (např. „Horká plotna"). */
  label: string;
  /** Proč je to nebezpečné a co má dítě udělat — doslovný text ze zdroje. */
  text: string;
}

/** Scéna „Najdi nebezpečí" — přesně 4 nebezpečná místa. */
export interface SpotDangerScene {
  id: string;
  title: string;
  /** Prostředí scény (např. „kuchyně"). */
  environment: string;
  /** Popis ilustrace ze zdroje — podklad pro SVG schéma. */
  illustration: string;
  spots: SpotDangerSpot[];
  /** Patří mezi 12 výchozích viditelných. */
  defaultVisible: boolean;
  /** Značky odborné revize (prázdné = bez značky). */
  review: ReviewKind[];
}

/**
 * Rozhodovací příběhy — větvený model (1.18.24).
 * Příběh je graf uzlů: 3 hlavní kroky (stage 1–3), bezpečná volba
 * vede na další hlavní uzel, riziková volba na odbočkový uzel
 * s následkem a jemným návratem. Žádná volba není prohra ani trest.
 * Konec příběhu je uzel "end" a výuková karta.
 */
export type DecisionIconKey =
  | "health" | "shield" | "home" | "leaf" | "person" | "lock"
  | "phone" | "calm" | "target" | "book" | "star" | "family"
  | "key" | "pin" | "mobile" | "robot" | "sound" | "help"
  | "print" | "card" | "rocket" | "gear" | "palette" | "music"
  | "mic" | "speak";

/** Jedna volba v uzlu příběhu. */
export interface DecisionOption {
  /** Text volby, kterou dítě vybere (max ~8 slov). */
  label: string;
  /** Co se stane a poučení — klidně, bez strachu, max 2 věty. */
  result: string;
  /** Další uzel, nebo "end" na konci příběhu. */
  next: string;
  /** Bezpečná volba vedoucí dál hlavní cestou. */
  safe?: boolean;
}

/** Jeden uzel příběhu — posun situace + jedna otázka. */
export interface DecisionNode {
  /** Hlavní krok 1–3 (odbočka má krok uzlu, ze kterého vede). */
  stage: 1 | 2 | 3;
  /** Posun situace nebo následek předchozí volby. */
  text?: string;
  question: string;
  options: DecisionOption[];
}

/** Rozhodovací příběh — větvený graf, 3 hlavní kroky. */
export interface DecisionStory {
  id: string;
  title: string;
  topic: string;
  icon: DecisionIconKey;
  /** Výchozí situace příběhu, max 2 věty. */
  situation: string;
  /** Id prvního uzlu. */
  start: string;
  nodes: Record<string, DecisionNode>;
  /** Výuková karta na konci — 3 krátké body. */
  card: string[];
  defaultVisible: boolean;
  review: ReviewKind[];
}

/** Sociální příběh — 5–8 kroků, jeden krok = jedna obrazovka. */
export interface SocialStory {
  id: string;
  title: string;
  topic: string;
  /** Obsahový obrázek příběhu se Samem v public/ (bez úvodního lomítka), skládá se přes assetUrl. */
  image: string;
  /** Popis obrázku pro čtečky, česky i slovensky. */
  imageAlt: { cs: string; sk: string };
  steps: string[];
  defaultVisible: boolean;
  review: ReviewKind[];
}

export type LearningItem = SpotDangerScene | DecisionStory | SocialStory;

/**
 * Preference témat rodiče (1.18.5): přepínač pro každou položku
 * (N01–N30, R01–R30, S01–S30). Ukládá se v Settings.topics
 * (localStorage, vzor storage.ts). Chybějící přepínač = výchozí
 * viditelnost položky.
 */
export type TopicPreferences = Partial<Record<string, boolean>>;

/** Všechna id položek 1.18.5 — pro validaci uložených preferencí. */
export const ALL_LEARNING_IDS: readonly string[] = [
  "N01", "N02", "N03", "N04", "N05", "N06", "N07", "N08", "N09", "N10",
  "N11", "N12", "N13", "N14", "N15", "N16", "N17", "N18", "N19", "N20",
  "N21", "N22", "N23", "N24", "N25", "N26", "N27", "N28", "N29", "N30",
  "R01", "R02", "R03", "R04", "R05", "R06", "R07", "R08", "R09", "R10",
  "R11", "R12", "R13", "R14", "R15", "R16", "R17", "R18", "R19", "R20",
  "R21", "R22", "R23", "R24", "R25", "R26", "R27", "R28", "R29", "R30",
  "S01", "S02", "S03", "S04", "S05", "S06", "S07", "S08", "S09", "S10",
  "S11", "S12", "S13", "S14", "S15", "S16", "S17", "S18", "S19", "S20",
  "S21", "S22", "S23", "S24", "S25", "S26", "S27", "S28", "S29", "S30",
];

/**
 * Efektivní viditelnost položky: přepínač rodiče, jinak výchozí
 * viditelnost. Neznámá nebo poškozená hodnota = výchozí.
 */
export function isTopicVisible(
  item: Pick<LearningItem, "id" | "defaultVisible">,
  prefs?: TopicPreferences | null,
): boolean {
  const v = prefs?.[item.id];
  return typeof v === "boolean" ? v : item.defaultVisible;
}

/** Jen efektivně viditelné položky seznamu, ve stejném pořadí. */
export function visibleItems<T extends Pick<LearningItem, "id" | "defaultVisible">>(
  items: readonly T[],
  prefs?: TopicPreferences | null,
): T[] {
  return items.filter((i) => isTopicVisible(i, prefs));
}

/** Pochvala v podmiňovacím způsobu — nikdy netvrdí, že pomoc je na cestě. */
export const LEARNING_PRAISE =
  "Zvládl jsi to, pomoc bys úspěšně přivolal.";
