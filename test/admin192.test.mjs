/** QA-002 administrace Controlu (1.19.2): potvrzený stav s verzí
 * řádku a časem změny, konflikt souběžného admina, audit from->to,
 * migrace staré DB a doplnění chybějících seed funkcí. */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createApp, VERSION } from "../src/server.mjs";
import { ADMIN_HTML } from "../src/admin.mjs";

const ADMIN = "test-admin-token-192";
async function start(options = {}) {
  const app = createApp({ dbPath: ":memory:", adminToken: ADMIN, ...options });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  return { app, base: `http://127.0.0.1:${app.server.address().port}` };
}
async function req(base, path, { method = "GET", body } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      "x-control-admin-token": ADMIN,
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const toggle = (base, key, body) =>
  req(base, `/v1/admin/products/BEZPECNE_SE_SAMEM/features/${key}`, { method: "POST", body });

test("verze 1.19.2 a potvrzený stav nese verzi řádku i čas změny", async () => {
  assert.equal(VERSION, "1.20.23");
  const { app, base } = await start();
  try {
    const products = await req(base, "/v1/admin/products");
    assert.ok(products.json.serverTime);
    const feedback = products.json.products[0].features.find((f) => f.key === "feedback");
    assert.equal(feedback.enabled, true);
    assert.equal(feedback.version, 1);
    assert.equal(feedback.updatedAt, null);
    const off = await toggle(base, "feedback", {
      enabled: false, expectedEnabled: true, expectedVersion: 1,
    });
    assert.equal(off.status, 200);
    assert.equal(off.json.feature.enabled, false);
    assert.equal(off.json.feature.version, 2);
    assert.ok(off.json.feature.updatedAt);
    assert.ok(off.json.serverTime);
    const pub = await req(base, "/v1/products/BEZPECNE_SE_SAMEM/features");
    assert.equal(pub.json.features.feedback, false);
    assert.equal(pub.json.featuresUpdatedAt, off.json.feature.updatedAt);
    assert.ok(pub.json.serverTime);
    const audit = await req(base, "/v1/admin/audit?limit=10");
    const entry = audit.json.audit.find((a) => a.action === "feature_toggled");
    assert.equal(entry.featureKey, "feedback");
    assert.deepEqual(
      { from: entry.detail.from, to: entry.detail.to, version: entry.detail.version },
      { from: true, to: false, version: 2 },
    );
  } finally {
    await app.close();
  }
});

test("souběžný admin: zastaralá verze/stav = 409 konflikt, nic se nepřepíše", async () => {
  const { app, base } = await start();
  try {
    // Admin A vypne feedback (verze 1 -> 2).
    assert.equal((await toggle(base, "feedback", {
      enabled: false, expectedEnabled: true, expectedVersion: 1,
    })).status, 200);
    // Admin B vycházel ze starého stavu a chce zapnout.
    const conflict = await toggle(base, "feedback", {
      enabled: true, expectedEnabled: true, expectedVersion: 1,
    });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.json.error, "feature_conflict");
    assert.equal(conflict.json.feature.enabled, false, "potvrzený stav v odpovědi");
    assert.equal(conflict.json.feature.version, 2);
    const pub = await req(base, "/v1/products/BEZPECNE_SE_SAMEM/features");
    assert.equal(pub.json.features.feedback, false, "konflikt nic nepřepsal");
    // Neplatná očekávaná verze je 400, ne tiché ignorování.
    assert.equal((await toggle(base, "feedback", {
      enabled: true, expectedVersion: "1",
    })).status, 400);
    // Citlivá funkce: konflikt má přednost před potvrzením.
    const sensitive = await toggle(base, "registration", {
      enabled: false, expectedEnabled: false,
    });
    assert.equal(sensitive.status, 409);
    assert.equal(sensitive.json.error, "feature_conflict");
  } finally {
    await app.close();
  }
});

test("admin UI: potvrzený stav, neuložená změna, rollback, rozpor, audit", () => {
  for (const needle of [
    "Potvrzený stav synchronizován",
    "neuložená změna",
    "Ukládám…",
    "Vaše změna se neuložila",
    "rozpor",
    "Audit změn přepínačů",
    "expectedVersion",
    "no-store",
    "featuresSync",
  ]) {
    assert.ok(ADMIN_HTML.includes(needle), needle);
  }
});

test("migrace staré DB: sloupce verze/času a doplnění seed funkcí", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "control192-"));
  const dbPath = join(tmp, "control.sqlite");
  const old = new DatabaseSync(dbPath);
  old.exec(`
    CREATE TABLE products (
      product_id TEXT PRIMARY KEY, name TEXT NOT NULL,
      entitlements_json TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL);
    CREATE TABLE features (
      product_id TEXT NOT NULL, key TEXT NOT NULL, name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      default_enabled INTEGER NOT NULL DEFAULT 1,
      enabled INTEGER NOT NULL DEFAULT 1,
      sensitive INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (product_id, key));
    INSERT INTO products VALUES ('BEZPECNE_SE_SAMEM','Bezpečně se Samem','[]','2026-12-13T00:00:00Z');
    INSERT INTO features VALUES ('BEZPECNE_SE_SAMEM','feedback','Zpětná vazba','',1,0,0);
  `);
  old.close();
  const { app, base } = await start({ dbPath });
  try {
    const products = await req(base, "/v1/admin/products");
    const features = products.json.products[0].features;
    assert.equal(features.length, 12, "chybějící seed funkce doplněné vč. sofieChat a klíčů Synthesis ID 1.20.19");
    const feedback = features.find((f) => f.key === "feedback");
    assert.equal(feedback.enabled, false, "existující stav se nepřepsal");
    assert.equal(feedback.version, 1);
    assert.ok(features.every((f) => "updatedAt" in f && "version" in f));
  } finally {
    await app.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});
