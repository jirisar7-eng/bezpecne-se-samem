/** Role a funkce na webu generované z RBAC (15. 12. 2026). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { VOLUNTEER_PERMISSIONS } from "./server/volunteerAdmin.mjs";
import { TASK_AREAS } from "./server/volunteerWork.mjs";
import { PRESENTATION_COPIES, VOLUNTEER_AREAS, applyRolesSection, renderRolesSection } from "./scripts/generate-volunteer-roles-web.mjs";
import { SOFIE_EDITOR_PERMISSIONS } from "./scripts/sofie-editor-access.mjs";

test("sekce administrátorů obsahuje všechny role vč. Sofie a funkce z RBAC", () => {
  const html = renderRolesSection("cs");
  for (const name of ["Admin", "Moderátor", "Editor", "Reviewer", "Dobrovolník", "Sofie redaktorka"]) {
    assert.ok(html.includes(`<h3>${name}</h3>`), name);
  }
  // Editor v RBAC nepublikuje vlastní a nemá web.content.write:
  // stránka nesmí tvrdit opak, funkce jdou z katalogu.
  assert.ok(html.includes("Web — schvalovat a publikovat obsah"));
  assert.ok(!SOFIE_EDITOR_PERMISSIONS.includes("web.content.publish"));
  assert.equal(VOLUNTEER_PERMISSIONS.admin.length, 27);
});

test("role dobrovolníků = šest oblastí, úkoly mají stejné oblasti", () => {
  assert.equal(VOLUNTEER_AREAS.length, 6);
  for (const area of ["odborna-revize", "pedagogika", "vyvoj", "komunita", "testovani", "preklady"]) {
    assert.ok(TASK_AREAS.includes(area), area);
  }
  const sk = renderRolesSection("sk");
  assert.ok(sk.includes("Roly administrátorov a ich funkcie"));
  assert.ok(sk.includes("Špeciálna pedagogika a psychológia"));
});

test("všechny kopie prezentace CZ+SK mají vygenerovanou sekci, idempotentně", () => {
  for (const copy of PRESENTATION_COPIES) {
    for (const [lang, rel] of [["cs", "dobrovolnici.html"], ["sk", join("sk", "dobrovolnici.html")]]) {
      const html = readFileSync(join(copy, rel), "utf8");
      assert.ok(html.includes("<!-- role-funkce:start -->"), `${copy}/${rel}`);
      assert.equal(applyRolesSection(html, lang), html);
    }
  }
});
