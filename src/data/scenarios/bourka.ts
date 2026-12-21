/** Scénář „Bouřka / povodeň" (číslo 22 z 23) — větvený model 1.18.24: co se stalo → vlastní bezpečí → kde → stav s větvemi podle pozorování dítěte včetně poctivého „Nevím" → pokyn dispečera podle větve → změna stavu → uklidnění. Žádná past pravdy, špatná volba nekončí prohrou. Obsah čeká na odbornou revizi (pendingReview). */
import type { DialogueStep, Scenario } from "../../types";

const NODES: Record<string, DialogueStep> = {
  "co": {
    id: "co", stage: 1,
    skill: "popsal-situaci",
    question: "Dobrý den, tísňová linka 150, hasiči. Co se stalo?",
    options: [
      { text: "Je tu velká bouřka a stoupá voda.", ok: true, reply: "Dobře, rozumím. Děkuji, že jsi zavolal/a.", next: "bezpeci" },
      { text: "Voda teče po ulici a je bouřka.", ok: true, reply: "Dobře. Řekni mi ještě přesněji, co vidíš.", next: "co-vidis", tip: "Řekni rovnou, co se stalo a co vidíš." },
      { text: "Nevím, co se stalo.", ok: true, reply: "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš.", next: "co-vidis", tip: "Když nevíš, popiš, co vidíš kolem sebe." },
    ],
  },
  "co-vidis": {
    id: "co-vidis", stage: 1,
    skill: "popsal-situaci",
    question: "Co vidíš? Teče voda po ulici?",
    options: [
      { text: "Ano, voda teče po ulici.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Prší a fouká silný vítr.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň v klidu a poslouchej mě.", next: "bezpeci", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
    ],
  },
  "bezpeci": {
    id: "bezpeci", stage: 2,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Jsi uvnitř nebo na suchém místě dál od vody?",
    options: [
      { text: "Ano, jsem uvnitř.", ok: true, reply: "Dobře. Zůstaň uvnitř.", next: "kde" },
      { text: "Ne, jsem venku u vody.", ok: true, reply: "Dobře, že to říkáš. Jdi dál od vody.", next: "bezpeci-pokyn" },
      { text: "Půjdu přes vodu domů.", ok: false, reply: "Přes vodu nechoď. Proud je nebezpečný.", next: "bezpeci-pokyn", tip: "Do proudu vody se nikdy nechodí." },
    ],
  },
  "bezpeci-pokyn": {
    id: "bezpeci-pokyn", stage: 2,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Nechoď do vody. Jdi dovnitř nebo na suché místo výš. Zvládneš to?",
    options: [
      { text: "Ano, zvládnu to.", ok: true, reply: "Výborně. Přesně tak.", next: "kde" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "kde" },
      { text: "Nejde mi to.", ok: true, reply: "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi.", next: "kde", tip: "Když to nejde, řekni to dispečerovi. Poradí ti dál." },
    ],
  },
  "kde": {
    id: "kde", stage: 3,
    skill: "uvedl-adresu",
    question: "Kde jsi? Řekni mi adresu nebo místo.",
    options: [
      { text: "{ADDR}", ok: true, reply: "Děkuji, místo mám zapsané.", next: "stav" },
      { text: "U domu, voda je na ulici.", ok: true, reply: "Děkuji, místo mám zapsané.", next: "stav" },
      { text: "Nevím, kde jsem.", ok: true, reply: "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe.", next: "kde-popis", tip: "Když neznáš adresu, popiš místo kolem sebe — ulici, obchod, hřiště." },
    ],
  },
  "kde-popis": {
    id: "kde-popis", stage: 3,
    skill: "uvedl-adresu",
    question: "Co vidíš kolem sebe?",
    options: [
      { text: "Vidím ulici plnou vody.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Z okna vidím zaplavenou ulici.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň na místě a nech telefon zapnutý.", next: "stav", tip: "Když nevíš, zůstaň na místě. Telefon nech zapnutý." },
    ],
  },
  "stav": {
    id: "stav", stage: 4,
    pendingReview: true,
    skill: "popsal-situaci",
    question: "Stoupá voda k domu?",
    options: [
      { text: "Ano, stoupá.", ok: true, reply: "Dobře, že jsi to řekl/a. Jdi nahoru a pryč od vody.", next: "pokyn-a" },
      { text: "Ne, voda neteče výš.", ok: true, reply: "Dobře. I tak zůstaň uvnitř.", next: "pokyn-b" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Podívej se z okna.", next: "pokyn-nevim", tip: "Když nevíš, řekni to. Dispečer ti pomůže se podívat." },
    ],
  },
  "pokyn-a": {
    id: "pokyn-a", stage: 5,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Jdi nahoru a pryč od vody. Do sklepa nechoď. Rozumíš?",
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
    question: "Zůstaň uvnitř, dál od oken a zásuvek. Rozumíš?",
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
    question: "Podívej se z okna, jestli voda stoupá. Pak mi to řekni. Rozumíš?",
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
    question: "Vidíš spadlý drát nebo strom?",
    options: [
      { text: "Ano, vidím drát.", ok: true, reply: "Dobře, že to říkáš. Drátu se nedotýkej a drž se dál.", next: "uklidneni" },
      { text: "Ne, nevidím.", ok: true, reply: "Dobře. Zůstaň uvnitř.", next: "uklidneni" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň uvnitř a dál od oken.", next: "uklidneni", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
    ],
  },
  "uklidneni": {
    id: "uklidneni", stage: 7,
    skill: "nezavesil-prvni",
    question: "Zůstaň na suchém místě, nech telefon zapnutý a nezavěšuj první. Rozumíš?",
    options: [
      { text: "Ano, rozumím.", ok: true, reply: "Výborně. Jsi statečný/á, že jsi zavolal/a.", next: "konec" },
      { text: "Bojím se.", ok: true, reply: "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.", next: "konec" },
      { text: "Chci zavěsit.", ok: false, reply: "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu.", next: "konec", tip: "Nezavěšuj první. Dispečer ti řekne, kdy můžeš hovor ukončit." },
    ],
  },
};

export const BOURKA: Scenario = {
  id: "bourka",
  seq: 22,
  icon: "⛈️",
  illustration: "images/spot/scenar-bourka.webp",
  safetyBefore: "Jdi dovnitř nebo dál od vody. Nechoď do vody a nechoď pod stromy.",
  safetyAfter: "Zůstaň na suchém místě, dál od vody, a nech telefon zapnutý.",
  category: "bezpecnost",
  title: "Bouřka / povodeň",
  description: "Je tu velká bouřka a stoupá voda.",
  number: "150",
  numberName: "hasiči",
  nodes: NODES,
  startNode: "co",
  steps: [NODES["co"], NODES["bezpeci"], NODES["kde"], NODES["stav"], NODES["pokyn-a"], NODES["zmena"], NODES["uklidneni"]],
  closing: "Zvládl/a jsi to, pomoc bys úspěšně přivolal/a. Při bouřce a povodni voláš 150 — hasiče; 112 funguje vždycky. Zůstaň na suchém místě a nechoď do vody. Tohle byl trénink.",
};
