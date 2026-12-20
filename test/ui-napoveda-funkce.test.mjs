// Mobilní UI/UX + detailní nápověda + další funkce
// (Jiří 16. 12. 2026 22:51–22:52): štíhlá lišta, kompaktní
// karty, chipy, paleta, nápověda, oblíbené/nedávné, připojení.
import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN_CSS, ADMIN_HTML } from "../src/admin.mjs";
import { HELP_TOPICS, CHANGELOG } from "../src/help.mjs";

test("mobil: štíhlá lišta, obsah nahoře, spodní navigace max 5", () => {
  // QA 17. 12. 00:30: popisky lišty jsou na mobilu vidět jako
  // malé titulky pod ikonou (dřív skryté, ikony nesrozumitelné).
  assert.ok(ADMIN_CSS.includes(".adminbar .btnlabel{display:block;font-size:.68rem"));
  assert.ok(ADMIN_CSS.includes(".adminbar .projectbar{display:none"));
  assert.ok(ADMIN_CSS.includes("env(safe-area-inset-top)"));
  assert.ok(ADMIN_CSS.includes("min-height:56px"), "spodní navigace cíl");
  assert.ok(ADMIN_CSS.includes(".bottomnav button{min-height:56px"));
  // U Sama už není Web ve spodní navigaci (bylo 6 položek).
  const bottom = ADMIN_HTML.split('class="bottomnav"')[1].split("</nav>")[0];
  assert.ok(!bottom.includes('data-category="web"'), "Web patří do Menu");
  for (const id of ["prehled", "projekty", "hledat", "projekt", "menu"]) {
    assert.ok(bottom.includes(`data-bottom="${id}"`), id);
  }
  assert.ok(bottom.includes('id="bottomProjectLabel"'));
  assert.ok(ADMIN_HTML.includes('id="searchToggle"'));
  assert.ok(ADMIN_HTML.includes('id="helpBtn"'));
});

test("projekty: chipy filtru, oblíbené, nedávné, stav připojení", () => {
  for (const chip of ["favorite", "recent", "active", "prepared", "archived"]) {
    assert.ok(ADMIN_HTML.includes(`data-status-chip="${chip}"`), chip);
  }
  assert.ok(ADMIN_HTML.includes("synthesis-control-favorites"));
  assert.ok(ADMIN_HTML.includes("synthesis-control-recent"));
  assert.ok(ADMIN_HTML.includes("function connectionState"));
  assert.ok(ADMIN_HTML.includes("bez připojení"));
  assert.ok(ADMIN_CSS.includes("-webkit-line-clamp:2"), "popis karty ořezaný");
  assert.ok(ADMIN_CSS.includes(".badge.active"));
});

test("API klíče: scope chipy místo volného textu, sticky akce", () => {
  assert.ok(ADMIN_HTML.includes('id="apiKeyScopeChips"'));
  assert.ok(!ADMIN_HTML.includes('id="apiKeyScopes"'), "volný text scopes pryč");
  assert.ok(ADMIN_HTML.includes("API_KEY_SCOPE_LIST"));
  assert.ok(ADMIN_CSS.includes(".scopechip:has(input:checked)"));
  assert.ok(ADMIN_CSS.includes(".formactions{position:sticky"));
  assert.ok(ADMIN_HTML.includes('data-help-topic="pripojeni-api-klic"'));
});

test("nápověda: sekce, hledání, témata, changelog, předvolby", () => {
  assert.ok(ADMIN_HTML.includes('data-section="napoveda"'));
  assert.ok(ADMIN_HTML.includes('id="helpSearch"'));
  assert.ok(ADMIN_HTML.includes('id="themePref"'));
  assert.ok(ADMIN_HTML.includes('id="densityPref"'));
  assert.ok(ADMIN_HTML.includes('id="changelogBox"'));
  assert.ok(HELP_TOPICS.length >= 16, "aspoň 16 témat");
  const ids = HELP_TOPICS.map((t) => t.id);
  for (const id of ["zaciname", "projekty-stavy", "pripojeni-api-klic",
    "api-klice", "prepinace", "licence", "uzivatele-rbac", "obsah",
    "podpora", "statistiky", "audit", "provoz", "bezpecnost-identity",
    "caste-problemy", "slovnicek", "zkratky"]) {
    assert.ok(ids.includes(id), id);
  }
  const all = JSON.stringify(HELP_TOPICS);
  assert.ok(all.includes("připravované"), "backlog označený");
  assert.ok(!/syn_(prod|test)_/.test(all), "žádné hodnoty klíčů v nápovědě");
  assert.equal(CHANGELOG[0].version, "1.20.23");
});

test("příkazová paleta: projekty, sekce, akce, nápověda, zkratky", () => {
  assert.ok(ADMIN_HTML.includes('id="commandPalette"'));
  assert.ok(ADMIN_HTML.includes('id="paletteSearch"'));
  assert.ok(ADMIN_HTML.includes("function paletteEntries"));
  assert.ok(ADMIN_HTML.includes('"project:" + prod.productId'));
  assert.ok(ADMIN_HTML.includes('"help:" + t.id'));
  assert.ok(ADMIN_HTML.includes('ev.ctrlKey || ev.metaKey'));
  assert.ok(ADMIN_HTML.includes("function openPalette"));
});

test("nástěnka: pozornost nahoře a rychlé akce", () => {
  assert.ok(ADMIN_HTML.includes('id="overviewAttention"'));
  assert.ok(ADMIN_HTML.includes('id="quickActions"'));
  assert.ok(ADMIN_HTML.includes("function renderQuickActions"));
  assert.ok(ADMIN_HTML.includes("function renderOverviewAttention"));
  assert.ok(ADMIN_HTML.includes("API klíč bez použití přes 30 dní"));
});
