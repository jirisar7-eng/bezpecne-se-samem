/**
 * Regresní testy části 1.18.18 — nálezy auditu 1.18.17, rozsah A:
 * P1 VIEW-036/108 viditelné „Ukončit trénink" při startu hovoru
 * (scroll na začátek při změně obrazovky + sticky horní řádek),
 * P2 reakce na poslední odpověď všech 23 scénářů před závěrem
 * (69 řádků evidence), P2 systémové zpět neopouští aplikaci
 * (history pushState/popstate, rodičovská část dál za PINem,
 * deep linky ?ucet=1/?reset=/#overeni= bez tokenu v historii),
 * P2 VIEW-028/064/100 tlačítko Přečíst min. 56 px,
 * P2 VIEW-117 až 120 + PARITA-009 + APP-139 doložené chyby
 * slovenštiny aplikace (ne odborný překlad — ten dál chybí).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SCENARIOS } from "../src/data/scenarios";
import { closingBubbleText } from "../src/lib/closingReply";
import {
  historyEntryFor,
  isParentProtectedScreen,
  parseHistoryScreen,
  resolvePopState,
} from "../src/lib/navigationHistory";
import { translateSk } from "../src/lib/i18n";
import type { Screen } from "../src/types";

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "App.tsx")));
assert.ok(root, "kořen projektu se src/App.tsx nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

/* --- P1 VIEW-036/108: Ukončit trénink viditelné při startu hovoru --- */

test("VIEW-036/108: změna obrazovky scrolluje na začátek, nápověda do sekce je výjimka", () => {
  const app = read("src/App.tsx");
  assert.match(app, /window\.scrollTo\(0, 0\)/);
  assert.match(app, /screen\.name === "help" && screen\.section/);
  assert.match(app, /\}, \[screen\]\);/);
});

test("VIEW-036/108: horní řádek hovoru i řádek číselníku jsou sticky", () => {
  const css = read("src/styles.css");
  for (const selector of [".call-top", ".quit-row"]) {
    const block = css.match(new RegExp(`\\${selector} \\{[^}]*\\}`))?.[0] ?? "";
    assert.match(block, /position: sticky/, `${selector} není sticky`);
    assert.match(block, /z-index:/, `${selector} nemá z-index`);
  }
});

test("VIEW-036/108: hovor při startu nescrolluje na odpovědi", () => {
  const call = read("src/components/CallScreen.tsx");
  assert.match(call, /stepIndex === 0 && !answering && !done/);
  assert.match(read("src/styles/responsive.css"), /overflow-x: clip/);
  assert.match(call, /✕ Ukončit trénink/);
});

/* --- P2: reakce na poslední odpověď před závěrem (69 řádků) --- */

test("reakce na poslední odpověď: všech 23 scénářů × 3 odpovědi před závěrem", () => {
  assert.equal(SCENARIOS.length, 23);
  let checked = 0;
  for (const scenario of SCENARIOS) {
    const lastStep = scenario.steps[scenario.steps.length - 1];
    assert.equal(lastStep.options.length, 3, `${scenario.id}: poslední krok nemá 3 odpovědi`);
    for (const option of lastStep.options) {
      const bubble = closingBubbleText(option.reply, scenario.closing, scenario.safetyAfter);
      assert.ok(
        bubble.startsWith(option.reply.trim()),
        `${scenario.id}: reakce „${option.reply}" není na začátku závěrečné bubliny`,
      );
      assert.ok(
        bubble.indexOf(scenario.closing) > bubble.indexOf(option.reply.trim()),
        `${scenario.id}: závěr není až za reakcí`,
      );
      if (scenario.safetyAfter) {
        assert.ok(bubble.includes(`Po hovoru: ${scenario.safetyAfter}`));
      }
      assert.doesNotMatch(bubble, /už jedou|už jede/, `${scenario.id}: pomoc nesmí být na cestě`);
      checked += 1;
    }
  }
  assert.equal(checked, 69);
});

test("reakce na poslední odpověď: CallScreen ji skládá před závěr, ne přepisuje", () => {
  const call = read("src/components/CallScreen.tsx");
  assert.match(call, /closingBubbleText\(replyText, closing, scenario\.safetyAfter\)/);
  assert.doesNotMatch(call, /setLastDisp\(closingText\)/);
  assert.equal(closingBubbleText("  ", "Závěr."), "Závěr.");
  assert.equal(
    closingBubbleText("Reakce.", "Závěr.", "Tip."),
    "Reakce.\n\nZávěr.\nPo hovoru: Tip.",
  );
});

/* --- P2: systémové zpět neopouští aplikaci --- */

test("systémové zpět: tréninkové obrazovky se obnoví bez PINu", () => {
  const scenario = SCENARIOS[0];
  const training: Screen[] = [
    { name: "home" },
    { name: "train" },
    { name: "dial", scenario },
    { name: "call", scenario, dialedNumber: "150" },
    { name: "freeCall" },
    { name: "score", scenario, results: [], newlyUnlocked: [] },
  ];
  for (const screen of training) {
    assert.equal(isParentProtectedScreen(screen), false, screen.name);
    const action = resolvePopState(historyEntryFor(screen), false);
    assert.equal(action.kind, "restore", screen.name);
    if (action.kind === "restore") assert.equal(action.screen.name, screen.name);
  }
});

test("systémové zpět: rodičovská část se bez odemčené relace neobnoví, nejdřív PIN", () => {
  const parent: Screen[] = [
    { name: "custom" },
    { name: "profiles", mode: "parent" },
    { name: "settings", section: "ai" },
  ];
  for (const screen of parent) {
    assert.equal(isParentProtectedScreen(screen), true, screen.name);
    assert.equal(resolvePopState(historyEntryFor(screen), false).kind, "pin", screen.name);
    assert.equal(resolvePopState(historyEntryFor(screen), true).kind, "restore", screen.name);
  }
  assert.equal(isParentProtectedScreen({ name: "profiles", mode: "child" }), false);
  // 1.20.9: Účet rodiče (přihlášení) je bez PINu, správa se zamyká uvnitř.
  assert.equal(isParentProtectedScreen({ name: "settings", section: "account" }), false);
  assert.equal(
    resolvePopState(historyEntryFor({ name: "settings", section: "account" }), false).kind,
    "restore",
  );
});

test("systémové zpět: cizí nebo poškozený záznam nechá aplikaci doma", () => {
  for (const state of [null, undefined, {}, { marker: "cizi" }, "home", 42]) {
    assert.equal(parseHistoryScreen(state), null);
    assert.equal(resolvePopState(state, true).kind, "home");
  }
  assert.equal(
    parseHistoryScreen({ marker: "mz-screen-v1", screen: { name: "neexistuje" } }),
    null,
  );
  assert.equal(
    parseHistoryScreen({ marker: "mz-screen-v1", screen: { name: "call" } }),
    null,
    "hovor bez scénáře se neobnoví",
  );
});

test("systémové zpět: App zapisuje pushState, poslouchá popstate, historie až po úklidu deep linku", () => {
  const app = read("src/App.tsx");
  assert.match(app, /window\.history\.pushState\(/);
  assert.match(app, /window\.history\.replaceState\(/);
  assert.match(app, /addEventListener\("popstate", onPopState\)/);
  assert.match(app, /resolvePopState\(event\.state, isSessionUnlocked\(\)\)/);
  /* Token z ?reset=/#overeni= se do historie nesmí dostat:
     založení historie (historyReadyRef) je v kódu až za úklidem
     adresy deep linku (accountDeepLinkDone). */
  const cleanupAt = app.indexOf("accountDeepLinkDone.current = true");
  const historyAt = app.indexOf("historyReadyRef.current = true");
  assert.ok(cleanupAt > 0 && historyAt > cleanupAt, "historie se zakládá před úklidem deep linku");
  /* Stav historie nese jen obrazovku, žádné tokeny. */
  assert.doesNotMatch(read("src/lib/navigationHistory.ts"), /resetToken|verifyToken/);
});

/* --- P2 VIEW-028/064/100: tlačítko Přečíst min. 56 px --- */

test("VIEW-028/064/100: .read-btn má min-height aspoň 56 px a dětský text 17 px", () => {
  const css = read("src/styles.css");
  const block = css.match(/\.read-btn \{[^}]*\}/)?.[0] ?? "";
  const minHeight = Number(block.match(/min-height: (\d+)px/)?.[1] ?? 0);
  assert.ok(minHeight >= 56, `.read-btn min-height ${minHeight} px < 56 px`);
  const fontSize = Number(block.match(/font-size: (\d+)px/)?.[1] ?? 0);
  assert.ok(fontSize >= 17, `.read-btn font-size ${fontSize} px < 17 px`);
});

/* --- P2 VIEW-117..120, PARITA-009, APP-139: slovenština --- */

test("VIEW-117: domov slovensky bez českých zbytků", () => {
  assert.equal(translateSk("Ahoj! Já jsem Sam."), "Ahoj! Ja som Sam.");
  assert.equal(translateSk("V klidu a krok za krokem."), "V pokoji a krok za krokom.");
  assert.equal(
    translateSk("Účet rodiče — přihlášení a registrace"),
    "Účet rodiča — prihlásenie a registrácia",
  );
  assert.equal(
    translateSk("Tohle je jen cvičení. Skutečná pomoc se volá na 112."),
    "Toto je len cvičenie. Skutočná pomoc sa volá na 112.",
  );
});

test("VIEW-117: stránka Jazyk slovensky", () => {
  const out = translateSk(
    "Jazyk celé aplikace — obrazovky, scénáře, výuka, nápověda, podmínky i hlas dispečera. " +
      "Tísňová čísla 112, 150, 155 a 158 jsou v obou jazycích stejná.",
  );
  assert.match(out, /^Jazyk celej aplikácie/);
  assert.match(out, /podmienky aj hlas dispečera/);
  assert.match(out, /sú v oboch jazykoch rovnaké\.$/);
  assert.match(out, /112, 150, 155 a 158/);
});

test("VIEW-118: scénáře slovensky bez českých zbytků", () => {
  assert.equal(translateSk("Zkusíme si zavolat pomoc?"), "Skúsime si zavolať pomoc?");
  assert.equal(
    translateSk("Ztratil jsem se a nemůžu najít nikoho známého."),
    "Stratil som sa a nemôžem nájsť nikoho známeho.",
  );
  assert.equal(
    translateSk("Srazilo se auto s kolem a cyklista leží na silnici."),
    "Zrazilo sa auto s bicyklom a cyklista leží na ceste.",
  );
});

test("VIEW-119: číselník a výuková karta slovensky", () => {
  assert.equal(translateSk("Hodnocení"), "Hodnotenie");
  assert.equal(
    translateSk("Nejdřív jdi ven a zavři za sebou dveře. Nikdy se nevracej dovnitř pro věci."),
    "Najprv choď von a zatvor za sebou dvere. Nikdy sa nevracaj dovnútra po veci.",
  );
  assert.equal(
    translateSk(
      "Požár nebo zápach plynu — jdi ven z budovy a volej až zvenku. " +
        "Nikdy nejezdi výtahem a nevracej se pro věci.",
    ),
    "Požiar alebo zápach plynu — choď von z budovy a volaj až zvonku. " +
      "Nikdy nejazdi výťahom a nevracaj sa po veci.",
  );
  assert.equal(
    translateSk("Povodeň — jdi nahoru a pryč od vody. Nechoď do zaplavených míst ani do sklepa."),
    "Povodeň — choď hore a preč od vody. Nechoď do zaplavených miest ani do pivnice.",
  );
  assert.equal(translateSk("V téhle situaci volej 150"), "V tejto situácii volaj 150");
  assert.equal(
    translateSk(
      "Po vytočení uslyšíš pípnutí a pak se ozve dispečer. Nezavěšuj, dokud ti to neřekne. " +
        "Tohle je jen trénink, nic se doopravdy nevolá.",
    ),
    "Po vytočení počuješ pípnutie a potom sa ozve dispečer. Nezavesuj, kým ti to nepovie. " +
      "Toto je len tréning, nič sa naozaj nevolá.",
  );
  assert.equal(translateSk("Ven:"), "Von:");
  assert.equal(translateSk("Dovnitř:"), "Dovnútra:");
  assert.equal(translateSk("Nahoru:"), "Hore:");
});

test("VIEW-120: hovor slovensky", () => {
  assert.equal(translateSk("Chci si jen hrát."), "Chcem sa len hrať.");
  /* „Hlas dispečera: zapnutý/vypnutý" je v slovenštině totožné —
     evidence ho vedla jako český zbytek, tvar je ale správný. */
  assert.equal(translateSk("Hlas dispečera: zapnutý"), "Hlas dispečera: zapnutý");
  assert.equal(translateSk("Hlas dispečera: vypnutý"), "Hlas dispečera: vypnutý");
});

test("APP-139: přehledy, registrace a vlastní situace slovensky", () => {
  assert.equal(
    translateSk("Nastavení, přehledy a všechno ostatní na jednom místě."),
    "Nastavenia, prehľady a všetko ostatné na jednom mieste.",
  );
  assert.equal(translateSk("Pro rodiče — přehled pokroku"), "Pre rodičov — prehľad pokroku");
  assert.equal(
    translateSk("Vytvořit situaci na míru svému dítěti"),
    "Vytvoriť situáciu na mieru svojmu dieťaťu",
  );
});

test("slovenština: fráze se nepřepisují uvnitř jiných slov (Niejdrív/Niezavešuj)", () => {
  assert.doesNotMatch(translateSk("Nejdřív jdi ven."), /Nie/);
  assert.doesNotMatch(translateSk("Nezavěšuj první."), /Nie/);
  assert.equal(translateSk("Ne"), "Nie");
  assert.equal(translateSk("Ano, jsem venku."), "Áno, som vonku.");
  /* Slovenský výstup fráze slovník slov znovu nepřepíše. */
  assert.equal(translateSk("V klidu"), "V pokoji");
});
