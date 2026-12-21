/** Scénář „Cizí člověk nabízí odvoz" (číslo 20 z 23) — větvený model 1.18.24: co se stalo → vlastní bezpečí → kde → stav s větvemi podle pozorování dítěte včetně poctivého „Nevím" → pokyn dispečera podle větve → změna stavu → uklidnění. Žádná past pravdy, špatná volba nekončí prohrou. Obsah čeká na odbornou revizi (pendingReview). */
import type { DialogueStep, Scenario } from "../../types";

const NODES: Record<string, DialogueStep> = {
  "co": {
    id: "co", stage: 1,
    skill: "popsal-situaci",
    question: "Dobrý den, tísňová linka 158, policie. Co se stalo?",
    options: [
      { text: "Někdo cizí mi nabízí, že mě odveze autem.", ok: true, reply: "Dobře, rozumím. Děkuji, že jsi zavolal/a.", next: "bezpeci" },
      { text: "Auto zastavilo a někdo cizí na mě volá.", ok: true, reply: "Dobře. Řekni mi ještě přesněji, co vidíš.", next: "co-vidis", tip: "Řekni rovnou, co se stalo a co vidíš." },
      { text: "Nevím, co se stalo.", ok: true, reply: "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš.", next: "co-vidis", tip: "Když nevíš, popiš, co vidíš kolem sebe." },
    ],
  },
  "co-vidis": {
    id: "co-vidis", stage: 1,
    skill: "popsal-situaci",
    question: "Co vidíš? Stojí auto u tebe?",
    options: [
      { text: "Ano, auto stojí u chodníku.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Někdo cizí na mě volá z auta.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň v klidu a poslouchej mě.", next: "bezpeci", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
    ],
  },
  "bezpeci": {
    id: "bezpeci", stage: 2,
    skill: "sel-do-bezpeci",
    question: "Jsi dál od auta, u lidí?",
    options: [
      { text: "Ano, jsem u lidí.", ok: true, reply: "Dobře. Zůstaň u lidí.", next: "kde" },
      { text: "Ne, jsem u auta.", ok: true, reply: "Dobře, že to říkáš. Jdi pryč od auta, k lidem.", next: "bezpeci-pokyn" },
      { text: "Nastoupím, když zná moje jméno.", ok: false, reply: "Nenastupuj. Ani když zná tvoje jméno.", next: "bezpeci-pokyn", tip: "Do cizího auta se nenastupuje, ani když zná tvoje jméno." },
    ],
  },
  "bezpeci-pokyn": {
    id: "bezpeci-pokyn", stage: 2,
    skill: "sel-do-bezpeci",
    question: "Nechoď k autu. Jdi pryč k lidem. Zvládneš to?",
    options: [
      { text: "Ano, zvládnu to.", ok: true, reply: "Výborně. Přesně tak.", next: "kde" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "kde" },
      { text: "Nejde mi to.", ok: true, reply: "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi.", next: "kde", tip: "Když to nejde, řekni to dispečerovi. Poradí ti dál." },
    ],
  },
  "kde": {
    id: "kde", stage: 3,
    skill: "uvedl-adresu",
    question: "Kde jsi? Řekni mi místo.",
    options: [
      { text: "Na ulici u obchodu.", ok: true, reply: "Děkuji, místo mám zapsané.", next: "stav" },
      { text: "{ADDR}", ok: true, reply: "Děkuji, místo mám zapsané.", next: "stav" },
      { text: "Nevím, kde jsem.", ok: true, reply: "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe.", next: "kde-popis", tip: "Když neznáš adresu, popiš místo kolem sebe — ulici, obchod, hřiště." },
    ],
  },
  "kde-popis": {
    id: "kde-popis", stage: 3,
    skill: "uvedl-adresu",
    question: "Co vidíš kolem sebe?",
    options: [
      { text: "Vidím obchod a lidi.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Vidím školu a hřiště.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň na místě a nech telefon zapnutý.", next: "stav", tip: "Když nevíš, zůstaň na místě. Telefon nech zapnutý." },
    ],
  },
  "stav": {
    id: "stav", stage: 4,
    pendingReview: true,
    skill: "popsal-situaci",
    question: "Je to auto pořád tady?",
    options: [
      { text: "Ano, pořád tu je.", ok: true, reply: "Dobře, že to říkáš. Zůstaň u lidí.", next: "pokyn-a" },
      { text: "Ne, už odjelo.", ok: true, reply: "Dobře. Řekni to hned někomu dospělému.", next: "pokyn-b" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Rozhlédni se, jestli auto vidíš.", next: "pokyn-nevim", tip: "Když nevíš, řekni to. Dispečer ti pomůže se podívat." },
    ],
  },
  "pokyn-a": {
    id: "pokyn-a", stage: 5,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Zůstaň u lidí a k autu nechoď. Rozumíš?",
    options: [
      { text: "Ano, rozumím.", ok: true, reply: "Dobře. Přesně tak.", next: "zmena" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "zmena" },
      { text: "Nejde mi to.", ok: true, reply: "To nevadí. Řekni mi, co se děje, a poradím ti jinak.", next: "zmena", tip: "Když něco nejde, řekni to dispečerovi." },
    ],
  },
  "pokyn-b": {
    id: "pokyn-b", stage: 5,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Řekni to hned někomu dospělému. Rozumíš?",
    options: [
      { text: "Ano, rozumím.", ok: true, reply: "Dobře. Přesně tak.", next: "zmena" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "zmena" },
      { text: "Nejde mi to.", ok: true, reply: "To nevadí. Řekni mi, co se děje, a poradím ti jinak.", next: "zmena", tip: "Když něco nejde, řekni to dispečerovi." },
    ],
  },
  "pokyn-nevim": {
    id: "pokyn-nevim", stage: 5,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Rozhlédni se, jestli auto vidíš. Pak mi to řekni. Rozumíš?",
    options: [
      { text: "Ano, rozumím.", ok: true, reply: "Dobře. Přesně tak.", next: "zmena" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "zmena" },
      { text: "Nejde mi to.", ok: true, reply: "To nevadí. Řekni mi, co se děje, a poradím ti jinak.", next: "zmena", tip: "Když něco nejde, řekni to dispečerovi." },
    ],
  },
  "zmena": {
    id: "zmena", stage: 6,
    skill: "popsal-situaci",
    question: "Pamatuješ si barvu auta?",
    options: [
      { text: "Ano, pamatuju.", ok: true, reply: "Výborně. Řekni mi ji.", next: "uklidneni" },
      { text: "Ne, nepamatuju.", ok: true, reply: "To nevadí. Hlavní je, že jsi u lidí.", next: "uklidneni" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň u lidí.", next: "uklidneni", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
    ],
  },
  "uklidneni": {
    id: "uklidneni", stage: 7,
    skill: "nezavesil-prvni",
    question: "Zůstaň u lidí, nech telefon zapnutý a nezavěšuj první. Rozumíš?",
    options: [
      { text: "Ano, rozumím.", ok: true, reply: "Výborně. Jsi statečný/á, že jsi zavolal/a.", next: "konec" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "konec" },
      { text: "Chci zavěsit.", ok: false, reply: "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu.", next: "konec", tip: "Nezavěšuj první. Dispečer ti řekne, kdy můžeš hovor ukončit." },
    ],
  },
};

export const CIZINEC_ODVOZ: Scenario = {
  id: "cizinec-odvoz",
  seq: 20,
  icon: "🚗",
  illustration: "images/spot/scenar-cizinec-odvoz.webp",
  safetyBefore: "Nechoď k autu. Nesedej si.",
  safetyAfter: "Jdi pryč, k lidem nebo do obchodu, a řekni to někomu dospělému. Nech telefon zapnutý.",
  category: "bezpecnost",
  title: "Cizí člověk nabízí odvoz",
  description: "Někdo cizí mi nabízí, že mě odveze autem.",
  number: "158",
  numberName: "policie",
  nodes: NODES,
  startNode: "co",
  steps: [NODES["co"], NODES["bezpeci"], NODES["kde"], NODES["stav"], NODES["pokyn-a"], NODES["zmena"], NODES["uklidneni"]],
  closing: "Zvládl/a jsi to, pomoc bys úspěšně přivolal/a. Nechoď k cizím autům a řekni to někomu dospělému. Tohle byl trénink.",
};
