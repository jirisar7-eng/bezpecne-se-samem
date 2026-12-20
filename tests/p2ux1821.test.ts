import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  COLOR_SCHEMES, contrastRatio, DEFAULT_THEME, isOledScheme,
  PRESETS, resolveColors, withColorScheme,
} from "../src/lib/theme";
import { translateSk } from "../src/lib/i18n";

/**
 * P2 UX balík 1.18.21 po auditu 1.18.20: nová sekce Více podle
 * návrhu nova-sekce-vice-navrh, černá OLED provedení, Domov místo
 * Tréninku, profily pro rodiče (ROD-289/290), text synchronizace
 * (KOD-005/ROD-310), kontrast teal (E-V1) a čísel 150/158 (E-V2),
 * rodičovský text min. 15 px (E-A1).
 */
const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "styles.css")));
assert.ok(root, "kořen projektu nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

test("Více: karta účtu, vyhledávání, 4 skupiny podle návrhu", () => {
  const more = read("src/components/MoreScreen.tsx");
  for (const needle of [
    "Hledat ve Více a nastavení", "Účet rodiče (Synthesis ID)", "Zábava", "Moje věci", "Pro rodiče", "Nastavení",
    "Pomoc a informace", "Komunita", "Profily dětí", "Přehled pokroku",
    "Linka bezpečí", "116 111",
    "Dokumenty a smlouvy", "Co je nového", "Podnět pro nás", "Statistiky",
    "more-search", "fold(",
  ]) assert.ok(more.includes(needle), `Více: chybí ${needle}`);
  const app = read("src/App.tsx");
  // Rodičovská část za PINem: Více i její položky přes goParent.
  assert.match(app, /else setScreen\(\{ name: "more" \}\)/);
  assert.match(app, /onProfiles=\{\(\) => goParent\(\{ name: "profiles", mode: "parent" \}\)\}/);
  assert.match(app, /accountStatus=\{getSessionToken\(\)/);
});

test("OLED: pravé černé pozadí #000, výběr zapne tmavý režim, AA", () => {
  const oled = COLOR_SCHEMES.filter((s) => isOledScheme(s.id));
  assert.equal(oled.length, 3);
  for (const s of oled) {
    assert.equal(s.dark.bg, "#000000", `${s.id}: pozadí není pravá černá`);
    const c = resolveColors({ ...DEFAULT_THEME, mode: "dark", colorScheme: s.id }, "dark");
    assert.equal(c.bg, "#000000");
    assert.equal(c.gradientTop, "#000000");
    for (const [fg, bg] of [[c.ink, c.bg], [c.ink, c.surface], [c.muted, c.surface], [c.blue, c.bg], [c.onBlue, c.blue]] as const) {
      assert.ok(contrastRatio(fg, bg) >= 4.5, `${s.id}: ${fg} na ${bg} < AA`);
    }
    assert.ok(contrastRatio(c.border, c.bg) >= 3, `${s.id}: rámeček na černé < 3:1`);
    const picked = withColorScheme({ ...DEFAULT_THEME, mode: "light" }, s.id);
    assert.equal(picked.mode, "dark", `${s.id}: výběr nezapnul tmavý režim`);
  }
  // Ne-OLED provedení režim nemění.
  assert.equal(withColorScheme({ ...DEFAULT_THEME, mode: "light" }, "blue").mode, "light");
  assert.equal(translateSk("Černá OLED"), "Čierna OLED");
});

test("Domov: široké učení bez horní hranice, záložka Domov, velké karty", () => {
  const home = read("src/components/HomeScreen.tsx");
  for (const needle of ["Pokračovat v učení", "Bezpečí a pomoc", "Naučné moduly a světy", "Příběhy a moje věci", "Trénink tísňových hovorů", "home-grid"]) {
    assert.ok(home.includes(needle), `Domov: chybí ${needle}`);
  }
  assert.ok(!home.includes("Trénovat podle scénáře"), "starý název karty zůstal");
  assert.ok(!home.includes(">Pro dítě<"), "dětské vymezení Domova zůstalo");
  const nav = read("src/components/BottomNav.tsx");
  assert.match(nav, /label: "Domov"/);
  const css = read("src/styles.css");
  assert.match(css, /\.home-tile \{[\s\S]*?min-height: 96px;/);
  assert.match(css, /\.home-tile-title \{[\s\S]*?font-size: max\(17px, var\(--font-base\)\);/);
});

test("ROD-289/290: profily z nastavení i Více = správa pro rodiče", () => {
  const app = read("src/App.tsx");
  assert.match(app, /onProfiles=\{\(\) => goParent\(\{ name: "profiles", mode: "parent" \}\)\}/);
  assert.ok(!app.includes('setScreen({ name: "profiles" })'), "návrat z editoru ztrácí rodičovský režim");
  const profiles = read("src/components/ProfilesScreen.tsx");
  for (const needle of ["Přidat dítě", "Upravit", "Smazat", "parentMode &&"]) {
    assert.ok(profiles.includes(needle), `Profily: chybí ${needle}`);
  }
  // Kolečka Cesty pokroku se zalomí uvnitř karty (ověření opravy).
  const css = read("src/styles.css");
  assert.match(css, /\.journey-map \{[^}]*max-width: 100%/);
});

test("KOD-005/ROD-310: UI netvrdí synchronizaci, která neexistuje", () => {
  const account = read("src/components/settings/SettingsAccount.tsx");
  assert.ok(!account.includes("Účet umožňuje synchronizaci"), "staré tvrzení o synchronizaci zůstalo");
  assert.match(account, /Synchronizace mezi zařízeními/);
});

test("E-V1: teal předvolba má kontrast AA na pozadí i kartě", () => {
  const teal = PRESETS.find((p) => p.id === "teal");
  assert.ok(teal?.theme.custom);
  const c = resolveColors(teal.theme, "light");
  for (const bg of [c.bg, c.surface, c.blueSoft]) {
    assert.ok(contrastRatio(c.blue, bg) >= 4.5, `teal ${c.blue} na ${bg} = ${contrastRatio(c.blue, bg).toFixed(2)} < AA`);
  }
  assert.ok(contrastRatio(c.onBlue, c.blue) >= 4.5);
});

test("E-V2: prezentace čísla 150/158 na AA (obě kopie řeší stejné CSS)", () => {
  for (const cssPath of ["prezentace/styles.css", "../maly-zachranar-prezentace/styles.css"]) {
    const full = join(root as string, cssPath);
    if (!existsSync(full)) continue;
    const css = readFileSync(full, "utf8");
    assert.ok(!css.includes("#D96A4E") && !css.includes("#3E7FB8"), `${cssPath}: staré odstíny 150/158 zůstaly`);
    assert.ok(css.includes(".n150 b, .n150-t { color: #A83E24; }"), `${cssPath}: 150 není ztmavená`);
    assert.ok(css.includes(".n158 b, .n158-t { color: #2C5F8A; }"), `${cssPath}: 158 není ztmavená`);
  }
  // Hodnoty samy: AA na světlém pozadí webu i s bílým popiskem chipu.
  assert.ok(contrastRatio("#A83E24", "#EEF6F3") >= 4.5);
  assert.ok(contrastRatio("#2C5F8A", "#EEF6F3") >= 4.5);
  assert.ok(contrastRatio("#FFFFFF", "#A83E24") >= 4.5);
  assert.ok(contrastRatio("#FFFFFF", "#2C5F8A") >= 4.5);
});

test("E-A1: rodičovský text min. 15 px při 100 %, větší inline odkazy", () => {
  const css = read("src/styles.css");
  assert.ok(css.includes("--ui-font: clamp(13px, calc(15px * var(--ui-scale)), 18.75px)"));
  assert.match(css, /\.footer-link \{[^}]*min-height: 48px/);
  assert.match(css, /p a, li a \{ padding: 6px 2px;/);
});

test("SK: nové texty Více/Domova/omalovánek mají slovenské znění", () => {
  assert.equal(translateSk("Dítě a trénink"), "Dieťa a tréning");
  assert.equal(translateSk("Hledat v nastavení"), "Hľadať v nastaveniach");
  assert.equal(translateSk("Omalovánky"), "Omaľovánky");
  assert.equal(translateSk("Trénink tísňových hovorů"), "Tréning tiesňových hovorov");
});
