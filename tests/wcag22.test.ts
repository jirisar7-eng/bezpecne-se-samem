import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  COLOR_SCHEMES,
  contrastRatio,
  DEFAULT_THEME,
  resolveColors,
} from "../src/lib/theme";

/**
 * WCAG 2.2 AA (audit 14. 12. 2026): hranice ovládacích prvků
 * 1.4.11 (≥3:1), vlastní barvy text ≥4,5:1, fokus, dotykové cíle,
 * popisky formulářů, klávesnice v omalovánkách, titulky obrazovek.
 */
const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "styles.css")));
assert.ok(root, "kořen projektu nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");
const css = read("src/styles.css");

test("WCAG 1.4.11: controlBorder ≥3:1 ve všech provedeních i režimech", () => {
  for (const scheme of COLOR_SCHEMES) {
    for (const mode of ["light", "dark"] as const) {
      const c = resolveColors({ ...DEFAULT_THEME, mode, colorScheme: scheme.id }, mode);
      for (const bg of [c.bg, c.surface, c.surfaceSoft, c.blueSoft]) {
        assert.ok(
          contrastRatio(c.controlBorder, bg) >= 3,
          `${scheme.id} ${mode}: controlBorder ${c.controlBorder} na ${bg} < 3:1`,
        );
      }
      assert.ok(contrastRatio(c.blueDark, c.blueSoft) >= 4.5, `${scheme.id} ${mode}: blueDark/blueSoft < 4.5:1`);
    }
  }
  for (const mode of ["light", "dark"] as const) {
    const c = resolveColors({ ...DEFAULT_THEME, mode }, mode);
    assert.ok(contrastRatio(c.controlBorder, c.surface) >= 3, `${mode}: controlBorder/surface < 3:1`);
    assert.ok(contrastRatio(c.controlBorder, c.bg) >= 3, `${mode}: controlBorder/bg < 3:1`);
  }
  assert.ok(css.includes("--control-border: #5F7D72"), "světlý --control-border chybí");
  assert.ok(css.includes("--control-border: #7FA99A"), "tmavý --control-border chybí");
});

test("WCAG 1.4.3: vlastní barvy — muted i blueDark drží 4,5:1", () => {
  const customs = [
    { primary: "#F6C945", accent: "#F6C945", bg: "#FFFFFF", surface: "#FFFFFF", ink: "#767676" },
    { primary: "#B8E6D5", accent: "#FFE9A8", bg: "#FDFDF5", surface: "#FFFFFF", ink: "#5A6B62" },
    { primary: "#123B5C", accent: "#E9A820", bg: "#101820", surface: "#1C2833", ink: "#C9D6DF" },
  ];
  for (const custom of customs) {
    const c = resolveColors({ ...DEFAULT_THEME, custom }, "light");
    for (const bg of [c.bg, c.surface, c.surfaceSoft, c.blueSoft]) {
      assert.ok(contrastRatio(c.muted, bg) >= 4.5, `muted ${c.muted} na ${bg} < 4.5:1`);
      assert.ok(contrastRatio(c.blueDark, bg) >= 4.5, `blueDark ${c.blueDark} na ${bg} < 4.5:1`);
      assert.ok(contrastRatio(c.controlBorder, bg) >= 3, `controlBorder na ${bg} < 3:1`);
    }
  }
});

test("WCAG 2.4.7/2.4.11/2.5.8: fokus, scroll-padding, cíle", () => {
  assert.ok(css.includes(":focus-visible { outline: 3px solid var(--blue-dark)"), "fokus není blue-dark");
  assert.ok(css.includes("scroll-padding-top: calc(88px + env(safe-area-inset-top, 0px))"), "chybí scroll-padding-top pod sticky lišty");
  assert.ok(/\.toggle \{[^}]*min-height: 44px/.test(css), "toggle cíl < 44 px");
  assert.ok(css.includes("label:has(> input[type=\"checkbox\"])"), "řádek checkboxu nemá cílovou plochu");
  assert.ok(css.includes("@media (max-width: 560px) { .coloring-tools { grid-template-columns: repeat(4, 1fr); } }"), "nástroje omalovánky se nezalamují");
  assert.ok(!css.includes("color: var(--text)"), "nedefinovaná --text zůstala");
  assert.ok(css.includes('input[type="date"]') && css.includes("textarea,\nselect"), "textarea/date/search bez základního stylu");
});

test("WCAG 1.3.1/3.3.2/4.1.2: popisky a skupiny", () => {
  const editor = read("src/components/CustomEditor.tsx");
  for (const id of ["ce-q-${i}", "ce-correct-${i}", "ce-wrong-${i}"]) {
    assert.ok(editor.includes(`htmlFor={\`${id}\`}`), `CustomEditor: popisek ${id} není provázaný`);
  }
  assert.ok(!editor.includes("<label>Otázka dispečera</label>"), "neprovázaný popisek zůstal");
  const theme = read("src/components/ThemeSettings.tsx");
  assert.ok(!/<label>(Motiv|Barevné provedení|Předvolby barev)<\/label>/.test(theme), "skupinový label bez ovládacího prvku");
  assert.ok(theme.includes('role="group" aria-labelledby="theme-mode-label"'), "skupina Motiv nemá popisek");
  const which = read("src/components/WhichNumberScreen.tsx");
  assert.ok(!which.includes('role="tab"') && which.includes("aria-pressed={active}"), "neúplný tab pattern zůstal");
  assert.ok(!which.includes("opacity: active ? 1 : 0.65"), "neaktivní záložka tlumí text pod AA");
  const avatar = read("src/components/AvatarPicker.tsx");
  assert.ok(!avatar.includes('role="radio"') && avatar.includes("aria-pressed"), "radio pattern bez šipek zůstal");
});

test("WCAG 1.3.5/3.3.1: formuláře — autocomplete, povinnost, chyby", () => {
  const contact = read("src/components/ContactScreen.tsx");
  assert.ok(contact.includes('autoComplete="name"') && contact.includes('autoComplete="email"'), "kontakt bez autocomplete");
  assert.ok(contact.includes("required") && contact.includes('id="contact-errors"'), "kontakt: povinnost/chyby nejsou programové");
  const feedback = read("src/components/FeedbackScreen.tsx");
  assert.ok(feedback.includes("required") && feedback.includes('id="feedback-errors"'), "podnět: povinnost/chyby nejsou programové");
});

test("WCAG 2.1.1/2.4.2: klávesnice v omalovánkách, titulky obrazovek", () => {
  const coloring = read("src/components/ColoringScreen.tsx");
  assert.ok(coloring.includes("onKeyDown") && coloring.includes("ArrowRight") && coloring.includes("coloring-cursor"), "omalovánka nejde ovládat klávesnicí");
  const app = read("src/App.tsx");
  assert.ok(app.includes("SCREEN_TITLES") && app.includes("document.title ="), "titulek se nemění podle obrazovky");
  assert.ok(app.includes('aria-label={SCREEN_TITLES[screen.name]'), "main nemá název obrazovky");
  assert.ok(!app.includes('<div className="wrap wrap-compact" ref={mainRef}'), "úvod/PIN/průvodce bez landmarku main");
});

test("WCAG 1.4.3: číslo 112 na Domově má textový kontrast", () => {
  const home = read("src/components/HomeScreen.tsx");
  assert.ok(home.includes('color: "var(--quit-ink)"'), "112 není quit-ink");
});
