// Lista a vyber projektu 1.20.22 (Jiri 18. 12. 2026 19:08):
// stihla admin lista, karty projektu bez vybraneho projektu,
// menu bez "tento projekt nema", zalozky jen v levem menu.
import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN_HTML, ADMIN_CSS } from "../src/admin.mjs";
import { VERSION } from "../src/server.mjs";
import { CHANGELOG } from "../src/help.mjs";

test("verze 1.20.22", () => {
  assert.equal(VERSION, "1.20.23");
  assert.match(ADMIN_HTML, /Administrace · 1\.20\.22/);
  assert.equal(CHANGELOG[0].version, "1.20.23");
});

test("stihla lista: jeden radek, ikony, drobny text pod ni", () => {
  assert.match(ADMIN_CSS, /\.panel\.adminbar\{background:transparent/);
  assert.match(ADMIN_CSS, /\.adminbar \.accountbar\{background:#1d2327/);
  assert.match(ADMIN_CSS, /\.adminbar \.btnlabel\{display:none\}/);
  // Napoveda i Obnovit v nabidce uctu
  assert.match(ADMIN_HTML, /data-account-action="napoveda"/);
  assert.match(ADMIN_HTML, /data-account-action="obnovit"/);
  // prepinac projektu, hledani, oznameni, ucet zustavaji
  for (const id of ["projectSwitcherBtn", "searchToggle",
    "notificationsBtn", "accountBtn", "helpBtn", "refresh"]) {
    assert.match(ADMIN_HTML, new RegExp('id="' + id + '"'), id);
  }
});

test("bez projektu: karty projektu primo na strance", () => {
  assert.match(ADMIN_HTML, /id="unavailableProjects"/);
  assert.match(ADMIN_HTML, /Klikněte na projekt a sekce se otevře rovnou v něm/);
  assert.match(ADMIN_HTML, /openProject\(p\.productId\)/);
  // slepa ulicka s tlacitkem na nastenku bez projektu zmizela
  assert.doesNotMatch(ADMIN_HTML, /nejdřív vyberte projekt/);
  // posledni projekt se pamatuje
  assert.match(ADMIN_HTML, /synthesis-control-project/);
});

test("menu bez projektu nepise 'tento projekt nema'", () => {
  assert.doesNotMatch(ADMIN_CSS,
    /\.catnav button\.greyed::after\{content:" — tento projekt nemá"/);
  assert.match(ADMIN_CSS,
    /\.catnav button\.subitem\.greyed::after\{content:" — tento projekt nemá"/);
  assert.doesNotMatch(ADMIN_HTML,
    /else if \(!isGlobalSection\(sec\) && !inProject\) grey = true/);
});

test("zalozky jen v levem menu, nahore se neopakuji", () => {
  assert.match(ADMIN_HTML, /zalozky jsou jen v levem menu/);
  assert.match(ADMIN_HTML, /id="sectionTabs"/);
});
