import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { translateSk } from "../src/lib/i18n";
const read = (p: string) => readFileSync(p, "utf8");

test("Domov: kompaktní mřížka 2 sloupců, bez duplicit, odlišné ikony", () => {
  const home = read("src/components/HomeScreen.tsx");
  assert.ok(!home.includes("menu-row"), "Domov nesmí míchat menu-row a dlaždice");
  assert.ok(!home.includes("path-card"), "Domov už není seznam plnošířkových karet");
  // Tři sekce: učení (moduly v mřížce), bezpečí, příběhy/moje věci.
  assert.equal((home.match(/className="home-section"/g) ?? []).length, 3);
  assert.ok(home.includes("home-section-meta"), "profil/režim patří do nadpisu sekce");
  // Moduly přímo v mřížce, doporučený jen štítkem na svém místě —
  // žádná samostatná karta pokračování ani duplicitní seznam.
  assert.ok(home.includes("modules.map"), "moduly se vykreslují jako dlaždice mřížky");
  assert.ok(home.includes("home-tile-badge"), "doporučený modul má štítek Pokračovat");
  assert.ok(!home.includes("home-continue-card"), "samostatná karta pokračování je duplicita");
  assert.ok(
    !home.includes("Co řeknu dispečerovi, domov, pocity"),
    "přehled modulů nesmí znovu vyjmenovávat moduly (duplicita První věty)",
  );
  // Můj tahák a Více jsou ve spodní navigaci, ne jako karty Domova.
  assert.ok(!home.includes(">Můj tahák<"), "tahák je ve spodní navigaci");
  assert.ok(!home.includes("home-section-more"), "karta Více je duplicita spodní navigace");
  // Odlišné ikony: moduly přes ModuleIcon, ostatní každá jiná.
  assert.ok(home.includes("ModuleIcon"), "moduly mají vlastní ikony podle id");
  for (const icon of ["IconShield", "IconMic", "IconSearch", "IconBranch", "IconChat", "IconPin", "IconStar", "IconBook"]) {
    assert.equal((home.match(new RegExp(`<${icon} `, "g")) ?? []).length, 1, `${icon} se na Domově opakuje`);
  }
  const css = read("src/styles.css");
  // Mřížka 2 sloupců na mobilu, dlaždice min. 104 px, text min. 17 px.
  assert.match(css, /\.home-grid \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); gap: 8px; \}/);
  assert.match(css, /\.home-tile \{[\s\S]*?min-height: 96px;/);
  assert.match(css, /\.home-tile-title \{[\s\S]*?font-size: max\(17px, var\(--font-base\)\);/);
  // Krátké hero.
  assert.match(css, /\.home-hero \{ padding: 8px 14px; gap: 10px; \}/);
  assert.ok(home.includes("SamMascot width={48}"), "hero Sam je menší");
  // SK texty nového Domova.
  assert.equal(translateSk("Příběhy a moje věci"), "Príbehy a moje veci");
  assert.equal(translateSk("Všechny světy a témata"), "Všetky svety a témy");
  assert.equal(
    translateSk("Učíme se bezpečí a nové věci. Krok za krokem."),
    "Učíme sa bezpečie a nové veci. Krok za krokom.",
  );
});

test("Souhlasný banner: nad spodní navigací, obsah má rezervu podle výšky", () => {
  const css = read("src/styles.css");
  assert.match(
    css,
    /\.cookie-banner \{\n  position: fixed;[\s\S]*?bottom: calc\(var\(--bottom-nav-clearance, 78px\) \+ 12px\);/,
  );
  assert.ok(!css.includes("bottom: 12px;\n  z-index: 60;"), "banner nesmí sedět přes navigaci");
  assert.match(
    css,
    /body\.has-cookie-banner \.wrap:not\(\.wrap-training\) \{\n  padding-bottom: calc\(var\(--bottom-nav-clearance, 78px\) \+ var\(--cookie-banner-height, 200px\) \+ 28px\);/,
  );
  assert.match(css, /html:has\(body\.has-cookie-banner\) \{/);
  const banner = read("src/components/CookieBanner.tsx");
  assert.ok(banner.includes("has-cookie-banner"), "banner označuje stránku rezervou");
  assert.ok(banner.includes("ResizeObserver"), "rezerva se měří podle skutečné výšky");
  assert.ok(banner.includes("--cookie-banner-height"));
});

test("Více: řádky seskupené do karty skupiny, jednotné ikony, clearance dole", () => {
  const more = read("src/components/MoreScreen.tsx");
  assert.ok(more.includes('className="more-screen"'));
  assert.ok(more.includes('className="more-groups"'));
  assert.ok(!more.includes("size={22}") && !more.includes("size={24}"), "ikony Více mají jednotnou velikost");
  const css = read("src/styles.css");
  assert.match(css, /\.more-group \{ background: var\(--surface\); border: 1px solid var\(--border\); border-radius: 18px; overflow: hidden;/);
  assert.match(css, /\.more-screen \.menu-row \{ min-height: 48px; margin-bottom: 0;/);
  assert.match(css, /\.more-group \.menu-row:not\(:last-child\) \{ border-bottom: 1px solid var\(--border\); \}/);
  assert.match(css, /\.more-screen \.menu-row \.menu-ico \{ width: 36px; height: 36px;/);
  // Spodní clearance: wrap drží výšku navigace + vzduch, Více vlastní odsazení.
  assert.match(css, /\.wrap \{[^}]*padding-bottom: calc\(var\(--bottom-nav-clearance, 78px\) \+ 16px\)/);
  assert.match(css, /\.more-screen \{ padding-bottom: 12px; \}/);
});
