/**
 * Katalog témat 1.20.0 — osm vzdělávacích světů celoživotní
 * naučné platformy podle návrhu
 * `navrh-temat-celozivotni-platforma-2026-12-14.md`.
 *
 * Katalog je mapa, ne slib vydání všeho najednou. Bezpečnost
 * je první svět i první vlna. Pevné hranice:
 * - téma, které vyžaduje odbornou revizi (v návrhu příznak R),
 *   je v katalogu jen jako návrh ve stavu „čeká na revizi"
 *   (`contentStatus: "catalog-proposal"`), nikdy jako nový
 *   aktivní obsah. Jedinou výjimkou jsou tři už dříve vydané
 *   bezpečnostní moduly (Co řeknu dispečerovi, Bezpečí doma, Pocity a pomoc),
 *   které aktivní jsou a revizi mají výslovně označenou jako
 *   čekající v datech i rozhraní;
 * - aktivní téma (`contentStatus: "active"`) musí odkazovat
 *   na existující modul v `learningModules.ts` a jeho obsah
 *   rovněž čeká na revizi (`reviewStatus: "pending-review"`);
 * - tři nová bezpečná prioritní témata 1.20.0 (Počítání a
 *   tvary, Příroda a počasí, Můj den a hodiny) odborné
 *   schválení nevyžadují, protože neobsahují zdravotní,
 *   požární, dopravní ani jiný odborný postup; běžná obsahová
 *   revize u nich přesto čeká, stejně jako u ostatních modulů;
 * - žádné AAC, žádná laboratoř, žádné kreativní studio a
 *   žádné třídy se katalogem nezavádějí — témata návrhu,
 *   která by je vyžadovala, v katalogu záměrně nejsou;
 * - věk je jen orientační doporučení aktivity (`ageFrom`),
 *   nikdy zámek a nikdy horní hranice; rozhoduje potřeba,
 *   schopnost a režim profilu;
 * - obecné osoby ve scénářích, simulace nikdy netvrdí, že je
 *   pomoc na cestě, žádný časový tlak ani srovnávání.
 */

import {
  FORBIDDEN_PERSON_PATTERN,
  HELP_ARRIVING_PATTERN,
  LEARNING_MODES,
  isLearningMode,
  type LearningMode,
  type LocalizedText,
} from "../lib/learning";

const L = (cs: string, sk: string): LocalizedText => ({ cs, sk });

/** Osm světů podle návrhu; bezpečnost a pomoc vždy první. */
export const TOPIC_WORLD_IDS = [
  "bezpecnost-a-pomoc",
  "komunikace-a-porozumeni",
  "emoce-vztahy-a-hranice",
  "domov-a-samostatnost",
  "venku-doprava-a-priroda",
  "poznani",
  "digitalni-svet-a-media",
  "tvoreni-pohyb-a-zdravi",
] as const;
export type TopicWorldId = (typeof TOPIC_WORLD_IDS)[number];

export interface TopicWorld {
  id: TopicWorldId;
  /** Pořadí zobrazení; 1 = bezpečnostní jádro. */
  order: number;
  icon: string;
  title: LocalizedText;
  description: LocalizedText;
}

export const TOPIC_WORLDS: TopicWorld[] = [
  {
    id: "bezpecnost-a-pomoc",
    order: 1,
    icon: "☎",
    title: L("Bezpečí a pomoc", "Bezpečie a pomoc"),
    description: L(
      "Poznat pomocníky, čísla, první větu a bezpečné místo.",
      "Poznať pomocníkov, čísla, prvú vetu a bezpečné miesto.",
    ),
  },
  {
    id: "komunikace-a-porozumeni",
    order: 2,
    icon: "💬",
    title: L("Komunikace a porozumění", "Komunikácia a porozumenie"),
    description: L(
      "Požádat o pomoc, odmítnout, porozumět pokynům a symbolům.",
      "Požiadať o pomoc, odmietnuť, porozumieť pokynom a symbolom.",
    ),
  },
  {
    id: "emoce-vztahy-a-hranice",
    order: 3,
    icon: "♥",
    title: L("Emoce, vztahy a hranice", "Emócie, vzťahy a hranice"),
    description: L(
      "Pojmenovat pocit, zklidnit se a poznat nebezpečné tajemství.",
      "Pomenovať pocit, upokojiť sa a poznať nebezpečné tajomstvo.",
    ),
  },
  {
    id: "domov-a-samostatnost",
    order: 4,
    icon: "⌂",
    title: L(
      "Domov, samostatnost a každodenní život",
      "Domov, samostatnosť a každodenný život",
    ),
    description: L(
      "Bezpečný domov, čas, peníze, cesta a nouzový plán.",
      "Bezpečný domov, čas, peniaze, cesta a núdzový plán.",
    ),
  },
  {
    id: "venku-doprava-a-priroda",
    order: 5,
    icon: "🌳",
    title: L("Venku, doprava a příroda", "Vonku, doprava a príroda"),
    description: L(
      "Přecházení, cestování, počasí, zvířata a roční období.",
      "Prechádzanie, cestovanie, počasie, zvieratá a ročné obdobia.",
    ),
  },
  {
    id: "poznani",
    order: 6,
    icon: "✎",
    title: L(
      "Poznání — jazyk, matematika, věda a technika",
      "Poznanie — jazyk, matematika, veda a technika",
    ),
    description: L(
      "Čtení, počítání, tvary, tělo, technika a vesmír.",
      "Čítanie, počítanie, tvary, telo, technika a vesmír.",
    ),
  },
  {
    id: "digitalni-svet-a-media",
    order: 7,
    icon: "▣",
    title: L("Digitální svět a média", "Digitálny svet a médiá"),
    description: L(
      "Hesla, soukromí, podvody, reklama a ověřování informací.",
      "Heslá, súkromie, podvody, reklama a overovanie informácií.",
    ),
  },
  {
    id: "tvoreni-pohyb-a-zdravi",
    order: 8,
    icon: "✿",
    title: L(
      "Tvoření, pohyb, zdraví a celoživotní růst",
      "Tvorenie, pohyb, zdravie a celoživotný rast",
    ),
    description: L(
      "Kreslení, hudba, pohyb a základní péče o sebe.",
      "Kreslenie, hudba, pohyb a základná starostlivosť o seba.",
    ),
  },
];

/** Úrovně potřeb z návrhu; věk je jen orientační. */
export const TOPIC_LEVELS = [
  "start",
  "zaklad",
  "jistota",
  "samostatnost",
  "dospely-senior",
] as const;
export type TopicLevel = (typeof TOPIC_LEVELS)[number];

export const TOPIC_LEVEL_LABELS: Record<TopicLevel, LocalizedText> = {
  start: L("Start", "Štart"),
  zaklad: L("Základ", "Základ"),
  jistota: L("Jistota", "Istota"),
  samostatnost: L("Samostatnost", "Samostatnosť"),
  "dospely-senior": L("Dospělý / senior", "Dospelý / senior"),
};

/** P0 první verze, P1 druhá vlna, P2 pozdější rozšíření. */
export type TopicPriority = "P0" | "P1" | "P2";

/** Oblast odborné revize; `none` = odborná podmínka není. */
export type TopicReviewArea =
  | "none"
  | "special-education"
  | "psychology"
  | "child-protection"
  | "fire-rescue"
  | "health"
  | "traffic"
  | "legal"
  | "teacher"
  | "cybersecurity"
  | "other-expert";

export const TOPIC_REVIEW_AREA_LABELS: Record<TopicReviewArea, LocalizedText> = {
  none: L("bez odborné podmínky", "bez odbornej podmienky"),
  "special-education": L("speciální pedagogika", "špeciálna pedagogika"),
  psychology: L("psychologie", "psychológia"),
  "child-protection": L("ochrana dětí", "ochrana detí"),
  "fire-rescue": L("požární bezpečnost (HZS)", "požiarna bezpečnosť (HaZZ)"),
  health: L("zdravotnictví", "zdravotníctvo"),
  traffic: L("dopravní bezpečnost", "dopravná bezpečnosť"),
  legal: L("právní revize", "právna revízia"),
  teacher: L("učitelská revize", "učiteľská revízia"),
  cybersecurity: L("kyberbezpečnost", "kyberbezpečnosť"),
  "other-expert": L("jiná odborná revize", "iná odborná revízia"),
};

/**
 * Stav revize tématu. `pending-review` = čeká na revizi a tak
 * se označuje; `no-expert-review-required` = bezpečné téma bez
 * odborné podmínky, dosud jen katalogový návrh (běžná obsahová
 * revize před vydáním se tím neruší).
 */
export type TopicReviewStatus = "pending-review" | "no-expert-review-required";

/** Aktivní obsah existuje jako modul; návrh aktivní není. */
export type TopicContentStatus = "active" | "catalog-proposal";

export interface CatalogTopic {
  id: string;
  worldId: TopicWorldId;
  title: LocalizedText;
  goal: LocalizedText;
  levels: TopicLevel[];
  /** Orientační doporučení od kolika let; null = bez doporučení. */
  ageFrom: number | null;
  priority: TopicPriority;
  /** Příznak R návrhu: jen po odborné revizi. */
  requiresExpertReview: boolean;
  reviewArea: TopicReviewArea;
  reviewStatus: TopicReviewStatus;
  contentStatus: TopicContentStatus;
  /** Režimy profilu, pro které téma dává smysl (odvozené z úrovní). */
  modes: LearningMode[];
  /** Modul v learningModules.ts; jen u aktivních témat. */
  moduleId?: string;
}

/**
 * Už dříve vydané bezpečnostní moduly, jejichž témata vyžadují
 * odbornou revizi a přesto jsou aktivní — vždy označené jako
 * čekající na revizi. Nové téma s příznakem R aktivní být nesmí.
 */
export const EXISTING_SAFETY_MODULE_IDS = [
  "prvni-veta",
  "bezpecny-domov",
  "emoce-hranice-pomoc",
] as const;

function levelsBetween(from: TopicLevel, to: TopicLevel): TopicLevel[] {
  const start = TOPIC_LEVELS.indexOf(from);
  const end = TOPIC_LEVELS.indexOf(to);
  return TOPIC_LEVELS.slice(start, end + 1);
}

const MODES_BY_LEVEL: Record<TopicLevel, LearningMode[]> = {
  start: ["preschool", "school", "simple"],
  zaklad: ["preschool", "school", "simple"],
  jistota: ["school", "simple", "adult"],
  samostatnost: ["school", "simple", "adult"],
  "dospely-senior": ["simple", "adult", "senior"],
};

function modesForLevels(levels: TopicLevel[]): LearningMode[] {
  const wanted = new Set(levels.flatMap((level) => MODES_BY_LEVEL[level]));
  return LEARNING_MODES.filter((mode) => wanted.has(mode));
}

interface TopicSeed {
  id: string;
  title: LocalizedText;
  goal: LocalizedText;
  from: TopicLevel;
  to: TopicLevel;
  ageFrom: number | null;
  priority: TopicPriority;
  requiresExpertReview: boolean;
  reviewArea: TopicReviewArea;
  moduleId?: string;
}

function topics(worldId: TopicWorldId, seeds: TopicSeed[]): CatalogTopic[] {
  return seeds.map((seed) => {
    const levels = levelsBetween(seed.from, seed.to);
    const active = seed.moduleId !== undefined;
    return {
      id: seed.id,
      worldId,
      title: seed.title,
      goal: seed.goal,
      levels,
      ageFrom: seed.ageFrom,
      priority: seed.priority,
      requiresExpertReview: seed.requiresExpertReview,
      reviewArea: seed.reviewArea,
      reviewStatus:
        active || seed.requiresExpertReview
          ? "pending-review"
          : "no-expert-review-required",
      contentStatus: active ? "active" : "catalog-proposal",
      modes: modesForLevels(levels),
      ...(active ? { moduleId: seed.moduleId } : {}),
    };
  });
}

const WORLD_1 = topics("bezpecnost-a-pomoc", [
  { id: "poznej-pomocniky-a-vozidla", title: L("Poznej pomocníky a vozidla", "Poznaj pomocníkov a vozidlá"), goal: L("Rozlišit hasiče, záchranáře, policii a jejich vozidla.", "Rozlíšiť hasičov, záchranárov, políciu a ich vozidlá."), from: "start", to: "start", ageFrom: 2, priority: "P0", requiresExpertReview: false, reviewArea: "special-education" },
  { id: "cisla-112-150-155-158", title: L("Čísla 112, 150, 155, 158", "Čísla 112, 150, 155, 158"), goal: L("Přiřadit číslo k situaci; v tréninku se skutečně nevolá.", "Priradiť číslo k situácii; v tréningu sa skutočne nevolá."), from: "start", to: "zaklad", ageFrom: 3, priority: "P0", requiresExpertReview: false, reviewArea: "fire-rescue" },
  { id: "prvni-veta-dispecerovi", title: L("Co řeknu dispečerovi", "Čo poviem dispečerovi"), goal: L("Promluvit po pozdravu, říct co a kde.", "Prehovoriť po pozdrave, povedať čo a kde."), from: "start", to: "samostatnost", ageFrom: 3, priority: "P0", requiresExpertReview: true, reviewArea: "special-education", moduleId: "prvni-veta" },
  { id: "kde-jsem-misto-a-adresa", title: L("Kde jsem: místo a adresa", "Kde som: miesto a adresa"), goal: L("Říct adresu, orientační bod, patro nebo vchod.", "Povedať adresu, orientačný bod, poschodie alebo vchod."), from: "zaklad", to: "jistota", ageFrom: 5, priority: "P0", requiresExpertReview: false, reviewArea: "child-protection" },
  { id: "scenare-volani-pomoci", title: L("Scénáře volání pomoci", "Scenáre volania pomoci"), goal: L("Vybrat číslo, odpovídat dispečerovi a spolupracovat.", "Vybrať číslo, odpovedať dispečerovi a spolupracovať."), from: "zaklad", to: "samostatnost", ageFrom: 5, priority: "P0", requiresExpertReview: true, reviewArea: "health" },
  { id: "kdy-nevolat-tisnovou-linku", title: L("Kdy nevolat tísňovou linku", "Kedy nevolať tiesňovú linku"), goal: L("Rozlišit nouzi, informaci a vtip bez zlehčování.", "Rozlíšiť núdzu, informáciu a vtip bez zľahčovania."), from: "zaklad", to: "dospely-senior", ageFrom: 6, priority: "P1", requiresExpertReview: true, reviewArea: "other-expert" },
  { id: "bezpecne-misto-a-misto-setkani", title: L("Bezpečné místo a místo setkání", "Bezpečné miesto a miesto stretnutia"), goal: L("Odejít od rizika a najít předem domluvené místo.", "Odísť od rizika a nájsť vopred dohodnuté miesto."), from: "start", to: "jistota", ageFrom: 3, priority: "P0", requiresExpertReview: true, reviewArea: "fire-rescue", moduleId: "bezpecny-domov" },
  { id: "ztraceni-se-venku", title: L("Ztracení se venku / v obchodě", "Stratenie sa vonku / v obchode"), goal: L("Zastavit se, zůstat vidět a říct si o pomoc.", "Zastaviť sa, zostať viditeľný a povedať si o pomoc."), from: "start", to: "zaklad", ageFrom: 3, priority: "P1", requiresExpertReview: true, reviewArea: "child-protection" },
  { id: "cizi-osoba-darek-tajemstvi", title: L("Cizí osoba, dárek, tajemství", "Cudzia osoba, darček, tajomstvo"), goal: L("Odmítnout lákání a říct bezpečnému dospělému.", "Odmietnuť lákanie a povedať bezpečnému dospelému."), from: "start", to: "jistota", ageFrom: 3, priority: "P0", requiresExpertReview: true, reviewArea: "child-protection" },
  { id: "krizove-kontakty-a-linky", title: L("Krizové kontakty a linky", "Krizové kontakty a linky"), goal: L("Najít Linku bezpečí a další ověřené kontakty.", "Nájsť Linku bezpečia a ďalšie overené kontakty."), from: "jistota", to: "dospely-senior", ageFrom: 9, priority: "P1", requiresExpertReview: true, reviewArea: "child-protection" },
]);

const WORLD_2 = topics("komunikace-a-porozumeni", [
  { id: "telefonni-rozhovor", title: L("Telefonní rozhovor", "Telefonický rozhovor"), goal: L("Pozdravit, představit se přiměřeně a říct důvod.", "Pozdraviť, predstaviť sa primerane a povedať dôvod."), from: "zaklad", to: "dospely-senior", ageFrom: 6, priority: "P1", requiresExpertReview: false, reviewArea: "none" },
  { id: "pozadat-o-pomoc-a-odmitnout", title: L("Požádat o pomoc a odmítnout", "Požiadať o pomoc a odmietnuť"), goal: L("Říct „Pomoz mi“, „Ne“, „Stop“ a „Potřebuji pauzu“.", "Povedať „Pomôž mi“, „Nie“, „Stop“ a „Potrebujem pauzu“."), from: "start", to: "samostatnost", ageFrom: 3, priority: "P0", requiresExpertReview: true, reviewArea: "psychology", moduleId: "emoce-hranice-pomoc" },
  { id: "porozumeni-pokynum", title: L("Porozumění pokynům", "Porozumenie pokynom"), goal: L("Splnit jeden až tři kroky v pořadí.", "Splniť jeden až tri kroky v poradí."), from: "start", to: "zaklad", ageFrom: 3, priority: "P1", requiresExpertReview: false, reviewArea: "none" },
  { id: "cteni-obrazku-a-symbolu", title: L("Čtení obrázků a symbolů", "Čítanie obrázkov a symbolov"), goal: L("Poznat značky, piktogramy a symboly.", "Poznať značky, piktogramy a symboly."), from: "start", to: "zaklad", ageFrom: 3, priority: "P1", requiresExpertReview: false, reviewArea: "teacher" },
  { id: "psani-zprav-a-emailu", title: L("Psaní zpráv a e-mailu", "Písanie správ a e-mailu"), goal: L("Napsat jasnou, slušnou a bezpečnou zprávu.", "Napísať jasnú, slušnú a bezpečnú správu."), from: "jistota", to: "dospely-senior", ageFrom: 9, priority: "P2", requiresExpertReview: false, reviewArea: "none" },
]);

const WORLD_3 = topics("emoce-vztahy-a-hranice", [
  { id: "poznej-emoce", title: L("Poznej emoce", "Poznaj emócie"), goal: L("Pojmenovat radost, smutek, strach, vztek a klid.", "Pomenovať radosť, smútok, strach, hnev a pokoj."), from: "start", to: "start", ageFrom: 2, priority: "P0", requiresExpertReview: true, reviewArea: "psychology", moduleId: "emoce-hranice-pomoc" },
  { id: "zklidneni-a-pauza", title: L("Zklidnění a pauza", "Upokojenie a pauza"), goal: L("Zvolit dech, ticho, pohyb, vodu nebo bezpečné místo.", "Zvoliť dych, ticho, pohyb, vodu alebo bezpečné miesto."), from: "start", to: "dospely-senior", ageFrom: null, priority: "P0", requiresExpertReview: true, reviewArea: "psychology", moduleId: "emoce-hranice-pomoc" },
  { id: "moje-telo-a-soukrome-casti", title: L("Moje tělo a soukromé části", "Moje telo a súkromné časti"), goal: L("Rozlišit soukromé a veřejné a říct ne.", "Rozlíšiť súkromné a verejné a povedať nie."), from: "start", to: "zaklad", ageFrom: 3, priority: "P0", requiresExpertReview: true, reviewArea: "child-protection" },
  { id: "dobre-a-nebezpecne-tajemstvi", title: L("Dobré a nebezpečné tajemství", "Dobré a nebezpečné tajomstvo"), goal: L("Poznat tajemství, které se musí říct.", "Poznať tajomstvo, ktoré sa musí povedať."), from: "zaklad", to: "jistota", ageFrom: 5, priority: "P0", requiresExpertReview: true, reviewArea: "child-protection", moduleId: "emoce-hranice-pomoc" },
  { id: "pratelstvi-a-rozhovor", title: L("Přátelství a rozhovor", "Priateľstvo a rozhovor"), goal: L("Začít, udržet a ukončit rozhovor.", "Začať, udržať a ukončiť rozhovor."), from: "zaklad", to: "jistota", ageFrom: 5, priority: "P1", requiresExpertReview: true, reviewArea: "psychology" },
  { id: "sikana-a-vylouceni", title: L("Šikana a vyloučení", "Šikana a vylúčenie"), goal: L("Poznat šikanu, říct dospělému a podpořit druhého.", "Poznať šikanu, povedať dospelému a podporiť druhého."), from: "zaklad", to: "samostatnost", ageFrom: 6, priority: "P1", requiresExpertReview: true, reviewArea: "psychology" },
  { id: "konflikty-a-omluva", title: L("Konflikty a omluva", "Konflikty a ospravedlnenie"), goal: L("Pojmenovat problém, navrhnout řešení a omluvit se.", "Pomenovať problém, navrhnúť riešenie a ospravedlniť sa."), from: "zaklad", to: "dospely-senior", ageFrom: null, priority: "P2", requiresExpertReview: true, reviewArea: "psychology" },
  { id: "smutek-ztrata-a-zmena", title: L("Smutek, ztráta a změna", "Smútok, strata a zmena"), goal: L("Rozumět změně a najít podporu.", "Rozumieť zmene a nájsť podporu."), from: "zaklad", to: "dospely-senior", ageFrom: null, priority: "P2", requiresExpertReview: true, reviewArea: "psychology" },
]);

const WORLD_4 = topics("domov-a-samostatnost", [
  { id: "bezpecny-domov-najdi-nebezpeci", title: L("Bezpečný domov: najdi nebezpečí", "Bezpečný domov: nájdi nebezpečenstvo"), goal: L("Poznat oheň, elektřinu, léky, chemikálie a vodu jako riziko.", "Poznať oheň, elektrinu, lieky, chemikálie a vodu ako riziko."), from: "start", to: "jistota", ageFrom: 3, priority: "P0", requiresExpertReview: true, reviewArea: "fire-rescue", moduleId: "bezpecny-domov" },
  { id: "sporak-svicky-a-ohen", title: L("Sporák, svíčky a oheň", "Sporák, sviečky a oheň"), goal: L("Dodržet bezpečné kroky a odejít při požáru.", "Dodržať bezpečné kroky a odísť pri požiari."), from: "zaklad", to: "dospely-senior", ageFrom: 6, priority: "P1", requiresExpertReview: true, reviewArea: "fire-rescue" },
  { id: "leky-a-chemikalie", title: L("Léky a chemikálie", "Lieky a chemikálie"), goal: L("Neochutnávat, nebrat cizí léky a říct dospělému.", "Neochutnávať, nebrať cudzie lieky a povedať dospelému."), from: "start", to: "dospely-senior", ageFrom: 3, priority: "P1", requiresExpertReview: true, reviewArea: "health" },
  { id: "hygiena-a-pece-o-sebe", title: L("Hygiena a péče o sebe", "Hygiena a starostlivosť o seba"), goal: L("Mytí rukou, zuby, toaleta a oblékání podle počasí.", "Umývanie rúk, zuby, toaleta a obliekanie podľa počasia."), from: "start", to: "dospely-senior", ageFrom: 2, priority: "P1", requiresExpertReview: false, reviewArea: "none" },
  { id: "cas-kalendar-a-denni-plan", title: L("Čas, kalendář a denní plán", "Čas, kalendár a denný plán"), goal: L("Rozumět ráno a večer, hodinám, týdnu a termínům.", "Rozumieť ránu a večeru, hodinám, týždňu a termínom."), from: "start", to: "dospely-senior", ageFrom: 4, priority: "P1", requiresExpertReview: false, reviewArea: "none", moduleId: "cas-a-denni-plan" },
  { id: "penize-a-nakup", title: L("Peníze a nákup", "Peniaze a nákup"), goal: L("Poznat mince a bankovky, zaplatit a zkontrolovat vrácení.", "Poznať mince a bankovky, zaplatiť a skontrolovať vydanie."), from: "zaklad", to: "dospely-senior", ageFrom: 6, priority: "P1", requiresExpertReview: false, reviewArea: "none" },
  { id: "cesta-do-skoly", title: L("Cesta do školy / na známé místo", "Cesta do školy / na známe miesto"), goal: L("Naplánovat trasu, body a náhradní krok.", "Naplánovať trasu, body a náhradný krok."), from: "zaklad", to: "samostatnost", ageFrom: 6, priority: "P1", requiresExpertReview: true, reviewArea: "traffic" },
  { id: "telefon-formulare-a-urady", title: L("Telefon, formuláře a úřady", "Telefón, formuláre a úrady"), goal: L("Připravit údaje, vyplnit formulář a ověřit odeslání.", "Pripraviť údaje, vyplniť formulár a overiť odoslanie."), from: "jistota", to: "dospely-senior", ageFrom: 12, priority: "P2", requiresExpertReview: true, reviewArea: "legal" },
  { id: "prace-a-povolani", title: L("Práce a povolání", "Práca a povolania"), goal: L("Poznat povolání, nástroje a bezpečí v práci.", "Poznať povolania, nástroje a bezpečie v práci."), from: "zaklad", to: "dospely-senior", ageFrom: null, priority: "P2", requiresExpertReview: false, reviewArea: "none" },
  { id: "nouzovy-plan-domacnosti", title: L("Nouzový plán domácnosti", "Núdzový plán domácnosti"), goal: L("Kontakty, místo setkání, doklady, léky a zvířata v plánu.", "Kontakty, miesto stretnutia, doklady, lieky a zvieratá v pláne."), from: "jistota", to: "dospely-senior", ageFrom: 9, priority: "P1", requiresExpertReview: true, reviewArea: "legal" },
]);

const WORLD_5 = topics("venku-doprava-a-priroda", [
  { id: "prechazeni-a-semafor", title: L("Přecházení a semafor", "Prechádzanie a semafor"), goal: L("Zastavit, rozhlédnout se a přejít bezpečně.", "Zastaviť, rozhliadnuť sa a prejsť bezpečne."), from: "start", to: "zaklad", ageFrom: 3, priority: "P1", requiresExpertReview: true, reviewArea: "traffic" },
  { id: "kolo-kolobezka-a-helma", title: L("Kolo, koloběžka a helma", "Bicykel, kolobežka a helma"), goal: L("Výbava, značky a bezpečná jízda.", "Výbava, značky a bezpečná jazda."), from: "zaklad", to: "jistota", ageFrom: 6, priority: "P1", requiresExpertReview: true, reviewArea: "traffic" },
  { id: "mhd-a-cestovani", title: L("MHD a cestování", "MHD a cestovanie"), goal: L("Nastoupit, zaplatit, vystoupit a řešit změnu.", "Nastúpiť, zaplatiť, vystúpiť a riešiť zmenu."), from: "zaklad", to: "dospely-senior", ageFrom: 6, priority: "P2", requiresExpertReview: false, reviewArea: "none" },
  { id: "voda-led-a-koupani", title: L("Voda, led a koupání", "Voda, ľad a kúpanie"), goal: L("Poznat riziko a zavolat dospělého.", "Poznať riziko a zavolať dospelého."), from: "start", to: "jistota", ageFrom: 3, priority: "P1", requiresExpertReview: true, reviewArea: "health" },
  { id: "bourka-vitr-povoden-horko", title: L("Bouřka, vítr, povodeň, horko", "Búrka, vietor, povodeň, horúčava"), goal: L("Zvolit bezpečné místo a chování.", "Zvoliť bezpečné miesto a správanie."), from: "zaklad", to: "dospely-senior", ageFrom: 5, priority: "P1", requiresExpertReview: true, reviewArea: "fire-rescue" },
  { id: "zvirata-a-bezpecne-setkani", title: L("Zvířata a bezpečné setkání", "Zvieratá a bezpečné stretnutie"), goal: L("Nepřibližovat se bez svolení a poznat signály.", "Nepribližovať sa bez dovolenia a poznať signály."), from: "start", to: "zaklad", ageFrom: 3, priority: "P1", requiresExpertReview: false, reviewArea: "other-expert" },
  { id: "rostliny-houby-a-klistata", title: L("Rostliny, houby a klíšťata", "Rastliny, huby a kliešte"), goal: L("Neochutnávat, poznat riziko a říct dospělému.", "Neochutnávať, poznať riziko a povedať dospelému."), from: "zaklad", to: "dospely-senior", ageFrom: 6, priority: "P1", requiresExpertReview: true, reviewArea: "health" },
  { id: "rocni-obdobi-a-pocasi", title: L("Příroda a počasí", "Príroda a počasie"), goal: L("Oblékání, změny přírody a bezpečí venku.", "Obliekanie, zmeny prírody a bezpečie vonku."), from: "start", to: "zaklad", ageFrom: 2, priority: "P1", requiresExpertReview: false, reviewArea: "none", moduleId: "rocni-obdobi-a-pocasi" },
  { id: "les-ohen-a-ekologie", title: L("Les, oheň a ekologie", "Les, oheň a ekológia"), goal: L("Chovat se bezpečně a šetrně.", "Správať sa bezpečne a šetrne."), from: "zaklad", to: "jistota", ageFrom: 6, priority: "P2", requiresExpertReview: true, reviewArea: "fire-rescue" },
]);

const WORLD_6 = topics("poznani", [
  { id: "pismena-slabiky-a-prvni-cteni", title: L("Písmena, slabiky a první čtení", "Písmená, slabiky a prvé čítanie"), goal: L("Poznat písmena a číst krátká slova.", "Poznať písmená a čítať krátke slová."), from: "start", to: "zaklad", ageFrom: 4, priority: "P1", requiresExpertReview: true, reviewArea: "teacher" },
  { id: "porozumeni-textu", title: L("Porozumění textu", "Porozumenie textu"), goal: L("Najít hlavní informaci a odpovědět.", "Nájsť hlavnú informáciu a odpovedať."), from: "zaklad", to: "jistota", ageFrom: 6, priority: "P1", requiresExpertReview: false, reviewArea: "none" },
  { id: "psani-a-pravopis-hrou", title: L("Psaní a pravopis hrou", "Písanie a pravopis hrou"), goal: L("Psát slova a věty a opravit chybu.", "Písať slová a vety a opraviť chybu."), from: "zaklad", to: "jistota", ageFrom: 6, priority: "P2", requiresExpertReview: false, reviewArea: "teacher" },
  { id: "pocitani-a-mnozstvi", title: L("Počítání a množství", "Počítanie a množstvo"), goal: L("Počítat, porovnávat a třídit bez rychlostního tlaku.", "Počítať, porovnávať a triediť bez rýchlostného tlaku."), from: "start", to: "zaklad", ageFrom: 3, priority: "P1", requiresExpertReview: false, reviewArea: "none", moduleId: "pocitani-a-tvary" },
  { id: "scitani-odcitani-nasobeni-deleni", title: L("Sčítání, odčítání, násobení, dělení", "Sčítanie, odčítanie, násobenie, delenie"), goal: L("Počítat s pomůckou i zpaměti.", "Počítať s pomôckou aj spamäti."), from: "zaklad", to: "jistota", ageFrom: 6, priority: "P2", requiresExpertReview: false, reviewArea: "teacher" },
  { id: "tvary-prostor-a-logika", title: L("Tvary, prostor a logika", "Tvary, priestor a logika"), goal: L("Poznat tvary, vzory, řady a vztahy.", "Poznať tvary, vzory, rady a vzťahy."), from: "start", to: "jistota", ageFrom: 3, priority: "P1", requiresExpertReview: false, reviewArea: "none", moduleId: "pocitani-a-tvary" },
  { id: "lidske-telo-a-smysly", title: L("Lidské tělo a smysly", "Ľudské telo a zmysly"), goal: L("Pojmenovat části těla a smysly.", "Pomenovať časti tela a zmysly."), from: "start", to: "jistota", ageFrom: 4, priority: "P1", requiresExpertReview: true, reviewArea: "health" },
  { id: "materialy-a-jednoduche-pokusy", title: L("Materiály a jednoduché pokusy", "Materiály a jednoduché pokusy"), goal: L("Pozorovat, předpovědět a vysvětlit s dospělým.", "Pozorovať, predpovedať a vysvetliť s dospelým."), from: "zaklad", to: "jistota", ageFrom: 6, priority: "P2", requiresExpertReview: true, reviewArea: "other-expert" },
  { id: "elektrina-a-technika-bezpecne", title: L("Elektřina a technika bezpečně", "Elektrina a technika bezpečne"), goal: L("Poznat riziko a bezpečné používání.", "Poznať riziko a bezpečné používanie."), from: "zaklad", to: "dospely-senior", ageFrom: 6, priority: "P1", requiresExpertReview: true, reviewArea: "other-expert" },
  { id: "vesmir-zeme-a-cas", title: L("Vesmír, Země a čas", "Vesmír, Zem a čas"), goal: L("Rozumět dni a noci, ročním obdobím a planetám.", "Rozumieť dňu a noci, ročným obdobiam a planétam."), from: "zaklad", to: "jistota", ageFrom: 6, priority: "P2", requiresExpertReview: false, reviewArea: "none" },
  { id: "programovani-bez-kodu", title: L("Programování bez kódu", "Programovanie bez kódu"), goal: L("Řadit příkazy, podmínky a opakování.", "Radiť príkazy, podmienky a opakovanie."), from: "zaklad", to: "samostatnost", ageFrom: 7, priority: "P2", requiresExpertReview: false, reviewArea: "none" },
]);

const WORLD_7 = topics("digitalni-svet-a-media", [
  { id: "hesla-a-zamky", title: L("Hesla a zámky", "Heslá a zámky"), goal: L("Vytvořit silné heslo a nesdílet ho.", "Vytvoriť silné heslo a nezdieľať ho."), from: "zaklad", to: "dospely-senior", ageFrom: 6, priority: "P1", requiresExpertReview: true, reviewArea: "cybersecurity" },
  { id: "soukromi-fotky-a-poloha", title: L("Soukromí, fotky a poloha", "Súkromie, fotky a poloha"), goal: L("Rozhodnout, co nesdílet.", "Rozhodnúť, čo nezdieľať."), from: "zaklad", to: "samostatnost", ageFrom: 7, priority: "P1", requiresExpertReview: true, reviewArea: "child-protection" },
  { id: "cizi-zpravy-a-lakani-online", title: L("Cizí zprávy a lákání online", "Cudzie správy a lákanie online"), goal: L("Blokovat, neodepisovat a říct dospělému.", "Blokovať, neodpisovať a povedať dospelému."), from: "zaklad", to: "samostatnost", ageFrom: 7, priority: "P1", requiresExpertReview: true, reviewArea: "child-protection" },
  { id: "podvody-sms-emaily-a-hovory", title: L("Podvody, SMS, e-maily a hovory", "Podvody, SMS, e-maily a hovory"), goal: L("Poznat nátlak a falešnou banku či úřad a ověřit.", "Poznať nátlak a falošnú banku či úrad a overiť."), from: "jistota", to: "dospely-senior", ageFrom: 12, priority: "P1", requiresExpertReview: true, reviewArea: "cybersecurity" },
  { id: "reklama-a-nakupy-online", title: L("Reklama a nákupy online", "Reklama a nákupy online"), goal: L("Poznat reklamu, cenu, předplatné a triky.", "Poznať reklamu, cenu, predplatné a triky."), from: "jistota", to: "dospely-senior", ageFrom: 9, priority: "P2", requiresExpertReview: true, reviewArea: "legal" },
  { id: "vyhledavani-a-overovani-informaci", title: L("Vyhledávání a ověřování informací", "Vyhľadávanie a overovanie informácií"), goal: L("Porovnat zdroje a poznat nepravdu.", "Porovnať zdroje a poznať nepravdu."), from: "jistota", to: "dospely-senior", ageFrom: 9, priority: "P2", requiresExpertReview: false, reviewArea: "none" },
  { id: "ai-pomocnik-ne-autorita", title: L("AI: pomocník, ne autorita", "AI: pomocník, nie autorita"), goal: L("Ověřit odpověď AI a nesdílet citlivé údaje.", "Overiť odpoveď AI a nezdieľať citlivé údaje."), from: "jistota", to: "dospely-senior", ageFrom: 10, priority: "P2", requiresExpertReview: true, reviewArea: "cybersecurity" },
  { id: "digitalni-rovnovaha-a-spanek", title: L("Digitální rovnováha a spánek", "Digitálna rovnováha a spánok"), goal: L("Plánovat pauzy a večerní režim bez trestů.", "Plánovať pauzy a večerný režim bez trestov."), from: "zaklad", to: "dospely-senior", ageFrom: null, priority: "P2", requiresExpertReview: true, reviewArea: "health" },
]);

const WORLD_8 = topics("tvoreni-pohyb-a-zdravi", [
  { id: "omalovanky-a-kresleni", title: L("Omalovánky a kreslení", "Omaľovánky a kreslenie"), goal: L("Tvořit bez hodnocení a uložit výtvor.", "Tvoriť bez hodnotenia a uložiť výtvor."), from: "start", to: "dospely-senior", ageFrom: 2, priority: "P0", requiresExpertReview: false, reviewArea: "none" },
  { id: "hudba-rytmus-a-pisnicky", title: L("Hudba, rytmus a písničky", "Hudba, rytmus a pesničky"), goal: L("Poslouchat, rytmizovat a zpívat.", "Počúvať, rytmizovať a spievať."), from: "start", to: "dospely-senior", ageFrom: 2, priority: "P1", requiresExpertReview: false, reviewArea: "none" },
  { id: "jemna-motorika-a-koordinace", title: L("Jemná motorika a koordinace", "Jemná motorika a koordinácia"), goal: L("Táhnout, řadit, skládat a trefit cíl bez času.", "Ťahať, radiť, skladať a trafiť cieľ bez času."), from: "start", to: "zaklad", ageFrom: 3, priority: "P1", requiresExpertReview: true, reviewArea: "special-education" },
  { id: "pohyb-a-aktivni-pauzy", title: L("Pohyb a aktivní pauzy", "Pohyb a aktívne pauzy"), goal: L("Bezpečně se protáhnout a odpočinout.", "Bezpečne sa natiahnuť a odpočinúť."), from: "start", to: "dospely-senior", ageFrom: null, priority: "P2", requiresExpertReview: true, reviewArea: "health" },
  { id: "spanek-jidlo-a-piti", title: L("Spánek, jídlo a pití", "Spánok, jedlo a pitie"), goal: L("Poznat základní návyky a plán dne.", "Poznať základné návyky a plán dňa."), from: "start", to: "dospely-senior", ageFrom: 3, priority: "P2", requiresExpertReview: true, reviewArea: "health" },
  { id: "prvni-pomoc-poznat-a-zavolat", title: L("První pomoc: poznat a zavolat", "Prvá pomoc: poznať a zavolať"), goal: L("Poznat nouzi, zavolat a řídit se pokyny.", "Poznať núdzu, zavolať a riadiť sa pokynmi."), from: "zaklad", to: "dospely-senior", ageFrom: 6, priority: "P1", requiresExpertReview: true, reviewArea: "health" },
  { id: "maly-zdravotnik", title: L("Malý zdravotník", "Malý zdravotník"), goal: L("Základní postupy podle schváleného obsahu.", "Základné postupy podľa schváleného obsahu."), from: "jistota", to: "dospely-senior", ageFrom: 9, priority: "P2", requiresExpertReview: true, reviewArea: "health" },
  { id: "senior-pad-domov-a-nouzovy-kontakt", title: L("Senior: pád, domov a nouzový kontakt", "Senior: pád, domov a núdzový kontakt"), goal: L("Snížit riziko doma a rychle najít pomoc.", "Znížiť riziko doma a rýchlo nájsť pomoc."), from: "dospely-senior", to: "dospely-senior", ageFrom: null, priority: "P1", requiresExpertReview: true, reviewArea: "health" },
  { id: "senior-leky-jako-pripominka", title: L("Senior: léky jako připomínka", "Senior: lieky ako pripomienka"), goal: L("Připomenout vlastní režim bez doporučení.", "Pripomenúť vlastný režim bez odporúčania."), from: "dospely-senior", to: "dospely-senior", ageFrom: null, priority: "P2", requiresExpertReview: true, reviewArea: "health" },
  { id: "senior-telefon-banka-a-podvody", title: L("Senior: telefon, banka a podvody", "Senior: telefón, banka a podvody"), goal: L("Ověřit volajícího, nezadávat kódy a zavěsit.", "Overiť volajúceho, nezadávať kódy a zložiť."), from: "dospely-senior", to: "dospely-senior", ageFrom: null, priority: "P1", requiresExpertReview: true, reviewArea: "cybersecurity" },
  { id: "prace-dobrovolnictvi-a-komunita", title: L("Práce, dobrovolnictví a komunita", "Práca, dobrovoľníctvo a komunita"), goal: L("Najít roli, plánovat a komunikovat.", "Nájsť rolu, plánovať a komunikovať."), from: "samostatnost", to: "dospely-senior", ageFrom: null, priority: "P2", requiresExpertReview: false, reviewArea: "none" },
]);

/** Celý katalog: 8 světů, bezpečnostní témata první. */
export const TOPIC_CATALOG: CatalogTopic[] = [
  ...WORLD_1,
  ...WORLD_2,
  ...WORLD_3,
  ...WORLD_4,
  ...WORLD_5,
  ...WORLD_6,
  ...WORLD_7,
  ...WORLD_8,
];

export function topicById(id: string): CatalogTopic | undefined {
  return TOPIC_CATALOG.find((topic) => topic.id === id);
}

export function topicsInWorld(worldId: TopicWorldId): CatalogTopic[] {
  return TOPIC_CATALOG.filter((topic) => topic.worldId === worldId);
}

/** Obsahový balíček: pojmenovaná vlna témat katalogu. */
export interface ContentPack {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
  /** Vlna vydání podle návrhu (1 = bezpečnostní jádro). */
  wave: 1 | 2 | 3;
  topicIds: string[];
}

const idsByPriority = (priority: TopicPriority): string[] =>
  TOPIC_CATALOG.filter((topic) => topic.priority === priority).map(
    (topic) => topic.id,
  );

export const CONTENT_PACKS: ContentPack[] = [
  {
    id: "bezpecnostni-jadro-1200",
    title: L("Bezpečnostní jádro 1.20.0", "Bezpečnostné jadro 1.20.0"),
    description: L(
      "Priorita P0: první věta, bezpečný domov, emoce a hranice. Témata vyžadující revizi zůstávají návrhy označené jako čekající, dokud revize neproběhne.",
      "Priorita P0: prvá veta, bezpečný domov, emócie a hranice. Témy vyžadujúce revíziu zostávajú návrhy označené ako čakajúce, kým revízia neprebehne.",
    ),
    wave: 1,
    topicIds: idsByPriority("P0"),
  },
  {
    id: "bezpecna-prioritni-temata-1200",
    title: L("Bezpečná prioritní témata 1.20.0", "Bezpečné prioritné témy 1.20.0"),
    description: L(
      "Tři nová aktivní témata bez odborného postupu: počítání a tvary, roční období a počasí, čas a denní plán. Obsah čeká na běžnou revizi.",
      "Tri nové aktívne témy bez odborného postupu: počítanie a tvary, ročné obdobia a počasie, čas a denný plán. Obsah čaká na bežnú revíziu.",
    ),
    wave: 1,
    topicIds: [
      "pocitani-a-mnozstvi",
      "tvary-prostor-a-logika",
      "rocni-obdobi-a-pocasi",
      "cas-kalendar-a-denni-plan",
    ],
  },
  {
    id: "vlna-2-samostatnost-a-pristupnost",
    title: L("Vlna 2 — samostatnost a přístupnost", "Vlna 2 — samostatnosť a prístupnosť"),
    description: L(
      "Priorita P1: doprava, peníze, příroda, digitální soukromí a senior témata. Témata s příznakem R jen po odborné revizi.",
      "Priorita P1: doprava, peniaze, príroda, digitálne súkromie a senior témy. Témy s príznakom R len po odbornej revízii.",
    ),
    wave: 2,
    topicIds: idsByPriority("P1"),
  },
  {
    id: "vlna-3-skola-a-praxe",
    title: L("Vlna 3 — škola a praktické situace", "Vlna 3 — škola a praktické situácie"),
    description: L(
      "Priorita P2: jazyk, matematika, věda, média a celoživotní růst. Témata s příznakem R jen po odborné revizi.",
      "Priorita P2: jazyk, matematika, veda, médiá a celoživotný rast. Témy s príznakom R len po odbornej revízii.",
    ),
    wave: 3,
    topicIds: idsByPriority("P2"),
  },
];

/** Katalogem se nezavádí AAC, laboratoř, studio ani třídy. */
export const FORBIDDEN_CATALOG_PATTERN =
  /\baac\b|laborato|kreativní studio|kreativne štúdio|tříd(a|y|ě|ou|ách)(?![a-záčďéěíňóřšťúůýž])|tried(a|y|e|ou|ach)(?![a-záčďéěíňóřšťúůýž])/i;

/**
 * Validace katalogu — vrací seznam chyb (prázdný = v pořádku).
 * `moduleIds` jsou id modulů z learningModules.ts: aktivní
 * téma na ně musí odkazovat, návrh odkazovat nesmí a nové
 * téma vyžadující odbornou revizi nesmí být aktivní.
 */
export function validateTopicCatalog(
  moduleIds: readonly string[],
  catalog: readonly CatalogTopic[] = TOPIC_CATALOG,
  worlds: readonly TopicWorld[] = TOPIC_WORLDS,
  packs: readonly ContentPack[] = CONTENT_PACKS,
): string[] {
  const errors: string[] = [];
  if (worlds.length !== 8) errors.push(`světů má být 8, je ${worlds.length}`);
  if (worlds[0]?.id !== "bezpecnost-a-pomoc") {
    errors.push("první svět musí být bezpečnost a pomoc");
  }
  const worldIds = new Set<string>();
  for (const world of worlds) {
    if (worldIds.has(world.id)) errors.push(`${world.id}: duplicitní svět`);
    worldIds.add(world.id);
    for (const text of [world.title, world.description]) {
      if (!text.cs.trim() || !text.sk.trim()) {
        errors.push(`${world.id}: chybí CZ nebo SK text světa`);
      }
    }
  }

  const knownModules = new Set(moduleIds);
  const existingSafety = new Set<string>(EXISTING_SAFETY_MODULE_IDS);
  const topicIds = new Set<string>();
  for (const topic of catalog) {
    if (topicIds.has(topic.id)) errors.push(`${topic.id}: duplicitní téma`);
    topicIds.add(topic.id);
    if (!/^[a-z0-9-]+$/.test(topic.id)) errors.push(`${topic.id}: id není slug`);
    if (!worldIds.has(topic.worldId)) {
      errors.push(`${topic.id}: neznámý svět ${topic.worldId}`);
    }
    if (topic.levels.length === 0) errors.push(`${topic.id}: chybí úroveň`);
    for (const level of topic.levels) {
      if (!TOPIC_LEVELS.includes(level)) {
        errors.push(`${topic.id}: neznámá úroveň ${level}`);
      }
    }
    if (topic.modes.length === 0) errors.push(`${topic.id}: chybí režimy`);
    for (const mode of topic.modes) {
      if (!isLearningMode(mode)) errors.push(`${topic.id}: neznámý režim ${mode}`);
    }
    if (!["P0", "P1", "P2"].includes(topic.priority)) {
      errors.push(`${topic.id}: neznámá priorita ${topic.priority}`);
    }
    if (topic.ageFrom !== null && (topic.ageFrom < 0 || topic.ageFrom > 18)) {
      errors.push(`${topic.id}: orientační věk mimo rozsah ${topic.ageFrom}`);
    }
    if (topic.requiresExpertReview && topic.reviewArea === "none") {
      errors.push(`${topic.id}: revize bez oblasti`);
    }
    if (topic.contentStatus === "active") {
      if (!topic.moduleId) errors.push(`${topic.id}: aktivní téma bez modulu`);
      else if (!knownModules.has(topic.moduleId)) {
        errors.push(`${topic.id}: modul ${topic.moduleId} neexistuje`);
      }
      if (topic.reviewStatus !== "pending-review") {
        errors.push(`${topic.id}: aktivní obsah musí čekat na revizi`);
      }
      if (
        topic.requiresExpertReview &&
        !(topic.moduleId && existingSafety.has(topic.moduleId))
      ) {
        errors.push(
          `${topic.id}: téma vyžadující revizi nesmí být nový aktivní obsah`,
        );
      }
    } else {
      if (topic.moduleId) {
        errors.push(`${topic.id}: katalogový návrh nesmí odkazovat na modul`);
      }
      if (topic.requiresExpertReview && topic.reviewStatus !== "pending-review") {
        errors.push(`${topic.id}: návrh vyžadující revizi musí být označený čekající`);
      }
      if (!topic.requiresExpertReview && topic.reviewStatus !== "no-expert-review-required") {
        errors.push(`${topic.id}: bezpečný návrh nemá stav bez odborné podmínky`);
      }
    }
    for (const text of [topic.title, topic.goal]) {
      if (!text.cs.trim() || !text.sk.trim()) {
        errors.push(`${topic.id}: chybí CZ nebo SK text`);
      }
      for (const value of [text.cs, text.sk, topic.id]) {
        if (FORBIDDEN_PERSON_PATTERN.test(value)) {
          errors.push(`${topic.id}: zakázaná konkrétní osoba „${value}"`);
        }
        if (HELP_ARRIVING_PATTERN.test(value)) {
          errors.push(`${topic.id}: zakázaná formulace o jedoucí pomoci „${value}"`);
        }
        if (FORBIDDEN_CATALOG_PATTERN.test(value)) {
          errors.push(`${topic.id}: zakázané AAC/laboratoř/studio/třídy „${value}"`);
        }
      }
    }
  }
  for (const world of worlds) {
    if (!catalog.some((topic) => topic.worldId === world.id)) {
      errors.push(`${world.id}: svět bez témat`);
    }
  }

  const packIds = new Set<string>();
  for (const pack of packs) {
    if (packIds.has(pack.id)) errors.push(`${pack.id}: duplicitní balíček`);
    packIds.add(pack.id);
    if (pack.topicIds.length === 0) errors.push(`${pack.id}: prázdný balíček`);
    if (!pack.title.cs.trim() || !pack.title.sk.trim()) {
      errors.push(`${pack.id}: chybí CZ nebo SK název balíčku`);
    }
    for (const topicId of pack.topicIds) {
      if (!topicIds.has(topicId)) {
        errors.push(`${pack.id}: neznámé téma ${topicId}`);
      }
    }
  }
  return errors;
}
