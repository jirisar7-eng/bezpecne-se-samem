import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// P3 meta/tisk (WEB-0005/0006, 16. 12. 2026): tisk.html meta a menu
// už opravené dřív; tenhle test hlídá celý vzor — og/twitter/title
// a description nesmí být zkopírované z jiné stránky, web i listy
// mají print stylesheet bez cookies lišty/navigace a CZ+SK paritu.
const root = process.cwd();
const prez = join(root, "prezentace");
const sibling = join(root, "..", "maly-zachranar-prezentace");
const read = (rel: string) => readFileSync(join(prez, rel), "utf8");
const grab = (html: string, re: RegExp) => html.match(re)?.[1] ?? null;

test("tisk/meta: WEB-0005/0006 — tisk.html CZ+SK meta, menu i patička", () => {
  if (!existsSync(prez)) return;
  for (const [rel, label] of [["tisk.html", "Tisk"], ["sk/tisk.html", "Tlač"]] as const) {
    const html = read(rel);
    const title = grab(html, /<title>(.*?)<\/title>/s);
    assert.equal(grab(html, /og:title" content="(.*?)"/), title, `${rel}: og:title != title`);
    assert.equal(grab(html, /twitter:title" content="(.*?)"/), title, `${rel}: twitter:title != title`);
    assert.ok(
      html.includes(`<a href="tisk.html" aria-current="page" class="active">${label}</a>`),
      `${rel}: v menu chybí ${label} s aria-current`,
    );
    assert.ok(html.split('href="tisk.html"').length - 1 >= 3, `${rel}: odkaz Tisk/Tlač v menu, patičce i jazyku`);
  }
});

test("tisk/meta: žádná stránka webu CZ+SK nemá meta zkopírované z jiné", () => {
  if (!existsSync(prez)) return;
  for (const dir of ["", "sk"]) {
    const files = readdirSync(join(prez, dir)).filter((f) => f.endsWith(".html"));
    assert.equal(files.length, 29, `${dir || "CZ"}: 29 stránek`);
    const descs = new Map<string, string>();
    for (const f of files) {
      const rel = dir ? `${dir}/${f}` : f;
      const html = read(rel);
      const title = grab(html, /<title>(.*?)<\/title>/s);
      const desc = grab(html, /<meta name="description" content="(.*?)"/);
      assert.ok(title && desc, `${rel}: chybí title/description`);
      assert.ok(!descs.has(desc!), `${rel}: description duplicitní s ${descs.get(desc!)}`);
      descs.set(desc!, rel);
      if (f === "404.html") continue; // 404 záměrně bez og
      assert.equal(grab(html, /og:title" content="(.*?)"/), title, `${rel}: og:title != title`);
      assert.equal(grab(html, /twitter:title" content="(.*?)"/), title, `${rel}: twitter:title != title`);
      assert.equal(grab(html, /og:description" content="(.*?)"/), desc, `${rel}: og:description != description`);
    }
  }
  // Novinky: správná značka CZ i SK a odkaz na Tisk/Tlač.
  assert.ok(read("novinky.html").includes("Novinky a články — Bezpečně se Samem"));
  assert.ok(read("sk/novinky.html").includes("Novinky a články — Bezpečne so Samom"));
  assert.ok(!read("sk/novinky.html").includes("Bezpečně se Samem"));
  assert.ok(read("novinky.html").includes('href="tisk.html">Tisk</a>'));
  assert.ok(read("sk/novinky.html").includes('href="tisk.html">Tlač</a>'));
});

test("tisk: web má print stylesheet bez navigace a cookies lišty", () => {
  if (!existsSync(prez)) return;
  const css = read("styles.css");
  const print = css.slice(css.indexOf("@media print"));
  assert.ok(print.includes("@page { size: A4 portrait; margin: 14mm; }"));
  for (const sel of [".topbar", ".footer", ".cookie-banner", ".mainnav", ".btn", "audio", "video"]) {
    assert.ok(print.includes(sel), `print CSS neschovává ${sel}`);
  }
  assert.ok(print.includes("body.christmas::before"), "print CSS neschovává vánoční dekoraci");
});

test("tisk: listy CZ+SK 10+10 mají meta, hreflang a tisk bez lišty/PDF odkazu", () => {
  if (!existsSync(prez)) return;
  const cz = readdirSync(join(prez, "tisk")).filter((f) => f.endsWith(".html")).sort();
  const sk = readdirSync(join(prez, "sk/tisk")).filter((f) => f.endsWith(".html")).sort();
  assert.equal(cz.length, 10);
  assert.deepEqual(sk, cz, "SK listy nejsou paritní s CZ");
  for (const f of cz) {
    for (const rel of [`tisk/${f}`, `sk/tisk/${f}`]) {
      const html = read(rel);
      const title = grab(html, /<title>(.*?)<\/title>/s);
      assert.ok(grab(html, /<meta name="description" content="(.*?)"/), `${rel}: chybí description`);
      assert.equal(grab(html, /og:title" content="(.*?)"/), title, `${rel}: og:title != title`);
      assert.ok(html.includes('hreflang="cs"') && html.includes('hreflang="sk"'), `${rel}: chybí hreflang pár`);
      assert.ok(html.includes("@page"), `${rel}: chybí @page A4`);
      assert.ok(
        html.includes(".cookie-banner { display: none !important; }"),
        `${rel}: cookies lišta by se vytiskla`,
      );
      assert.ok(html.includes('a[href$=".pdf"] { display: none !important; }'), `${rel}: odkaz na PDF by se vytiskl`);
      if (process.env.MZ_CI_BEZ_BINAREK !== "1") {
        assert.ok(existsSync(join(prez, rel.replace(".html", ".pdf"))), `${rel}: chybí PDF`);
      }
    }
    assert.ok(read(`sk/tisk/${f}`).includes('<html lang="sk">'), `${f}: SK lang`);
    assert.ok(!read(`sk/tisk/${f}`).includes("Bezpečně se Samem"), `${f}: česká značka v SK listu`);
  }
});

test("tisk: aplikace tiskne tahák bez bannerů, A4, světlý i v tmavém motivu", () => {
  const css = readFileSync(join(root, "src/styles.css"), "utf8");
  const print = css.slice(css.indexOf("@media print"), css.indexOf("@media print") + 1200);
  assert.ok(print.includes("@page { size: A4 portrait; margin: 12mm; }"));
  for (const sel of [".cookie-banner", ".bottom-nav", ".update-banner", ".saved-toast", "button"]) {
    assert.ok(print.includes(sel), `app print neschovává ${sel}`);
  }
  assert.ok(print.includes(".print-card { border: 2px solid #000;"));
  assert.ok(print.includes("print-color-adjust: exact"));
});

test("tisk/meta: obě kopie webu jsou po změnách shodné", () => {
  if (!existsSync(prez) || !existsSync(sibling)) return;
  for (const rel of [
    "styles.css", "novinky.html", "sk/novinky.html", "dobrovolnici.html",
    "sk/dobrovolnici.html", "zadost-o-licenci.html", "sk/zadost-o-licenci.html",
    "tisk/sam-tisnova-cisla.html", "sk/tisk/sam-vanoce-stromecek.html",
  ]) {
    assert.equal(read(rel), readFileSync(join(sibling, rel), "utf8"), `${rel}: kopie se liší`);
  }
});
