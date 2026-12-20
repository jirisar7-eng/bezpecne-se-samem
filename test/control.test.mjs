import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, verify as cryptoVerify, createPublicKey } from "node:crypto";
import { createApp } from "../src/server.mjs";

const ADMIN = "test-admin-token-0123456789";
let app;
let base;

async function start(options = {}) {
  const a = createApp({ dbPath: ":memory:", adminToken: ADMIN, ...options });
  await new Promise((resolve) => a.server.listen(0, "127.0.0.1", resolve));
  const { port } = a.server.address();
  return { app: a, base: `http://127.0.0.1:${port}` };
}

async function req(path, { method = "GET", body, token, admin } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  if (admin !== undefined) headers["x-control-admin-token"] = admin;
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // HTML odpověď
  }
  return { status: res.status, json, text, headers: res.headers };
}

const activateBody = (installationId, extra = {}) => ({
  productId: "BEZPECNE_SE_SAMEM",
  installationId,
  appVersion: "1.19.0",
  platform: "web",
  ...extra,
});

before(async () => {
  ({ app, base } = await start());
});

after(async () => {
  await app.close();
});

test("healthz, public-key a seed funkce", async () => {
  const health = await req("/healthz");
  assert.equal(health.status, 200);
  assert.deepEqual(health.json, {
    ok: true,
    service: "synthesis-control",
    version: "1.20.23",
  });

  const pk = await req("/v1/public-key");
  assert.equal(pk.json.ok, true);
  assert.equal(pk.json.publicKeyJwk.kty, "OKP");
  assert.equal(pk.json.publicKeyJwk.crv, "Ed25519");

  const features = await req("/v1/products/BEZPECNE_SE_SAMEM/features");
  assert.equal(features.status, 200);
  assert.deepEqual(features.json.features, {
    safetyExit: false,
    freeCall: false,
    serverAi: true,
    sync: true,
    feedback: true,
    vault: false,
    extendedSync: false,
    registration: true,
    sofieChat: false,
    synthesisId: false,
    synthesisIdProfiles: false,
    crossAppUnlock: false,
  });

  const products = await req("/v1/admin/products", { admin: ADMIN });
  const freeCall = products.json.products[0].features.find((f) => f.key === "freeCall");
  assert.equal(freeCall.enabled, false);
  assert.equal(freeCall.defaultEnabled, false);
  assert.equal(freeCall.sensitive, true);
});

test("neznámý produkt: features i aktivace 404", async () => {
  assert.equal((await req("/v1/products/NEEXISTUJE/features")).status, 404);
  const res = await req("/v1/installations/activate", {
    method: "POST",
    body: { ...activateBody(randomUUID()), productId: "NEEXISTUJE" },
  });
  assert.equal(res.status, 404);
  assert.equal(res.json.error, "unknown_product");
});

test("validace vstupů aktivace", async () => {
  const badUuid = await req("/v1/installations/activate", {
    method: "POST",
    body: activateBody("neni-uuid"),
  });
  assert.equal(badUuid.status, 400);

  const badPlatform = await req("/v1/installations/activate", {
    method: "POST",
    body: activateBody(randomUUID(), { platform: "amiga" }),
  });
  assert.equal(badPlatform.status, 400);

  const badCountry = await req("/v1/installations/activate", {
    method: "POST",
    body: activateBody(randomUUID(), { country: "DE" }),
  });
  assert.equal(badCountry.status, 400);
});

let installationId;
let licenseId;
let licenseKey;

test("aktivace je idempotentní, země se bez volby neukládá", async () => {
  installationId = randomUUID();
  const first = await req("/v1/installations/activate", {
    method: "POST",
    body: activateBody(installationId),
  });
  assert.equal(first.status, 200);
  assert.equal(first.json.ok, true);
  assert.equal(first.json.license.edition, "COMMUNITY");
  assert.equal(first.json.license.status, "active");
  assert.equal(first.json.license.expiresAt, null);
  assert.deepEqual(first.json.license.entitlements, ["sam.training.core"]);
  assert.equal(first.json.features.safetyExit, false);
  assert.ok(first.json.publicKeyJwk);
  assert.ok(first.json.serverTime);
  licenseId = first.json.license.licenseId;
  licenseKey = first.json.licenseKey;

  // Token: base64url(payload).base64url(sig), podpis ověřitelný veřejným klíčem.
  const [payloadB64, sigB64] = licenseKey.split(".");
  const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  assert.equal(payload.license_id, licenseId);
  assert.equal(payload.instance_id, installationId);
  assert.equal(payload.product_id, "BEZPECNE_SE_SAMEM");
  assert.equal(payload.edition, "COMMUNITY");
  assert.deepEqual(payload.entitlements, ["sam.training.core"]);
  assert.equal(payload.expires_at, null);
  const pub = createPublicKey({ key: first.json.publicKeyJwk, format: "jwk" });
  assert.equal(
    cryptoVerify(null, Buffer.from(payloadB64), pub, Buffer.from(sigB64, "base64url")),
    true,
  );

  // Bez volby země: v admin seznamu je country null, žádný token ani IP.
  const list = await req("/v1/admin/installations?productId=BEZPECNE_SE_SAMEM", {
    admin: ADMIN,
  });
  const mine = list.json.installations.find((i) => i.licenseId === licenseId);
  assert.ok(mine);
  assert.equal(mine.country, null);
  assert.equal("installationId" in mine, false);
  assert.equal(JSON.stringify(list.json).includes(licenseKey), false);

  // Opakovaná aktivace: stejná licence, aktualizace verze; země zvolená uživatelem.
  const second = await req("/v1/installations/activate", {
    method: "POST",
    body: activateBody(installationId, {
      appVersion: "1.19.1",
      platform: "android",
      country: "CZ",
    }),
  });
  assert.equal(second.json.license.licenseId, licenseId);
  assert.equal(second.json.licenseKey, licenseKey);

  // Aktivace bez země dřívější volbu nepřepíše.
  await req("/v1/installations/activate", {
    method: "POST",
    body: activateBody(installationId),
  });
  const list2 = await req("/v1/admin/installations", { admin: ADMIN });
  const mine2 = list2.json.installations.find((i) => i.licenseId === licenseId);
  assert.equal(mine2.country, "CZ");
});

test("heartbeat: platný token, aktualizace, neplatný 401", async () => {
  const ok = await req("/v1/installations/heartbeat", {
    method: "POST",
    token: licenseKey,
    body: { appVersion: "1.19.2", platform: "android" },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.license.licenseId, licenseId);
  assert.equal(ok.json.license.status, "active");
  assert.ok(ok.json.features);
  assert.ok(ok.json.serverTime);

  const list = await req("/v1/admin/installations", { admin: ADMIN });
  assert.equal(
    list.json.installations.find((i) => i.licenseId === licenseId).appVersion,
    "1.19.2",
  );

  const bad = await req("/v1/installations/heartbeat", {
    method: "POST",
    token: "neplatny.token",
    body: { appVersion: "1.19.2", platform: "android" },
  });
  assert.equal(bad.status, 401);

  const missing = await req("/v1/installations/heartbeat", {
    method: "POST",
    body: {},
  });
  assert.equal(missing.status, 401);
});

test("admin auth: bez tokenu / špatný token 401", async () => {
  assert.equal((await req("/v1/admin/overview")).status, 401);
  assert.equal((await req("/v1/admin/overview", { admin: "spatny" })).status, 401);
  const ok = await req("/v1/admin/overview", { admin: ADMIN });
  assert.equal(ok.status, 200);
  assert.ok(ok.json.overview.products >= 1);
  assert.ok(ok.json.overview.installationsTotal >= 1);
  assert.ok(ok.json.overview.installationsActive30d >= 1);
  assert.ok(Array.isArray(ok.json.overview.byProduct));
});

test("admin bez env tokenu vrací 503", async () => {
  const other = await start({ adminToken: null });
  try {
    const res = await fetch(`${other.base}/v1/admin/overview`, {
      headers: { "x-control-admin-token": "cokoliv" },
    });
    assert.equal(res.status, 503);
    // Veřejná část dál běží.
    const health = await fetch(`${other.base}/healthz`);
    assert.equal(health.status, 200);
  } finally {
    await other.app.close();
  }
});

test("citlivá funkce vyžaduje confirm (409), pak se přepne", async () => {
  const noConfirm = await req(
    "/v1/admin/products/BEZPECNE_SE_SAMEM/features/serverAi",
    { method: "POST", admin: ADMIN, body: { enabled: false } },
  );
  assert.equal(noConfirm.status, 409);

  const confirmed = await req(
    "/v1/admin/products/BEZPECNE_SE_SAMEM/features/serverAi",
    { method: "POST", admin: ADMIN, body: { enabled: false, confirm: true } },
  );
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.json.features.serverAi, false);

  // Necitlivá funkce confirm nepotřebuje.
  const plain = await req("/v1/admin/products/BEZPECNE_SE_SAMEM/features/feedback", {
    method: "POST",
    admin: ADMIN,
    body: { enabled: false },
  });
  assert.equal(plain.status, 200);
  assert.equal(plain.json.features.feedback, false);

  // Vrátit zpět pro další testy.
  await req("/v1/admin/products/BEZPECNE_SE_SAMEM/features/serverAi", {
    method: "POST",
    admin: ADMIN,
    body: { enabled: true, confirm: true },
  });
  await req("/v1/admin/products/BEZPECNE_SE_SAMEM/features/feedback", {
    method: "POST",
    admin: ADMIN,
    body: { enabled: true },
  });
});

test("registrace dalšího produktu a jeho aktivace", async () => {
  const created = await req("/v1/admin/products", {
    method: "POST",
    admin: ADMIN,
    body: {
      productId: "DALSI_APLIKACE",
      name: "Další aplikace",
      entitlements: ["dalsi.core"],
      features: [
        { key: "beta", name: "Beta", description: "", defaultEnabled: false, sensitive: false },
      ],
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.product.productId, "DALSI_APLIKACE");

  const duplicate = await req("/v1/admin/products", {
    method: "POST",
    admin: ADMIN,
    body: { productId: "DALSI_APLIKACE", name: "Znovu" },
  });
  assert.equal(duplicate.status, 409);

  const features = await req("/v1/products/DALSI_APLIKACE/features");
  assert.deepEqual(features.json.features, { beta: false });

  const act = await req("/v1/installations/activate", {
    method: "POST",
    body: {
      productId: "DALSI_APLIKACE",
      installationId: randomUUID(),
      appVersion: "0.1.0",
      platform: "desktop",
      country: "SK",
    },
  });
  assert.equal(act.status, 200);
  assert.deepEqual(act.json.license.entitlements, ["dalsi.core"]);
});

test("revoke blokuje heartbeat i aktivaci, restore odblokuje", async () => {
  const revoke = await req(`/v1/admin/installations/${licenseId}/revoke`, {
    method: "POST",
    admin: ADMIN,
    body: {},
  });
  assert.equal(revoke.status, 200);
  assert.equal(revoke.json.license.status, "revoked");

  const hb = await req("/v1/installations/heartbeat", {
    method: "POST",
    token: licenseKey,
    body: { appVersion: "1.19.2", platform: "android" },
  });
  assert.equal(hb.status, 403);
  assert.equal(hb.json.status, "revoked");

  const act = await req("/v1/installations/activate", {
    method: "POST",
    body: activateBody(installationId),
  });
  assert.equal(act.status, 403);
  assert.equal(act.json.status, "revoked");
  assert.equal(act.json.licenseKey, undefined);

  const restore = await req(`/v1/admin/installations/${licenseId}/restore`, {
    method: "POST",
    admin: ADMIN,
    body: {},
  });
  assert.equal(restore.json.license.status, "active");

  const hb2 = await req("/v1/installations/heartbeat", {
    method: "POST",
    token: licenseKey,
    body: { appVersion: "1.19.2", platform: "android" },
  });
  assert.equal(hb2.status, 200);
});

test("audit obsahuje admin akce bez osobních údajů", async () => {
  const res = await req("/v1/admin/audit", { admin: ADMIN });
  assert.equal(res.status, 200);
  const actions = res.json.audit.map((a) => a.action);
  assert.ok(actions.includes("product_created"));
  assert.ok(actions.includes("feature_toggled"));
  assert.ok(actions.includes("installation_revoked"));
  assert.ok(actions.includes("installation_restored"));
  assert.equal(JSON.stringify(res.json).includes(licenseKey), false);
});

test("výmaz vlastní instalace (právo na výmaz)", async () => {
  const del = await req("/v1/installations/me", {
    method: "DELETE",
    token: licenseKey,
  });
  assert.equal(del.status, 200);
  assert.deepEqual(del.json, { ok: true });

  const hb = await req("/v1/installations/heartbeat", {
    method: "POST",
    token: licenseKey,
    body: { appVersion: "1.19.2", platform: "android" },
  });
  assert.equal(hb.status, 401);

  // Po výmazu vznikne při nové aktivaci nová licence.
  const act = await req("/v1/installations/activate", {
    method: "POST",
    body: activateBody(installationId),
  });
  assert.equal(act.status, 200);
  assert.notEqual(act.json.license.licenseId, licenseId);
});

test("retence maže instalace neaktivní déle než 180 dní", async () => {
  const act = await req("/v1/installations/activate", {
    method: "POST",
    body: activateBody(randomUUID()),
  });
  const oldLicense = act.json.license.licenseId;
  const longAgo = new Date(Date.now() - 181 * 86_400_000).toISOString();
  app.db
    .prepare("UPDATE installations SET last_seen_at = ? WHERE license_id = ?")
    .run(longAgo, oldLicense);
  const removed = app.cleanupRetention();
  assert.ok(removed >= 1);
  const row = app.db
    .prepare("SELECT license_id FROM installations WHERE license_id = ?")
    .get(oldLicense);
  assert.equal(row, undefined);
});

test("admin UI bez session: přihlašovací formulář, CSP, žádný token ani externí zdroj", async () => {
  const res = await req("/admin");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/html/);
  assert.match(res.headers.get("content-security-policy"), /default-src 'none'/);
  assert.ok(res.text.includes('type="email"'));
  assert.ok(res.text.includes('autocomplete="current-password"'));
  assert.equal(res.text.includes("sessionStorage"), false);
  assert.equal(res.text.includes("Admin token"), false);
  assert.equal(/src\s*=\s*"https?:/i.test(res.text), false);
  assert.equal(/href\s*=\s*"https?:/i.test(res.text), false);
});

test("rate limit aktivace", async () => {
  const limited = await start({ rateLimits: { activate: 2, heartbeat: 100, windowMs: 60_000 } });
  try {
    const post = () =>
      fetch(`${limited.base}/v1/installations/activate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(activateBody(randomUUID())),
      });
    assert.equal((await post()).status, 200);
    assert.equal((await post()).status, 200);
    assert.equal((await post()).status, 429);
  } finally {
    await limited.app.close();
  }
});

test("CORS jen pro povolený origin produktu", async () => {
  const ok = await fetch(`${base}/v1/installations/activate`, {
    method: "OPTIONS",
    headers: {
      origin: "https://zachranar.tatovacesta.cz",
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type",
    },
  });
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get("access-control-allow-origin"), "https://zachranar.tatovacesta.cz");
  const bad = await fetch(`${base}/v1/installations/activate`, {
    method: "OPTIONS",
    headers: { origin: "https://evil.example", "access-control-request-method": "POST" },
  });
  assert.equal(bad.status, 403);
  assert.equal(bad.headers.get("access-control-allow-origin"), null);
  const act = await fetch(`${base}/v1/installations/activate`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://zachranar.tatovacesta.cz" },
    body: JSON.stringify(activateBody(randomUUID())),
  });
  assert.equal(act.status, 200);
  assert.equal(act.headers.get("access-control-allow-origin"), "https://zachranar.tatovacesta.cz");
});

test("licenseId má Synthesis prefix", async () => {
  const res = await req("/v1/installations/activate", {
    method: "POST",
    body: activateBody(randomUUID()),
  });
  assert.equal(res.status, 200);
  assert.match(res.json.license.licenseId, /^SYN-SAM-LICENSE-[0-9a-f-]{36}$/);
});
