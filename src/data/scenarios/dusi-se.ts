/** Scénář „Dusí se" (číslo 11 z 23) — větvený model 1.18.24: co se stalo → vlastní bezpečí → kde → stav s větvemi podle pozorování dítěte včetně poctivého „Nevím" → pokyn dispečera podle větve → změna stavu → uklidnění. Žádná past pravdy, špatná volba nekončí prohrou. Obsah čeká na odbornou revizi (pendingReview). */
import type { DialogueStep, Scenario } from "../../types";

const NODES: Record<string, DialogueStep> = {
  "co": {
    id: "co", stage: 1,
    skill: "popsal-situaci",
    question: "Dobrý den, tísňová linka 155, záchranka. Co se stalo?",
    options: [
      { text: "Někdo se dusí a nemůže mluvit.", ok: true, reply: "Dobře, rozumím. Děkuji, že jsi zavolal/a.", next: "bezpeci" },
      { text: "Někdo kašle a těžce dýchá.", ok: true, reply: "Dobře. Řekni mi ještě přesněji, co vidíš.", next: "co-vidis", tip: "Řekni rovnou, co se stalo a co vidíš." },
      { text: "Nevím, co se stalo.", ok: true, reply: "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš.", next: "co-vidis", tip: "Když nevíš, popiš, co vidíš kolem sebe." },
    ],
  },
  "co-vidis": {
    id: "co-vidis", stage: 1,
    skill: "popsal-situaci",
    question: "Co vidíš? Drží se za krk?",
    options: [
      { text: "Ano, drží se za krk.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Kašle a nemůže mluvit.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň v klidu a poslouchej mě.", next: "bezpeci", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
    ],
  },
  "bezpeci": {
    id: "bezpeci", stage: 2,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Je u tebe někdo dospělý?",
    options: [
      { text: "Ano, je tu někdo dospělý.", ok: true, reply: "Dobře. Řekni mu, co se stalo.", next: "kde" },
      { text: "Ne, jsem tu sám/sama.", ok: true, reply: "Dobře, že to říkáš. Zavolej nahlas na někoho dospělého.", next: "bezpeci-pokyn" },
      { text: "Dám mu napít vody.", ok: false, reply: "Pití mu nedávej. Nic do pusy nepatří.", next: "bezpeci-pokyn", tip: "Když se někdo dusí, nic se mu nedává do pusy." },
    ],
  },
  "bezpeci-pokyn": {
    id: "bezpeci-pokyn", stage: 2,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Zavolej nahlas na někoho dospělého a zůstaň u telefonu. Zvládneš to?",
    options: [
      { text: "Ano, zvládnu to.", ok: true, reply: "Výborně. Přesně tak.", next: "kde" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "kde" },
      { text: "Nejde mi to.", ok: true, reply: "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi.", next: "kde", tip: "Když to nejde, řekni to dispečerovi. Poradí ti dál." },
    ],
  },
  "kde": {
    id: "kde", stage: 3,
    skill: "uvedl-adresu",
    question: "Kde jste? Řekni mi adresu.",
    options: [
      { text: "{ADDR}", ok: true, reply: "Děkuji, místo mám zapsané.", next: "stav" },
      { text: "Doma u stolu.", ok: true, reply: "Děkuji, místo mám zapsané.", next: "stav" },
      { text: "Nevím, kde jsem.", ok: true, reply: "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe.", next: "kde-popis", tip: "Když neznáš adresu, popiš místo kolem sebe — ulici, obchod, hřiště." },
    ],
  },
  "kde-popis": {
    id: "kde-popis", stage: 3,
    skill: "uvedl-adresu",
    question: "Co vidíš kolem sebe?",
    options: [
      { text: "Vidím stůl a kuchyň.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Z okna vidím ulici.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň na místě a nech telefon zapnutý.", next: "stav", tip: "Když nevíš, zůstaň na místě. Telefon nech zapnutý." },
    ],
  },
  "stav": {
    id: "stav", stage: 4,
    pendingReview: true,
    skill: "overil-dech-vedomi",
    question: "Kašle ten člověk?",
    options: [
      { text: "Ano, kašle.", ok: true, reply: "Dobře. Kašel je dobrá zpráva.", next: "pokyn-a" },
      { text: "Ne, nekašle a nemůže mluvit.", ok: true, reply: "Dobře, že jsi to řekl/a. Poslouchej mě a dělej přesně to, co ti řeknu.", next: "pokyn-b" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Podívej se, jestli kašle.", next: "pokyn-nevim", tip: "Když nevíš, řekni to. Dispečer ti pomůže se podívat." },
    ],
  },
  "pokyn-a": {
    id: "pokyn-a", stage: 5,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Řekni mu, ať kašle dál, a sleduj dýchání. Nic mu nedávej pít. Rozumíš?",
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
    question: "Poslouchej mě a dělej přesně to, co ti řeknu. Nic mu nedávej do pusy. Rozumíš?",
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
    question: "Podívej se, jestli kašle a jestli může mluvit. Pak mi to řekni. Rozumíš?",
    options: [
      { text: "Ano, rozumím.", ok: true, reply: "Dobře. Přesně tak.", next: "zmena" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "zmena" },
      { text: "Nejde mi to.", ok: true, reply: "To nevadí. Řekni mi, co se děje, a poradím ti jinak.", next: "zmena", tip: "Když něco nejde, řekni to dispečerovi." },
    ],
  },
  "zmena": {
    id: "zmena", stage: 6,
    pendingReview: true,
    skill: "popsal-situaci",
    question: "Dýchá se mu líp, nebo hůř?",
    options: [
      { text: "Líp.", ok: true, reply: "Výborně. Sleduj ho dál a řekni mi každou změnu.", next: "uklidneni" },
      { text: "Hůř.", ok: true, reply: "Dobře, že to říkáš. Poslouchej mě a dělej přesně to, co ti řeknu.", next: "uklidneni" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Sleduj jeho dýchání a řekni mi, co vidíš.", next: "uklidneni", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
    ],
  },
  "uklidneni": {
    id: "uklidneni", stage: 7,
    skill: "nezavesil-prvni",
    question: "Zůstaň u něj, nech telefon zapnutý a nezavěšuj první. Rozumíš?",
    options: [
      { text: "Ano, rozumím.", ok: true, reply: "Výborně. Jsi statečný/á, že jsi zavolal/a.", next: "konec" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "konec" },
      { text: "Chci zavěsit.", ok: false, reply: "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu.", next: "konec", tip: "Nezavěšuj první. Dispečer ti řekne, kdy můžeš hovor ukončit." },
    ],
  },
};

export const DUSI_SE: Scenario = {
  id: "dusi-se",
  seq: 11,
  icon: "😮‍💨",
  illustration: "images/scenar-duseni.webp",
  safetyBefore: "Zůstaň u něj a mluv na něj.",
  safetyAfter: "Zůstaň u něj a nech telefon zapnutý — dispečer může volat zpátky.",
  category: "zdravi",
  title: "Dusí se",
  description: "Někdo se dusí a kašle.",
  number: "155",
  numberName: "záchranka",
  nodes: NODES,
  startNode: "co",
  steps: [NODES["co"], NODES["bezpeci"], NODES["kde"], NODES["stav"], NODES["pokyn-a"], NODES["zmena"], NODES["uklidneni"]],
  closing: "Zvládl/a jsi to, pomoc bys úspěšně přivolal/a. Zůstaň u něj, mluv na něj a nech telefon zapnutý. Tohle byl trénink.",
};
