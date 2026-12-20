import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { translateSk } from "../src/lib/i18n";
import { isParentProtectedScreen } from "../src/lib/navigationHistory";
import { GUIDE_STEPS } from "../src/data/parentsGuideSteps";
import type { Screen } from "../src/types";

const read = (p: string) => readFileSync(p, "utf8");

/**
 * Jednotná rodičovská sekce 1.20.8 (návrh 17. 12. 2026, revize
 * PIN bran 17. 12. 2026, rozhodnutí Jiřího 18. 12. 2026):
 * Sam je výchozí vzor s propracovanějším rozsahem, sjednocený je
 * jen společný základ — název účtu, názvy kategorií a PIN brány.
 */

test("1.20.8: účet se jmenuje Účet rodiče (Synthesis ID) CZ+SK", () => {
  const more = read("src/components/MoreScreen.tsx");
  assert.ok(more.includes('title: "Pro rodiče"'), "Více: skupina Pro rodiče");
  assert.ok(more.includes('title: "Účet rodiče (Synthesis ID)"'), "Více: název účtu");
  const account = read("src/components/settings/SettingsAccount.tsx");
  assert.ok(account.includes("Účet rodiče (Synthesis ID)"), "hub účtu: název");
  assert.ok(!account.includes("Rodič a účet"), "hub účtu: starý název pryč");
  assert.equal(translateSk("Účet rodiče (Synthesis ID)"), "Účet rodiča (Synthesis ID)");
  assert.equal(
    translateSk("Účet rodiče (Synthesis ID) — volitelný"),
    "Účet rodiča (Synthesis ID) — voliteľný",
  );
});

test("1.20.8: kategorie nastavení podle společného základu, citlivé za PINem", () => {
  const settings = read("src/components/SettingsScreen.tsx");
  const labels = [...settings.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(labels, [
    "Výuka", "Volání a AI", "Zvuk, jazyk a vzhled",
    "Dítě a rodina", "Zabezpečení a data", "Aplikace",
  ]);
  // PIN patří do Zabezpečení a data (společný základ), ne do Dítě a rodina.
  const dataCat = settings.slice(settings.indexOf('label: "Zabezpečení a data"'));
  assert.ok(dataCat.includes('title: "Rodičovský PIN"'), "PIN v Zabezpečení a data");
  assert.equal(translateSk("Zabezpečení a data — za PINem"), "Zabezpečenie a dáta — za PIN-om");
  assert.equal(translateSk("Zvuk, jazyk a vzhled"), "Zvuk, jazyk a vzhľad");
});

test("1.20.8: aktualizace vč. instalace bez PINu, texty to netvrdí jinak", () => {
  const updates = read("src/components/settings/SettingsUpdates.tsx");
  assert.ok(updates.includes("bez PINu"), "Aktualizace: text o bez PINu");
  assert.ok(!updates.includes("jen rodič tady za PINem"), "Aktualizace: staré tvrzení pryč");
  assert.ok(updates.includes("Play Protect"), "Aktualizace: Play Protect vysvětlený dál");
  const app = read("src/App.tsx");
  assert.ok(!app.includes("dítě ji nespouští"), "banner: staré tvrzení pryč");
  assert.ok(app.includes("Více → Nastavení → Aplikace"), "banner: cesta k aktualizaci");
  assert.ok(app.includes('onDownloadApk={() => setScreen({ name: "downloadApk" })}'),
    "stažení APK z nápovědy bez PINu");
});

test("1.20.8: revize PIN bran — průvodce, hub a soukromí bez zbytečného PINu", () => {
  const app = read("src/App.tsx");
  // 1. Průvodce: Zvuk a Vzhled přímo, citlivé cíle přes goParent.
  assert.ok(app.includes('target === "sound" || target === "appearance"'),
    "průvodce: běžné cíle bez PINu");
  // 3. Soukromí z úvodní stránky je jen informační text.
  assert.ok(app.includes('onPrivacy={() => setScreen({ name: "help", section: "privacy" })}'),
    "soukromí z úvodu bez PINu");
  // 2. Hub Nastavení bez sekce historie nezamyká; citlivé sekce ano.
  const hub = { name: "settings" } as Screen;
  assert.equal(isParentProtectedScreen(hub), false, "hub Nastavení bez PINu");
  for (const section of ["appearance", "sound", "voice", "language", "updates", "account"] as const) {
    assert.equal(isParentProtectedScreen({ name: "settings", section }), false, section);
  }
  for (const section of ["ai", "address", "privacy", "permissions", "topics"] as const) {
    assert.equal(isParentProtectedScreen({ name: "settings", section }), true, section);
  }
  // Přehled pokroku zatím za PINem (hraniční, čeká na rozhodnutí Jiřího).
  assert.equal(isParentProtectedScreen({ name: "parents" } as Screen), true);
  assert.ok(app.includes('onParents={() => goParent({ name: "parents" })}'),
    "Přehled pokroku dál přes PIN");
});

test("1.20.8: texty průvodce popisují PIN podle skutečnosti CZ+SK", () => {
  const pin = GUIDE_STEPS.find((s) => s.id === "pin");
  assert.ok(pin, "krok PIN existuje");
  assert.ok(pin.intro.includes("jen citlivé věci"), "intro: jen citlivé věci");
  assert.ok(!pin.intro.includes("zamykají sekci"), "intro: staré tvrzení pryč");
  const all = [pin.intro, ...pin.points.map((p) => p.text), pin.where].join(" ");
  assert.ok(!all.includes("prvním vstupu do „Více“"), "nastavení PINu není při vstupu do Více");
  assert.ok(translateSk(pin.intro).includes("len citlivé veci pre rodičov"), "SK intro");
  const appearance = GUIDE_STEPS.find((s) => s.id === "appearance");
  assert.equal(appearance?.title, "Vzhled a barvy");
});
