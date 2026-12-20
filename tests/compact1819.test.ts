import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyTheme,
  clampUiScale,
  DEFAULT_THEME,
  normalizeTheme,
  UI_SCALE_DEFAULT,
  UI_SCALE_MAX,
  UI_SCALE_MIN,
  UI_SCALE_MOBILE_MAX,
  UI_SCALE_STEP,
  uiScaleMaxForWidth,
} from "../src/lib/theme";
import { validateTheme } from "../src/lib/storageValidator";
import { translateSk } from "../src/lib/i18n";

/**
 * Kompaktní design 1.18.19 + posuvník velikosti prvků 85–125 %.
 * 100 % = kompaktní měřítko rodičovské části (tlačítka 44 px,
 * text 14 px, nadpisy ~19 px, PIN klávesnice 240 px).
 * Dětský trénink se posuvníkem nemění: tlačítka min. 56 px,
 * text dítěte min. 17 px, vedlejší popisky min. 15 px.
 */

const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "styles.css")));
assert.ok(root, "kořen projektu nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");
const css = read("src/styles.css");

test("1.18.19: výchozí velikost prvků je 100 % (kompaktní)", () => {
  assert.equal(UI_SCALE_DEFAULT, 100);
  assert.equal(DEFAULT_THEME.uiScale, 100);
  assert.equal(normalizeTheme(null).uiScale, 100);
  assert.equal(normalizeTheme({}).uiScale, 100);
  // Stará uložená data bez uiScale i neplatné hodnoty = výchozí.
  assert.equal(validateTheme({ mode: "dark", custom: null, textSize: "normal" }).uiScale, 100);
  assert.equal(clampUiScale("velké"), 100);
  assert.equal(clampUiScale(Number.NaN), 100);
});

test("1.18.19: rozsah posuvníku 85–125 %, krok 5 %, mobil max 115 %", () => {
  assert.equal(UI_SCALE_MIN, 85);
  assert.equal(UI_SCALE_MAX, 125);
  assert.equal(UI_SCALE_MOBILE_MAX, 115);
  assert.equal(UI_SCALE_STEP, 5);
  assert.equal(clampUiScale(80), 85);
  assert.equal(clampUiScale(200), 125);
  assert.equal(clampUiScale(102), 100);
  assert.equal(clampUiScale(103), 105);
  assert.equal(uiScaleMaxForWidth(360), 115);
  assert.equal(uiScaleMaxForWidth(599), 115);
  assert.equal(uiScaleMaxForWidth(600), 125);
  assert.equal(uiScaleMaxForWidth(1280), 125);
  // Uložených 125 % se na malém mobilu účinně ořízne na 115 %.
  assert.equal(clampUiScale(125, uiScaleMaxForWidth(390)), 115);
  // CSS ořez účinného měřítka podle šířky (i po otočení displeje).
  assert.ok(css.includes("--ui-scale: min(var(--ui-scale-requested), 1.15)"), "mobilní strop 115 % chybí");
  assert.ok(
    /@media \(min-width: 600px\) \{\s*:root \{ --ui-scale: min\(var\(--ui-scale-requested\), 1\.25\)/.test(css),
    "tablet/desktop strop 125 % chybí",
  );
});

test("1.18.19: uložení a načtení volby (validátor + applyTheme)", () => {
  const saved = JSON.parse(JSON.stringify({ ...DEFAULT_THEME, uiScale: 110 })) as unknown;
  assert.equal(validateTheme(saved).uiScale, 110);
  assert.equal(validateTheme({ ...DEFAULT_THEME, uiScale: 999 }).uiScale, 125);

  const props = new Map<string, string>();
  const fakeRoot = {
    dataset: {} as Record<string, string>,
    style: {
      setProperty: (k: string, v: string) => props.set(k, v),
      removeProperty: (k: string) => props.delete(k),
    },
  };
  applyTheme(fakeRoot as never, { ...DEFAULT_THEME, uiScale: 85 });
  assert.equal(fakeRoot.dataset.uiScale, "85");
  assert.equal(props.get("--ui-scale-requested"), "0.85");
  applyTheme(fakeRoot as never, { ...DEFAULT_THEME, uiScale: 125 });
  assert.equal(fakeRoot.dataset.uiScale, "125");
  assert.equal(props.get("--ui-scale-requested"), "1.25");
});

test("1.18.19: posuvník ve Vzhledu — label, hodnota, okamžitý náhled, SK", () => {
  const panel = read("src/components/ThemeSettings.tsx");
  assert.ok(panel.includes('type="range"'), "posuvník chybí");
  assert.ok(panel.includes("min={UI_SCALE_MIN}"), "min posuvníku chybí");
  assert.ok(panel.includes("max={uiScaleMax}"), "max podle šířky chybí");
  assert.ok(panel.includes("step={UI_SCALE_STEP}"), "krok posuvníku chybí");
  assert.ok(panel.includes('aria-label="Velikost prvků"'), "aria-label chybí");
  assert.ok(panel.includes("aria-valuetext"), "aria-valuetext chybí");
  assert.ok(panel.includes("Nejmenší") && panel.includes("Větší"), "popisky krajů chybí");
  assert.ok(panel.includes("{uiScale} %"), "aktuální procenta chybí");
  // Okamžitý náhled při posouvání: onChange hned volá applyTheme.
  const onChange = panel.slice(panel.indexOf("ui-scale-slider"));
  assert.ok(onChange.includes("applyTheme(document.documentElement, next)"), "náhled hned chybí");
  assert.ok(css.includes("input[type=\"range\"].ui-scale-slider"), "styl posuvníku chybí");
  assert.ok(/ui-scale-slider \{[^}]*min-height: 44px/.test(css), "dotyková plocha posuvníku < 44 px");
  assert.equal(translateSk("Velikost prvků"), "Veľkosť prvkov");
  assert.equal(translateSk("Nejmenší"), "Najmenšie");
  assert.equal(translateSk("Větší"), "Väčšie");
});

test("1.18.19: kompaktní měřítko rodičovské části při 100 %", () => {
  assert.ok(css.includes("--ui-btn: max(44px, calc(44px * var(--ui-scale)))"), "rodičovská tlačítka 44 px / podlaha 44");
  assert.ok(css.includes("--ui-font: clamp(13px, calc(15px * var(--ui-scale)), 18.75px)"), "rodičovský text min. 15 px při 100 % (E-A1)");
  assert.ok(css.includes("--ui-heading: clamp(16px, calc(19px * var(--ui-scale)), 24px)"), "nadpisy ~19 px při 100 %");
  assert.ok(css.includes("--ui-pin-pad: calc(240px * var(--ui-scale))"), "PIN klávesnice 240 px při 100 %");
  assert.ok(css.includes("--ui-pin-key: max(44px,"), "PIN klávesy min. 44 px");
  assert.ok(css.includes("--ui-border: 1px"), "tenké rámečky 1 px");
  assert.ok(/\.wrap-compact \.btn \{[^}]*min-height: var\(--ui-btn\)/.test(css), ".wrap-compact .btn neškáluje");
  assert.ok(/\.wrap-compact \.pin-pad \{[^}]*max-width: var\(--ui-pin-pad\)/.test(css), "PIN pad neškáluje");
  assert.ok(/\.wrap-compact \.menu-row \{[^}]*min-height: var\(--ui-menu-row\)/.test(css), "menu řádky neškálují");
  assert.ok(/\.wrap-compact \.provider-table \{[^}]*font-size: var\(--ui-font\)/.test(css), "tabulky neškálují");
  // Domov/menu: dlaždice a spodní navigace s podlahou 56 px.
  assert.ok(css.includes("--ui-tile: max(56px, calc(60px * var(--ui-scale)))"), "dlaždice domova podlaha 56");
  assert.ok(css.includes("--ui-nav: max(56px, calc(60px * var(--ui-scale)))"), "spodní menu podlaha 56");
  assert.ok(css.includes("min-height: var(--ui-tile, 60px)"), "path-card/choice-card neškáluje");
});

test("1.18.19: dětské limity platí při každé poloze posuvníku", () => {
  assert.ok(css.includes("--font-base: 17px"), "text dítěte 17 px chybí");
  // Základní dětské prvky: pevných 56 px, žádné proměnné --ui-*.
  for (const sel of [".btn {", ".opt {", ".key {", ".quit {", ".scen {"]) {
    const start = css.indexOf(`\n${sel}`);
    assert.ok(start >= 0, `${sel} nenalezeno`);
    const block = css.slice(start, css.indexOf("}", start));
    assert.ok(block.includes("min-height: 56px"), `${sel} nemá min-height 56px`);
    assert.ok(!block.includes("--ui-"), `${sel} používá --ui-* (posuvník by zmenšil trénink)`);
  }
  assert.ok(/\.opt \{[^}]*font-size: var\(--font-base\)/.test(css), "odpovědi nemají text 17 px");
  assert.ok(/\.quit \{[^}]*font-size: 17px/.test(css), "Ukončit trénink nemá text 17 px");
  // Vedlejší popisky v dětské části min. 15 px.
  assert.ok(/\.call-head \.state \{[^}]*font-size: 15px/.test(css), "stav hovoru < 15 px");
  assert.ok(css.includes("font-size: max(15px, var(--ui-font, 14px))"), "popisek dlaždice domova < 15 px");
  const scenarios = read("src/styles/scenarios.css");
  assert.ok(scenarios.includes(".bottom-nav button { font-size: 15px;"), "popisky menu < 15 px");
});

test("1.18.19: kompaktní třída jen na rodičovských obrazovkách", () => {
  const app = read("src/App.tsx");
  const start = app.indexOf("const compactScreen =");
  assert.ok(start >= 0, "compactScreen chybí");
  const block = app.slice(start, app.indexOf(";", start));
  for (const name of ["more", "settings", "help", "terms", "stats", "feedback", "customEditor"]) {
    assert.ok(block.includes(`"${name}"`), `compactScreen nemá ${name}`);
  }
  for (const name of ["dial", "call", "freeCall", "train", "score", "home", "coloring", "songs"]) {
    assert.ok(!block.includes(`"${name}"`), `compactScreen nesmí mít dětskou obrazovku ${name}`);
  }
  // PIN, úvod pro rodiče a průvodce jsou kompaktní taky.
  assert.ok(app.split('className="wrap wrap-compact"').length - 1 >= 3, "PIN/úvod/průvodce kompaktní");
});

test("1.18.19: jeden PIN číselník, zelený krok 1 a oranžové potvrzení", () => {
  const pin = read("src/components/ParentPinScreen.tsx");
  assert.equal((pin.match(/<PinPad/g) ?? []).length, 2, "setup + odemknutí, ne dva setup číselníky");
  assert.ok(pin.includes("Krok 1 ze 2: Zadejte nový PIN"));
  assert.ok(pin.includes("Krok 2 ze 2: Zadejte PIN znovu pro potvrzení"));
  assert.ok(pin.includes('variant={setupStep === 1 ? "first" : "confirm"}'));
  assert.ok(pin.includes("setSetupStep(2)"), "po prvním zadání se přepne na potvrzení");
  assert.ok(pin.includes("PINy se neshodují"), "neshoda má jasnou hlášku");
  assert.ok(pin.includes("resetInputs()"), "neshoda vrací na krok 1");
  assert.ok(!pin.includes("pinAgain"), "druhý samostatný vstup zůstal");
  assert.ok(css.includes(".pin-variant-first { --pin-accent: var(--blue)"), "krok 1 není teal");
  assert.ok(css.includes(".pin-variant-confirm { --pin-accent: var(--accent)"), "potvrzení není jantarové");
  assert.ok(css.includes(".pin-pad-wrap.pin-variant-confirm .pin-key"), "klávesy potvrzení se nepřebarví");
  assert.ok(css.includes(".pin-pad-wrap.pin-variant-confirm .pin-dot.filled"), "tečky potvrzení se nepřebarví");
  assert.equal(translateSk("Krok 1 ze 2: Zadejte nový PIN"), "Krok 1 z 2: Zadajte nový PIN");
  assert.equal(
    translateSk("Krok 2 ze 2: Zadejte PIN znovu pro potvrzení"),
    "Krok 2 z 2: Zadajte PIN znova na potvrdenie",
  );
});
