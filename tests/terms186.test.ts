import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

/** Výřez souboru mezi dvěma značkami (pro kontrolu „jedna stránka = jedno téma"). */
function slice(src: string, from: string, to: string): string {
  const a = src.indexOf(from);
  assert.ok(a >= 0, `chybí značka ${from}`);
  const b = src.indexOf(to, a + from.length);
  assert.ok(b >= 0, `chybí značka ${to} za ${from}`);
  return src.slice(a, b);
}

test("dokumenty jen na webu: aplikace má rozcestník odkazů", () => {
  const screen = read("src/components/TermsScreen.tsx");
  assert.ok(screen.includes("Dokumenty a smlouvy"), "chybí nadpis rozcestníku");
  assert.ok(screen.includes("podminky-2026-12-15"), "chybí verze znění");
  assert.ok(screen.includes("APP_VERSION_LABEL"), "chybí verze aplikace");
  for (const f of ["podminky.html", "ochrana-osobnich-udaju.html", "cookies.html", "ai-informace.html", "dobrovolnici.html", "e-smlouva-dobrovolnika.html"]) {
    assert.ok(screen.includes(f), `chybí odkaz ${f}`);
  }
  assert.ok(!screen.includes('id="bod-'), "plné znění bodů patří na web");
});

test("webové podmínky obsahují všechny body a křížové odkazy", () => {
  const terms = read("prezentace/podminky.html");
  for (const point of ["1. Úvodní ustanovení", "2. Identifikace poskytovatele", "3. Povaha služby",
    "4. Zdravotnický obsah", "5. Uživatelé a děti", "6. Práva a povinnosti uživatele",
    "7. Odpovědnost poskytovatele", "8. AI dispečer", "9. Ochrana osobních údajů (GDPR)",
    "10. Podněty od uživatelů", "11. Dostupnost", "12. Duševní vlastnictví", "13. Změny Podmínek",
    "14. Rozhodné právo", "15. Závěrečná ustanovení", "16. Dobrovolná podpora"]) {
    assert.ok(terms.includes(point), `webové podmínky: chybí „${point}"`);
  }
  for (const ref of ["viz oddíl 5", "viz oddíl 9", "bodu 8.3", "bodu 9.8"]) {
    assert.ok(terms.includes(ref), `webové podmínky: chybí křížový odkaz „${ref}"`);
  }
  assert.ok(terms.includes("Jiří Šár, fyzická"), "chybí identifikace poskytovatele");
  assert.ok(terms.includes("nemá IČO"), "chybí IČO");
  assert.ok(!terms.includes("tel:"), "žádný tel: odkaz");
});
