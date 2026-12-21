import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

test("Legal Pack 15. 12. 2026: TERMS_VERSION sedí s textem podmínek a Geoapify je v podmínkách i GDPR", () => {
  assert.ok(read("src/lib/serverAi.ts").includes('TERMS_VERSION = "podminky-2026-12-15"'));
  const backendAuth = existsSync(join(root as string, "backend/server/auth.mjs")) ? read("backend/server/auth.mjs") : readFileSync(join(root as string, "../maly-zachranar-backend/server/auth.mjs"), "utf8");
  assert.ok(backendAuth.includes('TERMS_VERSION = "podminky-2026-12-15"'));
  for (const f of ["prezentace/podminky.html", "prezentace/sk/podminky.html", "src/components/TermsScreen.tsx"]) {
    assert.ok(read(f).includes("podminky-2026-12-15"), `${f}: chybí verze znění`);
  }
  for (const f of ["prezentace/podminky.html", "prezentace/sk/podminky.html",
                   "prezentace/ochrana-osobnich-udaju.html", "prezentace/sk/ochrana-osobnich-udaju.html"]) {
    const html = read(f);
    assert.ok(html.includes("podminky-2026-12-15"), `${f}: chybí nová verze znění`);
    assert.ok(html.includes("Geoapify"), `${f}: chybí Geoapify`);
  }
  assert.ok(read("prezentace/podminky.html").includes("9.16. <strong>Našeptávač adresy (Geoapify)"));
  assert.ok(read("prezentace/sk/podminky.html").includes("9.16. <strong>Našepkávač adresy (Geoapify)"));
  assert.ok(read("prezentace/podminky.html").includes("starší evidence odkazující na verze podminky-2026-12-14"));
});

test("Legal Pack: kapitoly 16–18 (dary, ARASAAC/Google Fonts, dokumenty) CZ+SK", () => {
  const cz = read("prezentace/podminky.html");
  const sk = read("prezentace/sk/podminky.html");
  for (const s of ["16. Dobrovolná podpora, dary a sponzoři", "Sergio Palao", "Gobierno de Aragón",
                   "Creative Commons BY-NC-SA", "Google Fonts", "SIL Open Font License",
                   "addr-reveal"]) {
    assert.ok(cz.includes(s), `CZ podmínky: chybí ${s}`);
  }
  for (const s of ["16. Dobrovoľná podpora, dary a sponzori", "Sergio Palao",
                   "Creative Commons BY-NC-SA", "Google Fonts",
                   "addr-reveal"]) {
    assert.ok(sk.includes(s), `SK podmínky: chybí ${s}`);
  }
  const terms = read("prezentace/podminky.html");
  for (const s of ["16. Dobrovolná podpora", "ARASAAC", "Google Fonts", "PUB-06"]) {
    assert.ok(terms.includes(s), `webové podmínky: chybí ${s}`);
  }
  const screen = read("src/components/TermsScreen.tsx");
  for (const s of ["podminky.html", "e-smlouva-dobrovolnika.html", "dobrovolnici.html", "ochrana-osobnich-udaju.html"]) {
    assert.ok(screen.includes(s), `TermsScreen: chybí odkaz ${s}`);
  }
});

test("Legal Pack: samostatné stránky PUB-02 až PUB-06 existují CZ+SK", () => {
  for (const f of ["provozovatel.html", "ochrana-osobnich-udaju.html", "cookies.html", "ai-informace.html"]) {
    for (const prefix of ["prezentace/", "prezentace/sk/"]) {
      const html = read(prefix + f);
      assert.ok(html.includes("PUB-0"), `${prefix}${f}: chybí označení PUB`);
      assert.ok(!html.includes("podminky-1.18.18"), `${prefix}${f}: stará verze`);
    }
  }
  assert.ok(read("prezentace/ai-informace.html").includes("Groq"));
  assert.ok(read("prezentace/cookies.html").includes("mz_cookie_consent"));
  assert.ok(read("prezentace/sitemap.xml").includes("provozovatel.html"));
});

test("Legal Pack: korespondenční adresa není v prostém textu veřejných stránek", () => {
  for (const f of ["prezentace/podminky.html","prezentace/provozovatel.html","prezentace/ochrana-osobnich-udaju.html","prezentace/sk/podminky.html","src/components/TermsScreen.tsx"]) {
    const s = read(f);
    assert.ok(!s.includes("Jankovice 49"), `${f}: adresa v prostém textu`);
    assert.ok(!s.includes("535 01"), `${f}: PSČ v prostém textu`);
  }
  assert.ok(read("prezentace/podminky.html").includes("data-nosnippet"));
});
