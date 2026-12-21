import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyTheme,
  contrastRatio,
  DARK_COLORS,
  DEFAULT_THEME,
  LIGHT_COLORS,
  LINE_COLORS,
  resolveColors,
  varName,
  withMode,
} from "../src/lib/theme";
import type { ThemeSettings } from "../src/lib/theme";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "../src/lib/storage";
import {
  blankProfile,
  loadProfilesAndSettings,
  saveProfiles,
  upsertSettingsIntoProfiles,
} from "../src/lib/profiles";
import { translateSk } from "../src/lib/i18n";

/**
 * Kontrast vzhledů + přepínač světlý/tmavý (1.18.20, nálezy Jiřího
 * 12. 12. 2026 ze živé 1.18.19):
 * - tmavý zelený režim: ikony v dlaždicích domova splývaly
 *   s pevným světlým podkladem (kontrast ~1:1), karty splývaly
 *   s pozadím, spodní menu bylo tmavé s hůř čitelnými popisky;
 * - přepínač světlý/tmavý „nefungoval": vlastní barvy inline
 *   proměnnými přebíjely paletu režimu a náhled bez tlačítka
 *   Uložit se při návratu/obnovení ztratil.
 * Test počítá kontrast klíčových dvojic přímo z CSS proměnných
 * (světlý i tmavý režim, kategorie scénářů, dlaždice linek)
 * a ověřuje přepnutí tam a zpět včetně uložení/načtení.
 */

const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "styles.css")));
assert.ok(root, "kořen projektu nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");
const css = read("src/styles.css");
const scenariosCss = read("src/styles/scenarios.css");

/** CSS proměnné z bloku za daným selektorem (jen hex hodnoty). */
function cssVars(source: string, selector: string): Record<string, string> {
  const start = source.indexOf(selector);
  assert.ok(start >= 0, `selektor ${selector} nenalezen`);
  const block = source.slice(source.indexOf("{", start), source.indexOf("}", start));
  const vars: Record<string, string> = {};
  for (const m of block.matchAll(/(--[\w-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)) {
    vars[m[1]] = m[2];
  }
  return vars;
}

const light = cssVars(css, ':root[data-theme="light"]');
const dark = cssVars(css, ':root[data-theme="dark"]');

/** [popis, popředí, pozadí, minimální kontrast] — WCAG AA. */
function pairs(v: Record<string, string>): [string, string, string, number][] {
  const t = (label: string, fg: string, bg: string): [string, string, string, number] =>
    [label, v[fg], v[bg], 4.5];
  return [
    t("text/pozadí", "--ink", "--bg"),
    t("text/karta", "--ink", "--surface"),
    t("text/jemná karta", "--ink", "--surface-soft"),
    t("text/ikona dlaždice (blue-soft)", "--ink", "--blue-soft"),
    t("text/ikona dlaždice (sky-soft)", "--ink", "--sky-soft"),
    t("text/ikona dlaždice (sun-soft)", "--ink", "--sun-soft"),
    t("tlumený text/pozadí", "--muted", "--bg"),
    t("tlumený text/karta", "--muted", "--surface"),
    t("popisek spodního menu", "--muted", "--surface-soft"),
    t("tlumený text/blue-soft", "--muted", "--blue-soft"),
    t("odkaz/karta", "--blue-dark", "--surface"),
    t("odkaz/pozadí", "--blue-dark", "--bg"),
    t("aktivní záložka menu", "--blue-dark", "--blue-soft"),
    t("primární barva/karta", "--blue", "--surface"),
    t("primární barva/pozadí", "--blue", "--bg"),
    t("popisek hlavního tlačítka", "--on-blue", "--blue"),
    t("popisek tmavého tlačítka", "--on-blue-dark", "--blue-dark"),
    t("popisek tlačítka Zavolat", "--on-accent", "--accent"),
    t("popisek zavěšení", "--on-coral", "--coral"),
    t("popisek nebezpečí", "--on-danger", "--danger"),
    t("varování", "--warn-ink", "--warn-bg"),
    t("Ukončit trénink", "--quit-ink", "--coral-soft"),
    t("záchranná brzda", "--brake-ink", "--brake-bg"),
    t("nebezpečí/karta", "--danger", "--surface"),
    t("korálová/karta", "--coral", "--surface"),
    t("modrá/karta", "--sky", "--surface"),
    t("lila/karta", "--lilac", "--surface"),
    t("hvězdičky/karta", "--warn-ink", "--surface"),
  ];
}

for (const [name, vars] of [["světlý", light], ["tmavý zelený", dark]] as const) {
  test(`1.18.20 kontrast ${name} režim: text a ikony aspoň WCAG AA`, () => {
    for (const [label, fg, bg, min] of pairs(vars)) {
      assert.ok(fg && bg, `${name}: chybí barva pro ${label}`);
      const ratio = contrastRatio(fg, bg);
      assert.ok(ratio >= min, `${name}: ${label} ${fg} na ${bg} = ${ratio.toFixed(2)}:1 < ${min}:1`);
    }
  });
}

test("1.18.20 tmavý režim: karty a spodní menu odlišené od pozadí", () => {
  // Netextové odlišení: rámeček karty vůči pozadí aspoň 3:1,
  // plocha karty a pruh menu viditelně světlejší než pozadí.
  assert.ok(contrastRatio(dark["--border"], dark["--bg"]) >= 3, "rámeček karty/pozadí < 3:1");
  assert.ok(contrastRatio(dark["--border"], dark["--surface"]) >= 2, "rámeček/karta < 2:1");
  assert.ok(contrastRatio(dark["--surface"], dark["--bg"]) >= 1.35, "karta/pozadí splývá");
  assert.ok(contrastRatio(dark["--surface-soft"], dark["--bg"]) >= 1.6, "spodní menu/pozadí splývá");
  assert.ok(contrastRatio(dark["--blue-soft"], dark["--surface"]) >= 1.35, "aktivní záložka splývá");
});

test("1.18.20: paleta v CSS souhlasí s theme.ts (oba režimy)", () => {
  for (const [vars, colors] of [[light, LIGHT_COLORS], [dark, DARK_COLORS]] as const) {
    for (const [key, value] of Object.entries(colors)) {
      assert.equal(
        vars[varName(key)]?.toUpperCase(),
        value.toUpperCase(),
        `CSS ${varName(key)} != theme.ts ${key}`,
      );
    }
  }
});

test("1.18.20: kategorie scénářů a dlaždice linek mají AA kontrast", () => {
  for (const theme of ["light", "dark"] as const) {
    for (const cat of ["cat-pozar", "cat-zdravi", "cat-bezpecnost", "cat-jine"]) {
      const selector = theme === "dark" ? `:root[data-theme="dark"] .${cat}` : `.${cat} {`;
      const v = cssVars(scenariosCss, selector);
      assert.ok(
        contrastRatio(v["--cat-ink"], v["--cat-soft"]) >= 4.5,
        `${theme} ${cat}: popisek kategorie < 4.5:1`,
      );
      assert.ok(
        contrastRatio(v["--cat-accent"], v["--cat-soft"]) >= 3,
        `${theme} ${cat}: ikona kategorie < 3:1`,
      );
    }
  }
  for (const [number, color] of Object.entries(LINE_COLORS)) {
    assert.ok(
      contrastRatio("#FFFFFF", color) >= 4.5,
      `dlaždice ${number}: bílý popisek na ${color} < 4.5:1`,
    );
  }
});

test("1.18.20: žádné pevné světlé podklady pod ikonami/textem", () => {
  const home = read("src/components/HomeScreen.tsx");
  for (const hex of ["#dff2ec", "#e1eef9", "#fef3d3"]) {
    assert.ok(!home.toLowerCase().includes(hex), `HomeScreen: pevný podklad ${hex} zůstal`);
  }
  assert.ok(home.includes('background: "var(--blue-soft)"'), "HomeScreen: chips nejsou přes proměnné");
  assert.ok(!css.includes("var(--card,"), "styles.css: nedefinovaná --card s bílým fallbackem");
  assert.ok(!css.toLowerCase().includes("background: #dff2ec"), "styles.css: pevný pastelový podklad");
  assert.ok(css.includes(".btn.red { background: var(--accent); color: var(--on-accent); }"), "btn.red bez --on-accent");
  assert.ok(css.includes("color: var(--on-coral)"), "zavěšení bez --on-coral");
  // Vánoční vzhled v tmavém režimu nesmí mít světlý gradient pod světlým textem.
  assert.ok(css.includes(':root[data-theme="dark"] body.christmas'), "vánoční tmavá varianta chybí");
  // Klidný režim dál vypíná animace i sníh.
  assert.ok(css.includes("body.calm *, body.calm *::before, body.calm *::after { transition: none !important;"), "klidný režim chybí");
  assert.ok(css.includes("body.calm.christmas::after"), "klidný režim nevypíná sníh");
});

test("1.18.20: vlastní barvy — popisek tlačítka čitelný na každé ploše", () => {
  for (const primary of ["#4FBFA5", "#F6C945", "#123B5C", "#FFFFFF", "#000000"]) {
    const colors = resolveColors(
      { ...DEFAULT_THEME, custom: { primary, accent: primary, bg: "#EEF6F3", surface: "#FFFFFF", ink: "#18332E" } },
      "light",
    );
    assert.ok(contrastRatio(colors.onBlue, primary) >= 4.5, `onBlue na ${primary} < 4.5:1`);
    assert.ok(contrastRatio(colors.onAccent, primary) >= 4.5, `onAccent na ${primary} < 4.5:1`);
  }
});

/** Falešný root element pro applyTheme. */
function fakeRoot() {
  const props = new Map<string, string>();
  return {
    dataset: {} as Record<string, string>,
    style: {
      setProperty: (k: string, v: string) => props.set(k, v),
      removeProperty: (k: string) => props.delete(k),
    },
    props,
  };
}

test("1.18.20 přepínač režimu: tam a zpět, vlastní barvy nepřekáží", () => {
  const custom: ThemeSettings = {
    mode: "light",
    uiScale: 110,
    textSize: "large",
    custom: { primary: "#1F7A68", accent: "#E9A820", bg: "#EEF6F3", surface: "#FFFFFF", ink: "#18332E" },
  };
  const rootEl = fakeRoot();
  applyTheme(rootEl as never, custom);
  assert.equal(rootEl.dataset.theme, "light");
  assert.equal(rootEl.props.get("--bg"), "#EEF6F3", "vlastní pozadí se neaplikovalo");

  // Přepnutí na tmavý: režim se změní a inline vlastní barvy zmizí,
  // takže platí tmavá paleta z CSS (dřív přepínač neměl účinek).
  const darkTheme = withMode(custom, "dark");
  assert.equal(darkTheme.custom, null);
  assert.equal(darkTheme.uiScale, 110, "velikost prvků se nesmí ztratit");
  assert.equal(darkTheme.textSize, "large", "velikost textu se nesmí ztratit");
  applyTheme(rootEl as never, darkTheme);
  assert.equal(rootEl.dataset.theme, "dark");
  assert.equal(rootEl.props.has("--bg"), false, "inline --bg po přepnutí zůstalo");
  assert.equal(rootEl.props.get("--ui-scale-requested"), "1.1");

  // A zpět na světlý.
  const lightTheme = withMode(darkTheme, "light");
  applyTheme(rootEl as never, lightTheme);
  assert.equal(rootEl.dataset.theme, "light");
  assert.equal(rootEl.props.has("--bg"), false);

  // Panel motivu přepínač opravdu používá a vzhled se ukládá hned.
  const panel = read("src/components/ThemeSettings.tsx");
  assert.ok(panel.includes("withMode(value, m.id)"), "ThemeSettings nepoužívá withMode");
  const appearance = read("src/components/settings/SettingsAppearance.tsx");
  assert.ok(appearance.includes("onAutoSave"), "Vzhled nemá okamžité uložení");
  assert.ok(appearance.includes("autoSave({ ...settings, theme: next"), "změna motivu se hned neukládá");
  assert.ok(!appearance.includes("const cancel"), "návrat pořád vrací původní motiv");
});

test("1.18.20 přepínač režimu: uložení do zařízení a načtení po obnovení", () => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  };
  try {
    const profile = { ...blankProfile(), id: "p1", name: "Dítě" };
    const darkSettings = {
      ...DEFAULT_SETTINGS,
      theme: withMode({ ...DEFAULT_THEME, uiScale: 110 }, "dark"),
    };
    // Stejná cesta jako handleSettingsChange v App.tsx.
    saveProfiles(upsertSettingsIntoProfiles({ profiles: [profile], activeId: "p1" }, darkSettings));
    saveSettings(darkSettings);
    const loaded = loadProfilesAndSettings();
    assert.equal(loaded.settings.theme?.mode, "dark", "tmavý režim po obnovení nezůstal");
    assert.equal(loaded.settings.theme?.uiScale, 110, "velikost prvků po obnovení nezůstala");
    assert.equal(loadSettings().theme?.mode, "dark");

    const lightSettings = { ...darkSettings, theme: withMode(darkSettings.theme, "light") };
    saveProfiles(upsertSettingsIntoProfiles(loaded.profiles, lightSettings));
    saveSettings(lightSettings);
    assert.equal(loadProfilesAndSettings().settings.theme?.mode, "light", "světlý režim po obnovení nezůstal");
    assert.equal(loadSettings().theme?.mode, "light");
  } finally {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

test("1.18.20: nové texty vzhledu mají slovenský překlad", () => {
  const sk = translateSk("Přepnutí motivu vrátí vestavěné barvy zvoleného režimu.");
  assert.ok(sk.includes("Prepnutie motívu"), `SK překlad chybí: ${sk}`);
  const sk2 = translateSk(
    "Motiv a velikost textu se ukládají pro toto dítě. Změna se hned ukáže i uloží — po obnovení stránky zůstane.",
  );
  assert.ok(sk2.includes("Motív a veľkosť textu"), `SK překlad chybí: ${sk2}`);
});
