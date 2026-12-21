/** Scénář „Vloupání" (číslo 19 z 23) — větvený model 1.18.24: co se stalo → vlastní bezpečí → kde → stav s větvemi podle pozorování dítěte včetně poctivého „Nevím" → pokyn dispečera podle větve → změna stavu → uklidnění. Žádná past pravdy, špatná volba nekončí prohrou. Obsah čeká na odbornou revizi (pendingReview). */
import type { DialogueStep, Scenario } from "../../types";

const NODES: Record<string, DialogueStep> = {
  "co": {
    id: "co", stage: 1,
    skill: "popsal-situaci",
    question: "Dobrý den, tísňová linka 158, policie. Co se stalo?",
    options: [
      { text: "Někdo cizí je u nás doma.", ok: true, reply: "Dobře, rozumím. Děkuji, že jsi zavolal/a.", next: "bezpeci" },
      { text: "Slyším doma někoho cizího.", ok: true, reply: "Dobře. Řekni mi ještě přesněji, co vidíš.", next: "co-vidis", tip: "Řekni rovnou, co se stalo a co vidíš." },
      { text: "Nevím, co se stalo.", ok: true, reply: "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš.", next: "co-vidis", tip: "Když nevíš, popiš, co vidíš kolem sebe." },
    ],
  },
  "co-vidis": {
    id: "co-vidis", stage: 1,
    skill: "popsal-situaci",
    question: "Co slyšíš?",
    options: [
      { text: "Slyším kroky a hlasy.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Slyším, jak někdo otevírá dveře.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň v klidu a poslouchej mě.", next: "bezpeci", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
    ],
  },
  "bezpeci": {
    id: "bezpeci", stage: 2,
    skill: "sel-do-bezpeci",
    question: "Jsi schovaný/á dál od toho člověka?",
    options: [
      { text: "Ano, jsem schovaný/á.", ok: true, reply: "Dobře. Zůstaň schovaný/á a potichu.", next: "kde" },
      { text: "Ne, jsem blízko něj.", ok: true, reply: "Dobře, že to říkáš. Nechoď k němu a schovej se.", next: "bezpeci-pokyn" },
      { text: "Půjdu se podívat, kdo to je.", ok: false, reply: "Nechoď se dívat. Schovej se a buď potichu.", next: "bezpeci-pokyn", tip: "K cizímu člověku doma se nechodí." },
    ],
  },
  "bezpeci-pokyn": {
    id: "bezpeci-pokyn", stage: 2,
    skill: "sel-do-bezpeci",
    question: "Nechoď k němu. Schovej se a buď potichu. Zvládneš to?",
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
      { text: "Doma v pokoji.", ok: true, reply: "Děkuji, místo mám zapsané.", next: "stav" },
      { text: "Nevím, kde jsem.", ok: true, reply: "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe.", next: "kde-popis", tip: "Když neznáš adresu, popiš místo kolem sebe — ulici, obchod, hřiště." },
    ],
  },
  "kde-popis": {
    id: "kde-popis", stage: 3,
    skill: "uvedl-adresu",
    question: "Co vidíš kolem sebe?",
    options: [
      { text: "Z okna vidím ulici.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Jsem v pokoji za dveřmi.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň na místě a nech telefon zapnutý.", next: "stav", tip: "Když nevíš, zůstaň na místě. Telefon nech zapnutý." },
    ],
  },
  "stav": {
    id: "stav", stage: 4,
    pendingReview: true,
    skill: "popsal-situaci",
    question: "Slyšíš ho pořád?",
    options: [
      { text: "Ano, pořád ho slyším.", ok: true, reply: "Dobře, že to říkáš. Buď potichu.", next: "pokyn-a" },
      { text: "Ne, už je ticho.", ok: true, reply: "Dobře. I tak zůstaň, kde jsi.", next: "pokyn-b" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Poslouchej potichu.", next: "pokyn-nevim", tip: "Když nevíš, řekni to. Dispečer ti pomůže se podívat." },
    ],
  },
  "pokyn-a": {
    id: "pokyn-a", stage: 5,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Buď potichu a zůstaň schovaný/á. Rozumíš?",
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
    question: "I tak zůstaň, kde jsi, a neotvírej. Rozumíš?",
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
    question: "Poslouchej potichu. Když něco uslyšíš, řekni mi to. Rozumíš?",
    options: [
      { text: "Ano, rozumím.", ok: true, reply: "Dobře. Přesně tak.", next: "zmena" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "zmena" },
      { text: "Nejde mi to.", ok: true, reply: "To nevadí. Řekni mi, co se děje, a poradím ti jinak.", next: "zmena", tip: "Když něco nejde, řekni to dispečerovi." },
    ],
  },
  "zmena": {
    id: "zmena", stage: 6,
    skill: "popsal-situaci",
    question: "Viděl/a jsi ho? Víš, jak vypadá?",
    options: [
      { text: "Ano, viděl/a jsem ho.", ok: true, reply: "Dobře. Řekni mi, jak vypadá, a zůstaň schovaný/á.", next: "uklidneni" },
      { text: "Ne, neviděl/a jsem ho.", ok: true, reply: "Dobře. Zůstaň schovaný/á a potichu.", next: "uklidneni" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň, kde jsi.", next: "uklidneni", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
    ],
  },
  "uklidneni": {
    id: "uklidneni", stage: 7,
    skill: "nezavesil-prvni",
    question: "Zůstaň potichu, nech telefon zapnutý a nezavěšuj první. Rozumíš?",
    options: [
      { text: "Ano, rozumím.", ok: true, reply: "Výborně. Jsi statečný/á, že jsi zavolal/a.", next: "konec" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "konec" },
      { text: "Chci zavěsit.", ok: false, reply: "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu.", next: "konec", tip: "Nezavěšuj první. Dispečer ti řekne, kdy můžeš hovor ukončit." },
    ],
  },
};

export const VLOUPANI: Scenario = {
  id: "vloupani",
  seq: 19,
  icon: "🚨",
  illustration: "images/scenar-vloupani.webp",
  safetyBefore: "Zůstaň, kde jsi. Nechoď k němu.",
  safetyAfter: "Zůstaň, kde jsi, nechoď ven, když je u dveří, a nech telefon zapnutý.",
  category: "bezpecnost",
  title: "Vloupání",
  description: "Někdo cizí je u nás doma.",
  number: "158",
  numberName: "policie",
  nodes: NODES,
  startNode: "co",
  steps: [NODES["co"], NODES["bezpeci"], NODES["kde"], NODES["stav"], NODES["pokyn-a"], NODES["zmena"], NODES["uklidneni"]],
  closing: "Zvládl/a jsi to, pomoc bys úspěšně přivolal/a. Zůstaň, kde jsi, a nechoď k němu. Tohle byl trénink.",
};
