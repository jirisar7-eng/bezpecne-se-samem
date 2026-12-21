/** Scénář „Cizí člověk" (číslo 6 z 23) — větvený model 1.18.24: co se stalo → vlastní bezpečí → kde → stav s větvemi podle pozorování dítěte včetně poctivého „Nevím" → pokyn dispečera podle větve → změna stavu → uklidnění. Žádná past pravdy, špatná volba nekončí prohrou. Obsah čeká na odbornou revizi (pendingReview). */
import type { DialogueStep, Scenario } from "../../types";

const NODES: Record<string, DialogueStep> = {
  "co": {
    id: "co", stage: 1,
    skill: "popsal-situaci",
    question: "Dobrý den, tísňová linka 158, policie. Co se stalo?",
    options: [
      { text: "Někdo cizí zvoní u dveří a jsem doma sám/sama.", ok: true, reply: "Dobře, rozumím. Děkuji, že jsi zavolal/a.", next: "bezpeci" },
      { text: "Někdo cizí je za dveřmi.", ok: true, reply: "Dobře. Řekni mi ještě přesněji, co vidíš.", next: "co-vidis", tip: "Řekni rovnou, co se stalo a co vidíš." },
      { text: "Nevím, co se stalo.", ok: true, reply: "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš.", next: "co-vidis", tip: "Když nevíš, popiš, co vidíš kolem sebe." },
    ],
  },
  "co-vidis": {
    id: "co-vidis", stage: 1,
    skill: "popsal-situaci",
    question: "Co slyšíš? Zvoní, nebo klepe?",
    options: [
      { text: "Zvoní u dveří.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Klepe na dveře.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň v klidu a poslouchej mě.", next: "bezpeci", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
    ],
  },
  "bezpeci": {
    id: "bezpeci", stage: 2,
    skill: "sel-do-bezpeci",
    question: "Máš dveře zamčené a jsi dál od dveří?",
    options: [
      { text: "Ano, dveře jsou zamčené.", ok: true, reply: "Dobře. Zůstaň dál od dveří.", next: "kde" },
      { text: "Ne, dveře nejsou zamčené.", ok: true, reply: "Dobře, že to říkáš. Neotvírej a jdi dál od dveří.", next: "bezpeci-pokyn" },
      { text: "Otevřu dveře a podívám se.", ok: false, reply: "Dveře neotvírej. Cizím lidem se neotvírá.", next: "bezpeci-pokyn", tip: "Cizím lidem se dveře neotvírají." },
    ],
  },
  "bezpeci-pokyn": {
    id: "bezpeci-pokyn", stage: 2,
    skill: "sel-do-bezpeci",
    question: "Neotvírej. Jdi dál od dveří do jiné místnosti. Zvládneš to?",
    options: [
      { text: "Ano, zvládnu to.", ok: true, reply: "Výborně. Přesně tak.", next: "kde" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "kde" },
      { text: "Nejde mi to.", ok: true, reply: "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi.", next: "kde", tip: "Když to nejde, řekni to dispečerovi. Poradí ti dál." },
    ],
  },
  "kde": {
    id: "kde", stage: 3,
    skill: "uvedl-adresu",
    question: "Kde bydlíš? Řekni mi adresu.",
    options: [
      { text: "{ADDR}", ok: true, reply: "Děkuji, místo mám zapsané.", next: "stav" },
      { text: "Doma v bytě.", ok: true, reply: "Děkuji, místo mám zapsané.", next: "stav" },
      { text: "Nevím, kde jsem.", ok: true, reply: "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe.", next: "kde-popis", tip: "Když neznáš adresu, popiš místo kolem sebe — ulici, obchod, hřiště." },
    ],
  },
  "kde-popis": {
    id: "kde-popis", stage: 3,
    skill: "uvedl-adresu",
    question: "Co vidíš kolem sebe?",
    options: [
      { text: "Z okna vidím ulici a obchod.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Slyším zvonek u dveří.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň na místě a nech telefon zapnutý.", next: "stav", tip: "Když nevíš, zůstaň na místě. Telefon nech zapnutý." },
    ],
  },
  "stav": {
    id: "stav", stage: 4,
    pendingReview: true,
    skill: "popsal-situaci",
    question: "Je ten člověk pořád za dveřmi?",
    options: [
      { text: "Ano, pořád zvoní.", ok: true, reply: "Dobře, že to říkáš. Neotvírej.", next: "pokyn-a" },
      { text: "Ne, už je ticho.", ok: true, reply: "Dobře. I tak neotvírej.", next: "pokyn-b" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Poslouchej z dálky.", next: "pokyn-nevim", tip: "Když nevíš, řekni to. Dispečer ti pomůže se podívat." },
    ],
  },
  "pokyn-a": {
    id: "pokyn-a", stage: 5,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Neotvírej a buď potichu dál od dveří. Rozumíš?",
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
    question: "I tak neotvírej. Zůstaň uvnitř a řekni to někomu dospělému. Rozumíš?",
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
    question: "Neotvírej. Poslouchej z dálky, jestli ještě zvoní. Rozumíš?",
    options: [
      { text: "Ano, rozumím.", ok: true, reply: "Dobře. Přesně tak.", next: "zmena" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "zmena" },
      { text: "Nejde mi to.", ok: true, reply: "To nevadí. Řekni mi, co se děje, a poradím ti jinak.", next: "zmena", tip: "Když něco nejde, řekni to dispečerovi." },
    ],
  },
  "zmena": {
    id: "zmena", stage: 6,
    skill: "popsal-situaci",
    question: "Je u tebe doma ještě někdo?",
    options: [
      { text: "Ano, je tu někdo.", ok: true, reply: "Dobře. Zůstaňte spolu a neotvírejte.", next: "uklidneni" },
      { text: "Ne, jsem tu sám/sama.", ok: true, reply: "Dobře. Zůstaň uvnitř a poslouchej mě.", next: "uklidneni" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň dál od dveří.", next: "uklidneni", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
    ],
  },
  "uklidneni": {
    id: "uklidneni", stage: 7,
    skill: "nezavesil-prvni",
    question: "Zůstaň uvnitř, nech telefon zapnutý a nezavěšuj první. Rozumíš?",
    options: [
      { text: "Ano, rozumím.", ok: true, reply: "Výborně. Jsi statečný/á, že jsi zavolal/a.", next: "konec" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "konec" },
      { text: "Chci zavěsit.", ok: false, reply: "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu.", next: "konec", tip: "Nezavěšuj první. Dispečer ti řekne, kdy můžeš hovor ukončit." },
    ],
  },
};

export const CIZINEC: Scenario = {
  id: "cizinec",
  seq: 6,
  icon: "🚪",
  illustration: "images/spot/scenar-cizinec.webp",
  safetyBefore: "Neotvírej cizím lidem. Zůstaň v bytě.",
  safetyAfter: "Neotvírej nikomu, koho neznáš, a nech telefon zapnutý.",
  category: "bezpecnost",
  title: "Cizí člověk",
  description: "Někdo cizí zvoní u dveří a já jsem doma sám/sama.",
  number: "158",
  numberName: "policie",
  nodes: NODES,
  startNode: "co",
  steps: [NODES["co"], NODES["bezpeci"], NODES["kde"], NODES["stav"], NODES["pokyn-a"], NODES["zmena"], NODES["uklidneni"]],
  closing: "Zvládl/a jsi to, pomoc bys úspěšně přivolal/a. Neotvírej nikomu, koho neznáš, a řekni to někomu dospělému. Tohle byl trénink.",
};
