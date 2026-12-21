import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { translateSk } from "../src/lib/i18n";

const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "lib", "i18n.ts"))) as string;
const read = (p: string) => readFileSync(join(root, p), "utf8");

// Noční práce 16. 12. 2026, úkol A: SK popisky dolního menu
// a hlavní navigace. „Více → Viac" drží výslovná fráze v i18n
// (dřív jen slovník slov více → viac), audit našel hybridy
// „Hlavný menu", „Instalace aplikácia", „Stáhnout aplikáciu" aj.

test("SK dolní menu: všechny 4 popisky ze zdroje BottomNav", () => {
  const nav = read("src/components/BottomNav.tsx");
  const labels = [...nav.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(labels, ["Domov", "Můj tahák", "Profily", "Více"]);
  assert.deepEqual(labels.map(translateSk), ["Domov", "Môj ťahák", "Profily", "Viac"]);
  // Popisek sekce i odkazy na ni v průvodci/nápovědě.
  assert.equal(translateSk("Více"), "Viac");
  assert.equal(translateSk("Více pro rodiče"), "Viac pre rodičov");
  assert.equal(translateSk("Více → Nastavení"), "Viac → Nastavenia");
  assert.equal(translateSk("sekce Více"), "sekcia Viac");
  assert.equal(translateSk("v sekci Více"), "v sekcii Viac");
  assert.equal(translateSk("do sekce Více"), "do sekcie Viac");
  assert.equal(translateSk("ze sekce Více"), "zo sekcie Viac");
  // Delší fráze s „Více" se nesmí rozbít krátkou frází.
  assert.equal(translateSk("Více témat scénářů"), "Viac tém scenárov");
  assert.equal(translateSk("Hledat ve Více a nastavení"), "Hľadať vo Viac a nastaveniach");
});

test("SK hlavní navigace: aria popisky a hamburger", () => {
  const nav = read("src/components/BottomNav.tsx");
  assert.ok(nav.includes('aria-label="Hlavní menu"'), "aria dolního menu zmizelo ze zdroje");
  // Menu je ve slovenštině střední rod: hlavné, ne hlavný.
  assert.equal(translateSk("Hlavní menu"), "Hlavné menu");
  const app = read("src/App.tsx");
  assert.ok(app.includes('"Zavřít menu"') && app.includes('"Otevřít menu"'));
  assert.equal(translateSk("Menu"), "Menu");
  assert.equal(translateSk("Otevřít menu"), "Otvoriť menu");
  assert.equal(translateSk("Zavřít menu"), "Zatvoriť menu");
});

test("SK titulky obrazovek (SCREEN_TITLES) bez českých hybridů", () => {
  const app = read("src/App.tsx");
  const block = app.match(/const SCREEN_TITLES[^=]*= \{([^}]*)\}/);
  assert.ok(block, "SCREEN_TITLES v App.tsx nenalezeno");
  const titles = [...block[1].matchAll(/: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(titles.length >= 30, `málo titulků: ${titles.length}`);
  const expected: Record<string, string> = {
    "Úvod": "Úvod",
    "Instalace aplikace": "Inštalácia aplikácie",
    "Domov": "Domov",
    "Trénink tísňových hovorů": "Tréning tiesňových hovorov",
    "Více": "Viac",
    "Co je nového": "Čo je nové",
    "Nápověda": "Pomoc",
    "Nastavení": "Nastavenia",
    "Kdy volat které číslo": "Kedy volať ktoré číslo",
    "Písničky": "Pesničky",
    "Vybarvování": "Vyfarbovanie",
    "Linka bezpečí": "Linka detskej istoty",
    "Nauč se svou adresu": "Nauč sa svoju adresu",
    "Vlastní situace": "Vlastné situácie",
    "Úprava vlastní situace": "Úprava vlastnej situácie",
    "Číselník": "Číselník",
    "Tréninkový hovor": "Tréningový hovor",
    "Volný hovor": "Voľný hovor",
    "Záznamy hovorů": "Záznamy hovorov",
    "Výsledek tréninku": "Výsledok tréningu",
    "Můj tahák": "Môj ťahák",
    "Pro rodiče": "Pre rodičov",
    "Profily": "Profily",
    "Pokrok a hvězdičky": "Pokrok a hviezdičky",
    "Stáhnout aplikaci": "Stiahnuť aplikáciu",
    "Podpora": "Podpora",
    "Statistiky": "Štatistiky",
    "Podnět pro nás": "Podnet pre nás",
    "Kontakt": "Kontakt",
    "Podmínky užití": "Podmienky používania",
    "Úprava profilu": "Úprava profilu",
    "Najdi nebezpečí": "Nájdi nebezpečenstvo",
    "Rozhodovací příběhy": "Rozhodovacie príbehy",
    "Rozhodovací příběh": "Rozhodovací príbeh",
    "Sociální příběhy": "Sociálne príbehy",
    "Sociální příběh": "Sociálny príbeh",
    "Učení": "Učenie",
  };
  for (const title of titles) {
    assert.ok(title in expected, `nový titulek bez SK očekávání: ${title}`);
    assert.equal(translateSk(title), expected[title], title);
  }
  // Žádný titulek nesmí po překladu nést české hybridní tvary.
  for (const title of titles) {
    assert.ok(
      !/Hlavný|Instalace|Stáhnout|Výsledek|Vybarvování|vlastný situácia|Sociální|Statistiky|Učení/.test(
        translateSk(title),
      ),
      title,
    );
  }
});

test("SK popisky učení z Domova (dřív mrtvé klíče ve WORDS_SK)", () => {
  assert.equal(translateSk("Učení"), "Učenie");
  assert.equal(translateSk("Učení a zábava"), "Učenie a zábava");
  assert.equal(
    translateSk("Další učení, písničky, nápověda a nastavení"),
    "Ďalšie učenie, pesničky, pomoc a nastavenia",
  );
  assert.equal(
    translateSk("Další učení, nápověda a nastavení"),
    "Ďalšie učenie, pomoc a nastavenia",
  );
});
