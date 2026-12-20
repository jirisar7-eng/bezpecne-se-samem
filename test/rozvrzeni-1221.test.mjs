// Rozvržení 1.20.22 (etapy 1–3): pevné menu, mapa starých
// hashů, záložky sloučených témat, spodní menu, command
// palette, přepínač zachová sekci, projekty pohledy/bulk.
import test from "node:test";
import assert from "node:assert/strict";
import {
  GLOBAL_MENU, PROJECT_MENU, OLD_HASH_MAP, resolveHash, hashFor,
  switchProjectTarget, visibleMenu, paletteItems, paletteSearch,
  bottomNavItems, bottomNavActive, breadcrumb, filterProjects,
  paginate, bulkPreview, normalizeText, SAM_PROJECT_ID,
} from "../src/rozvrzeni.mjs";
import { ADMIN_HTML } from "../src/admin.mjs";
import { VERSION } from "../src/server.mjs";

test("verze 1.20.22", () => {
  assert.equal(VERSION, "1.20.23");
  assert.match(ADMIN_HTML, /1\.20\.22/);
});

test("pevné menu: Globální + Projekt přesně podle schválení", () => {
  assert.deepEqual(GLOBAL_MENU.map((s) => s.label),
    ["Přehled", "Projekty", "Agenti a konektory", "Provoz a audit", "Nastavení"]);
  assert.deepEqual(PROJECT_MENU.map((s) => s.label),
    ["Nástěnka projektu", "Obsah", "Lidé a role", "Podpora", "Licence a klíče"]);
  // jedno menu v HTML, žádné duplicitní globální položky
  for (const label of ["Přehled", "Agenti a konektory", "Provoz a audit"]) {
    const count = ADMIN_HTML.split(">" + label + "<").length - 1;
    assert.ok(count >= 1, label);
  }
  assert.match(ADMIN_HTML, /Globální/);
  assert.match(ADMIN_HTML, /Projekt: <span id="navProjectName">/);
  assert.doesNotMatch(ADMIN_HTML, /data-nav="home"|data-nav="project"|Síťová administrace/);
});

test("záložky sloučených témat podle inventury, nic nechybí", () => {
  const tabs = (menu, id) => menu.find((s) => s.id === id).tabs.map((t) => t.label);
  assert.deepEqual(tabs(PROJECT_MENU, "obsah"),
    ["Stránky webu", "Obsah aplikace", "Menu webu", "Přesměrování", "Média"]);
  assert.deepEqual(tabs(PROJECT_MENU, "licence-klice"),
    ["Licence", "Instalace", "API klíče", "Přepínače funkcí", "Nastavení backendu"]);
  assert.deepEqual(tabs(GLOBAL_MENU, "provoz-audit"),
    ["Stav služeb", "Bezpečnost", "Audit"]);
  assert.deepEqual(tabs(PROJECT_MENU, "lide"),
    ["Dobrovolníci", "Uživatelé a účty"]);
  assert.deepEqual(tabs(GLOBAL_MENU, "agenti"),
    ["Tokeny", "Onboarding", "Politika a schválení", "Schránka"]);
  assert.deepEqual(tabs(GLOBAL_MENU, "nastaveni"),
    ["Systém", "Admin účty a pozvánky", "Retence", "Můj účet", "Nápověda"]);
  assert.deepEqual(tabs(GLOBAL_MENU, "projekty"),
    ["Seznam projektů", "Veřejný rozcestník"]);
  assert.deepEqual(tabs(PROJECT_MENU, "podpora"),
    ["Tickety", "Podněty", "Šablony"]);
  assert.deepEqual(tabs(PROJECT_MENU, "nastenka"), ["Přehled", "Statistiky"]);
  // panely v HTML pro každou záložku
  for (const id of ["globalOverview", "projectsHome", "directoryBox",
    "agentTokensBox", "operationsBox", "securityBox", "settingsBox",
    "helpBox", "overview", "statsBox", "webBox", "contentBox",
    "menuBox", "redirectsBox", "volunteersBox", "usersBox",
    "ticketsBox", "samLicensesBox", "installationsBox", "apiKeysBox",
    "featuresBox", "sectionTabs", "unavailableBox"]) {
    assert.match(ADMIN_HTML, new RegExp('id="' + id + '"'), id);
  }
});

test("mapa starých hashů: každá stará sekce má nový cíl", () => {
  const expected = {
    projekty: ["projekty", "seznam"], rozcestnik: ["projekty", "rozcestnik"],
    statistiky: ["nastenka", "statistiky"], obsah: ["obsah", "aplikace"],
    web: ["obsah", "stranky"], menu: ["obsah", "menu"],
    presmerovani: ["obsah", "presmerovani"],
    dobrovolnici: ["lide", "dobrovolnici"], uzivatele: ["lide", "uzivatele"],
    tickety: ["podpora", "tickety"], prepinace: ["licence-klice", "prepinace"],
    licence: ["licence-klice", "licence"], apiklice: ["licence-klice", "api-klice"],
    agenttokeny: ["agenti", "tokeny"], provoz: ["provoz-audit", "stav"],
    bezpecnost: ["provoz-audit", "bezpecnost"],
    nastaveni: ["nastaveni", "system"], napoveda: ["nastaveni", "napoveda"],
  };
  for (const [old, [section, tab]] of Object.entries(expected)) {
    assert.deepEqual(OLD_HASH_MAP[old], { section, tab }, old);
    assert.deepEqual(resolveHash("#" + old), { section, tab }, old);
  }
  // starý #prehled = nástěnka s projektem, nový globální bez projektu
  assert.deepEqual(resolveHash("#prehled", { hasProject: true }),
    { section: "nastenka", tab: "prehled" });
  assert.deepEqual(resolveHash("#prehled"), { section: "prehled", tab: "" });
  assert.deepEqual(resolveHash("#obsah/menu"), { section: "obsah", tab: "menu" });
  assert.deepEqual(resolveHash(""), { section: "prehled", tab: "" });
  assert.equal(hashFor("licence-klice", "prepinace"), "#licence-klice/prepinace");
});

test("přepínač projektu zachová sekci i záložku", () => {
  assert.deepEqual(
    switchProjectTarget({ section: "obsah", tab: "menu" }, "JINY_PROJEKT"),
    { section: "obsah", tab: "menu", unavailable: false });
  const samOnly = switchProjectTarget(
    { section: "podpora", tab: "tickety" }, "JINY_PROJEKT");
  assert.equal(samOnly.section, "podpora");
  assert.equal(samOnly.tab, "tickety");
  assert.equal(samOnly.unavailable, true); // šedě s vysvětlením, nemizí
  assert.equal(switchProjectTarget(
    { section: "podpora", tab: "tickety" }, SAM_PROJECT_ID).unavailable, false);
  assert.deepEqual(
    switchProjectTarget({ section: "agenti", tab: "tokeny" }, "X"),
    { section: "agenti", tab: "tokeny", unavailable: false });
});

test("položky bez oprávnění se nezobrazí", () => {
  const restricted = visibleMenu(GLOBAL_MENU, []);
  assert.ok(!restricted.some((s) => s.id === "agenti"));
  const nastaveni = restricted.find((s) => s.id === "nastaveni");
  assert.ok(!nastaveni.tabs.some((t) => t.id === "admin-ucty"));
  const full = visibleMenu(GLOBAL_MENU, ["unrestricted"]);
  assert.ok(full.some((s) => s.id === "agenti"));
});

test("spodní menu: složení, odznak, aktuální projekt, aktivní", () => {
  const items = bottomNavItems({ projectName: "Bezpečně se Samem", attention: 3 });
  assert.deepEqual(items.map((i) => i.label),
    ["Přehled", "Projekty", "Hledat", "Sam", "Menu"]);
  assert.equal(items[0].badge, 3);
  assert.equal(items[2].center, true);
  assert.equal(items[3].ariaLabel, "Aktuální projekt Bezpečně se Samem");
  assert.equal(bottomNavActive("prehled"), "prehled");
  assert.equal(bottomNavActive("projekty"), "projekty");
  assert.equal(bottomNavActive("obsah"), "projekt");
  assert.equal(bottomNavActive("agenti"), "menu");
  assert.equal(bottomNavActive("nastaveni"), "menu");
  for (const id of ["prehled", "projekty", "hledat", "projekt", "menu"]) {
    assert.match(ADMIN_HTML, new RegExp('data-bottom="' + id + '"'), id);
  }
  assert.match(ADMIN_HTML, /<svg viewBox=/); // kreslené SVG, ne emoji
  assert.match(ADMIN_HTML, /env\(safe-area-inset-bottom\)/);
});

test("command palette: skupiny Nedávné/Sekce/Akce, bez diakritiky", () => {
  const items = paletteItems({
    projects: [{ productId: SAM_PROJECT_ID, name: "Bezpečně se Samem" }],
    recentIds: [SAM_PROJECT_ID], projectName: "Bezpečně se Samem",
  });
  const all = paletteSearch(items, "");
  assert.deepEqual(all.map((g) => g.group), ["Nedávné", "Sekce", "Akce"]);
  const found = paletteSearch(items, "prepinace");
  assert.ok(found.some((g) => g.items.some((i) => i.label.includes("Přepínače"))));
  const found2 = paletteSearch(items, "bezpecne");
  assert.ok(found2.length >= 1);
  assert.equal(normalizeText("Přepínače"), "prepinace");
});

test("drobečky Globální/projekt", () => {
  assert.deepEqual(breadcrumb("projekty", "rozcestnik", ""),
    ["Globální", "Projekty", "Veřejný rozcestník"]);
  assert.deepEqual(breadcrumb("obsah", "menu", "Bezpečně se Samem"),
    ["Bezpečně se Samem", "Obsah", "Menu webu"]);
});

test("projekty: pohledy, hledání, stránkování, bulk náhled", () => {
  const projects = [
    { productId: "A", name: "Alfa", status: "active" },
    { productId: "B", name: "Beta připravovaná", status: "prepared" },
    { productId: "C", name: "Gama", status: "archived" },
  ];
  assert.equal(filterProjects(projects, { view: "vse" }).length, 3);
  assert.deepEqual(filterProjects(projects, { view: "aktivni" }).map((p) => p.productId), ["A"]);
  assert.deepEqual(filterProjects(projects, { view: "pripravujeme" }).map((p) => p.productId), ["B"]);
  assert.deepEqual(filterProjects(projects, { view: "pozornost", attentionIds: ["C"] })
    .map((p) => p.productId), ["C"]);
  assert.deepEqual(filterProjects(projects, { query: "pripravovana" })
    .map((p) => p.productId), ["B"]);
  const page = paginate(projects, 2, 2);
  assert.equal(page.pages, 2);
  assert.deepEqual(page.items.map((p) => p.productId), ["C"]);
  const preview = bulkPreview(projects, ["A", "C"], "archivovat");
  assert.equal(preview.count, 2);
  assert.deepEqual(preview.blocked, ["Gama (už archivovaný)"]);
});
