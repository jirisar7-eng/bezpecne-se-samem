/** Scénář „Zlomenina / pád z výšky" (číslo 14 z 23) — větvený model 1.18.24: co se stalo → vlastní bezpečí → kde → stav s větvemi podle pozorování dítěte včetně poctivého „Nevím" → pokyn dispečera podle větve → změna stavu → uklidnění. Žádná past pravdy, špatná volba nekončí prohrou. Obsah čeká na odbornou revizi (pendingReview). */
import type { DialogueStep, Scenario } from "../../types";

const NODES: Record<string, DialogueStep> = {
  "co": {
    id: "co", stage: 1,
    skill: "popsal-situaci",
    question: "Dobrý den, tísňová linka 155, záchranka. Co se stalo?",
    options: [
      { text: "Někdo spadl z výšky a bolí ho noha.", ok: true, reply: "Dobře, rozumím. Děkuji, že jsi zavolal/a.", next: "bezpeci" },
      { text: "Někdo spadl a nemůže vstát.", ok: true, reply: "Dobře. Řekni mi ještě přesněji, co vidíš.", next: "co-vidis", tip: "Řekni rovnou, co se stalo a co vidíš." },
      { text: "Nevím, co se stalo.", ok: true, reply: "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš.", next: "co-vidis", tip: "Když nevíš, popiš, co vidíš kolem sebe." },
    ],
  },
  "co-vidis": {
    id: "co-vidis", stage: 1,
    skill: "popsal-situaci",
    question: "Co vidíš? Leží ten člověk?",
    options: [
      { text: "Ano, leží a drží si nohu.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Sedí a nemůže vstát.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň v klidu a poslouchej mě.", next: "bezpeci", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
    ],
  },
  "bezpeci": {
    id: "bezpeci", stage: 2,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Je kolem tebe bezpečno?",
    options: [
      { text: "Ano, je tu bezpečno.", ok: true, reply: "Dobře. Zůstaň u něj.", next: "kde" },
      { text: "Nevím, jestli je tu bezpečno.", ok: true, reply: "To nevadí. Rozhlédni se kolem sebe.", next: "bezpeci-pokyn" },
      { text: "Pomůžu mu vstát.", ok: false, reply: "Nevstávejte. S nohou se nehýbe.", next: "bezpeci-pokyn", tip: "Po pádu se s člověkem nehýbe." },
    ],
  },
  "bezpeci-pokyn": {
    id: "bezpeci-pokyn", stage: 2,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Nehýbej s ním. Zůstaň u něj. Zvládneš to?",
    options: [
      { text: "Ano, zvládnu to.", ok: true, reply: "Výborně. Přesně tak.", next: "kde" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "kde" },
      { text: "Nejde mi to.", ok: true, reply: "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi.", next: "kde", tip: "Když to nejde, řekni to dispečerovi. Poradí ti dál." },
    ],
  },
  "kde": {
    id: "kde", stage: 3,
    skill: "uvedl-adresu",
    question: "Kde jste? Řekni mi místo.",
    options: [
      { text: "Na hřišti u prolézačky.", ok: true, reply: "Děkuji, místo mám zapsané.", next: "stav" },
      { text: "{ADDR}", ok: true, reply: "Děkuji, místo mám zapsané.", next: "stav" },
      { text: "Nevím, kde jsem.", ok: true, reply: "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe.", next: "kde-popis", tip: "Když neznáš adresu, popiš místo kolem sebe — ulici, obchod, hřiště." },
    ],
  },
  "kde-popis": {
    id: "kde-popis", stage: 3,
    skill: "uvedl-adresu",
    question: "Co vidíš kolem sebe?",
    options: [
      { text: "Vidím prolézačku a lavičky.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Vidím ulici a obchod.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň na místě a nech telefon zapnutý.", next: "stav", tip: "Když nevíš, zůstaň na místě. Telefon nech zapnutý." },
    ],
  },
  "stav": {
    id: "stav", stage: 4,
    pendingReview: true,
    skill: "overil-dech-vedomi",
    question: "Může hýbat nohou?",
    options: [
      { text: "Ne, nemůže, moc ho bolí.", ok: true, reply: "Dobře, že jsi to řekl/a. S nohou nehýbejte.", next: "pokyn-a" },
      { text: "Ano, trochu může.", ok: true, reply: "Dobře. I tak s nohou nehýbejte.", next: "pokyn-b" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Neptej se ho, ať nohou hýbe.", next: "pokyn-nevim", tip: "Když nevíš, řekni to. Dispečer ti pomůže se podívat." },
    ],
  },
  "pokyn-a": {
    id: "pokyn-a", stage: 5,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Nehýbej mu s nohou. Zůstaň u něj a mluv na něj. Rozumíš?",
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
    question: "I tak s nohou nehýbej. Zůstaň u něj a sleduj, jestli bolest roste. Rozumíš?",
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
    question: "Jen se ho zeptej, kde ho bolí. Noha ať zůstane v klidu. Rozumíš?",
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
    question: "Krvácí někde?",
    options: [
      { text: "Ano, krvácí.", ok: true, reply: "Dobře, že to říkáš. Přitlač na ránu čistý kapesník.", next: "uklidneni" },
      { text: "Ne, nekrvácí.", ok: true, reply: "Dobře. Zůstaň u něj.", next: "uklidneni" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Podívej se a řekni mi, co vidíš.", next: "uklidneni", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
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

export const ZLOMENINA: Scenario = {
  id: "zlomenina",
  seq: 14,
  icon: "🦴",
  illustration: "images/spot/scenar-zlomenina.webp",
  safetyBefore: "Nejdřív se podívej, jestli je kolem tebe bezpečno.",
  safetyAfter: "Zůstaň u něj a nech telefon zapnutý.",
  category: "zdravi",
  title: "Zlomenina / pád z výšky",
  description: "Někdo spadl z výšky a bolí ho noha.",
  number: "155",
  numberName: "záchranka",
  nodes: NODES,
  startNode: "co",
  steps: [NODES["co"], NODES["bezpeci"], NODES["kde"], NODES["stav"], NODES["pokyn-a"], NODES["zmena"], NODES["uklidneni"]],
  closing: "Zvládl/a jsi to, pomoc bys úspěšně přivolal/a. Zůstaň u něj, mluv na něj a nech telefon zapnutý. Tohle byl trénink.",
};
