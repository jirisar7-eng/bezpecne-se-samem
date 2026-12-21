/** QA-001 Feature Resolver (1.19.2): poslední ověřená konfigurace
 * s TTL, fail-closed citlivé funkce, neplatná odpověď, souběžná
 * změna i souběžné dotazy, přímé API odmítne vypnutou funkci. */
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  createFeatureFlagTables, resetControlFlagsCache, resolveFeatureFlags,
  setFeatureFlag,
} from "./server/featureFlags.mjs";

const ALL_ON = { safetyExit: false, freeCall: true, serverAi: true, sync: true, feedback: true, registration: true };
const okRes = (features) => ({
  ok: true, status: 200,
  json: async () => ({ ok: true, productId: "BEZPECNE_SE_SAMEM", features }),
});
function memDb() {
  const d = new DatabaseSync(":memory:");
  createFeatureFlagTables(d);
  return d;
}
function setEnv(cacheMs, ttlMs) {
  process.env.CONTROL_BASE_URL = "http://control.stub:8787";
  process.env.CONTROL_CACHE_MS = String(cacheMs);
  process.env.CONTROL_STALE_TTL_MS = String(ttlMs);
  resetControlFlagsCache();
}
const T0 = Date.parse("2026-12-13T20:00:00Z");

test("ověřená konfigurace: AND s místními, meta se stářím, cache", async () => {
  setEnv(30_000, 300_000);
  const d = memDb();
  setFeatureFlag(d, "sync", false, "admin", false);
  let calls = 0;
  const fetchImpl = async () => { calls++; return okRes({ ...ALL_ON, feedback: false }); };
  const first = await resolveFeatureFlags(d, { fetchImpl, now: T0 });
  assert.equal(first.flags.feedback, false, "Control vypnul");
  assert.equal(first.flags.sync, false, "místní vypnul");
  assert.equal(first.flags.registration, true);
  assert.equal(first.resolver.mode, "control");
  assert.equal(first.resolver.ageSeconds, 0);
  assert.equal(first.resolver.stale, false);
  const second = await resolveFeatureFlags(d, { fetchImpl, now: T0 + 10_000 });
  assert.equal(calls, 1, "cache 30 s nevolá znovu");
  assert.equal(second.resolver.ageSeconds, 10);
});

test("výpadek v TTL: poslední ověřená platí; po TTL citlivé fail-closed, kill switch drží", async () => {
  setEnv(1_000, 300_000);
  const d = memDb();
  const verified = { ...ALL_ON, feedback: false };
  await resolveFeatureFlags(d, { fetchImpl: async () => okRes(verified), now: T0 });
  const down = async () => { throw new Error("fetch failed"); };
  const within = await resolveFeatureFlags(d, { fetchImpl: down, now: T0 + 60_000 });
  assert.equal(within.resolver.mode, "last-verified");
  assert.equal(within.resolver.stale, true);
  assert.equal(within.resolver.ageSeconds, 60);
  assert.equal(within.flags.registration, true, "v TTL citlivá dle ověřené");
  assert.equal(within.flags.feedback, false);
  const expired = await resolveFeatureFlags(d, { fetchImpl: down, now: T0 + 301_000 });
  assert.equal(expired.resolver.mode, "fail-closed");
  assert.equal(expired.flags.registration, false, "citlivá po TTL zavřená");
  assert.equal(expired.flags.serverAi, false, "citlivá po TTL zavřená");
  assert.equal(expired.flags.safetyExit, false);
  assert.equal(expired.flags.feedback, false, "kill switch se výpadkem nezruší");
  assert.equal(expired.flags.freeCall, false, "volný hovor je citlivý: po TTL zavřený (P0)");
});

test("nikdy neověřeno + Control nedostupný: citlivé zavřené, necitlivé místní", async () => {
  setEnv(1_000, 300_000);
  const r = await resolveFeatureFlags(memDb(), {
    fetchImpl: async () => { throw new Error("ENOTFOUND"); }, now: T0,
  });
  assert.equal(r.resolver.mode, "fail-closed");
  assert.equal(r.resolver.verifiedAt, null);
  assert.equal(r.flags.registration, false);
  assert.equal(r.flags.serverAi, false);
  assert.equal(r.flags.feedback, true);
  assert.equal(r.flags.sync, true);
});

test("neplatná/částečná odpověď se nepřijme, zkouší se další adresa", async () => {
  process.env.CONTROL_BASE_URL = "http://a.stub,http://b.stub";
  process.env.CONTROL_CACHE_MS = "1000";
  process.env.CONTROL_STALE_TTL_MS = "300000";
  resetControlFlagsCache();
  const urls = [];
  const r = await resolveFeatureFlags(memDb(), {
    now: T0,
    fetchImpl: async (url) => {
      urls.push(url);
      if (url.startsWith("http://a.stub")) return okRes({ feedback: false });
      return okRes({ ...ALL_ON, registration: false });
    },
  });
  assert.equal(urls.length, 2);
  assert.equal(r.flags.registration, false);
  assert.equal(r.resolver.mode, "control");
  // Obě neplatné -> fail-closed, ne částečné přijetí.
  resetControlFlagsCache();
  const bad = await resolveFeatureFlags(memDb(), {
    now: T0 + 5_000,
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ ok: false }) }),
  });
  assert.equal(bad.resolver.mode, "fail-closed");
  assert.equal(bad.flags.registration, false);
});

test("souběžné dotazy sdílí jeden refresh; local-only režim", async () => {
  setEnv(30_000, 300_000);
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 20));
    return okRes(ALL_ON);
  };
  const d = memDb();
  const results = await Promise.all([
    resolveFeatureFlags(d, { fetchImpl, now: T0 }),
    resolveFeatureFlags(d, { fetchImpl, now: T0 }),
    resolveFeatureFlags(d, { fetchImpl, now: T0 }),
  ]);
  assert.equal(calls, 1);
  assert.ok(results.every((r) => r.flags.registration === true));
  process.env.CONTROL_BASE_URL = "";
  resetControlFlagsCache();
  const local = await resolveFeatureFlags(d, {
    fetchImpl: async () => { throw new Error("nesmí se volat"); }, now: T0,
  });
  assert.equal(local.resolver.mode, "local-only");
  assert.equal(local.flags.registration, true);
});

test("setFeatureFlag: souběžný admin dostane konflikt, nic se nepřepíše", () => {
  const d = memDb();
  const conflict = setFeatureFlag(d, "feedback", false, "admin-b", false, false);
  assert.equal(conflict.conflict, true);
  assert.equal(conflict.enabled, true);
  const ok = setFeatureFlag(d, "feedback", false, "admin-a", false, true);
  assert.equal(ok.enabled, false);
});

// ---- integrace: stub Controlu + přímé API ----
let stubFeatures = { ...ALL_ON };
const control = createServer((req, res) => {
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ ok: true, productId: "BEZPECNE_SE_SAMEM", features: stubFeatures }));
});
await new Promise((r) => control.listen(0, "127.0.0.1", r));
process.env.CONTROL_BASE_URL = `http://127.0.0.1:${control.address().port}`;
process.env.CONTROL_CACHE_MS = "0";
process.env.CONTROL_STALE_TTL_MS = "300000";
resetControlFlagsCache();
const tmp = mkdtempSync(join(tmpdir(), "mz-resolver192-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-token-resolver192";
const { createApp } = await import("./server.mjs");
const server = await new Promise((r) => { const s = createApp().listen(0, "127.0.0.1", () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => {
  server.close(); server.closeAllConnections?.();
  control.close(); control.closeAllConnections?.();
  rmSync(tmp, { recursive: true, force: true });
  delete process.env.CONTROL_CACHE_MS;
  delete process.env.CONTROL_STALE_TTL_MS;
  resetControlFlagsCache();
});
async function req(path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers ?? {}) },
  });
  return { status: res.status, headers: res.headers, body: await res.json() };
}
const admin = { "x-admin-token": "test-token-resolver192" };

test("integrace: /api/features nese resolver meta a no-store", async () => {
  // Unit testy výše měnily env; integrační část si ji nastaví znovu.
  process.env.CONTROL_BASE_URL = `http://127.0.0.1:${control.address().port}`;
  process.env.CONTROL_CACHE_MS = "0";
  process.env.CONTROL_STALE_TTL_MS = "300000";
  resetControlFlagsCache();
  const r = await req("/api/features");
  assert.equal(r.status, 200);
  assert.equal(r.body.flags.registration, true);
  assert.equal(r.body.resolver.mode, "control");
  assert.ok(r.body.resolver.verifiedAt);
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("integrace: vypnutí v Controlu odmítne přímé API 403 feature_disabled", async () => {
  stubFeatures = { ...ALL_ON, feedback: false, registration: false };
  const feats = await req("/api/features");
  assert.equal(feats.body.flags.feedback, false);
  assert.equal(feats.body.flags.registration, false);
  const fb = await req("/api/feedback", {
    method: "POST", body: JSON.stringify({ text: "Podnět při vypnuté funkci." }),
  });
  assert.equal(fb.status, 403);
  assert.equal(fb.body.code, "feature_disabled");
  const reg = await req("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: "x@example.cz", password: "heslo12345",
      termsAccepted: true, termsVersion: "podminky-2026-12-15",
    }),
  });
  assert.equal(reg.status, 403);
  assert.equal(reg.body.code, "feature_disabled");
  // Administrace ukazuje účinný stav a detail resolveru.
  const adm = await req("/api/admin/features", { headers: admin });
  assert.equal(adm.body.effective.feedback, false);
  assert.equal(adm.body.resolver.mode, "control");
  assert.ok(Array.isArray(adm.body.resolver.bases));
  stubFeatures = { ...ALL_ON };
});

test("integrace: admin konflikt souběžné změny 409 + audit from->to", async () => {
  const conflict = await req("/api/admin/features/feedback", {
    method: "POST", headers: admin,
    body: JSON.stringify({ enabled: false, expectedEnabled: false }),
  });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.code, "feature_conflict");
  assert.equal(conflict.body.feature.enabled, true);
  const ok = await req("/api/admin/features/feedback", {
    method: "POST", headers: admin,
    body: JSON.stringify({ enabled: false, expectedEnabled: true }),
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.effective.feedback, false);
  const adm = await req("/api/admin/features", { headers: admin });
  assert.ok(adm.body.audit.some(
    (a) => a.target === "feature:feedback" && a.detail === "on->off",
  ));
  await req("/api/admin/features/feedback", {
    method: "POST", headers: admin, body: JSON.stringify({ enabled: true }),
  });
});

test("integrace: výpadek Controlu po expiraci TTL zavře citlivé funkce", async () => {
  await req("/api/features"); // ověřit čerstvou konfiguraci
  control.closeAllConnections?.();
  await new Promise((r) => control.close(r));
  process.env.CONTROL_STALE_TTL_MS = "0";
  const feats = await req("/api/features");
  assert.equal(feats.body.resolver.mode, "fail-closed");
  assert.equal(feats.body.flags.registration, false);
  assert.equal(feats.body.flags.serverAi, false);
  assert.equal(feats.body.flags.feedback, true, "necitlivá dle poslední ověřené/místní");
  const reg = await req("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: "y@example.cz", password: "heslo12345",
      termsAccepted: true, termsVersion: "podminky-2026-12-15",
    }),
  });
  assert.equal(reg.status, 403);
  assert.equal(reg.body.code, "feature_disabled");
});
