/**
 * Editovatelnost statického webu (15. 12. 2026, schéma 14–15):
 * registr bloků CZ+SK ze statického HTML, seed idempotentní,
 * koncept/publikace/zamítnutí/archivace/vrácení revize,
 * oprávnění web.* (app.* nestačí), autor nepublikuje vlastní,
 * právní bloky jen admin + legalAck + termsVersion, audit
 * bez hodnot, veřejně jen publikované rozdíly od výchozího.
 * Layout stránky (Puck-style editor): draft/publish čtyřoči,
 * validace dokumentu a komponent, právní brána stránky,
 * revert revize, veřejně jen publikovaný layout.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { TERMS_VERSION, createSession, hashPassword } from "./server/auth.mjs";
import { acceptVolunteerAgreement, decideVolunteerAgreement } from "./server/volunteer.mjs";
import { TRAINING_MODULES, recordIdentityVerification, recordVolunteerTraining } from "./server/safeguarding.mjs";
import { setPermissionOverride } from "./server/volunteerAdmin.mjs";
import {
  normalizeWebBlockPage, seedWebBlocks, validateWebBlockValue, webBlockShape,
} from "./server/webBlocks.mjs";
import { WEB_BLOCK_REGISTRY } from "./server/webBlocksRegistry.mjs";
import { extractBlocks, withKeys } from "./scripts/generate-web-blocks.mjs";

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-web-blocks-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-web-blocks";
process.env.VOLUNTEER_IP_SECRET = "test-volunteer-ip-secret-web-blocks";
process.env.VOLUNTEER_SERVICE_TOKEN = "test-volunteer-service-token-web-blocks-123456";
process.env.CONTROL_BASE_URL = "";

const { createApp, SCHEMA_VERSION } = await import("./server.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
const adminToken = { "x-admin-token": "test-admin-token-web-blocks" };

test.after(() => {
  server.close();
  rmSync(tmp, { recursive: true, force: true });
});

async function req(path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers ?? {}) },
  });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
}

async function register(email) {
  const db = new DatabaseSync(dbPath);
  const info = db.prepare(
    `INSERT INTO users (email, password_hash, email_verified_at, terms_accepted_at, terms_version)
     VALUES (?, ?, datetime('now'), datetime('now'), ?)`,
  ).run(email, hashPassword("heslo-dobrovolnik-123"), TERMS_VERSION);
  const userId = Number(info.lastInsertRowid);
  const a = acceptVolunteerAgreement(db, userId, { language: "cs" });
  decideVolunteerAgreement(db, a.agreement.id, "approved", "test-setup");
  for (const m of TRAINING_MODULES) recordVolunteerTraining(db, userId, m, "test");
  recordIdentityVerification(db, userId, "coordinator_video_call", "test");
  const token = createSession(db, userId);
  db.close();
  return { auth: { authorization: `Bearer ${token}` }, userId, email };
}
const grantRole = (userId, role) =>
  req(`/api/volunteer-admin/roles/${userId}`, { method: "POST", headers: adminToken, body: JSON.stringify({ role }) });

const users = {};
for (const [name, role] of [
  ["reviewer", "reviewer"], ["editor", "editor"], ["moderator", "moderator"],
  ["admin", "admin"], ["admin2", "admin"], ["appOnly", "moderator"],
]) {
  users[name] = await register(`${name}@webblocks.example.cz`);
  assert.equal((await grantRole(users[name].userId, role)).status, 200, name);
}
// appOnly: web oprávnění odebraná, app.* zůstávají — na bloky webu nestačí.
{
  const db = new DatabaseSync(dbPath);
  for (const perm of ["web.content.write", "web.content.publish"]) {
    const r = setPermissionOverride(db, users.appOnly.userId, perm, "revoke", "test-setup");
    assert.equal(r.error, undefined, perm);
  }
  db.close();
}

async function findBlock(headers, query, predicate) {
  const res = await req(`/api/volunteer-admin/web-blocks?${query}`, { headers });
  assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
  const block = res.body.blocks.find(predicate);
  assert.ok(block, `blok nenalezen: ${query}`);
  return block;
}

test("generátor: meta/nav/footer/obrázek/odkaz, data-a se nekopíruje", () => {
  const html = `<!DOCTYPE html><html lang="cs"><head><title>Titulek</title>
    <meta name="description" content="Popis stránky"></head><body>
    <header><nav id="mainnav"><a href="index.html">Úvod</a></nav></header>
    <main><h1>Nadpis</h1><p>Text s <a href="https://example.cz">odkazem</a> uvnitř.</p>
    <img src="images/sam.svg" alt="Sam">
    <button type="button" data-a="TAJNA-ADRESA">Zobrazit adresu</button></main>
    <footer><p>Patička</p><a href="podminky.html">Podmínky</a></footer>
    </body></html>`;
  const blocks = withKeys(extractBlocks(html, "podminky", "cs"));
  const kinds = new Set(blocks.map((b) => b.kind));
  assert.ok(kinds.has("nav") && kinds.has("footer") && kinds.has("legal"));
  assert.ok(blocks.every((b) => b.legal === true), "právní stránka = legal");
  assert.ok(blocks.some((b) => b.selector === "title" && b.defaultValue === "Titulek"));
  assert.ok(blocks.some((b) => b.selector === 'meta[name="description"]'));
  assert.ok(blocks.some((b) => b.defaultValue?.src === "images/sam.svg" && b.defaultValue?.alt === "Sam"));
  assert.ok(blocks.some((b) => b.defaultValue?.href === "https://example.cz"));
  assert.ok(!JSON.stringify(blocks).includes("TAJNA-ADRESA"), "data-a nesmí do registru");
  assert.ok(blocks.every((b) => b.key === `${b.page}:${b.lang}:${b.selector}:${b.occurrence}`));
});

test("generátor doplňkový: attr/ownText/option/pre/audio, funkční hodnoty ne", () => {
  const html = `<!DOCTYPE html><html lang="cs"><head><title>Titulek</title>
    <meta name="description" content="Popis">
    <meta name="viewport" content="width=device-width">
    <meta name="robots" content="index, follow">
    <meta property="og:title" content="OG titulek">
    <meta name="twitter:image" content="https://example.cz/og.png">
    <link rel="icon" href="favicon.ico" sizes="16x16">
    <link rel="manifest" href="site.webmanifest">
    <link rel="canonical" href="https://example.cz/">
    <link rel="alternate" hreflang="sk" href="https://example.cz/sk/">
    <link rel="stylesheet" href="styles.css"></head><body>
    <header><nav aria-label="Hlavní navigace"><a href="index.html">Úvod</a></nav>
    <div class="lang-switch" aria-label="Jazyk"><a href="sk/">SK</a></div></header>
    <main><h1>Nadpis</h1>
    <a href="https://sponzor.example.cz"><img src="logo.png" alt="Logo"></a>
    <form><label>Jméno <input id="jmeno" type="text" placeholder="Např. Jana"></label>
    <label><input type="radio" name="area" value="Funkční hodnota">Oblast</label>
    <textarea placeholder="Vaše zpráva"></textarea>
    <select><option value="bug">Nahlásit chybu</option></select></form>
    <audio controls src="audio/pisen.mp3"></audio>
    <pre>První řádek
druhý řádek</pre>
    <p>Kód <code>gemini-2.5-flash</code> v textu.</p>
    <svg role="img" aria-label="Sam"><title>Sam, maskot</title></svg>
    <div hidden><p>Skrytý text</p></div>
    <div aria-hidden="true"><p>Dekorace</p></div></main>
    <footer class="footer"><div><p>Patička</p></div>Volný text patičky</footer>
    </body></html>`;
  const blocks = withKeys(extractBlocks(html, "index", "cs"));
  const bySelector = new Map(blocks.map((b) => [b.selector, b]));
  assert.equal(blocks.length, bySelector.size, "selektory jedinečné");
  assert.ok(blocks.every((b) => b.occurrence === 1), "occurrence 1-based");
  const attr = (selector) => bySelector.get(selector)?.defaultValue;
  assert.deepEqual(attr('meta[property="og:title"]'),
    { attr: "content", value: "OG titulek" });
  assert.deepEqual(attr('meta[name="robots"]'),
    { attr: "content", value: "index, follow" });
  assert.deepEqual(attr('link[rel="icon"][sizes="16x16"]'),
    { attr: "href", value: "favicon.ico" });
  assert.deepEqual(attr('link[rel="manifest"]'),
    { attr: "href", value: "site.webmanifest" });
  assert.deepEqual(attr('link[rel="alternate"][hreflang="sk"]'),
    { attr: "href", value: "https://example.cz/sk/" });
  const all = JSON.stringify(blocks);
  assert.ok(!all.includes("styles.css"), "stylesheet se needituje");
  assert.ok(!all.includes("width=device-width"), "viewport se needituje");
  assert.ok(!all.includes("Funkční hodnota"), "value radio se needituje");
  assert.ok(!all.includes('"bug"'), "value option se needituje");
  assert.ok(!all.includes("Skrytý text") && !all.includes("Dekorace"),
    "hidden/aria-hidden se needituje");
  const values = blocks.map((b) => b.defaultValue);
  assert.ok(values.some((v) => v?.attr === "placeholder" && v.value === "Např. Jana"));
  assert.ok(values.some((v) => v?.attr === "placeholder" && v.value === "Vaše zpráva"));
  assert.ok(values.some((v) => v?.attr === "aria-label" && v.value === "Hlavní navigace"));
  assert.ok(values.some((v) => v?.attr === "aria-label" && v.value === "Sam"));
  assert.ok(values.some((v) => v?.attr === "src" && v.value === "audio/pisen.mp3"));
  assert.ok(values.some((v) => v?.attr === "href" && v.value === "https://sponzor.example.cz"),
    "href odkazu jen s obrázkem");
  assert.ok(values.includes("Nahlásit chybu"), "text option");
  assert.ok(values.includes("První řádek\ndruhý řádek"), "pre zachová řádky");
  assert.ok(values.includes("gemini-2.5-flash"), "code");
  assert.ok(values.includes("Sam, maskot"), "svg title");
  assert.ok(values.some((v) => v?.scope === "own" && v.text === "Volný text patičky"),
    "vlastní text footeru");
  // Doplňkové bloky jsou až za původními kandidáty (h1 před placeholderem).
  const h1At = blocks.findIndex((b) => b.label.startsWith("h1:"));
  const placeholderAt = blocks.findIndex((b) => b.defaultValue?.attr === "placeholder");
  assert.ok(h1At !== -1 && placeholderAt > h1At);
});

test("normalizace stránky, tvar a validace attr/ownText", () => {
  assert.equal(normalizeWebBlockPage("index.html"), "index");
  assert.equal(normalizeWebBlockPage("/kontakt.htm"), "kontakt");
  assert.equal(normalizeWebBlockPage("tisk/sam-x.html"), "tisk/sam-x");
  assert.equal(normalizeWebBlockPage("sk/index.html", "sk"), "index");
  assert.equal(normalizeWebBlockPage("sk/tisk/sam-x.html", "sk"), "tisk/sam-x");
  assert.equal(normalizeWebBlockPage(""), "index");
  assert.equal(normalizeWebBlockPage("../etc"), null);
  assert.equal(normalizeWebBlockPage(null), null);

  assert.equal(webBlockShape(JSON.stringify({ attr: "placeholder", value: "x" })), "attr");
  assert.equal(webBlockShape(JSON.stringify({ text: "x", scope: "own" })), "ownText");
  assert.equal(webBlockShape(JSON.stringify({ text: "x", href: "/" })), "link");
  assert.equal(webBlockShape(JSON.stringify({ src: "x.png", alt: "" })), "image");
  assert.equal(webBlockShape("prostý text"), "text");

  const placeholderDefault = JSON.stringify({ attr: "placeholder", value: "Např. Jana" });
  assert.deepEqual(
    validateWebBlockValue("attr", { attr: "placeholder", value: "Např. Petr" },
      placeholderDefault, "body > input#jmeno[placeholder]"),
    { stored: JSON.stringify({ attr: "placeholder", value: "Např. Petr" }) });
  assert.ok(validateWebBlockValue("attr", { attr: "aria-label", value: "x" },
    placeholderDefault, "body > input#jmeno[placeholder]").error,
    "editor nemůže změnit editovaný atribut");
  assert.ok(validateWebBlockValue("attr", { attr: "data-a", value: "x" }).error,
    "data-* mimo whitelist");
  assert.ok(validateWebBlockValue("attr",
    { attr: "href", value: "javascript:alert(1)" },
    JSON.stringify({ attr: "href", value: "favicon.ico" }),
    'link[rel="icon"]').error);
  assert.ok(validateWebBlockValue("attr",
    { attr: "href", value: "mailto:nekdo@example.cz" },
    JSON.stringify({ attr: "href", value: "favicon.ico" }),
    'link[rel="icon"]').error, "mailto mimo <a> ne");
  assert.ok(!validateWebBlockValue("attr",
    { attr: "href", value: "mailto:nekdo@example.cz" },
    JSON.stringify({ attr: "href", value: "https://example.cz" }),
    "body > a[href]").error, "mailto u <a> ano");
  assert.ok(validateWebBlockValue("attr",
    { attr: "content", value: "javascript:alert(1)" },
    JSON.stringify({ attr: "content", value: "https://example.cz/og.png" }),
    'meta[property="og:image"]').error);
  assert.deepEqual(validateWebBlockValue("ownText", "Nový volný text"),
    { stored: JSON.stringify({ text: "Nový volný text", scope: "own" }) });
  assert.ok(validateWebBlockValue("ownText", "<b>html</b>").error);
});

test("schéma 17, seed registru CZ+SK, právní stránky legal, idempotence", () => {
  assert.equal(SCHEMA_VERSION, 17); // šablony odpovědí podpory (ticket_reply_templates)
  const db = new DatabaseSync(dbPath);
  assert.equal(Number(db.prepare("PRAGMA user_version").get().user_version), 17); // 17 = šablony odpovědí podpory
  const total = Number(db.prepare("SELECT COUNT(*) AS n FROM web_blocks").get().n);
  assert.equal(total, WEB_BLOCK_REGISTRY.length);
  assert.equal(total, 6353, `bloků je ${total}`);
  const shapes = {};
  for (const b of WEB_BLOCK_REGISTRY) {
    const shape = webBlockShape(
      typeof b.defaultValue === "string" ? b.defaultValue : JSON.stringify(b.defaultValue));
    shapes[shape] = (shapes[shape] ?? 0) + 1;
  }
  assert.deepEqual(shapes,
    { text: 2170, link: 2068, image: 216, attr: 1872, ownText: 27 });
  for (const [lang, expected] of [["cs", 3150], ["sk", 3203]]) {
    const n = Number(db.prepare("SELECT COUNT(*) AS n FROM web_blocks WHERE lang = ?").get(lang).n);
    assert.equal(n, expected, `${lang}: ${n}`);
  }
  for (const page of ["podminky", "ochrana-osobnich-udaju", "cookies", "provozovatel", "e-smlouva-dobrovolnika"]) {
    const row = db.prepare(
      "SELECT COUNT(*) AS n, SUM(legal) AS legal FROM web_blocks WHERE page = ? AND lang = 'cs'",
    ).get(page);
    assert.ok(row.n > 0 && row.legal === row.n, `${page}: ${JSON.stringify(row)}`);
  }
  const kinds = db.prepare("SELECT DISTINCT kind FROM web_blocks").all().map((r) => r.kind);
  for (const kind of ["text", "link", "image", "nav", "footer", "legal"]) {
    assert.ok(kinds.includes(kind), kind);
  }
  const leak = db.prepare(
    "SELECT COUNT(*) AS n FROM web_blocks WHERE default_value LIKE '%data-a%'",
  ).get();
  assert.equal(Number(leak.n), 0);
  for (const table of ["web_page_layouts", "web_page_layout_revisions"]) {
    assert.ok(db.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
    ).get(table), table);
  }
  // Idempotentní seed: druhý běh nic nepřidá ani nepřepíše.
  const again = seedWebBlocks(db);
  assert.equal(again.inserted, 0);
  assert.equal(Number(db.prepare("SELECT COUNT(*) AS n FROM web_blocks").get().n), total);
  db.close();
});

test("veřejný endpoint: bez publikace prázdný, neplatný jazyk 400", async () => {
  const pub = await req("/api/web-blocks?lang=cs&page=index");
  assert.equal(pub.status, 200);
  assert.deepEqual(pub.body.blocks, []);
  assert.equal(pub.body.layout, null, "bez publikace layout null");
  assert.equal((await req("/api/web-blocks?lang=de")).status, 400);
});

test("čtení v administraci: content.read + web write/publish, app.* nestačí", async () => {
  assert.equal((await req("/api/volunteer-admin/web-blocks")).status, 401);
  assert.equal((await req("/api/volunteer-admin/web-blocks", { headers: users.reviewer.auth })).status, 403);
  assert.equal((await req("/api/volunteer-admin/web-blocks", { headers: users.appOnly.auth })).status, 403);
  const editor = await req("/api/volunteer-admin/web-blocks?lang=cs&page=index&limit=5",
    { headers: users.editor.auth });
  assert.equal(editor.status, 200);
  assert.equal(editor.body.blocks.length, 5);
  assert.ok(editor.body.total > 50);
  assert.ok(editor.body.pages.some((p) => p.lang === "sk" && p.page === "podminky"));
  assert.ok(editor.body.sections.includes("meta"));
  assert.equal(editor.body.termsVersion, TERMS_VERSION);
  const nav = await req("/api/volunteer-admin/web-blocks?lang=sk&kind=nav&limit=3",
    { headers: users.moderator.auth });
  assert.ok(nav.body.blocks.every((b) => b.kind === "nav" && b.lang === "sk"));
});

const MARKER = "TESTOVACI-TEXT-BLOKU-123";
let h1Key;

test("koncept → vlastní publikace zakázaná → publikace jiným → veřejně vidět", async () => {
  const h1 = await findBlock(users.moderator.auth, "lang=cs&page=index&limit=1000",
    (b) => b.label.startsWith("h1:"));
  h1Key = h1.key;
  // Editor má jen publish, koncept psát nesmí.
  assert.equal((await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.editor.auth,
    body: JSON.stringify({ key: h1Key, value: MARKER }),
  })).status, 403);
  // appOnly (jen app.*) taky ne.
  assert.equal((await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.appOnly.auth,
    body: JSON.stringify({ key: h1Key, value: MARKER }),
  })).status, 403);
  const draft = await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.moderator.auth,
    body: JSON.stringify({ key: h1Key, value: MARKER }),
  });
  assert.equal(draft.status, 200, JSON.stringify(draft.body));
  assert.equal(draft.body.block.status, "draft");
  assert.equal(draft.body.block.draftValue, MARKER);
  // Koncept ven nejde.
  assert.deepEqual((await req("/api/web-blocks?lang=cs&page=index")).body.blocks, []);
  // Náhled ukazuje koncept jako účinnou hodnotu.
  const preview = await req(
    `/api/volunteer-admin/web-blocks/preview?key=${encodeURIComponent(h1Key)}`,
    { headers: users.editor.auth });
  assert.equal(preview.body.preview.effectiveValue, MARKER);
  assert.equal(preview.body.preview.effectiveSource, "draft");
  // Autor si vlastní nepublikuje.
  const self = await req("/api/volunteer-admin/web-blocks/publish", {
    method: "POST", headers: users.moderator.auth,
    body: JSON.stringify({ key: h1Key }),
  });
  assert.equal(self.status, 403);
  assert.equal(self.body.code, "self_web_block_publish");
  // Editor publikuje.
  const published = await req("/api/volunteer-admin/web-blocks/publish", {
    method: "POST", headers: users.editor.auth,
    body: JSON.stringify({ key: h1Key }),
  });
  assert.equal(published.status, 200, JSON.stringify(published.body));
  assert.equal(published.body.block.status, "published");
  assert.equal(published.body.block.publishedValue, MARKER);
  assert.equal(published.body.block.draftValue, null);
  const pub = await req("/api/web-blocks?lang=cs&page=index");
  assert.equal(pub.body.blocks.length, 1);
  assert.equal(pub.body.blocks[0].key, h1Key);
  assert.equal(pub.body.blocks[0].value, MARKER);
  assert.equal(pub.body.blocks[0].shape, "text");
  assert.equal(pub.body.blocks[0].type, "text");
  assert.equal(pub.body.blocks[0].occurrence, 1, "occurrence je 1-based");
  assert.ok(pub.body.blocks[0].selector.includes("h1"));
  // Stránka s příponou / cestou se normalizuje na tvar registru.
  for (const pageParam of ["index.html", "/index.html", "./index"]) {
    const aliased = await req(
      `/api/web-blocks?lang=cs&page=${encodeURIComponent(pageParam)}`);
    assert.equal(aliased.body.page, "index", pageParam);
    assert.equal(aliased.body.blocks.length, 1, pageParam);
    assert.equal(aliased.body.blocks[0].key, h1Key, pageParam);
  }
  // Audit bez hodnot.
  const db = new DatabaseSync(dbPath);
  const audit = db.prepare(
    "SELECT actor, action, target, detail FROM admin_audit_log WHERE action LIKE 'volunteer.web_block.%'",
  ).all();
  assert.ok(audit.length >= 2);
  assert.ok(!JSON.stringify(audit).includes(MARKER), "audit nesmí obsahovat hodnoty");
  db.close();
});

test("validace: HTML v textu, javascript: href, data: obrázek se odmítnou", async () => {
  const html = await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.moderator.auth,
    body: JSON.stringify({ key: h1Key, value: "<script>alert(1)</script>" }),
  });
  assert.equal(html.status, 400);
  const link = await findBlock(users.moderator.auth, "lang=cs&page=index&kind=link&limit=100",
    (b) => b.shape === "link" && b.defaultValue.href);
  const badHref = await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.moderator.auth,
    body: JSON.stringify({ key: link.key, value: { text: "Klik", href: "javascript:alert(1)" } }),
  });
  assert.equal(badHref.status, 400);
  const goodLink = await req(`/api/volunteer-admin/web-blocks/${encodeURIComponent(link.key)}`, {
    method: "PATCH", headers: users.moderator.auth,
    body: JSON.stringify({ value: { text: "Nový odkaz", href: "https://example.cz/stranka" } }),
  });
  assert.equal(goodLink.status, 200, JSON.stringify(goodLink.body));
  assert.deepEqual(goodLink.body.block.draftValue,
    { text: "Nový odkaz", href: "https://example.cz/stranka" });
  // Zamítnutí konceptu editorem, publikovaná hodnota žádná → default.
  const rejected = await req("/api/volunteer-admin/web-blocks/reject", {
    method: "POST", headers: users.editor.auth,
    body: JSON.stringify({ key: link.key, reason: "Ne." }),
  });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.block.status, "default");
  assert.equal(rejected.body.block.draftValue, null);
  const image = await findBlock(users.moderator.auth, "lang=cs&page=index&kind=image&limit=100",
    (b) => b.shape === "image");
  const badImg = await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.moderator.auth,
    body: JSON.stringify({ key: image.key, value: { src: "data:image/png;base64,AAAA", alt: "x" } }),
  });
  assert.equal(badImg.status, 400);
});

test("revize a vrácení: revert na starší publikovanou hodnotu, vlastní revize ne", async () => {
  // h1 má publikovaný MARKER; nový koncept + publikace.
  await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.moderator.auth,
    body: JSON.stringify({ key: h1Key, value: "Druhá verze nadpisu" }),
  });
  await req("/api/volunteer-admin/web-blocks/publish", {
    method: "POST", headers: users.editor.auth,
    body: JSON.stringify({ key: h1Key }),
  });
  const revisions = await req(
    `/api/volunteer-admin/web-blocks/revisions?key=${encodeURIComponent(h1Key)}`,
    { headers: users.moderator.auth });
  assert.equal(revisions.status, 200);
  const publishRevisions = revisions.body.revisions.filter((r) => r.action === "publish");
  assert.equal(publishRevisions.length, 2);
  const firstPublish = publishRevisions.at(-1);
  assert.equal(firstPublish.value, MARKER);
  // Editor (autor revize) si vlastní nevrátí.
  const selfRevert = await req("/api/volunteer-admin/web-blocks/revert", {
    method: "POST", headers: users.editor.auth,
    body: JSON.stringify({ key: h1Key, revisionId: firstPublish.id }),
  });
  assert.equal(selfRevert.status, 403);
  // Moderator vrátí.
  const reverted = await req("/api/volunteer-admin/web-blocks/revert", {
    method: "POST", headers: users.moderator.auth,
    body: JSON.stringify({ key: h1Key, revisionId: firstPublish.id }),
  });
  assert.equal(reverted.status, 200, JSON.stringify(reverted.body));
  assert.equal(reverted.body.block.publishedValue, MARKER);
  const pub = await req("/api/web-blocks?lang=cs&page=index");
  assert.equal(pub.body.blocks.find((b) => b.key === h1Key).value, MARKER);
});

test("archivace stáhne publikovanou hodnotu, podruhé 409", async () => {
  const archived = await req("/api/volunteer-admin/web-blocks/archive", {
    method: "POST", headers: users.editor.auth,
    body: JSON.stringify({ key: h1Key, reason: "Zpět na statický text." }),
  });
  assert.equal(archived.status, 200);
  assert.equal(archived.body.block.status, "archived");
  assert.equal(archived.body.block.publishedValue, null);
  assert.deepEqual((await req("/api/web-blocks?lang=cs&page=index")).body.blocks, []);
  assert.equal((await req("/api/volunteer-admin/web-blocks/archive", {
    method: "POST", headers: users.editor.auth,
    body: JSON.stringify({ key: h1Key }),
  })).status, 409);
});

test("právní blok: jen admin, legalAck + termsVersion, čtyřoči i u adminů", async () => {
  const legal = await findBlock(users.admin.auth, "lang=cs&page=podminky&kind=legal&limit=1000",
    (b) => b.shape === "text" && b.legal);
  // Moderator (write+publish, ale ne admin) nesmí ani koncept.
  const modDraft = await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.moderator.auth,
    body: JSON.stringify({ key: legal.key, value: "Právní změna", legalAck: true, termsVersion: TERMS_VERSION }),
  });
  assert.equal(modDraft.status, 403);
  assert.equal(modDraft.body.code, "legal_admin_only");
  // Admin bez potvrzení / se špatnou verzí podmínek.
  const noAck = await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.admin.auth,
    body: JSON.stringify({ key: legal.key, value: "Právní změna", termsVersion: TERMS_VERSION }),
  });
  assert.equal(noAck.status, 400);
  assert.equal(noAck.body.code, "legal_ack_required");
  const badTerms = await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.admin.auth,
    body: JSON.stringify({ key: legal.key, value: "Právní změna", legalAck: true, termsVersion: "podminky-2020-01-01" }),
  });
  assert.equal(badTerms.status, 400);
  assert.equal(badTerms.body.code, "legal_terms_version_required");
  const draft = await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.admin.auth,
    body: JSON.stringify({ key: legal.key, value: "Právní změna", legalAck: true, termsVersion: TERMS_VERSION }),
  });
  assert.equal(draft.status, 200, JSON.stringify(draft.body));
  assert.equal(draft.body.block.termsVersion, TERMS_VERSION);
  // Vlastní publikace admina zakázaná, moderator právní nepublikuje.
  assert.equal((await req("/api/volunteer-admin/web-blocks/publish", {
    method: "POST", headers: users.admin.auth,
    body: JSON.stringify({ key: legal.key, legalAck: true, termsVersion: TERMS_VERSION }),
  })).status, 403);
  assert.equal((await req("/api/volunteer-admin/web-blocks/publish", {
    method: "POST", headers: users.moderator.auth,
    body: JSON.stringify({ key: legal.key, legalAck: true, termsVersion: TERMS_VERSION }),
  })).status, 403);
  // Druhý admin bez ack taky ne, s ack ano.
  assert.equal((await req("/api/volunteer-admin/web-blocks/publish", {
    method: "POST", headers: users.admin2.auth,
    body: JSON.stringify({ key: legal.key, termsVersion: TERMS_VERSION }),
  })).status, 400);
  const published = await req("/api/volunteer-admin/web-blocks/publish", {
    method: "POST", headers: users.admin2.auth,
    body: JSON.stringify({ key: legal.key, legalAck: true, termsVersion: TERMS_VERSION }),
  });
  assert.equal(published.status, 200, JSON.stringify(published.body));
  assert.equal(published.body.block.termsVersion, TERMS_VERSION);
  const pub = await req("/api/web-blocks?lang=cs&page=podminky");
  assert.equal(pub.body.blocks.length, 1);
  assert.equal(pub.body.blocks[0].value, "Právní změna");
  const revisions = await req(
    `/api/volunteer-admin/web-blocks/revisions?key=${encodeURIComponent(legal.key)}`,
    { headers: users.admin.auth });
  const publishRev = revisions.body.revisions.find((r) => r.action === "publish");
  assert.equal(publishRev.legalAck, true);
  assert.equal(publishRev.termsVersion, TERMS_VERSION);
});

test("náhled stránky a neznámá stránka/blok", async () => {
  const page = await req("/api/volunteer-admin/web-blocks/preview?lang=sk&page=index",
    { headers: users.editor.auth });
  assert.equal(page.status, 200);
  assert.ok(page.body.blocks.length > 50);
  assert.ok(page.body.blocks.every((b) => b.effectiveSource === "default"));
  assert.equal((await req("/api/volunteer-admin/web-blocks/preview?lang=cs&page=neexistuje",
    { headers: users.editor.auth })).status, 404);
  assert.equal((await req("/api/volunteer-admin/web-blocks/revisions?key=neexistuje",
    { headers: users.editor.auth })).status, 404);
  assert.equal((await req("/api/volunteer-admin/web-blocks/publish", {
    method: "POST", headers: users.editor.auth,
    body: JSON.stringify({ key: "neexistuje" }),
  })).status, 404);
  // Náhled i seznam v administraci normalizují page s příponou.
  const previewHtml = await req(
    "/api/volunteer-admin/web-blocks/preview?lang=sk&page=sk/index.html",
    { headers: users.editor.auth });
  assert.equal(previewHtml.status, 200);
  assert.equal(previewHtml.body.page, "index");
  assert.equal(previewHtml.body.blocks.length, page.body.blocks.length);
  const listHtml = await req(
    "/api/volunteer-admin/web-blocks?lang=cs&page=index.html&limit=1",
    { headers: users.editor.auth });
  const listPlain = await req(
    "/api/volunteer-admin/web-blocks?lang=cs&page=index&limit=1",
    { headers: users.editor.auth });
  assert.equal(listHtml.body.total, listPlain.body.total);
  assert.ok(listHtml.body.total > 50);
});

test("attr a ownText bloky: koncept → publikace → veřejně, právní attr jen admin", async () => {
  const placeholder = await findBlock(users.moderator.auth,
    "lang=cs&page=dobrovolnici&limit=1000",
    (b) => b.shape === "attr" && b.defaultValue.attr === "placeholder");
  // Změna editovaného atributu se odmítne.
  assert.equal((await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.moderator.auth,
    body: JSON.stringify({
      key: placeholder.key, value: { attr: "aria-label", value: "x" },
    }),
  })).status, 400);
  const draft = await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.moderator.auth,
    body: JSON.stringify({
      key: placeholder.key,
      value: { attr: "placeholder", value: "Např. Petr Novák" },
    }),
  });
  assert.equal(draft.status, 200, JSON.stringify(draft.body));
  assert.deepEqual(draft.body.block.draftValue,
    { attr: "placeholder", value: "Např. Petr Novák" });
  assert.equal((await req("/api/volunteer-admin/web-blocks/publish", {
    method: "POST", headers: users.editor.auth,
    body: JSON.stringify({ key: placeholder.key }),
  })).status, 200);
  const pub = await req("/api/web-blocks?lang=cs&page=dobrovolnici.html");
  const published = pub.body.blocks.find((b) => b.key === placeholder.key);
  assert.equal(published.shape, "attr");
  assert.equal(published.occurrence, 1);
  assert.deepEqual(published.value,
    { attr: "placeholder", value: "Např. Petr Novák" });

  // Vlastní text SK patičky (ownText) na domovské stránce.
  const own = await findBlock(users.moderator.auth,
    "lang=sk&page=index&limit=1000", (b) => b.shape === "ownText");
  assert.equal(own.kind, "footer");
  assert.equal((await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.moderator.auth,
    body: JSON.stringify({ key: own.key, value: "Nový volný text patičky." }),
  })).status, 200);
  assert.equal((await req("/api/volunteer-admin/web-blocks/publish", {
    method: "POST", headers: users.editor.auth,
    body: JSON.stringify({ key: own.key }),
  })).status, 200);
  const pubSk = await req("/api/web-blocks?lang=sk&page=sk/index.html");
  assert.equal(pubSk.body.page, "index");
  const publishedOwn = pubSk.body.blocks.find((b) => b.key === own.key);
  assert.equal(publishedOwn.shape, "ownText");
  assert.deepEqual(publishedOwn.value,
    { text: "Nový volný text patičky.", scope: "own" });

  // Atributový blok na právní stránce je legal a drží právní bránu.
  const legalAttr = await findBlock(users.admin.auth,
    "lang=cs&page=podminky&limit=1000",
    (b) => b.shape === "attr" && b.selector === 'meta[property="og:title"]');
  assert.equal(legalAttr.legal, true);
  assert.equal((await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.moderator.auth,
    body: JSON.stringify({
      key: legalAttr.key,
      value: { attr: "content", value: "Nový OG titulek" },
      legalAck: true, termsVersion: TERMS_VERSION,
    }),
  })).status, 403);
  assert.equal((await req("/api/volunteer-admin/web-blocks/draft", {
    method: "PATCH", headers: users.admin.auth,
    body: JSON.stringify({
      key: legalAttr.key,
      value: { attr: "content", value: "Nový OG titulek" },
      termsVersion: TERMS_VERSION,
    }),
  })).status, 400);
});

// ── Layout stránky (Puck-style editor, schéma 15) ─────────────

const LAYOUT_MARKER = "LAYOUT-TEXT-MARKER-456";
const layoutV1 = () => ({
  version: 1,
  items: [
    { type: "block", key: h1Key },
    { type: "custom", id: "c-nadpis-1", component: "heading",
      props: { text: "Nový nadpis", level: 2 } },
    { type: "custom", id: "c-text-1", component: "text",
      props: { text: LAYOUT_MARKER } },
    { type: "custom", id: "c-tlacitko-1", component: "button",
      props: { text: "Kontakt", href: "kontakt.html" } },
    { type: "custom", id: "c-obrazek-1", component: "image",
      props: { src: "images/sam.svg", alt: "Sam" } },
    { type: "custom", id: "c-karta-1", component: "card",
      props: { title: "Karta", text: "Text karty." } },
    { type: "custom", id: "c-delic-1", component: "divider", props: {} },
    { type: "custom", id: "c-mezera-1", component: "spacer",
      props: { size: "m" } },
  ],
});

// Veřejný layout: block položky jsou obohacené o selector/occurrence
// z registru (cms.js tak najde i nezměněné prvky).
const publicLayout = (doc) => ({
  version: 1,
  items: doc.items.map((item) => item.type === "block"
    ? { ...item, selector: item.key.split(":").slice(2, -1).join(":"),
        occurrence: Number(item.key.split(":").pop()) }
    : item),
});
const putLayout = (headers, lang, page, layout, extra = {}) =>
  req(`/api/volunteer-admin/web-layout?lang=${lang}&page=${page}`, {
    method: "PUT", headers,
    body: JSON.stringify({ layout, ...extra }),
  });
const postLayout = (headers, action, lang, page, extra = {}) =>
  req(`/api/volunteer-admin/web-layout/${action}?lang=${lang}&page=${page}`, {
    method: "POST", headers, body: JSON.stringify(extra),
  });

test("layout: čtení oprávnění, výchozí stav, neznámá stránka", async () => {
  assert.equal((await req("/api/volunteer-admin/web-layout?lang=cs&page=index")).status, 401);
  assert.equal((await req("/api/volunteer-admin/web-layout?lang=cs&page=index",
    { headers: users.reviewer.auth })).status, 403);
  assert.equal((await req("/api/volunteer-admin/web-layout?lang=cs&page=index",
    { headers: users.appOnly.auth })).status, 403);
  const res = await req("/api/volunteer-admin/web-layout?lang=cs&page=index",
    { headers: users.editor.auth });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.termsVersion, TERMS_VERSION);
  assert.deepEqual(res.body.layout, {
    lang: "cs", page: "index", legal: false, status: "default",
    draft: null, published: null, draftBy: null, publishedBy: null,
    updatedAt: null,
  });
  assert.equal((await req("/api/volunteer-admin/web-layout?lang=de&page=index",
    { headers: users.editor.auth })).status, 400);
  assert.equal((await req("/api/volunteer-admin/web-layout?lang=cs&page=neexistuje",
    { headers: users.editor.auth })).status, 404);
  assert.equal((await req("/api/volunteer-admin/web-layout/revisions?lang=cs&page=index",
    { headers: users.reviewer.auth })).status, 403);
});

test("layout: koncept → vlastní publikace zakázaná → publikace jiným → veřejně", async () => {
  // Editor má jen publish, koncept psát nesmí; app.* nestačí.
  assert.equal((await putLayout(users.editor.auth, "cs", "index", layoutV1())).status, 403);
  assert.equal((await putLayout(users.appOnly.auth, "cs", "index", layoutV1())).status, 403);
  const draft = await putLayout(users.moderator.auth, "cs", "index", layoutV1());
  assert.equal(draft.status, 200, JSON.stringify(draft.body));
  assert.equal(draft.body.layout.status, "draft");
  assert.deepEqual(draft.body.layout.draft, layoutV1());
  assert.equal(draft.body.layout.published, null);
  assert.ok(draft.body.layout.draftBy);
  assert.ok(draft.body.layout.updatedAt);
  // Koncept ven nejde.
  assert.equal((await req("/api/web-blocks?lang=cs&page=index")).body.layout, null);
  // Autor si vlastní nepublikuje.
  const self = await postLayout(users.moderator.auth, "publish", "cs", "index");
  assert.equal(self.status, 403);
  assert.equal(self.body.code, "self_web_layout_publish");
  // Editor publikuje.
  const published = await postLayout(users.editor.auth, "publish", "cs", "index");
  assert.equal(published.status, 200, JSON.stringify(published.body));
  assert.equal(published.body.layout.status, "published");
  assert.deepEqual(published.body.layout.published, layoutV1());
  assert.equal(published.body.layout.draft, null);
  assert.ok(published.body.layout.publishedBy);
  const pub = await req("/api/web-blocks?lang=cs&page=index");
  assert.deepEqual(pub.body.layout, publicLayout(layoutV1()));
  // Stránka s příponou se normalizuje i pro layout.
  const aliased = await req("/api/web-blocks?lang=cs&page=index.html");
  assert.deepEqual(aliased.body.layout, publicLayout(layoutV1()));
  // Bez lang/page layout veřejně není.
  assert.equal((await req("/api/web-blocks")).body.layout, null);
  // Audit bez hodnot.
  const db = new DatabaseSync(dbPath);
  const audit = db.prepare(
    "SELECT actor, action, target, detail FROM admin_audit_log WHERE action LIKE 'volunteer.web_layout.%'",
  ).all();
  assert.ok(audit.length >= 2);
  assert.ok(!JSON.stringify(audit).includes(LAYOUT_MARKER),
    "audit nesmí obsahovat hodnoty layoutu");
  db.close();
});

test("layout validace: dokument, bloky, custom id, props, URL", async () => {
  const skBlock = await findBlock(users.moderator.auth,
    "lang=sk&page=index&limit=1", () => true);
  const bad = [
    ["verze", { version: 2, items: [] }],
    ["items není pole", { version: 1, items: {} }],
    ["klíč navíc", { version: 1, items: [], extra: 1 }],
    ["přes 600 položek", { version: 1, items: Array.from({ length: 601 },
      (_, i) => ({ type: "custom", id: `c-item-${i}`, component: "spacer",
        props: { size: "s" } })) }],
    ["neznámý blok", { version: 1, items: [{ type: "block", key: "neexistuje" }] }],
    ["blok jiného jazyka", { version: 1, items: [{ type: "block", key: skBlock.key }] }],
    ["duplicitní blok", { version: 1, items: [
      { type: "block", key: h1Key }, { type: "block", key: h1Key }] }],
    ["duplicitní custom id", { version: 1, items: [
      { type: "custom", id: "c-stejne-1", component: "divider", props: {} },
      { type: "custom", id: "c-stejne-1", component: "divider", props: {} }] }],
    ["špatné custom id", { version: 1, items: [
      { type: "custom", id: "x-1", component: "divider", props: {} }] }],
    ["neznámá komponenta", { version: 1, items: [
      { type: "custom", id: "c-video-1", component: "video", props: {} }] }],
    ["heading level 1", { version: 1, items: [
      { type: "custom", id: "c-nadpis-9", component: "heading",
        props: { text: "Nadpis", level: 1 } }] }],
    ["heading HTML", { version: 1, items: [
      { type: "custom", id: "c-nadpis-9", component: "heading",
        props: { text: "<b>Nadpis</b>", level: 2 } }] }],
    ["text HTML", { version: 1, items: [
      { type: "custom", id: "c-text-9", component: "text",
        props: { text: "<script>alert(1)</script>" } }] }],
    ["button javascript:", { version: 1, items: [
      { type: "custom", id: "c-tlac-9", component: "button",
        props: { text: "Klik", href: "javascript:alert(1)" } }] }],
    ["button http: (jen https)", { version: 1, items: [
      { type: "custom", id: "c-tlac-9", component: "button",
        props: { text: "Klik", href: "http://example.cz" } }] }],
    ["button //cizí", { version: 1, items: [
      { type: "custom", id: "c-tlac-9", component: "button",
        props: { text: "Klik", href: "//example.cz" } }] }],
    ["image data:", { version: 1, items: [
      { type: "custom", id: "c-obr-9", component: "image",
        props: { src: "data:image/png;base64,AAAA", alt: "x" } }] }],
    ["image http: (jen https)", { version: 1, items: [
      { type: "custom", id: "c-obr-9", component: "image",
        props: { src: "http://example.cz/x.png", alt: "x" } }] }],
    ["card bez textu", { version: 1, items: [
      { type: "custom", id: "c-karta-9", component: "card",
        props: { title: "Karta" } }] }],
    ["spacer size xl", { version: 1, items: [
      { type: "custom", id: "c-mez-9", component: "spacer",
        props: { size: "xl" } }] }],
    ["divider s props", { version: 1, items: [
      { type: "custom", id: "c-del-9", component: "divider",
        props: { size: "m" } }] }],
    ["props navíc", { version: 1, items: [
      { type: "custom", id: "c-text-9", component: "text",
        props: { text: "Text", onclick: "x" } }] }],
    ["položka navíc", { version: 1, items: [
      { type: "custom", id: "c-text-9", component: "text",
        props: { text: "Text" }, style: "color:red" }] }],
  ];
  for (const [name, layout] of bad) {
    const res = await putLayout(users.moderator.auth, "cs", "index", layout);
    assert.equal(res.status, 400, `${name}: ${JSON.stringify(res.body)}`);
    assert.equal(res.body.code, "invalid_web_layout", name);
  }
  // Platné URL tvary: https, relativní, mailto a tel u buttonu.
  const skLayout = { version: 1, items: [
    { type: "custom", id: "c-tlac-web", component: "button",
      props: { text: "Web", href: "https://example.cz/stranka" } },
    { type: "custom", id: "c-tlac-mail", component: "button",
      props: { text: "E-mail", href: "mailto:nekdo@example.cz" } },
    { type: "custom", id: "c-tlac-tel", component: "button",
      props: { text: "Telefon", href: "tel:+420123456789" } },
    { type: "custom", id: "c-obr-https", component: "image",
      props: { src: "https://example.cz/sam.png", alt: "" } },
  ] };
  const okDraft = await putLayout(users.moderator.auth, "sk", "index", skLayout);
  assert.equal(okDraft.status, 200, JSON.stringify(okDraft.body));
  // SK koncept se veřejně neukáže.
  assert.equal((await req("/api/web-blocks?lang=sk&page=index")).body.layout, null);
});

test("layout revize a revert: čtyřoči, veřejně vrácená verze", async () => {
  const v2 = layoutV1();
  v2.items[2] = { type: "custom", id: "c-text-1", component: "text",
    props: { text: "LAYOUT-V2-TEXT" } };
  assert.equal((await putLayout(users.moderator.auth, "cs", "index", v2)).status, 200);
  assert.equal((await postLayout(users.editor.auth, "publish", "cs", "index")).status, 200);
  assert.deepEqual((await req("/api/web-blocks?lang=cs&page=index")).body.layout, publicLayout(v2));

  const revisions = await req(
    "/api/volunteer-admin/web-layout/revisions?lang=cs&page=index",
    { headers: users.moderator.auth });
  assert.equal(revisions.status, 200, JSON.stringify(revisions.body));
  assert.ok(revisions.body.revisions.length >= 4);
  for (const r of revisions.body.revisions) {
    assert.deepEqual(Object.keys(r).sort(),
      ["action", "actor", "actorRole", "createdAt", "id", "items"]);
    assert.equal(typeof r.items, "number");
  }
  assert.ok(!JSON.stringify(revisions.body).includes("LAYOUT-V2-TEXT"),
    "revize vrací jen počet položek, ne hodnoty");
  const publishRevisions = revisions.body.revisions
    .filter((r) => r.action === "publish");
  assert.equal(publishRevisions.length, 2);
  const firstPublish = publishRevisions.at(-1);
  assert.equal(firstPublish.items, layoutV1().items.length);
  // Editor (autor revize) si vlastní nevrátí, reviewer/app.* nesmí vůbec.
  assert.equal((await postLayout(users.editor.auth, "revert", "cs", "index",
    { revisionId: firstPublish.id })).status, 403);
  assert.equal((await postLayout(users.reviewer.auth, "revert", "cs", "index",
    { revisionId: firstPublish.id })).status, 403);
  assert.equal((await postLayout(users.appOnly.auth, "revert", "cs", "index",
    { revisionId: firstPublish.id })).status, 403);
  // Neznámá revize.
  assert.equal((await postLayout(users.moderator.auth, "revert", "cs", "index",
    { revisionId: 999999 })).status, 404);
  // Moderator vrátí první publikovanou verzi.
  const reverted = await postLayout(users.moderator.auth, "revert", "cs", "index",
    { revisionId: firstPublish.id });
  assert.equal(reverted.status, 200, JSON.stringify(reverted.body));
  assert.equal(reverted.body.revisionId, firstPublish.id);
  assert.deepEqual(reverted.body.layout.published, layoutV1());
  assert.deepEqual((await req("/api/web-blocks?lang=cs&page=index")).body.layout,
    publicLayout(layoutV1()));
  // Po revertu není koncept k publikaci.
  const noDraft = await postLayout(users.editor.auth, "publish", "cs", "index");
  assert.equal(noDraft.status, 409);
  assert.equal(noDraft.body.code, "web_layout_no_draft");
});

test("layout právní stránky: jen admin, legalAck + termsVersion, čtyřoči", async () => {
  const legalBlock = await findBlock(users.admin.auth,
    "lang=cs&page=podminky&limit=1", () => true);
  const legalLayout = { version: 1, items: [
    { type: "block", key: legalBlock.key },
    { type: "custom", id: "c-pravni-1", component: "text",
      props: { text: "Doplňující právní text." } },
  ] };
  const view = await req("/api/volunteer-admin/web-layout?lang=cs&page=podminky",
    { headers: users.editor.auth });
  assert.equal(view.status, 200);
  assert.equal(view.body.layout.legal, true);
  // Moderator (write+publish, ale ne admin) nesmí ani koncept.
  const modDraft = await putLayout(users.moderator.auth, "cs", "podminky",
    legalLayout, { legalAck: true, termsVersion: TERMS_VERSION });
  assert.equal(modDraft.status, 403);
  assert.equal(modDraft.body.code, "legal_admin_only");
  // Admin bez potvrzení / se špatnou verzí podmínek.
  const noAck = await putLayout(users.admin.auth, "cs", "podminky",
    legalLayout, { termsVersion: TERMS_VERSION });
  assert.equal(noAck.status, 400);
  assert.equal(noAck.body.code, "legal_ack_required");
  const badTerms = await putLayout(users.admin.auth, "cs", "podminky",
    legalLayout, { legalAck: true, termsVersion: "podminky-2020-01-01" });
  assert.equal(badTerms.status, 400);
  assert.equal(badTerms.body.code, "legal_terms_version_required");
  const draft = await putLayout(users.admin.auth, "cs", "podminky",
    legalLayout, { legalAck: true, termsVersion: TERMS_VERSION });
  assert.equal(draft.status, 200, JSON.stringify(draft.body));
  assert.equal((await req("/api/web-blocks?lang=cs&page=podminky")).body.layout, null);
  // Vlastní publikace admina zakázaná, moderator právní nepublikuje.
  assert.equal((await postLayout(users.admin.auth, "publish", "cs", "podminky",
    { legalAck: true, termsVersion: TERMS_VERSION })).status, 403);
  const modPublish = await postLayout(users.moderator.auth, "publish",
    "cs", "podminky", { legalAck: true, termsVersion: TERMS_VERSION });
  assert.equal(modPublish.status, 403);
  assert.equal(modPublish.body.code, "legal_admin_only");
  // Druhý admin bez ack taky ne, s ack ano.
  assert.equal((await postLayout(users.admin2.auth, "publish", "cs", "podminky",
    { termsVersion: TERMS_VERSION })).status, 400);
  const published = await postLayout(users.admin2.auth, "publish",
    "cs", "podminky", { legalAck: true, termsVersion: TERMS_VERSION });
  assert.equal(published.status, 200, JSON.stringify(published.body));
  assert.deepEqual((await req("/api/web-blocks?lang=cs&page=podminky")).body.layout,
    publicLayout(legalLayout));
  // Revert právní stránky drží stejnou bránu.
  const revisions = await req(
    "/api/volunteer-admin/web-layout/revisions?lang=cs&page=podminky",
    { headers: users.admin.auth });
  const publishRev = revisions.body.revisions.find((r) => r.action === "publish");
  assert.ok(publishRev);
  assert.equal((await postLayout(users.admin.auth, "revert", "cs", "podminky",
    { revisionId: publishRev.id, termsVersion: TERMS_VERSION })).status, 400);
  assert.equal((await postLayout(users.moderator.auth, "revert", "cs", "podminky",
    { revisionId: publishRev.id, legalAck: true,
      termsVersion: TERMS_VERSION })).status, 403);
  const reverted = await postLayout(users.admin.auth, "revert", "cs", "podminky",
    { revisionId: publishRev.id, legalAck: true, termsVersion: TERMS_VERSION });
  assert.equal(reverted.status, 200, JSON.stringify(reverted.body));
  assert.deepEqual(reverted.body.layout.published, legalLayout);
});
