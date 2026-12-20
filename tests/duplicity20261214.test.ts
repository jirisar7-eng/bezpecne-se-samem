import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { translateSk } from "../src/lib/i18n";
const read = (p: string) => readFileSync(p, "utf8");

/** Duplicity 14. 12. 2026: nastavení jen jednou, každá funkce právě
 *  jednou cestou z rozcestníků, každá položka vlastní ikona. */

const SETTINGS_ITEMS = [
  "Témata výuky", "AI dispečer", "Jazyk", "Zvuk a hovor", "Hlas předčítání",
  "Klidný režim", "Vzhled a barvy", "Adresa a tahák", "Rodičovský PIN",
  "Soukromí a data", "Oprávnění zařízení", "Aktualizace",
];
const MORE_ITEMS = [
  "Písničky se Samem", "Vybarvování se Samem", "Pokrok a hvězdičky", "Nastavení",
  "Účet rodiče (Synthesis ID)", "Záznamy hovorů", "Profily dětí", "Přehled pokroku",
  "Vlastní situace", "Nápověda", "Linka bezpečí", "Podpora",
  "Dokumenty a smlouvy", "Co je nového", "Úvodní stránka",
  "Podnět pro nás", "Statistiky", "Kontakt",
];

function rowTitles(src: string): string[] {
  const groups = ["Zábava", "Moje věci", "Pro rodiče", "Pomoc a informace", "Komunita"];
  return [...src.matchAll(/title: "([^"]+)"/g)].map((m) => m[1]).filter((t) => !groups.includes(t));
}
function rowIcons(src: string): string[] {
  return [...src.matchAll(/icon: <(Icon\w+) /g)].map((m) => m[1]);
}

test("Více: jediná položka Nastavení, žádné rozbalené nastavení", () => {
  const more = read("src/components/MoreScreen.tsx");
  const titles = rowTitles(more);
  assert.deepEqual(titles, MORE_ITEMS);
  for (const item of SETTINGS_ITEMS) {
    assert.ok(!titles.includes(item), `Více nesmí opakovat nastavení „${item}“`);
  }
  // Hledání ve Více nastavení dál najde přes klíčová slova jediné položky.
  for (const kw of ["barvy", "pin", "adresa", "ai dispecer", "aktualizace"]) {
    assert.ok(more.includes(kw), `chybí klíčové slovo ${kw}`);
  }
});

test("Nastavení: všechny položky právě jednou, nic z Více se neopakuje", () => {
  const settings = read("src/components/SettingsScreen.tsx");
  const titles = rowTitles(settings);
  assert.deepEqual(titles, SETTINGS_ITEMS);
  for (const item of MORE_ITEMS.filter((x) => x !== "Nastavení")) {
    assert.ok(!titles.includes(item), `Nastavení nesmí opakovat „${item}“ z Více`);
  }
  for (const gone of ["Vlastní situace", "Profily", "Rodič a účet", "Co je nového", "Nápověda", "Podmínky užití", "Podpora", "Kontakt"]) {
    assert.ok(!settings.includes(`title: "${gone}"`), `duplicita „${gone}“ v nastavení`);
  }
});

test("Ikony: každá položka Více i Nastavení má vlastní ikonu", () => {
  for (const file of ["src/components/MoreScreen.tsx", "src/components/SettingsScreen.tsx"]) {
    const icons = rowIcons(read(file));
    assert.equal(new Set(icons).size, icons.length, `${file}: opakující se ikony ${icons}`);
  }
});

test("PIN: citlivé kategorie za PINem, běžné bez PINu", () => {
  const settings = read("src/components/SettingsScreen.tsx");
  for (const cat of ["vyuka", "ai", "rodina", "data"]) {
    assert.ok(settings.includes(`id: "${cat}"`) && settings.includes("sensitive: true"), cat);
  }
  assert.equal((settings.match(/sensitive: true/g) ?? []).length, 4);
  assert.ok(settings.includes("onRequirePin"));
  const app = read("src/App.tsx");
  assert.ok(app.includes("parentUnlocked={isSessionUnlocked()}"));
  assert.ok(app.includes("onRequirePin={(target) =>"), "PIN brána hubu i účtu");
  assert.ok(app.includes('target === "account"'), "chráněná část účtu vrací přes PIN do účtu");
  assert.ok(app.includes('onSettings={() => setScreen({ name: "settings" })}'));
});

test("SK texty nového rozcestníku", () => {
  assert.equal(translateSk("Hledat ve Více a nastavení"), "Hľadať vo Viac a nastaveniach");
  assert.equal(translateSk("za PINem"), "za PIN-om");
});
