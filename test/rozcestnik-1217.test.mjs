/** Automatický rozcestník projektů 1.20.17 (Jiří 17. 12. 2026):
 * veřejná stránka/API/embed z Controlu, interní sekce, automatický
 * skrytý návrh pro nový projekt, viditelnost ≠ aktivace, oprávnění
 * a zákaz pro agentní token. Testovací hesla nejsou skutečná. */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp, VERSION } from "../src/server.mjs";
import { createOrResetAdminUser } from "../src/auth.mjs";
import { setAdminProjectAccess } from "../src/project-admin.mjs";
import { evaluateAgentRequest } from "../src/agent-policy.mjs";
import { ADMIN_HTML } from "../src/admin.mjs";
import { HELP_TOPICS, CHANGELOG } from "../src/help.mjs";

const SUPER = "super-rozcestnik@tatovacesta.cz";
const LIMITED = "matematika-rozcestnik@tatovacesta.cz";
const PW = "testovaci-heslo-rozcestnik-1";
const FAST = { N: 4096 };
const SAM = "BEZPECNE_SE_SAMEM";
const MAT = "MATEMATIKA_SE_SAMEM";
const MINI = "SAMOVY_MINIHY";

async function start(dbPath = ":memory:") {
  const app = createApp({
    dbPath, cookieSecure: false, statusBaseUrl: "http://127.0.0.1:9",
  });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  return { app, base: `http://127.0.0.1:${app.server.address().port}` };
}
async function req(base, path, {
  method = "GET", body, cookie, csrf, bearer, headers = {},
} = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
      ...(csrf ? { "x-csrf-token": csrf } : {}),
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* HTML/JS */ }
  return { status: res.status, json, text, headers: res.headers };
}
async function login(base, email) {
  const res = await fetch(`${base}/v1/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PW }),
  });
  const json = await res.json().catch(() => null);
  return {
    status: res.status, json,
    cookie: res.headers.get("set-cookie")?.split(";")[0],
    csrf: json?.csrfToken,
  };
}
async function fixture(dbPath) {
  const { app, base } = await start(dbPath);
  await createOrResetAdminUser(app.db, SUPER, PW, { scryptParams: FAST });
  const limitedUser = await createOrResetAdminUser(
    app.db, LIMITED, PW, { scryptParams: FAST });
  setAdminProjectAccess(app.db, limitedUser.id, "restricted", [MAT], "test");
  const superLogin = await login(base, SUPER);
  const limitedLogin = await login(base, LIMITED);
  assert.equal(superLogin.status, 200);
  assert.equal(limitedLogin.status, 200);
  return { app, base, super: superLogin, limited: limitedLogin };
}
const close = (app) => app.close();
const slugs = (entries) => entries.map((e) => e.slug);

test("seed: Tátova cesta a Sam veřejní, Matematika/Minihry skryté", async () => {
  const f = await fixture();
  try {
    assert.equal(VERSION, "1.20.23");
    assert.equal(CHANGELOG[0].version, "1.20.23");
    assert.ok(HELP_TOPICS.some((t) => t.id === "rozcestnik-projektu"));
    assert.ok(ADMIN_HTML.includes('data-section="rozcestnik"'));
    assert.ok(ADMIN_HTML.includes("Rozcestník projektů"));
    assert.ok(ADMIN_HTML.includes('data-help-topic="rozcestnik-projektu"'));
    // Inline skripty administrace musí jít zkompilovat (regrese:
    // rozpadlý escape v úryvku embedu shodil celou administraci).
    for (const m of ADMIN_HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
      assert.doesNotThrow(() => new Function(m[1]));
    }

    const internal = await req(f.base, "/v1/admin/project-directory",
      { cookie: f.super.cookie });
    assert.equal(internal.status, 200);
    assert.equal(internal.json.canEdit, true);
    const bySlug = Object.fromEntries(
      internal.json.entries.map((e) => [e.slug, e]));
    assert.deepEqual(slugs(internal.json.entries),
      ["tatova-cesta", "bezpecne-se-samem",
       "matematika-se-samem", "samovy-minihry"]);
    assert.equal(bySlug["tatova-cesta"].productId, null);
    assert.equal(bySlug["tatova-cesta"].manual, true);
    assert.equal(bySlug["tatova-cesta"].visibility, "public");
    assert.equal(bySlug["tatova-cesta"].url, "https://tatovacesta.cz/");
    assert.equal(bySlug["bezpecne-se-samem"].productId, SAM);
    assert.equal(bySlug["bezpecne-se-samem"].visibility, "public");
    assert.equal(bySlug["bezpecne-se-samem"].url,
      "https://zachranar.tatovacesta.cz/");
    assert.equal(bySlug["matematika-se-samem"].visibility, "hidden");
    assert.equal(bySlug["matematika-se-samem"].badge, "coming_soon");
    assert.equal(bySlug["matematika-se-samem"].productStatus, "prepared");
    assert.equal(bySlug["samovy-minihry"].visibility, "hidden");
    assert.equal(bySlug["samovy-minihry"].url, "");

    const api = await req(f.base, "/v1/public/projects", {
      headers: { origin: "https://example.invalid" },
    });
    assert.equal(api.status, 200);
    assert.equal(api.headers.get("access-control-allow-origin"), "*");
    assert.match(api.headers.get("cache-control"), /max-age=60/);
    assert.ok(api.headers.get("etag"));
    assert.deepEqual(slugs(api.json.projects),
      ["tatova-cesta", "bezpecne-se-samem"]);
    assert.ok(!JSON.stringify(api.json).includes("productId"));
    assert.ok(!JSON.stringify(api.json).includes(SAM));

    const etag = api.headers.get("etag");
    const cached = await req(f.base, "/v1/public/projects", {
      headers: { "if-none-match": etag },
    });
    assert.equal(cached.status, 304);

    const preflight = await fetch(`${f.base}/v1/public/projects`, {
      method: "OPTIONS",
      headers: {
        origin: "https://example.invalid",
        "access-control-request-method": "GET",
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), "*");

    const page = await req(f.base, "/projekty");
    assert.equal(page.status, 200);
    assert.ok(page.text.includes("Tátova cesta"));
    assert.ok(page.text.includes("Bezpečně se Samem"));
    assert.ok(!page.text.includes("Matematika se Samem"));
    assert.ok(!page.text.includes("Samovy minihry"));
    assert.equal(page.headers.get("set-cookie"), null);
    assert.equal(page.headers.get("x-content-type-options"), "nosniff");
    assert.match(page.headers.get("content-security-policy"),
      /default-src 'none'/);

    const sk = await req(f.base, "/v1/public/projects?lang=sk");
    assert.equal(sk.json.projects[1].name, "Bezpečne so Samom");
    const skPage = await req(f.base, "/projekty?lang=sk");
    assert.ok(skPage.text.includes("Rozcestník projektov"));
    assert.equal((await req(f.base, "/projekty?lang=de")).status, 400);
    assert.equal((await req(f.base, "/projekty",
      { method: "POST", body: {} })).status, 405);

    const byCategory = await req(
      f.base, "/v1/public/projects?category=Web");
    assert.deepEqual(slugs(byCategory.json.projects), ["tatova-cesta"]);

    const embed = await req(f.base, "/projekty/embed.js");
    assert.equal(embed.status, 200);
    assert.match(embed.headers.get("content-type"), /text\/javascript/);
    assert.ok(embed.text.includes("data-synthesis-projects"));
    assert.ok(embed.text.includes("data-api"));
    assert.ok(embed.text.includes("data-category"));
    assert.ok(embed.text.includes("textContent"));
    assert.ok(!embed.text.includes("innerHTML"));
  } finally { await close(f.app); }
});

test("prepared po zapnutí ukazuje Připravujeme, API projektu dál 404", async () => {
  const f = await fixture();
  try {
    const patch = await req(
      f.base, "/v1/admin/project-directory/matematika-se-samem", {
        method: "PATCH", ...f.super,
        body: {
          url: "https://matematika.example.cz/",
          visibility: "public",
        },
      });
    assert.equal(patch.status, 200, JSON.stringify(patch.json));
    const api = await req(f.base, "/v1/public/projects");
    const mat = api.json.projects.find(
      (p) => p.slug === "matematika-se-samem");
    assert.ok(mat);
    assert.equal(mat.badge, "coming_soon");
    assert.equal(mat.status, "coming_soon");
    const page = await req(f.base, "/projekty");
    assert.ok(page.text.includes("Matematika se Samem"));
    assert.ok(page.text.includes("Připravujeme"));
    // Viditelnost není aktivace.
    const features = await req(f.base, `/v1/products/${MAT}/features`);
    assert.equal(features.status, 404);
    const product = f.app.db.prepare(
      "SELECT status FROM products WHERE product_id = ?").get(MAT);
    assert.equal(product.status, "prepared");
    const miniFeatures = await req(f.base, `/v1/products/${MINI}/features`);
    assert.equal(miniFeatures.status, 404);
  } finally { await close(f.app); }
});

test("nový projekt: automatický skrytý návrh, po úpravě veřejný bez restartu", async () => {
  const f = await fixture();
  try {
    const created = await req(f.base, "/v1/admin/products", {
      method: "POST", ...f.super,
      body: {
        productId: "NOVY_PROJEKT_TEST", name: "Nový projekt test",
        description: "Popis nového projektu.", features: [],
      },
    });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    assert.equal(created.json.directoryEntry.slug, "novy-projekt-test");
    assert.equal(created.json.directoryEntry.visibility, "hidden");
    assert.equal(created.json.directoryEntry.nameCs, "Nový projekt test");

    let api = await req(f.base, "/v1/public/projects");
    assert.ok(!slugs(api.json.projects).includes("novy-projekt-test"));

    const patch = await req(
      f.base, "/v1/admin/project-directory/novy-projekt-test", {
        method: "PATCH", ...f.super,
        body: {
          url: "https://novy.example.cz/", visibility: "public",
          nameSk: "", descriptionSk: "",
        },
      });
    assert.equal(patch.status, 200, JSON.stringify(patch.json));
    api = await req(f.base, "/v1/public/projects?lang=sk");
    const card = api.json.projects.find(
      (p) => p.slug === "novy-projekt-test");
    assert.ok(card, "karta se objeví bez restartu");
    // Slovenský fallback na češtinu.
    assert.equal(card.name, "Nový projekt test");
    assert.equal(card.description, "Popis nového projektu.");

    // Archivovaný propojený projekt se veřejně neukáže ani při public.
    const archive = await req(
      f.base, "/v1/admin/projects/NOVY_PROJEKT_TEST/archive", {
        method: "POST", ...f.super, body: { confirm: true },
      });
    assert.equal(archive.status, 200, JSON.stringify(archive.json));
    api = await req(f.base, "/v1/public/projects");
    assert.ok(!slugs(api.json.projects).includes("novy-projekt-test"));
    const internal = await req(f.base, "/v1/admin/project-directory",
      { cookie: f.super.cookie });
    const entry = internal.json.entries.find(
      (e) => e.slug === "novy-projekt-test");
    assert.equal(entry.productStatus, "archived");
    assert.equal(entry.visibility, "public");
  } finally { await close(f.app); }
});

test("ruční záznam CRUD, validace a audit", async () => {
  const f = await fixture();
  try {
    for (const [body, error] of [
      [{ slug: "Špatný Slug", nameCs: "X" }, "invalid_directory_slug"],
      [{ slug: "ok-slug", nameCs: "X", url: "http://example.cz/" },
        "invalid_directory_url"],
      [{ slug: "ok-slug", nameCs: "X", visibility: "public" },
        "directory_public_requires_url"],
      [{ slug: "ok-slug", nameCs: "X", accent: "red" },
        "invalid_directory_accent"],
      [{ slug: "ok-slug", nameCs: "X", sortOrder: 1.5 },
        "invalid_directory_sort_order"],
      [{ slug: "ok-slug", nameCs: "X", visibility: "vsichni" },
        "invalid_directory_visibility"],
      [{ slug: "ok-slug", nameCs: "X", badge: "hot" },
        "invalid_directory_badge"],
      [{ slug: "ok-slug", nameCs: "X", productId: SAM },
        "directory_product_link_auto"],
    ]) {
      const r = await req(f.base, "/v1/admin/project-directory", {
        method: "POST", ...f.super, body,
      });
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.equal(r.json.error, error, JSON.stringify(body));
    }

    const created = await req(f.base, "/v1/admin/project-directory", {
      method: "POST", ...f.super,
      body: {
        slug: "rucni-test", nameCs: "Ruční test",
        url: "https://rucni.example.cz/", visibility: "public",
        category: "Web", icon: "◆", accent: "#123abc", sortOrder: 5,
      },
    });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    assert.equal(created.json.entry.manual, true);
    let api = await req(f.base, "/v1/public/projects");
    assert.equal(api.json.projects[0].slug, "rucni-test");

    const dup = await req(f.base, "/v1/admin/project-directory", {
      method: "POST", ...f.super,
      body: { slug: "rucni-test", nameCs: "Duplicita" },
    });
    assert.equal(dup.status, 409);

    const patch = await req(
      f.base, "/v1/admin/project-directory/rucni-test", {
        method: "PATCH", ...f.super,
        body: { visibility: "hidden", nameCs: "Ruční test upravený" },
      });
    assert.equal(patch.status, 200);
    api = await req(f.base, "/v1/public/projects");
    assert.ok(!slugs(api.json.projects).includes("rucni-test"));

    const noConfirm = await req(
      f.base, "/v1/admin/project-directory/rucni-test", {
        method: "DELETE", ...f.super, body: {},
      });
    assert.equal(noConfirm.status, 409);
    const linkedDelete = await req(
      f.base, "/v1/admin/project-directory/bezpecne-se-samem", {
        method: "DELETE", ...f.super, body: { confirm: true },
      });
    assert.equal(linkedDelete.status, 409);
    assert.equal(linkedDelete.json.error, "directory_linked_entry");

    const deleted = await req(
      f.base, "/v1/admin/project-directory/rucni-test", {
        method: "DELETE", ...f.super, body: { confirm: true },
      });
    assert.equal(deleted.status, 200);

    const actions = f.app.db.prepare(
      `SELECT action FROM audit
        WHERE action LIKE 'directory_entry_%' ORDER BY id`,
    ).all().map((r) => r.action);
    for (const action of ["directory_entry_created",
      "directory_entry_updated", "directory_entry_deleted"]) {
      assert.ok(actions.includes(action), action);
    }
  } finally { await close(f.app); }
});

test("omezený admin jen čte své + veřejné ruční; agent token nemění", async () => {
  const f = await fixture();
  try {
    await req(f.base, "/v1/admin/project-directory", {
      method: "POST", ...f.super,
      body: { slug: "skryty-rucni", nameCs: "Skrytý ruční" },
    });
    const limited = await req(f.base, "/v1/admin/project-directory",
      { cookie: f.limited.cookie });
    assert.equal(limited.status, 200);
    assert.equal(limited.json.canEdit, false);
    assert.deepEqual(slugs(limited.json.entries).sort(),
      ["matematika-se-samem", "tatova-cesta"]);

    for (const [method, path, body] of [
      ["PATCH", "/v1/admin/project-directory/matematika-se-samem",
        { visibility: "public", url: "https://x.example.cz/" }],
      ["POST", "/v1/admin/project-directory",
        { slug: "omezeny-pokus", nameCs: "Pokus" }],
      ["DELETE", "/v1/admin/project-directory/tatova-cesta",
        { confirm: true }],
    ]) {
      const r = await req(f.base, path,
        { method, ...f.limited, body });
      assert.equal(r.status, 403, `${method} ${path}`);
    }

    const tokenRes = await req(f.base, "/v1/admin/agent-tokens", {
      method: "POST", ...f.super,
      body: {
        name: "sofie", subjectType: "agent",
        scopes: ["control:read", "admin:write"], allProjects: true,
      },
    });
    assert.equal(tokenRes.status, 201, JSON.stringify(tokenRes.json));
    const token = tokenRes.json.agentTokenValue;
    const agentPatch = await req(
      f.base,
      "/v1/agent/admin/project-directory/matematika-se-samem", {
        method: "PATCH", bearer: token,
        headers: { "idempotency-key": "rozcestnik-test-1217" },
        body: { visibility: "public", url: "https://x.example.cz/" },
      });
    assert.equal(agentPatch.status, 200, JSON.stringify(agentPatch.json));
    const entry = f.app.db.prepare(
      `SELECT visibility FROM project_directory_entries
        WHERE slug = 'matematika-se-samem'`).get();
    assert.equal(entry.visibility, "public");

    const verdict = evaluateAgentRequest({
      policy: { rules: { adminWriteEnabled: true, writeEnabled: true } },
      tokenRow: {
        id: 1, subject_type: "agent", project_scope: "all",
        project_ids_json: "[]",
        scopes_json: JSON.stringify(["admin:write"]),
      },
      action: "directory.publish", scope: "admin:write",
    });
    assert.equal(verdict.allow, true);
  } finally { await close(f.app); }
});

test("XSS: admin text se na veřejné stránce escapuje", async () => {
  const f = await fixture();
  try {
    const payload = '<script>alert("x")</script>';
    const created = await req(f.base, "/v1/admin/project-directory", {
      method: "POST", ...f.super,
      body: {
        slug: "xss-test", nameCs: payload,
        descriptionCs: '"><img src=x onerror=alert(1)>',
        url: "https://xss.example.cz/?a=1&b=2",
        visibility: "public", sortOrder: 1,
      },
    });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    const page = await req(f.base, "/projekty");
    assert.ok(!page.text.includes(payload));
    assert.ok(page.text.includes("&lt;script&gt;"));
    assert.ok(!page.text.includes("<img src=x"));
    assert.ok(page.text.includes("a=1&amp;b=2"));
  } finally { await close(f.app); }
});

test("seed jen jednou: úprava přežije restart, smazaná karta se nevrátí", async () => {
  const dir = mkdtempSync(join(tmpdir(), "control-1217-"));
  const dbPath = join(dir, "control.sqlite");
  try {
    let f = await fixture(dbPath);
    const patch = await req(
      f.base, "/v1/admin/project-directory/tatova-cesta", {
        method: "PATCH", ...f.super,
        body: { nameCs: "Tátova cesta upravená" },
      });
    assert.equal(patch.status, 200);
    await close(f.app);

    let started = await start(dbPath);
    let api = await req(started.base, "/v1/public/projects");
    assert.equal(api.json.projects[0].name, "Tátova cesta upravená");
    const relogin = await login(started.base, SUPER);
    assert.equal(relogin.status, 200);
    const deleted = await req(
      started.base, "/v1/admin/project-directory/tatova-cesta", {
        method: "DELETE", ...relogin, body: { confirm: true },
      });
    assert.equal(deleted.status, 200);
    await close(started.app);

    started = await start(dbPath);
    api = await req(started.base, "/v1/public/projects");
    assert.ok(!slugs(api.json.projects).includes("tatova-cesta"));
    await close(started.app);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
