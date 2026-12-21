/** Scénář „Silné krvácení" (číslo 8 z 23) — větvený model 1.18.24: co se stalo → vlastní bezpečí → kde → stav s větvemi podle pozorování dítěte včetně poctivého „Nevím" → pokyn dispečera podle větve → změna stavu → uklidnění. Žádná past pravdy, špatná volba nekončí prohrou. Obsah čeká na odbornou revizi (pendingReview). */
import type { DialogueStep, Scenario } from "../../types";

const NODES: Record<string, DialogueStep> = {
  "co": {
    id: "co", stage: 1,
    skill: "popsal-situaci",
    question: "Dobrý den, tísňová linka 155, záchranka. Co se stalo?",
    options: [
      { text: "Někdo se řízl a teče mu hodně krve.", ok: true, reply: "Dobře, rozumím. Děkuji, že jsi zavolal/a.", next: "bezpeci" },
      { text: "Teče mu krev z ruky.", ok: true, reply: "Dobře. Řekni mi ještě přesněji, co vidíš.", next: "co-vidis", tip: "Řekni rovnou, co se stalo a co vidíš." },
      { text: "Nevím, co se stalo.", ok: true, reply: "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš.", next: "co-vidis", tip: "Když nevíš, popiš, co vidíš kolem sebe." },
    ],
  },
  "co-vidis": {
    id: "co-vidis", stage: 1,
    skill: "popsal-situaci",
    question: "Co vidíš? Teče krev rychle?",
    options: [
      { text: "Ano, teče hodně.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Krev teče z ruky na zem.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň v klidu a poslouchej mě.", next: "bezpeci", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
    ],
  },
  "bezpeci": {
    id: "bezpeci", stage: 2,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Je kolem tebe bezpečno? Není tam nůž nebo sklo?",
    options: [
      { text: "Ano, je tu bezpečno.", ok: true, reply: "Dobře. Zůstaň u něj.", next: "kde" },
      { text: "Je tu nůž na zemi.", ok: true, reply: "Dobře, že to říkáš. Na nůž nesahej.", next: "bezpeci-pokyn" },
      { text: "Vezmu nůž a uklidím ho.", ok: false, reply: "Na nůž nesahej. Mohl by tě říznout.", next: "bezpeci-pokyn", tip: "Na nůž a sklo se nesahá." },
    ],
  },
  "bezpeci-pokyn": {
    id: "bezpeci-pokyn", stage: 2,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Nesahej na nůž. Zůstaň u toho člověka. Zvládneš to?",
    options: [
      { text: "Ano, zvládnu to.", ok: true, reply: "Výborně. Přesně tak.", next: "kde" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "kde" },
      { text: "Nejde mi to.", ok: true, reply: "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi.", next: "kde", tip: "Když to nejde, řekni to dispečerovi. Poradí ti dál." },
    ],
  },
  "kde": {
    id: "kde", stage: 3,
    skill: "uvedl-adresu",
    question: "Kde jste? Řekni mi adresu nebo místo.",
    options: [
      { text: "{ADDR}", ok: true, reply: "Děkuji, místo mám zapsané.", next: "stav" },
      { text: "Doma v kuchyni.", ok: true, reply: "Děkuji, místo mám zapsané.", next: "stav" },
      { text: "Nevím, kde jsem.", ok: true, reply: "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe.", next: "kde-popis", tip: "Když neznáš adresu, popiš místo kolem sebe — ulici, obchod, hřiště." },
    ],
  },
  "kde-popis": {
    id: "kde-popis", stage: 3,
    skill: "uvedl-adresu",
    question: "Co vidíš kolem sebe?",
    options: [
      { text: "Vidím kuchyň a stůl.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Z okna vidím ulici a obchod.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň na místě a nech telefon zapnutý.", next: "stav", tip: "Když nevíš, zůstaň na místě. Telefon nech zapnutý." },
    ],
  },
  "stav": {
    id: "stav", stage: 4,
    pendingReview: true,
    skill: "overil-dech-vedomi",
    question: "Teče krev hodně, nebo jen trochu?",
    options: [
      { text: "Hodně.", ok: true, reply: "Dobře, že jsi to řekl/a. Tlak na ránu je teď nejdůležitější.", next: "pokyn-a" },
      { text: "Jen trochu.", ok: true, reply: "Dobře. I tak drž kapesník na ráně.", next: "pokyn-b" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Podívej se na ránu a řekni mi, co vidíš.", next: "pokyn-nevim", tip: "Když nevíš, řekni to. Dispečer ti pomůže se podívat." },
    ],
  },
  "pokyn-a": {
    id: "pokyn-a", stage: 5,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Přitlač na ránu čistý kapesník a drž ho tam. Nepouštěj. Rozumíš?",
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
    question: "Přitlač na ránu čistý kapesník a sleduj, jestli krev teče dál. Rozumíš?",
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
    question: "Podívej se na ránu. Teče krev rychle, nebo pomalu? Pak mi to řekni. Rozumíš?",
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
    question: "Mluví s tebou? Je při vědomí?",
    options: [
      { text: "Ano, mluví.", ok: true, reply: "Výborně. Mluv na něj dál a drž kapesník.", next: "uklidneni" },
      { text: "Ne, nereaguje.", ok: true, reply: "Dobře, že to říkáš. Drž kapesník a poslouchej mě.", next: "uklidneni" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zkus na něj promluvit.", next: "uklidneni", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
    ],
  },
  "uklidneni": {
    id: "uklidneni", stage: 7,
    skill: "nezavesil-prvni",
    question: "Drž kapesník na ráně, nech telefon zapnutý a nezavěšuj první. Rozumíš?",
    options: [
      { text: "Ano, rozumím.", ok: true, reply: "Výborně. Jsi statečný/á, že jsi zavolal/a.", next: "konec" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "konec" },
      { text: "Chci zavěsit.", ok: false, reply: "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu.", next: "konec", tip: "Nezavěšuj první. Dispečer ti řekne, kdy můžeš hovor ukončit." },
    ],
  },
};

export const KRVACENI: Scenario = {
  id: "krvaceni",
  seq: 8,
  icon: "🩸",
  illustration: "images/scenar-krvaceni.webp",
  safetyBefore: "Nesahej do rány. Přitlač na ni čistý kapesník nebo ručník.",
  safetyAfter: "Nepouštěj kapesník z rány a nech telefon zapnutý. Dispečer může volat zpátky.",
  category: "zdravi",
  title: "Silné krvácení",
  description: "Někdo se řízl a teče mu hodně krve.",
  number: "155",
  numberName: "záchranka",
  nodes: NODES,
  startNode: "co",
  steps: [NODES["co"], NODES["bezpeci"], NODES["kde"], NODES["stav"], NODES["pokyn-a"], NODES["zmena"], NODES["uklidneni"]],
  closing: "Zvládl/a jsi to, pomoc bys úspěšně přivolal/a. Drž kapesník na ráně, mluv na něj a nech telefon zapnutý. Tohle byl trénink.",
};
