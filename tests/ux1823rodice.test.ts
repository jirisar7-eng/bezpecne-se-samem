import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * UX průchod rodičovských stránek (1.18.23, Jiří 13. 12. 2026
 * „Projdi i ostatní stránky"): stejný vzor jako Poskytovatel a klíč —
 * akce nahoru/sticky, vysvětlení pod rozbalení, kompaktní řádky,
 * žádné duplicity a matoucí názvy. Měřeno headless Chromium
 * 390×844: Témata výuky 6,79 → 1,0 obr., Vzhled 2,15 → 1,6,
 * Nápověda Začínáme 2,65 → 1,32, Instalace 1,79 → 1,1.
 */
const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts"))) as string;
const read = (p: string) => readFileSync(join(root, p), "utf8");

test("UX 1.18.23: Témata výuky jsou rozbalovací skupiny s počtem a hromadnou volbou", () => {
  const topics = read("src/components/settings/SettingsTopics.tsx");
  assert.ok(topics.includes("<details"), "Témata výuky: skupiny nejsou rozbalovací");
  assert.ok(topics.includes("zapnuto {onCount} z {group.items.length}"), "chybí počet zapnutých v nadpisu skupiny");
  assert.ok(topics.includes("Zapnout vše") && topics.includes("Vypnout vše"), "chybí hromadné zapnutí/vypnutí");
});

test("UX 1.18.23: Více vede na všechna témata nastavení a názvy sedí s cílovými stránkami", () => {
  const more = read("src/components/MoreScreen.tsx");
  const settings = read("src/components/SettingsScreen.tsx");
  // Duplicity 14. 12. 2026: témata nastavení žijí jen v Nastavení,
  // dokumenty a Co je nového jen ve Více.
  for (const title of ["Témata výuky", "Hlas předčítání", "Soukromí a data", "Aktualizace",
    "Zvuk a hovor", "Adresa a tahák", "Rodičovský PIN"]) {
    assert.ok(settings.includes(`title: "${title}"`), `Nastavení: chybí řádek „${title}“`);
    assert.ok(!more.includes(`title: "${title}"`), `Více: duplicita „${title}“`);
  }
  for (const title of ["Dokumenty a smlouvy", "Co je nového"]) {
    assert.ok(more.includes(`title: "${title}"`), `Více: chybí řádek „${title}“`);
  }
  for (const old of ["Zvuk a hlas", "Adresa a krizová karta", "PIN rodiče", "Podmínky a soukromí"]) {
    assert.ok(!more.includes(`title: "${old}"`), `Více: starý matoucí název „${old}“ tu pořád je`);
  }
  const app = read("src/App.tsx");
  // Duplicity 14. 12. 2026: Více vede jen na rozcestník Nastavení,
  // citlivé kategorie (topics, privacy) jsou uvnitř za PINem.
  assert.ok(app.includes('onSettings={() => setScreen({ name: "settings" })}'), "App: Více nevede na Nastavení");
  assert.ok(app.includes("parentUnlocked={isSessionUnlocked()}"), "App: citlivé kategorie za PINem");
});

test("UX 1.18.23: akce jsou sticky (průvodce, editor profilu, podmínky)", () => {
  const guide = read("src/components/ParentsGuide.tsx");
  assert.ok(guide.includes('position: "sticky"') && guide.includes("Další →"), "průvodce: Další není ve sticky liště");
  const editor = read("src/components/ProfileEditor.tsx");
  assert.ok(editor.includes('position: "sticky"') && editor.includes("Uložit profil"), "editor profilu: Uložit není sticky");
  const terms = read("src/components/TermsScreen.tsx");
  assert.ok(terms.includes("podminky.html"), "dokumenty: chybí odkaz na webové podmínky");
  assert.ok(terms.includes('className="menu-row"'), "podmínky: kategorie nejsou kompaktní řádky");
});

test("UX 1.18.23: vysvětlení pod rozbalením (statistiky, podnět, podpora, instalace, nápověda)", () => {
  assert.ok(read("src/components/StatsScreen.tsx").includes("Co se odesílá a jak se počítá"));
  const feedback = read("src/components/FeedbackScreen.tsx");
  assert.ok(feedback.includes("Jak dlouho podnět uchováváme"));
  assert.ok(feedback.includes("Schválené podněty od rodičů</summary>"), "schválené podněty nejsou pod rozbalením");
  const support = read("src/components/SupportScreen.tsx");
  assert.ok(
    support.indexOf("Podpora bankovním převodem") < support.indexOf("Proč podpořit</summary>"),
    "podpora: QR/platba není před vysvětlením Proč podpořit",
  );
  const install = read("src/components/InstallPwaScreen.tsx");
  assert.ok(install.includes("Android — Chrome</summary>") && install.includes("iPhone — Safari</summary>"));
  const start = read("src/components/help/HelpStart.tsx");
  assert.ok(start.includes("Jak hrát</summary>") && start.includes("Tísňová čísla</summary>"));
  const privacy = read("src/components/help/HelpPrivacy.tsx");
  assert.ok(privacy.includes("Anonymní statistiky</summary>") && privacy.includes("Rodičovský PIN</summary>"));
});

test("UX 1.18.23: Vzhled má vlastní barvy pod rozbalením, hlas volby vedle sebe", () => {
  const theme = read("src/components/ThemeSettings.tsx");
  assert.ok(theme.includes("Vlastní barvy</summary>"), "Vzhled: vlastní barvy nejsou pod rozbalením");
  assert.ok(
    theme.indexOf("Velikost textu") < theme.indexOf("Vlastní barvy</summary>"),
    "Vzhled: velikost textu není před vlastními barvami",
  );
  const voice = read("src/components/settings/SettingsVoice.tsx");
  assert.ok(voice.includes('className="row"'), "Hlas předčítání: volby nejsou v řadě vedle sebe");
});
