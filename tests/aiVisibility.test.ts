import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { CHANGELOG } from "../src/data/changelog";

/**
 * Zviditelnění AI dispečera (1.15.1) — statické kontroly nad zdroji.
 *
 * Běží přes `npm test` (run-tests.mjs bundluje esbuildem a pouští
 * `node --test` z kořene projektu). Chování v prohlížeči (kliknutí
 * z menu Více a z landingu do Nastavení/AI, box v nápovědě, pole
 * na klíč a test připojení) ověřuje `scripts/jsdom-check.mjs`
 * nad skutečným buildem.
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

test("1.15.1: verze 1.15.1 beta v changelogu (předchozí verze)", () => {
  const entry1151 = CHANGELOG.find((e) => e.version.startsWith("1.15.1"));
  assert.ok(entry1151, "changelog nemá záznam 1.15.1");
  assert.ok(
    entry1151.changes[0].includes("AI dispečer (Gemini) je teď vidět"),
    "changelog 1.15.1 nepopisuje zviditelnění AI dispečera",
  );
  assert.ok(read("CHANGELOG.md").includes("## 1.15.1 beta"), "CHANGELOG.md nemá 1.15.1 beta");
});

test("1.15.1: menu Více má přímou položku AI dispečer", () => {
  const more = read("src/components/MoreScreen.tsx");
  assert.ok(more.includes("ai dispecer"), "Více: hledání nenajde AI dispečera v Nastavení");
  assert.ok(!more.includes("AI dispečer (Gemini)"), "Více: AI dispečer se nesmí tvářit jako Gemini");
  // Duplicity 14. 12. 2026: AI dispečer je jen v Nastavení; ve Více je
  // stav AI v podtitulku jediné položky Nastavení a hledání ho najde.
  assert.ok(
    more.includes("aiEnabled") && more.includes("zapnuto") && more.includes("ai dispecer"),
    "Více: chybí stav AI v položce Nastavení",
  );
  assert.ok(more.includes("onSettings"), "Více: chybí jediná položka Nastavení (duplicity 14. 12. 2026)");
});

test("1.15.1: landing odkazuje na AI nastavení (1.15.5: na stránce Pro rodiče)", () => {
  const info = read("src/components/LandingInfo.tsx");
  assert.ok(
    info.includes("AI dispečer — živé odpovědi dispečera (Groq a Cloudflare zdarma)"),
    "landing: chybí zmínka o AI dispečerovi",
  );
  assert.ok(info.includes("Jak získat klíč"), "landing: chybí odkaz Jak získat klíč");
  assert.ok(info.includes("onAiSettings"), "landing: chybí prop onAiSettings");
  const landing = read("src/components/LandingScreen.tsx");
  assert.ok(landing.includes("onAiSettings"), "landing: chybí prop onAiSettings");
  assert.ok(landing.includes("Pro rodiče"), "landing: chybí upoutávka Pro rodiče");
});

test("1.15.1: nápověda má box a kotvy na AI sekce (1.15.5: kategorie AI dispečer)", () => {
  const ai = read("src/components/help/HelpAi.tsx");
  assert.ok(
    ai.includes("AI dispečer (Groq, Cloudflare a další)"),
    "nápověda: chybí box o AI dispečerovi",
  );
  assert.ok(ai.includes('id="gemini-key-guide"'), "nápověda: chybí id návodu na klíč");
  assert.ok(ai.includes('id="ai-dispecer-help"'), "nápověda: chybí id AI sekce");
  assert.ok(ai.includes("onAiSettings"), "nápověda: chybí prop onAiSettings");
  const help = read("src/components/HelpScreen.tsx");
  assert.ok(help.includes("initialSection"), "nápověda: chybí prop initialSection");
  assert.ok(help.includes('"gemini-key"'), "nápověda: přímý vstup na klíč nevede do kategorie AI");
});

test("1.15.1: nastavení má AI podstránku se stavem (1.15.5: první položka rozcestníku)", () => {
  const providerPage = read("src/components/settings/ai/SettingsAiProvider.tsx");
  assert.ok(providerPage.includes("onHelp(HELP_SECTION[activeProvider])"), "nastavení: odkaz na klíč nevede na návod");
  const ai = read("src/components/settings/SettingsAi.tsx");
  assert.ok(ai.includes("Stav:"), "nastavení: chybí řádek se stavem AI");
  assert.ok(ai.includes("vložen"), "nastavení: stav neukazuje, zda je klíč vložen");
  // AI je první položka rozcestníku nastavení — hned na očích.
  const hub = read("src/components/SettingsScreen.tsx");
  assert.ok(hub.includes("initialSection"), "nastavení: chybí prop initialSection");
  assert.ok(hub.indexOf("AI dispečer") < hub.indexOf("Adresa a tahák"), "AI není první položka rozcestníku");
  assert.ok(hub.includes('page: "ai"'), "nastavení: rozcestník nevede na AI podstránku");
});

test("1.15.1: App propojuje přímé vstupy do AI sekcí", () => {
  const app = read("src/App.tsx");
  assert.ok(app.includes('section: "ai"'), "App: nikde se neotevírá nastavení na sekci AI");
  assert.ok(app.includes("initialSection={screen.section}"), "App: section se nepředává do obrazovek");
  assert.ok(app.includes("onAiSettings"), "App: onAiSettings není zapojený");
  const types = read("src/types.ts");
  assert.ok(types.includes('section?: "ai"'), "types: settings nemá section ai");
  assert.ok(types.includes('section?: "gemini-key"'), "types: help nemá section gemini-key");
});

test("1.15.1: v nových textech není žádný tel: odkaz", () => {
  for (const p of [
    "src/components/MoreScreen.tsx",
    "src/components/LandingScreen.tsx",
    "src/components/HelpScreen.tsx",
    "src/components/SettingsScreen.tsx",
  ]) {
    assert.ok(!read(p).includes("tel:"), `${p}: obsahuje tel:`);
  }
});
