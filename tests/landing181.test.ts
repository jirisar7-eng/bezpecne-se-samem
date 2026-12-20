import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Domovska obrazovka podle navrhu 1.18.0 (postaveno v 1.18.1):
 * landing z mockupu (hero se Samem + 3 karty dovnitr aplikace)
 * je DOMOVEM, ukazuje se pokazde. Volba platforem (web/PWA/APK)
 * patri jen na verejnou vstupni stranku pro nove navstevniky
 * (bez ulozene volby vstupu).
 */

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "koren projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

test("1.18.1: domov je landing z navrhu - hero se Samem + 3 karty dovnitr aplikace", () => {
  const home = read("src/components/HomeScreen.tsx");
  assert.ok(home.includes("Ahoj! Já jsem Sam."), "domov: chybi Ahoj! Ja jsem Sam.");
  assert.ok(home.includes("Učíme se bezpečí a nové věci. Krok za krokem."), "domov: chybi kratky text hrdiny");
  assert.ok(home.includes("DOMOV"), "domov: chybi odznak DOMOV (P2 přejmenování)");
  // Kompaktní mřížka dlaždic: názvy bez podtitulů, Můj tahák je
  // ve spodní navigaci (ne duplicita na Domově).
  for (const title of [
    "Zavolat dispečerovi",
    "Trénink tísňových hovorů",
    "Pokrok a hvězdičky",
  ]) {
    assert.ok(home.includes(title), `domov: chybi dlazdice ${title}`);
  }
  assert.ok(
    home.includes("Tohle je jen cvičení. Skutečná pomoc se volá na 112."),
    "domov: chybi poznamka o cviceni a 112",
  );
  // Ikony jsou SVG z MenuIcons, ne emoji z mockupu.
  assert.ok(home.includes("ModuleIcon"), "domov: moduly nemaji SVG ikony");
  assert.ok(home.includes("IconMic"), "domov: dlazdice dispecera nema SVG ikonu");
  assert.ok(home.includes("IconStar"), "domov: dlazdice hvezdicek nema SVG ikonu");
  for (const emoji of ["📞", "🪪", "⭐"]) {
    assert.ok(!home.includes(emoji), `domov: emoji ${emoji} misto SVG`);
  }
});

test("1.18.1: na domove neni volba platforem ani Zacit trenovat", () => {
  const home = read("src/components/HomeScreen.tsx");
  for (const stale of [
    "Učit se přímo na webu",
    "Nainstalovat jako aplikaci (PWA)",
    "Poslední APK 1.18.7 ke stažení",
    "O Android aplikaci (APK) 1.20.8 beta",
    "Začít trénovat",
  ]) {
    assert.ok(!home.includes(stale), `domov: nepatri sem ${stale}`);
  }
});

test("1.18.1: domov je domovem i pri ulozene volbe vstupu; vstupni stranka jen bez volby", () => {
  const app = read("src/App.tsx");
  assert.ok(
    app.includes('loadEntryChoice() === null ? { name: "landing" } : { name: "home" }'),
    "App: uvodni obrazovka musi byt vstupni stranka jen bez ulozene volby, jinak domov",
  );
  assert.ok(
    !app.includes('loadEntryChoice() === "web"'),
    "App: domov se nesmi vazat jen na volbu web - plati libovolna ulozena volba",
  );
  assert.ok(app.includes("<HomeScreen"), "App: domov (home) nerenderuje HomeScreen");
  assert.ok(app.includes('{ name: "train" }'), "App: chybi obrazovka train");
  assert.ok(
    app.includes('screen.name === "train"'),
    "App: seznam situaci neni pod obrazovkou train",
  );
});

test("1.18.1: karty domova vedou na spravne cile", () => {
  const app = read("src/App.tsx");
  const homeStart = app.indexOf("<HomeScreen");
  const homeBlock = app.slice(homeStart, app.indexOf("/>", homeStart));
  assert.ok(homeBlock.includes('onTrain={() => setScreen({ name: "train" })'), "domov: Trenovat volani nevede na seznam situaci");
  assert.ok(
    homeBlock.includes('onCrisisCard={() => setScreen({ name: "crisisCard", returnTo: { name: "home" } })'),
    "domov: Muj tahak nevede na krizovou kartu",
  );
  // 1.18.6 (bug z živého testu 11. 12. 06:51): karta „Moje hvězdičky"
  // vedla na Profily dětí místo na odznaky — teď vede na badges.
  assert.ok(
    homeBlock.includes('onBadges={() => setScreen({ name: "badges" })'),
    "domov: Moje hvezdicky nevede na odznaky",
  );
  assert.ok(
    homeBlock.includes('name: "profiles"'),
    "domov: režim podle potřeb nevede na profily",
  );
});

test("1.18.1: vstupni stranka si volbu platforem porad nechava (jen pro nove navstevniky)", () => {
  const landing = read("src/components/LandingScreen.tsx");
  for (const choice of [
    "Učit se přímo na webu",
    "Nainstalovat jako aplikaci (PWA)",
    "O Android aplikaci (APK) 1.20.8 beta",
  ]) {
    assert.ok(landing.includes(choice), `vstupni stranka: chybi volba ${choice}`);
  }
  assert.ok(landing.includes("Aplikace pro iOS nebude"), "vstupni stranka: chybi poznamka o iOS");
});

test("1.18.1: karty domova splnuji pravidla - min. 56 px, text 17 px, radius 22 px", () => {
  const css = read("src/styles.css");
  assert.ok(css.includes(".path-card"), "styles.css: chybi .path-card");
  const card = css.slice(css.indexOf(".path-card {"));
  assert.ok(card.includes("min-height: var(--ui-tile, 60px)"), "path-card: dlazdice podle posuvniku velikosti prvku");
  assert.ok(css.includes("--ui-tile: max(56px,"), "path-card: podlaha 56 px i pri nejmensi velikosti");
  assert.ok(card.includes("border-radius: var(--radius)"), "path-card: radius 22 px");
  assert.ok(card.includes("font-size: var(--font-base)"), "path-card: text min. 17 px");
});

test("1.18.1: seznam situaci je obrazovka train, ne domov", () => {
  const types = read("src/types.ts");
  assert.ok(types.includes('{ name: "train" }'), "types: Screen nema train");
  const list = read("src/components/ScenarioList.tsx");
  assert.ok(!list.includes("Domovská obrazovka"), "ScenarioList: porad se tvari jako domov");
});
