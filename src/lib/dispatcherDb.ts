/**
 * Databáze otázek a reakcí dispečera podle témat (1.18.6, návrh
 * `navrh-otazky-dispecer-1.18.6.md`, část A) — podklad pro systémový
 * prompt volného hovoru (lib/freeCall) i pro rozšíření scénářů
 * (část B).
 *
 * 14 témat D01–D14, každé: linka a osobnost, pozdrav, 1 úvodní
 * otázka, 8 doptávacích otázek v pořadí dispečerského protokolu
 * (co se stalo → kde → kdo → vědomí/dech/krvácení → nebezpečí →
 * zůstaň na lince) a 5 modelových reakcí na typické odpovědi dítěte.
 *
 * Bezpečná formulace: každá modelová reakce projde validátorem
 * `validateFreeCallReply` (aiSafety.ts) jako ok:true — ověřeno
 * testem tests/freeCall186.test.ts. Tři reakce z návrhu se musely
 * přeformulovat (víc než 3 věty): D02 „Spadl.", D03 a D07
 * „Někdo je nemocný." — dvě otázky spojené pomlčkou do jedné věty,
 * význam stejný. P1-03 sjednotil limit na 2 věty / 30 slov, takže
 * reakce se třemi větami jsou sloučené do dvou, význam stejný.
 *
 * Témata s `needsReview: true` (10) čekají na odborné schválení
 * (zdraví / požární bezpečnost) a nesou odznak „Čeká na odborné
 * schválení"; seznam položek je v `odborna-revize-seznam.md`, sekce F.
 * Jen obecné osoby — žádný bráška, babička, mamka, taťka, kamarád
 * ani sourozenec. Nikdy se netvrdí, že pomoc je na cestě.
 */

export interface DispatcherReaction {
  /** Co dítě typicky řekne. */
  child: string;
  /** Jak dispečer reaguje. */
  reply: string;
}

export interface DispatcherTopic {
  id: string;
  title: string;
  /** Tísňové číslo linky: 112 / 150 / 155 / 158. */
  line: string;
  /** Cvičná osobnost, která téma „hraje" ve scénářovém tréninku. */
  persona: string;
  /** true = téma čeká na odborné schválení. */
  needsReview: boolean;
  greeting: string;
  openingQuestion: string;
  followUpQuestions: string[];
  reactions: DispatcherReaction[];
}

export const DISPATCHER_TOPICS: DispatcherTopic[] = [
  {
    id: "D01",
    title: "Požár",
    line: "150",
    persona: "Hasič Tom",
    needsReview: true,
    greeting: "Dobrý den, tísňová linka 150, hasiči. Co se stalo?",
    openingQuestion: "Kde to hoří? V jaké místnosti?",
    followUpQuestions: [
      "Kde jsi teď? Jsi venku, nebo uvnitř?",
      "Je v domě ještě někdo?",
      "Vidíš kouř? Je v bytě hodně kouře?",
      "Jak se jmenuje ulice, kde jsi?",
      "Je u tebe někdo dospělý?",
      "Vidíš plameny, nebo jen kouř?",
      "Hoří jen jedna místnost, nebo víc místností?",
      "Zůstaň na lince, ano? Neodkládej telefon.",
    ],
    reactions: [
      { child: "Hoří v kuchyni.", reply: "Dobře, rozumím. Jsi teď venku?" },
      { child: "Nevím, kde jsem.", reply: "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe." },
      { child: "Někdo je uvnitř.", reply: "Dobře, že jsi to řekl/a, dovnitř už nechoď. Zůstaň venku." },
      { child: "Bojím se.", reply: "To je v pořádku, bát se můžeš. Jsi statečný/á, že ses ozval/a." },
      { child: "Jsem venku.", reply: "Výborně. Zůstaň venku a nechoď dovnitř." },
    ],
  },
  {
    id: "D02",
    title: "Někdo se zranil",
    line: "155",
    persona: "Zdravotnice Lucka",
    needsReview: true,
    greeting: "Dobrý den, tísňová linka 155, záchranka. Co se stalo?",
    openingQuestion: "Co se mu stalo? Spadl, nebo se udeřil?",
    followUpQuestions: [
      "Kde jste? Jak se jmenuje ulice, nebo co vidíš kolem sebe?",
      "Kolik lidí je zraněných?",
      "Je ten člověk při vědomí? Mluví s tebou?",
      "Dýchá?",
      "Krvácí? Teče krev hodně, nebo jen trochu?",
      "Bolí ho něco? Co ho bolí?",
      "Je u tebe někdo dospělý?",
      "Zůstaň u něj a zůstaň na lince, ano?",
    ],
    reactions: [
      { child: "Někdo spadl z kola a teče mu krev.", reply: "Dobře, rozumím. Krvácí hodně, nebo jen trochu?" },
      { child: "Nevím.", reply: "To nevadí. Podívej se na něj a řekni mi, co vidíš." },
      { child: "Bojím se.", reply: "To je v pořádku, bát se můžeš. Jsi statečný/á, že ses ozval/a." },
      { child: "Spadl.", reply: "Dobře. A co se mu stalo — krvácí, nebo ho něco bolí?" },
      { child: "Je mu špatně.", reply: "Dobře. Zůstaň u něj a mluv na něj." },
    ],
  },
  {
    id: "D03",
    title: "Někdo nereaguje",
    line: "155",
    persona: "Zdravotnice Lucka",
    needsReview: true,
    greeting: "Dobrý den, tísňová linka 155, záchranka. Co se stalo?",
    openingQuestion: "Kde ten člověk leží? Co se s ním stalo?",
    followUpQuestions: [
      "Kde jste? Jak se jmenuje ulice?",
      "Dýchá? Hýbe se mu hrudník?",
      "Mluví s tebou? Reaguje, když na něj promluvíš?",
      "Co se stalo předtím? Spadl? Bylo mu špatně?",
      "Je u tebe někdo dospělý?",
      "Jsi u něj sám/sama?",
      "Leží na boku, nebo na zádech?",
      "Zůstaň u něj a zůstaň na lince, ano?",
    ],
    reactions: [
      { child: "Někdo leží na zemi a nereaguje.", reply: "Dobře, rozumím. Dýchá?" },
      { child: "Nevím.", reply: "To nevadí. Podívej se na něj a řekni mi, co vidíš." },
      { child: "Bojím se.", reply: "To je v pořádku, bát se můžeš. Jsi statečný/á, že ses ozval/a." },
      { child: "Někdo je nemocný.", reply: "Dobře. A co se s ním děje — leží, nebo mluví?" },
      { child: "Asi dýchá.", reply: "Dobře. Zůstaň u něj a mluv na něj." },
    ],
  },
  {
    id: "D04",
    title: "Ztratil jsem se",
    line: "158",
    persona: "Policistka Ema",
    needsReview: false,
    greeting: "Dobrý den, tísňová linka 158, policie. Co se stalo?",
    openingQuestion: "Kde jsi? Co vidíš kolem sebe?",
    followUpQuestions: [
      "Vidíš nějaký obchod, zastávku, nebo ceduli s názvem ulice?",
      "Jsi tam sám/sama, nebo je u tebe někdo dospělý?",
      "Vidíš ceduli s názvem ulice nebo obchodu?",
      "Víš, kam jsi šel/šla? Odkud jsi přišel/přišla?",
      "Je ti zima? Jsi v pořádku?",
      "Vidíš někoho, koho znáš?",
      "Zůstaň, kde jsi, a zůstaň na lince, ano?",
      "Zůstaneš, kde jsi, dokud někoho neuvidíš?",
    ],
    reactions: [
      { child: "Ztratil jsem se.", reply: "Dobře, rozumím. Kde jsi a co vidíš kolem sebe?" },
      { child: "Nevím.", reply: "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe." },
      { child: "Bojím se.", reply: "To je v pořádku, bát se můžeš. Jsi statečný/á, že ses ozval/a." },
      { child: "Nemůžu najít nikoho známého.", reply: "Dobře. Kde jsi a co vidíš kolem sebe?" },
      { child: "Jsem v lese.", reply: "Dobře. Zůstaň, kde jsi, a rozhlédni se." },
    ],
  },
  {
    id: "D05",
    title: "Dopravní nehoda",
    line: "155",
    persona: "Zdravotnice Lucka",
    needsReview: true,
    greeting: "Dobrý den, tísňová linka 155, záchranka. Co se stalo?",
    openingQuestion: "Co se srazilo? Co se stalo?",
    followUpQuestions: [
      "Kde se to stalo? Jak se jmenuje ulice?",
      "Kolik lidí je zraněných?",
      "Je někdo při vědomí? Mluví s tebou?",
      "Dýchá?",
      "Krvácí někdo?",
      "Jsi v bezpečí? Jsi na chodníku, nebo na silnici?",
      "Je u tebe někdo dospělý?",
      "Zůstaň na chodníku a zůstaň na lince, ano?",
    ],
    reactions: [
      { child: "Srazilo se auto s kolem.", reply: "Dobře, rozumím. Je někdo zraněný?" },
      { child: "Nevím.", reply: "To nevadí. Podívej se kolem sebe a řekni mi, co vidíš." },
      { child: "Bojím se.", reply: "To je v pořádku, bát se můžeš. Jsi statečný/á, že ses ozval/a." },
      { child: "Stala se nehoda.", reply: "Dobře. Co se stalo přesně a je někdo zraněný?" },
      { child: "Cyklista leží na silnici.", reply: "Dobře. Jsi v bezpečí na chodníku?" },
    ],
  },
  {
    id: "D06",
    title: "Cizí člověk",
    line: "158",
    persona: "Policistka Ema",
    needsReview: false,
    greeting: "Dobrý den, tísňová linka 158, policie. Co se stalo?",
    openingQuestion: "Kde jsi? Jsi doma?",
    followUpQuestions: [
      "Zvoní pořád? Slyšíš ho?",
      "Zamkl/a jsi dveře?",
      "Je u tebe ještě někdo doma?",
      "Víš, kdo to je? Znáš ho?",
      "Jak se jmenuje ulice, kde jsi?",
      "Znáš číslo na někoho dospělého, koho znáš?",
      "Zůstaň v bytě a zůstaň na lince, ano?",
      "Když zazvoní znovu, neotvírej, ano?",
    ],
    reactions: [
      { child: "Někdo cizí zvoní u dveří.", reply: "Dobře, rozumím. Jsi doma sám/sama?" },
      { child: "Nevím.", reply: "To nevadí. Jsi doma sám/sama a zvoní někdo u dveří?" },
      { child: "Bojím se.", reply: "To je v pořádku, bát se můžeš. Jsi statečný/á, že ses ozval/a." },
      { child: "Někdo zvoní.", reply: "Dobře. Znáš toho člověka a jsi doma sám/sama?" },
      { child: "Už nezvoní.", reply: "Dobře. Zůstaň v bytě a zůstaň na lince." },
    ],
  },
  {
    id: "D07",
    title: "Popálenina",
    line: "155",
    persona: "Zdravotnice Lucka",
    needsReview: true,
    greeting: "Dobrý den, tísňová linka 155, záchranka. Co se stalo?",
    openingQuestion: "Čím se opařil? Co se stalo?",
    followUpQuestions: [
      "Kde ho to pálí? Na ruce, nebo jinde?",
      "Jak velká je ta popálenina? Jako dlaň, nebo větší?",
      "Je ten člověk při vědomí? Mluví s tebou?",
      "Kde jste? Jak se jmenuje ulice?",
      "Je u tebe někdo dospělý?",
      "Je kůže červená, nebo má puchýře?",
      "Zůstaň u něj a zůstaň na lince, ano?",
      "Je u tebe studená voda? Vidíš kohoutek?",
    ],
    reactions: [
      { child: "Někdo se opařil horkou vodou.", reply: "Dobře, rozumím. Kde ho to pálí?" },
      { child: "Nevím.", reply: "To nevadí. Podívej se na něj a řekni mi, co vidíš." },
      { child: "Bojím se.", reply: "To je v pořádku, bát se můžeš. Jsi statečný/á, že ses ozval/a." },
      { child: "Někdo je nemocný.", reply: "Dobře. A co se mu stalo — opařil se, nebo ho něco bolí?" },
      { child: "Na ruce.", reply: "Dobře. Zůstaň u něj a mluv na něj." },
    ],
  },
  {
    id: "D08",
    title: "Silné krvácení",
    line: "155",
    persona: "Zdravotnice Lucka",
    needsReview: true,
    greeting: "Dobrý den, tísňová linka 155, záchranka. Co se stalo?",
    openingQuestion: "Odkud teče krev? Z ruky, z nohy, nebo odjinud?",
    followUpQuestions: [
      "Teče krev hodně, nebo jen trochu?",
      "Je ten člověk při vědomí? Mluví s tebou?",
      "Dýchá?",
      "Kde jste? Jak se jmenuje ulice?",
      "Je u tebe někdo dospělý?",
      "Kolik lidí je zraněných?",
      "Zůstaň u něj a zůstaň na lince, ano?",
      "Mluv na něj, ať neusne, ano?",
    ],
    reactions: [
      { child: "Někdo se řízl a teče mu hodně krve.", reply: "Dobře, rozumím. Teče krev pořád hodně?" },
      { child: "Nevím.", reply: "To nevadí. Podívej se na něj a řekni mi, co vidíš." },
      { child: "Bojím se.", reply: "To je v pořádku, bát se můžeš. Jsi statečný/á, že ses ozval/a." },
      { child: "Někdo se řízl.", reply: "Dobře. A teče mu krev hodně, nebo jen trochu?" },
      { child: "Už míň.", reply: "Dobře. Zůstaň u něj a mluv na něj." },
    ],
  },
  {
    id: "D09",
    title: "Zápach plynu",
    line: "150",
    persona: "Hasič Tom",
    needsReview: true,
    greeting: "Dobrý den, tísňová linka 150, hasiči. Co se stalo?",
    openingQuestion: "Kde je cítit plyn? V kuchyni, nebo jinde?",
    followUpQuestions: [
      "Jsi venku, nebo uvnitř?",
      "Otevřel/a jsi okno?",
      "Je v domě ještě někdo?",
      "Jak se jmenuje ulice, kde jsi?",
      "Je u tebe někdo dospělý?",
      "Cítíš plyn i venku?",
      "Zůstaň venku a zůstaň na lince, ano?",
      "Jsi už kus od domu?",
    ],
    reactions: [
      { child: "V kuchyni je cítit plyn.", reply: "Dobře, rozumím. Jsi venku?" },
      { child: "Nevím.", reply: "To nevadí. Jsi venku a cítíš v kuchyni divný zápach?" },
      { child: "Bojím se.", reply: "To je v pořádku, bát se můžeš. Jsi statečný/á, že ses ozval/a." },
      { child: "Něco tu smrdí.", reply: "Dobře. Co to je za zápach, je to jako plyn ze sporáku?" },
      { child: "Jsem venku.", reply: "Výborně. Zůstaň venku a nechoď dovnitř." },
    ],
  },
  {
    id: "D10",
    title: "Rodič není doma",
    line: "112",
    persona: "Operátor Sam",
    needsReview: false,
    greeting: "Dobrý den, tísňová linka 112. Co se stalo?",
    openingQuestion: "Co se stalo? Co se rozbilo?",
    followUpQuestions: [
      "Teče někde voda?",
      "Je někde voda u zásuvky nebo u elektřiny?",
      "Jsi v bezpečí? Jsi v suchu?",
      "Jak se jmenuje ulice, kde jsi?",
      "Znáš číslo na někoho dospělého, koho znáš?",
      "Je u tebe ještě někdo doma?",
      "Zůstaň, kde jsi, a zůstaň na lince, ano?",
      "Nešlapej do vody, ano?",
    ],
    reactions: [
      { child: "Praskla trubka a teče voda.", reply: "Dobře, rozumím. Teče voda hodně?" },
      { child: "Nevím.", reply: "To nevadí. Rozhlédni se a řekni mi, co vidíš." },
      { child: "Bojím se.", reply: "To je v pořádku, bát se můžeš. Jsi statečný/á, že ses ozval/a." },
      { child: "Něco se rozbilo.", reply: "Dobře. Co se rozbilo a teče někde voda?" },
      { child: "Jsem doma sám/sama.", reply: "Dobře. Zůstaň, kde jsi, a zůstaň na lince." },
    ],
  },
  {
    id: "D11",
    title: "Nevím, co se stalo",
    line: "112",
    persona: "Operátor Sam",
    needsReview: false,
    greeting: "Dobrý den, tísňová linka 112. Co se stalo?",
    openingQuestion: "Co vidíš kolem sebe?",
    followUpQuestions: [
      "Jsi doma, nebo venku?",
      "Je u tebe někdo?",
      "Je někdo zraněný? Bolí někoho něco?",
      "Slyšíš něco divného? Hoří někde oheň? Teče voda?",
      "Jak se jmenuje ulice, kde jsi?",
      "Jsi v bezpečí?",
      "Zůstaň na lince, ano? Povídej mi, co vidíš.",
      "Je ti něco? Jsi v pořádku?",
    ],
    reactions: [
      { child: "Nevím, co se stalo.", reply: "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe." },
      { child: "Asi nic.", reply: "Dobře. Jsi v pořádku a je u tebe někdo?" },
      { child: "Bojím se.", reply: "To je v pořádku, bát se můžeš. Jsi statečný/á, že ses ozval/a." },
      { child: "Slyším vodu.", reply: "Dobře. Kde ta voda teče a jsi v suchu?" },
      { child: "Chci si jen hrát.", reply: "Dobře, trénink je hra a můžeš pokračovat. Řekni mi, co vidíš kolem sebe." },
    ],
  },
  {
    id: "D12",
    title: "Někdo se dusí",
    line: "155",
    persona: "Zdravotnice Lucka",
    needsReview: true,
    greeting: "Dobrý den, tísňová linka 155, záchranka. Co se stalo?",
    openingQuestion: "Co se stalo? Co mu zaskočilo?",
    followUpQuestions: [
      "Dýchá? Slyšíš, jak dýchá?",
      "Kašle?",
      "Je při vědomí? Mluví s tebou?",
      "Kde jste? Jak se jmenuje ulice?",
      "Je u tebe někdo dospělý?",
      "Kolik lidí je u něj?",
      "Zůstaň u něj a zůstaň na lince, ano?",
      "Mluv na něj, ať ví, že jsi u něj, ano?",
    ],
    reactions: [
      { child: "Někdo se dusí.", reply: "Dobře, rozumím. Dýchá?" },
      { child: "Nevím, co mu je.", reply: "To nevadí. Slyšíš, jak dýchá?" },
      { child: "Bojím se.", reply: "To je v pořádku, bát se můžeš. Jsi statečný/á, že ses ozval/a." },
      { child: "Kašle.", reply: "Dobře. Zůstaň u něj a mluv na něj." },
      { child: "Už je to lepší.", reply: "Dobře. Zůstaň u něj a zůstaň na lince." },
    ],
  },
  {
    id: "D13",
    title: "Zvíře",
    line: "155",
    persona: "Zdravotnice Lucka",
    needsReview: true,
    greeting: "Dobrý den, tísňová linka 155, záchranka. Co se stalo?",
    openingQuestion: "Co se stalo? Kouslo tě nějaké zvíře?",
    followUpQuestions: [
      "Jsi teď v bezpečí? Je to zvíře pořád u tebe?",
      "Kam tě kouslo? Do ruky, nebo do nohy?",
      "Teče krev? Teče hodně, nebo jen trochu?",
      "Kde jste? Jak se jmenuje ulice?",
      "Je u tebe někdo dospělý?",
      "Znáš to zvíře? Patří někomu?",
      "Zůstaň na lince, ano?",
      "Jsi teď dál od toho zvířete?",
    ],
    reactions: [
      { child: "Kousl mě pes.", reply: "Dobře, rozumím. Teče krev?" },
      { child: "Pes je pořád u mě.", reply: "Dobře, že jsi to řekl/a. Odejdi od něj kousek dál, kde je bezpečno." },
      { child: "Nevím, co to bylo za zvíře.", reply: "To nevadí. Jsi teď v bezpečí?" },
      { child: "Bojím se.", reply: "To je v pořádku, bát se můžeš. Jsi statečný/á, že ses ozval/a." },
      { child: "Už utekl.", reply: "Dobře. Zůstaň, kde jsi, a zůstaň na lince." },
    ],
  },
  {
    id: "D14",
    title: "Voda / utopení",
    line: "155",
    persona: "Zdravotnice Lucka",
    needsReview: true,
    greeting: "Dobrý den, tísňová linka 155, záchranka. Co se stalo?",
    openingQuestion: "Co se stalo? Je někdo ve vodě?",
    followUpQuestions: [
      "Je ten člověk teď venku z vody, nebo pořád ve vodě?",
      "Dýchá? Hýbe se mu hrudník?",
      "Je při vědomí? Mluví s tebou?",
      "Kde jste? Jak se jmenuje ulice, nebo co vidíš kolem sebe?",
      "Kolik lidí je ve vodě?",
      "Je u tebe někdo dospělý?",
      "Zůstaň u něj a zůstaň na lince, ano?",
      "Jsi na břehu?",
    ],
    reactions: [
      { child: "Někdo se topí.", reply: "Dobře, rozumím. Je ten člověk teď venku z vody?" },
      { child: "Nevím, kde je.", reply: "To nevadí. Rozhlédni se po vodě a řekni mi, co vidíš." },
      { child: "Bojím se.", reply: "To je v pořádku, bát se můžeš. Jsi statečný/á, že ses ozval/a." },
      { child: "Je na břehu.", reply: "Dobře. Zůstaň u něj a mluv na něj." },
      { child: "Je pořád ve vodě.", reply: "Dobře, že jsi to řekl/a. Zůstaň na břehu a mluv na něj." },
    ],
  },
];

/** Id témat, která čekají na odborné schválení (10 z 14). */
export const DISPATCHER_REVIEW_TOPIC_IDS: string[] = DISPATCHER_TOPICS.filter(
  (t) => t.needsReview,
).map((t) => t.id);


import { translateSk } from "./i18n";
import type { AppLanguage } from "../types";

/**
 * Databáze otázek dispečera v jazyce aplikace (1.18.7): čeština je
 * zdroj, slovenština vzniká stejnou překladovou vrstvou jako UI
 * (lib/i18n) — čísla linek a id témat se nemění.
 */
export function dispatcherTopicsFor(language: AppLanguage | undefined): DispatcherTopic[] {
  if (language !== "sk") return DISPATCHER_TOPICS;
  return DISPATCHER_TOPICS.map((t) => ({
    ...t,
    title: translateSk(t.title),
    greeting: translateSk(t.greeting),
    openingQuestion: translateSk(t.openingQuestion),
    followUpQuestions: t.followUpQuestions.map(translateSk),
    reactions: t.reactions.map((r) => ({ child: translateSk(r.child), reply: translateSk(r.reply) })),
  }));
}
