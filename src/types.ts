import type { AiSettings } from "./lib/ai";
import type { BadgeId } from "./lib/badges";
import type { ThemeSettings } from "./lib/theme";
import type { TopicPreferences } from "./data/learning185";

/** Druh piktogramu u odpovědi (1.5.0) — doplněk k textu, ne náhrada. */
export type PictogramKind = "ano" | "ne" | "nevim" | "bezpecí" | "nebezpeci" | "telefon" | "rec";

export interface DialogueOption {
  /** Text odpovědi, kterou dítě vybere. */
  text: string;
  /**
   * Zda je odpověď dobrá (pro hodnocení a tipy). Pozorování stavu
   * („dýchá / nedýchá / nevím") je vždy ok — dítě popisuje, co
   * vidí, a žádná poctivá odpověď není past pravdy (1.18.24).
   * ok=false má jen riziková volba jednání; dispečer dítě jemně
   * vrátí na bezpečnou cestu a hovor pokračuje, není to prohra.
   */
  ok: boolean;
  /** Reakce dispečera na tuto odpověď. */
  reply: string;
  /** Tip pro rodiče/dítě, když odpověď není ideální. */
  tip?: string;
  /** Piktogram u odpovědi (1.5.0); když chybí, odvodí se z textu. */
  pictogram?: PictogramKind;
  /**
   * Větvení (1.18.24): id dalšího uzlu grafu scénáře, nebo
   * „konec" pro závěr hovoru. Když chybí (vlastní situace
   * rodičů), pokračuje se dalším krokem v `steps` jako dřív.
   */
  next?: string;
}

export interface DialogueStep {
  /** Id uzlu v grafu scénáře (1.18.24); vlastní situace ho nemají. */
  id?: string;
  /**
   * Fáze hovoru 1–7 (1.18.24): 1 co se stalo, 2 vlastní bezpečí,
   * 3 kde, 4 stav, 5 pokyn dispečera podle větve, 6 změna stavu,
   * 7 uklidnění. Odbočky mají fázi svého hlavního kroku, takže
   * proužek postupu nikdy necouvá.
   */
  stage?: number;
  /** Otázka dispečera. */
  question: string;
  options: DialogueOption[];
  /** Dovednost, kterou tento krok trénuje (pro detailní zpětnou vazbu, 1.4.0). */
  skill?: SkillId;
  /**
   * true = krok čeká na odborné schválení (zdraví / požární
   * bezpečnost) — v seznamu i v hovoru nese odznak „Čeká na
   * odborné schválení".
   */
  pendingReview?: boolean;
}

/** Dovednosti, které dítě při hovoru trénuje (specifikace 2.4). */
export type SkillId =
  | "uvedl-adresu"
  | "popsal-situaci"
  | "overil-dech-vedomi"
  | "nezavesil-prvni"
  | "rekl-jmeno-vek"
  | "rekl-pristup"
  | "sel-do-bezpeci";

/** Popisky dovedností — věta pro dítě/rodiče, bez hodnocení a bez slova „špatně". */
export const SKILL_LABELS: Record<SkillId, string> = {
  "uvedl-adresu": "Řekl/a jsi, kde jsi (celou adresu).",
  "popsal-situaci": "Řekl/a jsi, co se stalo.",
  "overil-dech-vedomi": "Zjistil/a jsi, jak je na tom člověk.",
  "nezavesil-prvni": "Nepoložil/a jsi telefon jako první.",
  "rekl-jmeno-vek": "Řekl/a jsi jméno a věk.",
  "rekl-pristup": "Řekl/a jsi, jak se k vám dostanou dovnitř.",
  "sel-do-bezpeci": "Šel/šla jsi do bezpečí.",
};

/** Přístup do domu — pro krizovou kartu „Tahák" (specifikace 2.2). */
export interface AccessInfo {
  state: "neuvedeno" | "odemceno" | "zamceno" | "klic-pod-rohozkou" | "klic-ve-schrance" | "branka" | "jine";
  note: string;
}

export const ACCESS_LABELS: Record<AccessInfo["state"], string> = {
  neuvedeno: "Nevyplněno",
  odemceno: "Odemčeno",
  zamceno: "Zamčeno",
  "klic-pod-rohozkou": "Klíč pod rohožkou",
  "klic-ve-schrance": "Klíč ve schránce",
  branka: "Branka / brána",
  jine: "Jinak",
};

export interface Scenario {
  id: string;
  /** Pevné pořadové číslo 1–23 na kartě v seznamu Tréninku (1.18.7); vlastní situace ho nemají. */
  seq?: number;
  icon: string;
  title: string;
  description: string;
  /** Primární správné číslo pro tuto situaci (112 funguje vždy). */
  number: string;
  numberName: string;
  /**
   * Hlavní cesta hovoru (7 kroků) — u větvených scénářů odkazuje
   * na uzly grafu v pořadí fází; drží kompatibilitu hodnocení,
   * validace a vlastních situací (1.18.24).
   */
  steps: DialogueStep[];
  /**
   * Větvený graf hovoru (1.18.24, vestavěné scénáře): uzly podle
   * id, odpovědi vedou přes `next`, „konec" uzavírá hovor.
   * Model: situace → vlastní bezpečí → volba čísla (číselník) →
   * co se stalo → kde → stav s větvemi podle pozorování dítěte
   * včetně poctivého „Nevím" → pokyn dispečera podle větve →
   * uklidnění → závěr v podmiňovacím způsobu → výuková karta.
   */
  nodes?: Record<string, DialogueStep>;
  /** Id prvního uzlu grafu (1.18.24). */
  startNode?: string;
  closing: string;
  /** true = situace vytvořená rodičem, ne vestavěná (jako v Android aplikaci). */
  custom?: boolean;
  /** Ilustrace místo emoji: cesta v public/, SVG v illustrations/ nebo generovaná webp v images/ (1.18.22, zatím Požár a Někdo nereaguje; systém připravený na celou sadu). */
  illustration?: string;
  /** Výuková věta k situaci na kartě „Kdy jít do bezpečí" před číselníkem (1.18.8; dřív bezpečnostní brána). */
  safetyBefore?: string;
  /** Tip PO hovoru, zobrazený v závěru a v hodnocení. */
  safetyAfter?: string;
  /** Kategorie pro cestu pokroku: "pozar" | "zdravi" | "bezpecnost" | "jine". */
  category?: string;
  /** Čas poslední úpravy vlastní situace pro synchronizaci (1.18.22). */
  updatedAt?: string;
  /** Tombstone smazané vlastní situace pro synchronizaci. */
  deletedAt?: string;
}

/** Avatar dítěte — 5 SVG v public/avatars/ a Sam pejsek s headsetem (1.18.22). */
export type AvatarId = "sam" | "ema" | "hasik" | "zdravotnice" | "kocour" | "robot";

export const AVATARS: Record<AvatarId, { file: string; label: string }> = {
  sam: { file: "images/sam-operator.webp", label: "Sam Záchranář" },
  ema: { file: "avatars/ema.webp", label: "Policistka Ema" },
  hasik: { file: "avatars/tom.webp", label: "Hasič Tom" },
  zdravotnice: { file: "avatars/lucka.webp", label: "Zdravotnice Lucka" },
  kocour: { file: "avatars/kocour.svg", label: "Kocour Míca" },
  robot: { file: "avatars/robot.svg", label: "Robot Robík" },
};

export const AVATAR_IDS: AvatarId[] = ["sam", "ema", "hasik", "zdravotnice", "kocour", "robot"];

/**
 * Typ profilu — varianta pro kluky, holky a dospělé (1.7.0).
 * Určuje jen oslovení a tón, nikdy ne obsah nácviku. Když chybí
 * (staré profily z doby před 1.7.0), oslovení je neutrální („zvládl/a").
 */
export type Audience = "boy" | "girl" | "adult";

/**
 * Dětský profil (1.5.0) — údaje jednoho dítěte: jméno, věk, avatar,
 * adresa a nastavení krizové karty. Profilová data nikdy neopouštějí
 * zařízení a nikdy se neposílají do AI.
 */
export interface ChildProfile {
  id: string;
  name: string;
  age: number | null;
  /**
   * Volitelný rok narození (Synthesis ID fáze 3, rozhodnutí
   * 17. 12. 2026): jen rok, přesné datum se nikdy neukládá.
   * Věk se z něj dopočítává; bez něj platí věková kategorie.
   */
  birthYear?: number | null;
  avatar: AvatarId;
  /** Typ profilu (1.7.0) — kluk / holka / dospělý; když chybí, neutrální oslovení. */
  audience?: Audience;
  /** Režim podle potřeb (1.20.0): předškolní/školní/jednoduchý/dospělý/senior. */
  learningMode?: "preschool" | "school" | "simple" | "adult" | "senior";
  /** Věková kategorie z prvního spuštění; nastavuje režim, vzhled a tón. */
  ageCategory?: "preschool" | "school" | "adult" | "senior";
  street: string;
  houseNumber: string;
  city: string;
  placeNote: string;
  access: AccessInfo;
  healthNotes: string;
  healthNotesAllowed: boolean;
  adultsAtHome: string;
  closeContact: string;
  /** Motiv dítěte (1.6.0) — tmavý režim, vlastní barvy, velikost textu. */
  theme: ThemeSettings;
  /** Čas poslední úpravy pro synchronizaci (1.18.22). */
  updatedAt?: string;
  /** Tombstone smazaného profilu pro synchronizaci; živý profil ho nemá. */
  deletedAt?: string;
}

/** Stav profilů: seznam dětí a který profil je aktivní. */
export interface ProfilesState {
  profiles: ChildProfile[];
  activeId: string;
}

/** Jazyk aplikace (1.18.7): čeština / slovenština. Čísla 112/150/155/158 se nemění. */
export type AppLanguage = "cs" | "sk";

/** Nastavení hlasu předčítání (1.18.7) — stránka „Hlas předčítání" v Nastavení. */
export interface VoiceSettings {
  /** Zdroj hlasu: systémový TTS zařízení, nebo AI hlas (Gemini TTS). */
  source: "system" | "ai";
  /** Ženský / mužský hlas. */
  gender: "female" | "male";
  /** Konkrétní hlas Gemini (jméno z nabídky v lib/voice). */
  geminiVoice: string;
  /** Konkrétní systémový hlas zařízení (jméno hlasu, prázdné = výchozí pro jazyk). */
  systemVoiceName?: string;
  /** Rychlost předčítání. */
  speed: "slow" | "normal" | "fast";
  /** Tón: klidný / veselý / vážný. */
  tone: "calm" | "cheerful" | "serious";
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  source: "system",
  gender: "female",
  geminiVoice: "Kore",
  speed: "normal",
  tone: "calm",
};

export interface Settings {
  /** Jazyk aplikace (1.18.7); chybí = čeština. */
  language?: AppLanguage;
  /** Hlas předčítání (1.18.7); chybí = výchozí systémový hlas. */
  voice?: VoiceSettings;
  childName: string;
  /** Věk dítěte v letech — volitelné, vyplní rodič, když chce. */
  childAge: number | null;
  street: string;
  houseNumber: string;
  city: string;
  /** Předčítání otázek dispečera (Web Speech API, cs-CZ). Výchozí
      zapnuto (1.18.2) — dispečer mluví sám. */
  tts: boolean;
  /** Klidný režim: žádné animace (výchozí zapnuto). Na hlas
      dispečera nemá vliv — ten řídí jen předčítání (tts), 1.18.2. */
  calmMode: boolean;
  /**
   * Migrace 1.18.2: u starých instalací se předčítání jednou zapnulo
   * (uložené „vypnuto" byl jen starý výchozí stav). Příznak se
   * nastaví při načtení a uloží při příštím uložení nastavení —
   * pak už si uživatel hlas vypne a migrace se neopakuje.
   */
  ttsMigrated182?: boolean;
  /**
   * AI dispečer (Gemini, free tier, vlastní klíč rodiče). Klíč je jen lokálně
   * na zařízení. Staré nastavení bez ai = AI vypnuté (migrace ve storage).
   */
  ai: AiSettings;
  /** Upřesnění místa pro záchranáře, např. „modrý dům za zatáčkou, u lesa". */
  placeNote: string;
  /** Přístup do domu (pro krizovou kartu). */
  access: AccessInfo;
  /** Zdravotní poznámky — jen když rodič výslovně povolí (opt-in, výchozí VYPNUTO). */
  healthNotes: string;
  healthNotesAllowed: boolean;
  /** Jména dospělých v domácnosti (pro krizovou kartu), volitelné. */
  adultsAtHome: string;
  /** Kontakt na blízkého (babička, soused) — jen pro krizovou kartu, nikdy do AI. */
  closeContact: string;
  /** Záchranná brzda v hovoru zapnutá (výchozí true). */
  rescueButton: boolean;
  /**
   * Hlasový vstup STT (1.5.0) — opt-in, výchozí vypnuto. Rodič zapne
   * v nastavení; prohlížeč si vyžádá povolení mikrofonu. Žádná
   * nahrávka se neukládá.
   */
  sttEnabled: boolean;
  /** Piktogramy u odpovědí v hovoru (1.5.0, výchozí zapnuto). */
  pictograms: boolean;
  /**
   * Souhlas s unikátním připojením (denní otisk IP, 1.18.21).
   * Opt-in: výchozí vypnuto, zapíná jen rodič v nastavení.
   * Souhrnné anonymní statistiky běží všem bez ohledu na tento
   * přepínač; vypnutí zastaví jen otisk IP.
   */
  statsEnabled: boolean;
  /** SAFETY_EXIT (1.19.0) — připraveno, zatím neaktivní; povolení rodiče vždy false. */
  safetyExit?: { parentEnabled: boolean; country: "cz" | "sk" };
  /** Motiv (1.6.0) — v Settings je to motiv aktivního profilu. */
  theme: ThemeSettings;
  /**
   * Preference témat výuky (1.18.5) — přepínač pro každou položku
   * Najdi nebezpečí / Rozhodovací příběhy / Sociální příběhy.
   * Chybějící přepínač = výchozí viditelnost položky.
   */
  topics?: TopicPreferences;
  /**
   * Hudba na pozadí (1.18.8) — písničky se Samem na běžných
   * obrazovkách. Výchozí VYPNUTO; při hovoru a předčítání vždy
   * ztichne, klidný režim ji vypíná (lib/music).
   */
  musicEnabled?: boolean;
  /**
   * Která skladba hraje na pozadí: klidné místo bez zpěvu
   * (doporučená výchozí) / pochod bez zpěvu / klidová / hymna.
   */
  musicTrack?: "dream" | "march" | "calm" | "anthem";
  /**
   * Hlasitost písniček 0–1 (1.18.8) — výchozí tiše 0,25, aby se
   * nikdo nelekl; uživatel si ji posuvníkem zvýší a systémová
   * hlasitost zařízení funguje jako hlavní regulátor nad tím.
   */
  musicVolume?: number;
  /** Automatické aktualizace aplikace (1.18.22); chybí = zapnuté. */
  autoUpdate?: boolean;
  /** Vánoční vzhled; chybí = automaticky zapnutý v prosinci. */
  christmasTheme?: boolean;
  /** Obrázky u otázek naučných modulů (1.20.1); chybí = vlastní generované offline. */
  activityImageSource?: "generated" | "arasaac" | "none";
}

export interface ScenarioProgress {
  stars: number;
  count: number;
  /** Kolikrát dítě danou dovednost v tomto scénáři zvládlo. */
  skills: Partial<Record<SkillId, number>>;
}

export type Progress = Record<string, ScenarioProgress>;

export type Screen =
  | { name: "landing" }
  | { name: "installPwa" }
  | { name: "home" }
  | { name: "train" }
  | { name: "more" }
  | { name: "changelog" }
  | { name: "help"; section?: "gemini-key" | "groq-key" | "cloudflare-key" | "openrouter-key" | "custom-endpoint" | "providers-table" | "server-ai" | "privacy" }
  | { name: "settings"; section?: "ai" | "address" | "appearance" | "sound" | "privacy" | "topics" | "account" | "voice" | "language" | "updates" | "permissions" }
  | { name: "whichNumber" }
  | { name: "songs"; returnTo?: "home" | "more" }
  | { name: "coloring"; returnTo?: "home" | "train" | "more" }
  | { name: "linkaBezpeci" }
  | { name: "address" }
  | { name: "custom" }
  | { name: "customEditor"; existing: Scenario | null }
  | { name: "dial"; scenario: Scenario }
  | { name: "call"; scenario: Scenario; dialedNumber?: string; wrongNumberAttempts?: number }
  | { name: "freeCall" }
  | { name: "callLogs" }
  | { name: "score"; scenario: Scenario; results: StepResult[]; newlyUnlocked: BadgeId[]; wrongNumberAttempts?: number }
  | { name: "crisisCard"; returnTo: Screen }
  | { name: "parents" }
  | { name: "profiles"; mode?: "child" | "parent" }
  | { name: "badges" }
  | { name: "downloadApk" }
  | { name: "support" }
  | { name: "stats" }
  | { name: "feedback" }
  | { name: "contact" }
  | { name: "terms" }
  | { name: "profileEditor"; existing: ChildProfile | null }
  | { name: "spotDanger" }
  | { name: "spotDangerDetail"; sceneId: string }
  | { name: "decisionStories" }
  | { name: "decisionDetail"; storyId: string }
  | { name: "socialStories" }
  | { name: "socialDetail"; storyId: string }
  | { name: "learning"; moduleId?: string; activityId?: string };

export interface StepResult {
  ok: boolean;
  tip?: string;
  /** Dovednost, kterou tento krok trénoval (z DialogueStep.skill). */
  skill?: SkillId;
}
