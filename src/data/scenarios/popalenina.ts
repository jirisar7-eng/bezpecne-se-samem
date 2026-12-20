/** Scénář „Popálenina" (číslo 7 z 23) — větvený model 1.18.24: co se stalo → vlastní bezpečí → kde → stav s větvemi podle pozorování dítěte včetně poctivého „Nevím" → pokyn dispečera podle větve → změna stavu → uklidnění. Žádná past pravdy, špatná volba nekončí prohrou. Obsah čeká na odbornou revizi (pendingReview). */
import type { DialogueStep, Scenario } from "../../types";

const NODES: Record<string, DialogueStep> = {
  "co": {
    id: "co", stage: 1,
    skill: "popsal-situaci",
    question: "Dobrý den, tísňová linka 155, záchranka. Co se stalo?",
    options: [
      { text: "Někdo se opařil horkou vodou z konvice.", ok: true, reply: "Dobře, rozumím. Děkuji, že jsi zavolal/a.", next: "bezpeci" },
      { text: "Někoho pálí ruka od horké vody.", ok: true, reply: "Dobře. Řekni mi ještě přesněji, co vidíš.", next: "co-vidis", tip: "Řekni rovnou, co se stalo a co vidíš." },
      { text: "Nevím, co se stalo.", ok: true, reply: "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš.", next: "co-vidis", tip: "Když nevíš, popiš, co vidíš kolem sebe." },
    ],
  },
  "co-vidis": {
    id: "co-vidis", stage: 1,
    skill: "popsal-situaci",
    question: "Co vidíš? Je kůže červená?",
    options: [
      { text: "Ano, ruka je červená.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Pláče a drží si ruku.", ok: true, reply: "Dobře, to mi pomáhá. Děkuji.", next: "bezpeci" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň v klidu a poslouchej mě.", next: "bezpeci", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
    ],
  },
  "bezpeci": {
    id: "bezpeci", stage: 2,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Jsi dál od horké vody a konvice?",
    options: [
      { text: "Ano, jsem kousek dál.", ok: true, reply: "Dobře. Zůstaň dál od konvice.", next: "kde" },
      { text: "Ne, jsem blízko konvice.", ok: true, reply: "Dobře, že to říkáš. Jdi kousek dál.", next: "bezpeci-pokyn" },
      { text: "Vezmu konvici a odnesu ji.", ok: false, reply: "Na konvici nesahej. Mohla by tě opařit.", next: "bezpeci-pokyn", tip: "Na horkou konvici se nesahá." },
    ],
  },
  "bezpeci-pokyn": {
    id: "bezpeci-pokyn", stage: 2,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Jdi kousek dál od konvice a nesahej na ni. Zvládneš to?",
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
      { text: "Z okna vidím ulici.", ok: true, reply: "Děkuji, to mi pomáhá místo najít.", next: "stav" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň na místě a nech telefon zapnutý.", next: "stav", tip: "Když nevíš, zůstaň na místě. Telefon nech zapnutý." },
    ],
  },
  "stav": {
    id: "stav", stage: 4,
    pendingReview: true,
    skill: "overil-dech-vedomi",
    question: "Kde ho to pálí? Na ruce, nebo jinde?",
    options: [
      { text: "Na ruce.", ok: true, reply: "Dobře. Ruku budeme chladit.", next: "pokyn-a" },
      { text: "Na obličeji nebo na těle.", ok: true, reply: "Dobře, že jsi to řekl/a. Zůstaň u něj a poslouchej mě.", next: "pokyn-b" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Podívej se, kde je kůže červená.", next: "pokyn-nevim", tip: "Když nevíš, řekni to. Dispečer ti pomůže se podívat." },
    ],
  },
  "pokyn-a": {
    id: "pokyn-a", stage: 5,
    pendingReview: true,
    skill: "sel-do-bezpeci",
    question: "Chlaď popáleninu vlažnou vodou a nic na ni nedávej. Rozumíš?",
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
    question: "Zůstaň u něj a poslouchej mě. Na popáleninu nic nedávej. Rozumíš?",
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
    question: "Podívej se, kde je kůže červená. Pak mi to řekni. Rozumíš?",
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
    question: "Pláče, nebo mluví klidně?",
    options: [
      { text: "Pláče.", ok: true, reply: "To je v pořádku. Mluv na něj klidně a chlaď dál.", next: "uklidneni" },
      { text: "Mluví klidně.", ok: true, reply: "Dobře. Zůstaň u něj.", next: "uklidneni" },
      { text: "Nevím.", ok: true, reply: "To nevadí. Zůstaň u něj a sleduj ho.", next: "uklidneni", tip: "Když nevíš, řekni to. Dispečer se tě zeptá dál." },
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

export const POPALENINA: Scenario = {
  id: "popalenina",
  seq: 7,
  icon: "🔥",
  illustration: "images/spot/scenar-popalenina.webp",
  safetyBefore: "Nesahej na horkou vodu ani na konvici. Jdi kousek dál a pak volej.",
  safetyAfter: "Nech telefon u sebe a zapnutý. Na popáleninu nic nedávej, jen ji chlaď vlažnou vodou, když ti to dispečer řekne.",
  category: "zdravi",
  title: "Popálenina",
  description: "Někdo se opařil horkou vodou z konvice.",
  number: "155",
  numberName: "záchranka",
  nodes: NODES,
  startNode: "co",
  steps: [NODES["co"], NODES["bezpeci"], NODES["kde"], NODES["stav"], NODES["pokyn-a"], NODES["zmena"], NODES["uklidneni"]],
  closing: "Zvládl/a jsi to, pomoc bys úspěšně přivolal/a. Chlaď popáleninu vlažnou vodou, nic na ni nedávej a nech telefon zapnutý. Tohle byl trénink.",
};
