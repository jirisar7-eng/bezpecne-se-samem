import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { APP_VERSION, APP_VERSION_LABEL, CHANGELOG } from "../src/data/changelog";
import {
  CATEGORY_LABELS,
  CATEGORY_STYLE,
  CATEGORY_STYLE_DARK,
  categoryKey,
  type CategoryKey,
} from "../src/components/CategoryIcon";

/**
 * Designový průchod 1.15.2 — statické kontroly nad zdroji.
 *
 * Běží přes `npm test` (run-tests.mjs bundluje esbuildem a pouští
 * `node --test` z kořene projektu). Vykreslení nad skutečným
 * buildem (karty s proužkem, chipy kategorií, SVG ikony, menu,
 * žádný horizontální overflow) ověřuje `scripts/jsdom-check.mjs`.
 * Vizuální kontrola na reálném zařízení udělat nelze — viz
 * DESIGN.md, sekce „Verze 1.15.2 beta".
 */

/* Test runner bundluje testy esbuildem do /tmp a spouští je odtud,
   takže import.meta.url na projekt neukazuje — kořen se hledá
   mezi cwd (npm test se pouští z kořene projektu) a umístěním
   zdrojového testu. */
const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root, p), "utf8");

/** WCAG kontrast dvou hex barev (relativní luminance). */
function luminance(hex: string): number {
  const c = hex.replace("#", "");
  const channel = (i: number) => {
    const v = parseInt(c.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}
function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const CATEGORIES: CategoryKey[] = ["pozar", "zdravi", "bezpecnost", "jine"];

test("1.18.6: verze 1.18.6 beta všude, 1.18.5 zůstává v historii", () => {
  assert.equal(APP_VERSION, "1.20.10");
  assert.equal(APP_VERSION_LABEL, "1.20.10 beta");
  assert.ok(CHANGELOG[0].version.startsWith("1.20.10"), "první záznam changelogu není 1.18.6");
  assert.ok(CHANGELOG.some((e) => e.version.startsWith("1.18.5")), "changelog nemá záznam 1.18.5 v historii");
  assert.ok(
    CHANGELOG.some(
      (e) => e.version.startsWith("1.18.4") && e.changes.some((c) => c.includes("Kontakt")),
    ),
    "changelog nemá záznam 1.18.4 o kontaktním formuláři",
  );
  assert.ok(
    CHANGELOG.some((e) => e.version.startsWith("1.18.2")),
    "changelog nemá záznam 1.18.2",
  );
  assert.ok(
    CHANGELOG.some((e) => e.version.startsWith("1.18.3")),
    "changelog nemá záznam 1.18.3",
  );
  assert.ok(
    CHANGELOG.some((e) => e.version.startsWith("1.18.1")),
    "changelog nemá záznam 1.18.1",
  );
  assert.ok(
    CHANGELOG.some((e) => e.version.startsWith("1.17.0")),
    "changelog nemá záznam 1.17.0",
  );
  assert.ok(CHANGELOG.some((e) => e.version.startsWith("1.15.6")), "changelog nemá záznam 1.15.6");
  const pkg = JSON.parse(read("package.json")) as { version: string };
  assert.equal(pkg.version, "1.20.10");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.6 beta"), "CHANGELOG.md nemá 1.18.6 beta");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.5 beta"), "CHANGELOG.md nemá 1.18.5 beta v historii");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.4 beta"), "CHANGELOG.md nemá 1.18.4 beta");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.2 beta"), "CHANGELOG.md nemá 1.18.2 beta");
  assert.ok(read("DESIGN.md").includes("## Verze 1.18.0 beta"), "DESIGN.md nemá sekci 1.18.0");
});

test("1.15.2: záznam 1.15.2 beta zůstává v changelogu", () => {
  assert.ok(CHANGELOG.some((e) => e.version.startsWith("1.15.2")), "changelog nemá záznam 1.15.2");
  assert.ok(read("CHANGELOG.md").includes("## 1.15.2 beta"), "CHANGELOG.md nemá 1.15.2 beta");
  assert.ok(read("DESIGN.md").includes("## Verze 1.15.2 beta"), "DESIGN.md nemá sekci 1.15.2");
});

test("1.15.2: kategorie mají popisky, paletu a normalizaci", () => {
  assert.deepEqual(Object.keys(CATEGORY_LABELS).sort(), [...CATEGORIES].sort());
  assert.equal(CATEGORY_LABELS.pozar, "Požár");
  assert.equal(CATEGORY_LABELS.zdravi, "Zdraví");
  assert.equal(CATEGORY_LABELS.bezpecnost, "Bezpečnost");
  assert.equal(CATEGORY_LABELS.jine, "Jiné");
  assert.equal(categoryKey("pozar"), "pozar");
  assert.equal(categoryKey("zdravi"), "zdravi");
  assert.equal(categoryKey(undefined), "jine");
  assert.equal(categoryKey("nesmysl"), "jine");
});

test("1.15.2: kontrast kategorií je WCAG 4,5:1 (světlý i tmavý motiv)", () => {
  for (const key of CATEGORIES) {
    const light = CATEGORY_STYLE[key];
    const dark = CATEGORY_STYLE_DARK[key];
    assert.ok(
      contrast(light.ink, light.soft) >= 4.5,
      `${key}: text chipu na podkladu (světlý) ${contrast(light.ink, light.soft).toFixed(2)} < 4,5`,
    );
    assert.ok(
      contrast(light.accent, "#FFFFFF") >= 4.5,
      `${key}: akcent na bílé kartě (světlý) ${contrast(light.accent, "#FFFFFF").toFixed(2)} < 4,5`,
    );
    assert.ok(
      contrast(dark.ink, dark.soft) >= 4.5,
      `${key}: text chipu na podkladu (tmavý) ${contrast(dark.ink, dark.soft).toFixed(2)} < 4,5`,
    );
    assert.ok(
      contrast(dark.accent, "#121212") >= 4.5,
      `${key}: akcent na tmavé kartě ${contrast(dark.accent, "#121212").toFixed(2)} < 4,5`,
    );
  }
});

test("1.15.2: CSS paleta souhlasí s daty v CategoryIcon.tsx", () => {
  const css = read("src/styles/scenarios.css").toLowerCase();
  for (const key of CATEGORIES) {
    for (const value of Object.values(CATEGORY_STYLE[key])) {
      assert.ok(css.includes(value.toLowerCase()), `scenarios.css: chybí ${value} (${key})`);
    }
    for (const value of Object.values(CATEGORY_STYLE_DARK[key])) {
      assert.ok(css.includes(value.toLowerCase()), `scenarios.css: chybí tmavá ${value} (${key})`);
    }
    assert.ok(css.includes(`.cat-${key}`), `scenarios.css: chybí třída .cat-${key}`);
  }
  assert.ok(css.includes("width: 112px"), "scenarios.css: ilustrace nemá 112 px");
  assert.ok(css.includes("width: 96px"), "scenarios.css: maskot nemá 96 px");
});

test("1.15.2: domov používá SVG místo emoji, žádný šedý kroužek", () => {
  const list = read("src/components/ScenarioList.tsx");
  for (const emoji of ["🎲", "⚠️", "🔥", "🩺", "🛡️", "📦", "😴", "🚪"]) {
    assert.ok(!list.includes(emoji), `ScenarioList.tsx: emoji ${emoji} zůstalo v UI`);
  }
  assert.ok(!list.includes("path-dot"), "ScenarioList.tsx: šedý kroužek path-dot zůstal");
  assert.ok(!list.includes("path-step"), "ScenarioList.tsx: obal path-step zůstal");
  assert.ok(list.includes("scen-cat"), "ScenarioList.tsx: chybí chip kategorie");
  assert.ok(list.includes("CategoryIcon"), "ScenarioList.tsx: chybí CategoryIcon");
  assert.ok(list.includes("DiceIcon"), "ScenarioList.tsx: chybí DiceIcon");
  assert.ok(list.includes("WarningIcon"), "ScenarioList.tsx: chybí WarningIcon");
  assert.ok(list.includes('width="120"'), "ScenarioList.tsx: Sam pejsek nemá 120 px");
  assert.ok(list.includes("images/sam-cely.webp"), "ScenarioList.tsx: chybí Sam pejsek");
  const safety = read("src/components/SafetyTeachingCard.tsx");
  assert.ok(!safety.includes("🛡️"), "SafetyTeachingCard.tsx: emoji štítu zůstalo");
  assert.ok(safety.includes("CategoryIcon"), "SafetyTeachingCard.tsx: chybí CategoryIcon");
  if (existsSync(join(root, "src", "components", "CustomList.tsx"))) {
    const custom = read("src/components/CustomList.tsx");
    assert.ok(!custom.includes("✏️"), "CustomList.tsx: emoji tužky zůstalo");
    assert.ok(custom.includes("CategoryIcon"), "CustomList.tsx: chybí CategoryIcon");
  }
});

test("1.15.5: spodní menu má větší plné ikony", () => {
  const nav = read("src/components/BottomNav.tsx");
  assert.ok(!nav.includes('width="28"'), "BottomNav.tsx: ikony pořád 28 px");
  assert.ok(nav.includes('width="32"'), "BottomNav.tsx: ikony nemají 32 px");
  assert.ok(nav.includes('fill="currentColor"'), "BottomNav.tsx: ikony nejsou plné (fill)");
  assert.ok(!nav.includes('strokeWidth="2.5"'), "BottomNav.tsx: zůstal obrysový tah 2.5");
  const css = read("src/styles/scenarios.css");
  assert.ok(css.includes(".bottom-nav button.on"), "scenarios.css: chybí styl aktivní položky");
});

test("1.18.0: světlý nádech pozadí z nové palety a načtení nového stylu", () => {
  assert.ok(
    read("src/styles.css").includes("--gradient-top: #F7FBF9"),
    "styles.css: --gradient-top není #F7FBF9 (1.18.0)",
  );
  assert.ok(
    read("src/lib/theme.ts").includes('gradientTop: "#F7FBF9"'),
    "theme.ts: LIGHT_COLORS.gradientTop není #F7FBF9",
  );
  const main = read("src/main.tsx");
  assert.ok(main.includes("styles/scenarios.css"), "main.tsx: scenarios.css se nenačítá");
  assert.ok(
    main.indexOf("styles/scenarios.css") > main.indexOf("styles.css"),
    "main.tsx: scenarios.css musí být až po styles.css",
  );
  assert.ok(
    main.indexOf("styles/scenarios.css") < main.indexOf("styles/responsive.css"),
    "main.tsx: scenarios.css musí být před responsive.css",
  );
  assert.ok(
    read("DESIGN.md").includes("Vizuální kontrola"),
    "DESIGN.md: chybí otevřená položka vizuální kontroly na reálném zařízení",
  );
});
