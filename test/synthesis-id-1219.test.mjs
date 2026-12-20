/** Klíče Synthesis ID 1.20.19 (vlna SYN-VLNA-2026-12-01):
 * synthesisId/synthesisIdProfiles/crossAppUnlock pro Sama,
 * Minihry i Matematiku — citlivé, výchozí vypnuté, mění jen
 * neomezený administrátor, agentní token nikdy. Plus volitelné
 * health/version endpointy karty rozcestníku pro stav služeb.
 * Testovací hesla nejsou skutečná. */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createApp, VERSION } from "../src/server.mjs";
import { createOrResetAdminUser } from "../src/auth.mjs";
import { setAdminProjectAccess } from "../src/project-admin.mjs";
import { CHANGELOG } from "../src/help.mjs";
import { ADMIN_HTML } from "../src/admin.mjs";

const SUPER = "super-synthesisid@tatovacesta.cz";
const LIMITED = "matematika-synthesisid@tatovacesta.cz";
const PW = "testovaci-heslo-synthesisid-1";
const FAST = { N: 4096 };
const SAM = "BEZPECNE_SE_SAMEM";
const MAT = "MATEMATIKA_SE_SAMEM";
const MINI = "SAMOVY_MINIHY";
const KEYS = ["synthesisId", "synthesisIdProfiles", "crossAppUnlock"];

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
  try { json = JSON.parse(text); } catch { /* HTML */ }
  return { status: res.status, json, text };
}
async function login(base, email) {
  const res = await fetch(`${base}/v1/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PW }),
  });
  const json = await res.json().catch(() => null);
  return {
    status: res.status,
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
let seq = 0;
const idem = () => ({ "idempotency-key": `test-idem-${++seq}-1219` });
const featureRow = (db, productId, key) => db.prepare(
  "SELECT enabled, default_enabled, sensitive FROM features " +
  "WHERE product_id = ? AND key = ?").get(productId, key);

test("seed: tři klíče u Sama, Miniher i Matematiky, citlivé a vypnuté", async () => {
  const f = await fixture();
  try {
    assert.equal(VERSION, "1.20.23");
    assert.equal(CHANGELOG[0].version, "1.20.23");
    assert.ok(ADMIN_HTML.includes('id="directoryHealthUrl"'));
    assert.ok(ADMIN_HTML.includes('id="directoryVersionUrl"'));
    for (const productId of [SAM, MAT, MINI]) {
      for (const key of KEYS) {
        const row = featureRow(f.app.db, productId, key);
        assert.ok(row, `${productId}/${key} chybí`);
        assert.equal(row.enabled, 0, `${productId}/${key} výchozí vypnutý`);
        assert.equal(row.default_enabled, 0);
        assert.equal(row.sensitive, 1, `${productId}/${key} citlivý`);
      }
    }
    // Veřejné přepínače Sama klíče nesou (backend resolver je
    // čte per projekt), připravené projekty veřejně neexistují.
    const sam = await req(f.base, `/v1/products/${SAM}/features`);
    assert.equal(sam.status, 200);
    for (const key of KEYS) assert.equal(sam.json.features[key], false);
    for (const productId of [MAT, MINI]) {
      const prepared = await req(
        f.base, `/v1/products/${productId}/features`);
      assert.equal(prepared.status, 404, productId);
    }
  } finally { f.app.close(); }
});

test("zapíná jen neomezený admin s potvrzením; omezený účet ne", async () => {
  const f = await fixture();
  try {
    const path = `/v1/admin/products/${MAT}/features/synthesisId`;
    const noConfirm = await req(f.base, path, {
      method: "POST", ...f.super, body: { enabled: true },
    });
    assert.equal(noConfirm.status, 409);
    assert.equal(noConfirm.json.error, "confirmation_required");
    const limited = await req(f.base, path, {
      method: "POST", ...f.limited,
      body: { enabled: true, confirm: true },
    });
    assert.equal(limited.status, 403);
    assert.equal(limited.json.error, "synthesis_id_unlimited_only");
    assert.equal(featureRow(f.app.db, MAT, "synthesisId").enabled, 0);
    const ok = await req(f.base, path, {
      method: "POST", ...f.super,
      body: { enabled: true, confirm: true },
    });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.equal(ok.json.features.synthesisId, true);
    // Omezený účet nesmí ani vypnout.
    const limitedOff = await req(f.base, path, {
      method: "POST", ...f.limited,
      body: { enabled: false, confirm: true },
    });
    assert.equal(limitedOff.status, 403);
    assert.equal(featureRow(f.app.db, MAT, "synthesisId").enabled, 1);
  } finally { f.app.close(); }
});

test("agentní token klíče Synthesis ID nemění ani s admin:write a schválením", async () => {
  const f = await fixture();
  try {
    const tok = await req(f.base, "/v1/admin/agent-tokens", {
      method: "POST", ...f.super,
      body: { name: "sofie", subjectType: "agent",
        scopes: ["control:read", "admin:write"], allProjects: true },
    });
    assert.equal(tok.status, 201, JSON.stringify(tok.json));
    const bearer = tok.json.agentTokenValue;
    for (const key of KEYS) {
      const appr = await req(f.base, "/v1/admin/agent-approvals", {
        method: "POST", ...f.super,
        body: { tokenId: tok.json.agentToken.id,
          action: "features.sensitive_toggle", productId: SAM,
          expiresHours: 1, confirm: true },
      });
      assert.equal(appr.status, 201, JSON.stringify(appr.json));
      const denied = await req(f.base,
        `/v1/agent/admin/products/${SAM}/features/${key}`, {
          method: "POST", bearer,
          headers: { ...idem(),
            "x-agent-approval-id": String(appr.json.approval.id) },
          body: { enabled: true, confirm: true },
        });
      assert.equal(denied.status, 403, key);
      assert.equal(featureRow(f.app.db, SAM, key).enabled, 0, key);
    }
    // Jiný citlivý přepínač dál jede postaru (schválení platí),
    // zákaz je jen na klíče Synthesis ID.
    const appr = await req(f.base, "/v1/admin/agent-approvals", {
      method: "POST", ...f.super,
      body: { tokenId: tok.json.agentToken.id,
        action: "features.sensitive_toggle", productId: SAM,
        expiresHours: 1, confirm: true },
    });
    const other = await req(f.base,
      `/v1/agent/admin/products/${SAM}/features/vault`, {
        method: "POST", bearer,
        headers: { ...idem(),
          "x-agent-approval-id": String(appr.json.approval.id) },
        body: { enabled: true },
      });
    assert.equal(other.status, 200, JSON.stringify(other.json));
  } finally { f.app.close(); }
});

test("health/version endpointy: validace https a veřejné API jen u viditelné karty", async () => {
  const f = await fixture();
  try {
    // Seed Sama nese version endpoint, Tátova cesta žádný.
    const api0 = await req(f.base, "/v1/public/projects");
    const bySlug0 = Object.fromEntries(
      api0.json.projects.map((p) => [p.slug, p]));
    assert.equal(bySlug0["bezpecne-se-samem"].versionUrl,
      "https://zachranar.tatovacesta.cz/api/version");
    assert.equal(bySlug0["bezpecne-se-samem"].healthUrl, null);
    assert.equal(bySlug0["tatova-cesta"].healthUrl, null);
    assert.equal(bySlug0["tatova-cesta"].versionUrl, null);

    for (const bad of ["http://example.cz/healthz",
      "https://user:pass@example.cz/healthz", "ne-url"]) {
      const r = await req(f.base,
        "/v1/admin/project-directory/bezpecne-se-samem", {
          method: "PATCH", ...f.super, body: { healthUrl: bad },
        });
      assert.equal(r.status, 400, bad);
      assert.equal(r.json.error, "invalid_directory_healthUrl");
    }
    const ok = await req(f.base,
      "/v1/admin/project-directory/bezpecne-se-samem", {
        method: "PATCH", ...f.super,
        body: { healthUrl: "https://zachranar.tatovacesta.cz/api/health" },
      });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.equal(ok.json.entry.healthUrl,
      "https://zachranar.tatovacesta.cz/api/health");
    const api1 = await req(f.base, "/v1/public/projects");
    const samCard = api1.json.projects
      .find((p) => p.slug === "bezpecne-se-samem");
    assert.equal(samCard.healthUrl,
      "https://zachranar.tatovacesta.cz/api/health");

    // Skrytá karta endpointy ven nedává, i když je má vyplněné.
    const hidden = await req(f.base,
      "/v1/admin/project-directory/matematika-se-samem", {
        method: "PATCH", ...f.super,
        body: { healthUrl: "https://matematika.example.cz/healthz",
          versionUrl: "https://matematika.example.cz/api/version" },
      });
    assert.equal(hidden.status, 200, JSON.stringify(hidden.json));
    const api2 = await req(f.base, "/v1/public/projects");
    assert.ok(!api2.json.projects
      .some((p) => p.slug === "matematika-se-samem"));
    assert.ok(!api2.text.includes("matematika.example.cz"));

    // Ručně poškozená hodnota v DB se ven nedostane.
    f.app.db.prepare(
      "UPDATE project_directory_entries SET health_url = ? " +
      "WHERE slug = 'bezpecne-se-samem'")
      .run("http://127.0.0.1:8787/healthz");
    const api3 = await req(f.base, "/v1/public/projects");
    assert.equal(api3.json.projects
      .find((p) => p.slug === "bezpecne-se-samem").healthUrl, null);
  } finally { f.app.close(); }
});

test("migrace ze staré DB 1.20.17 a restart nepřepíše zapnutý klíč", async () => {
  const dir = mkdtempSync(join(tmpdir(), "control-1219-"));
  const dbPath = join(dir, "control.sqlite");
  try {
    // Stará tabulka karet bez sloupců health/version.
    const old = new DatabaseSync(dbPath);
    old.exec(`CREATE TABLE project_directory_entries (
      slug TEXT PRIMARY KEY, product_id TEXT UNIQUE,
      name_cs TEXT NOT NULL, name_sk TEXT NOT NULL DEFAULT '',
      description_cs TEXT NOT NULL DEFAULT '',
      description_sk TEXT NOT NULL DEFAULT '',
      url TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '',
      icon TEXT NOT NULL DEFAULT '', accent TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      visibility TEXT NOT NULL DEFAULT 'hidden',
      badge TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`);
    old.prepare(`INSERT INTO project_directory_entries
      (slug, product_id, name_cs, url, visibility, created_at, updated_at)
      VALUES ('stary-web', NULL, 'Starý web',
        'https://stary.example.cz/', 'public', ?, ?)`)
      .run(new Date().toISOString(), new Date().toISOString());
    old.prepare(`INSERT INTO project_directory_entries
      (slug, product_id, name_cs, url, visibility, created_at, updated_at)
      VALUES ('bezpecne-se-samem', NULL, 'Bezpečně se Samem',
        'https://zachranar.tatovacesta.cz/', 'public', ?, ?)`)
      .run(new Date().toISOString(), new Date().toISOString());
    old.close();

    const f = await fixture(dbPath);
    const cols = f.app.db.prepare(
      "PRAGMA table_info(project_directory_entries)").all()
      .map((r) => r.name);
    assert.ok(cols.includes("health_url"));
    assert.ok(cols.includes("version_url"));
    const kept = await req(f.base, "/v1/public/projects");
    assert.ok(kept.json.projects.some((p) => p.slug === "stary-web"));
    assert.equal(kept.json.projects
      .find((p) => p.slug === "bezpecne-se-samem").versionUrl,
      "https://zachranar.tatovacesta.cz/api/version",
      "backfill version endpointu existující karty Sama");
    const on = await req(f.base,
      `/v1/admin/products/${SAM}/features/crossAppUnlock`, {
        method: "POST", ...f.super,
        body: { enabled: true, confirm: true },
      });
    assert.equal(on.status, 200, JSON.stringify(on.json));
    f.app.close();

    const again = await start(dbPath);
    try {
      assert.equal(
        featureRow(again.app.db, SAM, "crossAppUnlock").enabled, 1,
        "seed při restartu zapnutý klíč nepřepíše");
      assert.equal(
        featureRow(again.app.db, SAM, "synthesisId").enabled, 0);
    } finally { again.app.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
