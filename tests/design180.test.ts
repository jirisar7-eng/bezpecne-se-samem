import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  COLOR_VAR_NAMES,
  DARK_COLORS,
  DESIGN_TOKENS_180,
  LIGHT_COLORS,
  LINE_COLORS,
  PRESETS,
  contrastRatio,
  matchingPreset,
  resolveColors,
} from "../src/lib/theme";
import { DEFAULT_THEME } from "../src/lib/theme";
import { APP_VERSION, APP_VERSION_LABEL } from "../src/data/changelog";

/**
 * Design 1.18.0 — statické kontroly nad tokeny, paletou a zdroji.
 * Vizuální kontrola na reálném zařízení udělat nelze — viz
 * DESIGN.md, sekce „Verze 1.18.0 beta".
 */

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root, p), "utf8");

test("1.18.0: design tokeny — text min. 17 px, tlačítka min. 56 px, radius 22 px", () => {
  assert.equal(DESIGN_TOKENS_180.minTextPx, 17);
  assert.equal(DESIGN_TOKENS_180.minButtonPx, 56);
  assert.equal(DESIGN_TOKENS_180.radiusPx, 22);
  assert.equal(DESIGN_TOKENS_180.fontDisplay, "Nunito");
  assert.equal(DESIGN_TOKENS_180.fontBody, "Nunito Sans");
  assert.ok(DESIGN_TOKENS_180.maxTransitionSec <= 0.15);
});

test("1.18.0: stálé barvy linek 112 / 150 / 155 / 158", () => {
  assert.deepEqual(LINE_COLORS, {
    "112": "#18332E",
    "150": "#B94A2E",
    "155": "#C23B4E",
    "158": "#356FA3",
  });
});

test("1.18.0: světlá paleta ze schváleného návrhu", () => {
  assert.equal(LIGHT_COLORS.bg, "#EEF6F3");
  assert.equal(LIGHT_COLORS.surface, "#FFFFFF");
  assert.equal(LIGHT_COLORS.ink, "#18332E");
  assert.equal(LIGHT_COLORS.muted, "#4E655E"); // 1.18.20: kontrast na jemných plochách
  assert.equal(LIGHT_COLORS.border, "#D9E8E2");
  assert.equal(LIGHT_COLORS.blue, "#1F7A68");
  assert.equal(LIGHT_COLORS.blueDark, "#14594C");
  assert.equal(LIGHT_COLORS.blueSoft, "#DFF2EC");
  assert.equal(LIGHT_COLORS.sky, "#356FA3"); // 1.18.20: AA kontrast textu
  assert.equal(LIGHT_COLORS.coral, "#B94A2E"); // 1.18.20: AA kontrast textu
  assert.equal(LIGHT_COLORS.sun, "#E9A820");
  assert.equal(LIGHT_COLORS.lilac, "#6A5FB8"); // 1.18.20: AA kontrast textu
  assert.equal(LIGHT_COLORS.gradientTop, "#F7FBF9");
});

test("1.18.0: tmavá paleta ze schváleného návrhu (kontrast 1.18.20)", () => {
  assert.equal(DARK_COLORS.bg, "#0C1B16");
  assert.equal(DARK_COLORS.surface, "#1D3830");
  assert.equal(DARK_COLORS.surfaceSoft, "#26453B");
  assert.equal(DARK_COLORS.ink, "#EDF6F2");
  assert.equal(DARK_COLORS.muted, "#BCD6CD");
  assert.equal(DARK_COLORS.border, "#45705F");
  assert.equal(DARK_COLORS.skySoft, "#213D55");
  assert.equal(DARK_COLORS.coralSoft, "#4A322A");
  assert.equal(DARK_COLORS.sunSoft, "#453A1A");
  assert.equal(DARK_COLORS.lilacSoft, "#37325A");
});

test("1.18.0: paleta v theme.ts souhlasí s styles.css", () => {
  const css = read("src/styles.css");
  for (const [key, value] of [
    ["--bg", LIGHT_COLORS.bg],
    ["--ink", LIGHT_COLORS.ink],
    ["--blue", LIGHT_COLORS.blue],
    ["--blue-dark", LIGHT_COLORS.blueDark],
    ["--accent", LIGHT_COLORS.accent],
  ] as const) {
    assert.ok(css.includes(`${key}: ${value}`), `styles.css: ${key} není ${value}`);
  }
  assert.ok(css.includes("--bg: #0C1B16"), "styles.css: tmavé pozadí není #0C1B16");
  assert.ok(css.includes("--surface: #1D3830"), "styles.css: tmavá karta není #1D3830");
  assert.ok(css.includes("--radius: 22px"), "styles.css: radius není 22 px");
  assert.ok(css.includes('"Nunito Sans"'), "styles.css: chybí Nunito Sans");
  assert.ok(css.includes('"Nunito"'), "styles.css: chybí Nunito");
});

test("1.18.0: kontrast textu na pozadí je aspoň WCAG AA (4.5) v obou režimech", () => {
  assert.ok(contrastRatio(LIGHT_COLORS.ink, LIGHT_COLORS.bg) >= 4.5, "světlý režim: kontrast textu");
  assert.ok(contrastRatio(DARK_COLORS.ink, DARK_COLORS.bg) >= 4.5, "tmavý režim: kontrast textu");
  assert.ok(contrastRatio("#FFFFFF", LIGHT_COLORS.blue) >= 4.5, "bílý text na hlavním tlačítku");
  assert.ok(contrastRatio(LIGHT_COLORS.ink, LIGHT_COLORS.surface) >= 4.5, "text na kartě");
});

test("1.18.0: předvolby motivu — výchozí je světlý zelený", () => {
  assert.equal(PRESETS[0].id, "green");
  assert.equal(PRESETS[0].label, "Světlý zelený");
  assert.ok(PRESETS.some((p) => p.id === "dark"), "chybí tmavá předvolba");
  assert.equal(matchingPreset(DEFAULT_THEME), "green");
});

test("1.18.0: vlastní barvy pořád fungují (nové klíče se dopočítají)", () => {
  for (const key of COLOR_VAR_NAMES) {
    assert.ok(key in resolveColors({ ...DEFAULT_THEME, custom: { primary: "#1F7A68", accent: "#E9A820", bg: "#EEF6F3", surface: "#FFFFFF", ink: "#18332E" } }, "light"), `resolveColors: chybí ${key}`);
  }
  assert.equal(resolveColors(DEFAULT_THEME, "light").sky, "#356FA3");
  assert.equal(resolveColors(DEFAULT_THEME, "dark").sky, "#8FC1E3");
});

test("Sam je sjednocený WebP maskot (zlaté štěně v modré vestě)", () => {
  const sam = read("src/components/SamMascot.tsx");
  assert.ok(sam.includes("images/sam-hlava.webp"), "Sam: WebP hlava");
  assert.ok(!sam.includes('fill="#8a5a33"'), "Sam: starý hnědý SVG pes pryč");
  const landing = read("src/components/LandingScreen.tsx");
  assert.ok(landing.includes("SamMascot"), "landing: Sam se nepoužívá");
  assert.ok(landing.includes("train-badge"), "landing: chybí odznak TRÉNINK");
  assert.ok(landing.includes("Ahoj! Já jsem Sam."), "landing: chybí uvítání Sama");
});

test("1.18.0: Nunito je self-hostované a theme-color je tmavší šedá stavového řádku", () => {
  // Původně Google Fonts v index.html; teď lokální woff2 subsety
  // (src/styles/fonts.css, licence OFL v public/fonts/) — viz
  // tests/bundleFonty.test.ts.
  const html = read("index.html");
  assert.ok(!html.includes("fonts.googleapis.com"), "index.html: Google Fonts tu nemá být");
  const fontsCss = read("src/styles/fonts.css");
  assert.ok(fontsCss.includes('font-family: "Nunito"'), "fonts.css: chybí Nunito");
  assert.ok(fontsCss.includes('font-family: "Nunito Sans"'), "fonts.css: chybí Nunito Sans");
  assert.ok(html.includes('<meta name="theme-color" content="#3F454A" />'), "index.html: theme-color není tmavší šedá #3F454A (16. 12. 2026)");
});

test("1.18.0: trénink má piktogramy odpovědí, proužek kroků a pilulku Ukončit trénink", () => {
  const call = read("src/components/CallScreen.tsx");
  // Varianta B „Bublina" (1.18.24): místo písmen A/B/C piktogram v dlaždici.
  assert.ok(call.includes("opt-pic"), "CallScreen: chybí piktogram odpovědi");
  assert.ok(!call.includes("opt-key"), "CallScreen: písmena A/B/C ve variantě B nejsou");
  const css = read("src/styles.css");
  assert.ok(css.includes(".step .step-dot"), "styles.css: chybí proužek kroků");
  assert.ok(css.includes(".quit {"), "styles.css: chybí styl Ukončit trénink");
  assert.ok(css.includes("border-radius: 999px"), "styles.css: Ukončit trénink není pilulka");
  assert.ok(css.includes(".number-tile"), "styles.css: chybí dlaždice čísel");
  const crisis = read("src/components/CrisisCardContent.tsx");
  assert.ok(crisis.includes("number-tiles"), "tahák: chybí dlaždice čísel");
  assert.ok(crisis.includes("LINE_COLORS"), "tahák: čísla nemají stálé barvy linek");
});

test("1.18.0: v přepracovaných obrazovkách nejsou emoji jako ikony", () => {
  const banned = ["📋", "😟", "🔊", "👧", "👦", "🤖", "🏠", "🎨", "🔒", "🚀", "🎯", "📱", "🖨", "🗣", "📞", "➕", "👨‍👩‍👧", "⚙️", "❓", "💊", "🔑", "🧒", "📍"];
  for (const p of [
    "src/components/LandingScreen.tsx",
    "src/components/CallScreen.tsx",
    "src/components/FreeCallScreen.tsx",
    "src/components/CrisisCardScreen.tsx",
    "src/components/CrisisCardContent.tsx",
    "src/components/ProfilesScreen.tsx",
    "src/components/SettingsScreen.tsx",
    "src/components/HelpScreen.tsx",
    "src/components/help/HelpStart.tsx",
    "src/components/help/HelpParents.tsx",
    "src/components/help/HelpPrivacy.tsx",
    "src/components/Dialer.tsx",
  ]) {
    const src = read(p);
    for (const e of banned) {
      assert.ok(!src.includes(e), `${p}: emoji ${e} jako ikona`);
    }
  }
});

test("1.18.6: verze 1.18.6 beta (design 1.18.0 beze změny)", () => {
  assert.equal(APP_VERSION, "1.20.10");
  assert.equal(APP_VERSION_LABEL, "1.20.10 beta");
});
