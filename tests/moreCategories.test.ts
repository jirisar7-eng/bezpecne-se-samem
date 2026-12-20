import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("Více: kategorie Zábava/Moje věci/rodiče/Pomoc/Komunita, nastavení jen jedna položka", () => {
  const more = readFileSync("src/components/MoreScreen.tsx", "utf8");
  const titles = [...more.matchAll(/title: "(Zábava|Moje věci|Pro rodiče|Pomoc a informace|Komunita)"/g)].map(m=>m[1]);
  assert.deepEqual(titles, ["Zábava","Moje věci","Pro rodiče","Pomoc a informace","Komunita"]);
  assert.equal((more.match(/id: "settings"/g) ?? []).length, 1, "jediná položka Nastavení");
  assert.ok(!more.includes('title: "Učení a zábava"'));
  const parents = more.slice(more.indexOf('title: "Pro rodiče"'), more.indexOf('title: "Pomoc a informace"'));
  for (const x of ["Účet rodiče (Synthesis ID)","Záznamy hovorů","Profily dětí","Přehled pokroku","Vlastní situace"]) assert.ok(parents.includes(x), x);
  assert.ok(!parents.includes("Témata výuky"), "Témata výuky patří jen do Nastavení");
});

test("Učení je viditelné na Domově, ne ve Více", () => {
  const home = readFileSync("src/components/HomeScreen.tsx", "utf8");
  for (const x of ["Pokračovat v učení","Naučné moduly a světy","Kdy volat které číslo","Nauč se svou adresu","Najdi nebezpečí","Rozhodovací příběhy","Sociální příběhy"]) assert.ok(home.includes(x), x);
});
