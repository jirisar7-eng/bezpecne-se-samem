import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyTheme,
  COLOR_SCHEMES,
  contrastRatio,
  DEFAULT_THEME,
  isColorSchemeId,
  LIGHT_COLORS,
  DARK_COLORS,
  normalizeTheme,
  resolveColors,
  withColorScheme,
  withCustomColors,
  withMode,
} from "../src/lib/theme";
import type { ThemeSettings } from "../src/lib/theme";
import { validateTheme } from "../src/lib/storageValidator";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "../src/lib/storage";
import { translateSk } from "../src/lib/i18n";
import { APP_VERSION, APP_VERSION_LABEL, CHANGELOG } from "../src/data/changelog";

/**
 * Barevná provedení 1.18.21 (schváleno Jiřím 13. 12. 2026):
 * 7 provedení v nastavení Vzhled, každé světlá + tmavá varianta,
 * přepínač režimu i posuvník velikosti fungují s každým, vlastní
 * barvy provedení ruší a naopak, migrace starých dat = null.
 * + oprava Cesty pokroku na Profilech (kolečka přetékala z karty).
 */

const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "styles.css")));
assert.ok(root, "kořen projektu nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

test("1.18.21: 7 barevných + 3 černá OLED provedení s CZ+SK názvy", () => {
  assert.deepEqual(
    COLOR_SCHEMES.map((s) => [s.id, s.label, s.labelSk]),
    [
      ["mint", "Světle zelená", "Svetlo zelená"],
      ["deep-green", "Tmavě zelená", "Tmavozelená"],
      ["forest", "Lesní", "Lesná"],
      ["blue", "Modrá klidná", "Modrá pokojná"],
      ["cream", "Teplá krémová", "Teplá krémová"],
      ["purple", "Fialová jemná", "Fialová jemná"],
      ["turquoise", "Tyrkysová", "Tyrkysová"],
      ["oled", "Černá OLED", "Čierna OLED"],
      ["oled-blue", "Černá OLED modrá", "Čierna OLED modrá"],
      ["oled-purple", "Černá OLED fialová", "Čierna OLED fialová"],
    ],
  );
  for (const s of COLOR_SCHEMES) assert.ok(isColorSchemeId(s.id));
  assert.equal(isColorSchemeId("neexistuje"), false);
  assert.equal(isColorSchemeId(null), false);
  assert.equal(isColorSchemeId(undefined), false);
});

for (const scheme of COLOR_SCHEMES) {
  for (const mode of ["light", "dark"] as const) {
    test(`1.18.21 kontrast ${scheme.id} ${mode}: všechny dvojice WCAG AA`, () => {
      const c = resolveColors({ ...DEFAULT_THEME, mode, colorScheme: scheme.id }, mode);
      const k = mode === "dark" ? scheme.dark : scheme.light;
      // Klíčové barvy přesně ze schématu.
      assert.equal(c.bg, k.bg);
      assert.equal(c.surface, k.surface);
      assert.equal(c.ink, k.ink);
      assert.equal(c.muted, k.muted);
      assert.equal(c.blue, k.primary);
      assert.equal(c.accent, k.accent);
      const pairs: [string, string, string][] = [
        ["ink/surface", c.ink, c.surface],
        ["ink/bg", c.ink, c.bg],
        ["ink/surfaceSoft", c.ink, c.surfaceSoft],
        ["ink/blueSoft", c.ink, c.blueSoft],
        ["muted/surface", c.muted, c.surface],
        ["muted/bg", c.muted, c.bg],
        ["muted/surfaceSoft", c.muted, c.surfaceSoft],
        ["muted/blueSoft", c.muted, c.blueSoft],
        ["onBlue/blue", c.onBlue, c.blue],
        ["blue/surface", c.blue, c.surface],
        ["blue/bg", c.blue, c.bg],
        ["blueDark/surface", c.blueDark, c.surface],
        ["blueDark/blueSoft", c.blueDark, c.blueSoft],
        ["blueDark/bg", c.blueDark, c.bg],
        ["onBlueDark/blueDark", c.onBlueDark, c.blueDark],
        ["onAccent/accent", c.onAccent, c.accent],
        ["warnInk/warnBg", c.warnInk, c.warnBg],
        ["danger/surface", c.danger, c.surface],
        ["coral/surface", c.coral, c.surface],
        ["sky/surface", c.sky, c.surface],
        ["lilac/surface", c.lilac, c.surface],
      ];
      for (const [label, fg, bg] of pairs) {
        const ratio = contrastRatio(fg, bg);
        assert.ok(ratio >= 4.5, `${scheme.id} ${mode} ${label} ${fg} na ${bg} = ${ratio.toFixed(2)}:1 < 4.5:1`);
      }
      if (mode === "dark") {
        assert.ok(contrastRatio(c.border, c.bg) >= 3, `${scheme.id} dark: rámeček/pozadí < 3:1`);
      }
    });
  }
}

test("1.18.21: bez provedení (null) zůstává dosavadní paleta beze změny", () => {
  assert.deepEqual(resolveColors({ ...DEFAULT_THEME, colorScheme: null }, "light"), LIGHT_COLORS);
  assert.deepEqual(resolveColors({ ...DEFAULT_THEME, mode: "dark", colorScheme: null }, "dark"), DARK_COLORS);
});

test("1.18.21 migrace: chybějící/neplatné colorScheme = null, platné zůstává", () => {
  assert.equal(normalizeTheme({ mode: "dark" }).colorScheme, null);
  assert.equal(normalizeTheme(null).colorScheme, null);
  assert.equal(normalizeTheme({ colorScheme: "blue" }).colorScheme, "blue");
  assert.equal(
    normalizeTheme({ colorScheme: "nesmysl" as never }).colorScheme,
    null,
  );
  assert.equal(validateTheme({ mode: "light", colorScheme: "forest" }).colorScheme, "forest");
  assert.equal(validateTheme({ mode: "light" }).colorScheme, null);
  assert.equal(validateTheme({ mode: "light", colorScheme: 42 }).colorScheme, null);
});

test("1.18.21: přepnutí režimu provedení neruší, vlastní barvy ano a naopak", () => {
  const themed: ThemeSettings = { ...DEFAULT_THEME, colorScheme: "purple", uiScale: 110 };
  const dark = withMode(themed, "dark");
  assert.equal(dark.colorScheme, "purple", "přepnutí na tmavý zrušilo provedení");
  assert.equal(dark.uiScale, 110);
  assert.equal(withMode(dark, "system").colorScheme, "purple");
  assert.equal(withMode(dark, "light").colorScheme, "purple");

  const custom = { primary: "#123456", accent: "#E9A820", bg: "#EEF6F3", surface: "#FFFFFF", ink: "#18332E" };
  const withCustom = withCustomColors(themed, custom);
  assert.equal(withCustom.colorScheme, null, "vlastní barvy nezrušily provedení");
  assert.deepEqual(withCustom.custom, custom);

  const withScheme = withColorScheme(withCustom, "cream");
  assert.equal(withScheme.colorScheme, "cream");
  assert.equal(withScheme.custom, null, "výběr provedení nezrušil vlastní barvy");

  // Validátor uložených dat: custom má přednost před provedením.
  const validated = validateTheme({ mode: "light", colorScheme: "blue", custom });
  assert.equal(validated.colorScheme, null);
  assert.ok(validated.custom);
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

test("1.18.21 applyTheme: provedení zapíše inline proměnné, null je smaže", () => {
  const rootEl = fakeRoot();
  applyTheme(rootEl as never, { ...DEFAULT_THEME, colorScheme: "blue" });
  assert.equal(rootEl.props.get("--bg"), "#E8F2FB");
  assert.equal(rootEl.props.get("--blue"), "#1D6FB8");
  // Tmavá varianta téhož provedení.
  applyTheme(rootEl as never, { ...DEFAULT_THEME, mode: "dark", colorScheme: "blue" });
  assert.equal(rootEl.dataset.theme, "dark");
  assert.equal(rootEl.props.get("--bg"), "#0B1E33");
  assert.equal(rootEl.props.get("--blue"), "#6DB3E8");
  // Zpět na původní zelenou: inline proměnné zmizí, platí CSS paleta.
  applyTheme(rootEl as never, { ...DEFAULT_THEME, colorScheme: null });
  assert.equal(rootEl.props.has("--bg"), false);
  assert.equal(rootEl.props.has("--blue"), false);
});

test("1.18.21: volba provedení se uloží do zařízení a drží po obnovení", () => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  };
  try {
    saveSettings({
      ...DEFAULT_SETTINGS,
      theme: { ...DEFAULT_THEME, mode: "dark", colorScheme: "turquoise", uiScale: 85 },
    });
    const loaded = loadSettings();
    assert.equal(loaded.theme?.colorScheme, "turquoise");
    assert.equal(loaded.theme?.mode, "dark");
    assert.equal(loaded.theme?.uiScale, 85);
  } finally {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

test("1.18.21 UI: mřížka vzorků v nastavení Vzhled, aria-pressed, CZ/SK názvy", () => {
  const panel = read("src/components/ThemeSettings.tsx");
  assert.ok(panel.includes("COLOR_SCHEMES.map"), "chybí mřížka provedení");
  assert.ok(panel.includes("scheme-grid") && panel.includes("scheme-tile"));
  assert.ok(panel.includes("aria-pressed={selected}"), "chybí aria-pressed");
  assert.ok(panel.includes("withColorScheme(value, scheme.id)"));
  assert.ok(panel.includes("withCustomColors(value, colors)"), "editor neruší provedení");
  assert.ok(panel.includes('language === "sk" ? scheme.labelSk : scheme.label'));
  const appearance = read("src/components/settings/SettingsAppearance.tsx");
  assert.ok(appearance.includes("language={settings.language}"), "jazyk se nepředává do panelu");
  const css = read("src/styles.css");
  assert.ok(css.includes(".scheme-grid {"), "chybí CSS mřížky");
  assert.ok(/\.scheme-tile \{[^}]*min-height: 64px/.test(css), "dotyková plocha dlaždice < 44px");
  assert.ok(css.includes(".wrap-compact .scheme-tile { min-height: max(56px"), "kompaktní dlaždice může klesnout pod 44px");
  // Nové texty mají slovenský překlad.
  assert.equal(translateSk("Barevné provedení"), "Farebné prevedenie");
  assert.ok(translateSk(CHANGELOG.find((e) => e.version.startsWith("1.18.21"))!.changes[0]).includes("farebné prevedenie"));
});

test("1.18.21 regrese: Cesta pokroku na Profilech se zalomí uvnitř karty", () => {
  const css = read("src/styles.css");
  // 1.18.22: ilustrovaná cesta místo koleček, omezená na kartu.
  const journey = css.match(/\.journey-map \{([^}]*)\}/)?.[1] ?? "";
  assert.ok(journey.includes("max-width: 100%"), "cesta pokroku není omezená na kartu");
  assert.ok(journey.includes("overflow: hidden"), "cesta pokroku může přetékat");
  // Podobné řady: odznaky se zalomí, kroky postupu se smršťují, dlaždice jsou mřížky.
  assert.ok(/\.badges-row \{[^}]*flex-wrap: wrap/.test(css), "řada odznaků se nezalomí");
  assert.ok(/\.badge-item \{[^}]*flex-wrap: wrap/.test(css), "položka odznaku se nezalomí");
  assert.ok(/\.step \{[^}]*min-width: 0/.test(css), "kroky postupu se nesmršťují");
  assert.ok(css.includes(".pad { display: grid;"), "číselník není mřížka");
  assert.ok(css.includes(".number-tiles { display: grid;"), "dlaždice čísel nejsou mřížka");
});

test("1.18.21: verze konzistentní", () => {
  assert.equal(APP_VERSION, "1.20.10");
  assert.equal(APP_VERSION_LABEL, "1.20.10 beta");
  assert.ok(CHANGELOG[0].version.startsWith("1.20.10"));
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.version, "1.20.10");
});
