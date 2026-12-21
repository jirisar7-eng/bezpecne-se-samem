import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Přesun tréninku z „Více" (1.18.4) a úklid Dalšího tréninku
 * (1.19.2, Jiří): kvíz „Nauč se svou adresu" je v Tréninku,
 * „Moje odznaky" patří do Profilů; obojí bez rodičovského PINu.
 */

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

test("1.18.4 trénink: kvíz ani odznaky nejsou ve Více", () => {
  const more = read("src/components/MoreScreen.tsx");
  assert.ok(!more.includes("Nauč se svou adresu"), "kvíz adresy je na Domově, ne ve Více");
  assert.ok(!more.includes("Moje odznaky"), "Více: „Moje odznaky“ tu pořád jsou");
  assert.ok(!more.includes('title: "Adresa a tahák"'), "Více: Adresa a tahák patří jen do Nastavení (duplicity 14. 12. 2026)");
  assert.ok(more.includes("onBadges"), "Více: chybí přesunutý pokrok");
  // Ve Více zůstaly věci pro rodiče.
  for (const item of ["Přehled pokroku"]) {
    assert.ok(more.includes(item), `Více: chybí rodičovská položka „${item}“`);
  }
  // Stažení APK a podpora jsou jen na prezentačním webu (1.18.8).
  assert.ok(!more.includes("Stáhnout aplikaci (APK)"), "Více: stažení APK tu pořád je");
  assert.ok(!more.includes("Podpořit vývoj"), "Více: podpora vývoje tu pořád je");
  assert.ok(!more.includes("onDownloadApk"), "Více: onDownloadApk tu pořád je");
  assert.ok(more.includes("onSupport"), "Více: chybí Podpora (přesunuta z Nastavení, duplicity 14. 12. 2026)");
  if (more.includes("onCustom")) {
    assert.ok(more.includes("Vlastní situace"), "Více: chybí vlastní situace (celá sekce je za PINem pro rodiče, P2 návrh)");
  }
});

test("trénink: kvíz v Dalším tréninku na Domově, odznaky v Profilech (1.19.2)", () => {
  const list = read("src/components/MoreTrainingSection.tsx");
  assert.ok(list.includes("Nauč se svou adresu"), "Další trénink: chybí karta kvízu");
  assert.ok(!list.includes("Moje odznaky"), "Další trénink: odznaky sem nepatří");
  assert.ok(list.includes("onAddress: () => void"), "Další trénink: sekce nemá onAddress");
  assert.ok(!list.includes("onBadges"), "Další trénink: sekce nemá mít onBadges");
  assert.ok(list.includes("IconPin"), "Další trénink: karta kvízu nemá tematickou SVG ikonu");
  const profiles = read("src/components/ProfilesScreen.tsx");
  assert.ok(profiles.includes("Moje odznaky"), "Profily: chybí odznaky");
  assert.ok(profiles.includes("onBadges"), "Profily: odznaky nejsou napojené");
  assert.ok(profiles.includes("IconStar"), "Profily: odznaky nemají SVG ikonu");
});

test("1.18.4 trénink: otevření kvízu a odznaků nevyžaduje PIN", () => {
  const app = read("src/App.tsx");
  assert.ok(
    app.includes('onAddress={() => setScreen({ name: "address" })}'),
    "App: kvíz z Tréninku nejde přímo (bez goParent/PINu)",
  );
  assert.ok(
    app.includes('onBadges={() => setScreen({ name: "badges" })}'),
    "App: odznaky z Profilů/Domova nejdou přímo (bez goParent/PINu)",
  );
  assert.ok(app.includes("parentUnlocked={isSessionUnlocked()}"), "App: citlivé kategorie nastavení za PINem");
  assert.ok(!app.includes('onBadges={() => goParent'), "App: odznaky pořád vedou přes PIN");
  // Spodní navigace: adresa ani odznaky už nejsou pod „Více" ani pod „Profily".
  assert.ok(!app.includes('screen.name === "address" ||'), "App: adresa je pořád v navTab pod Více");
  assert.ok(!app.includes('screen.name === "badges" ||'), "App: odznaky jsou pořád v navTab pod Profily");
});
