/** P2/P3 opravy 1.19.3 (bez změny verze): rate limit maže
 * prošlé klíče a nepřidává nad limit; produkce s prázdným
 * CONTROL_BASE_URL je fail-closed pro citlivé funkce, test/dev
 * local-only dál platí; Dockerfile kopíruje všechny testy. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { pruneRateLimitHits, rateLimitHit } from "./server/rateLimit.mjs";
import {
  createFeatureFlagTables, resetControlFlagsCache, resolveFeatureFlags,
} from "./server/featureFlags.mjs";

const savedEnv = { ...process.env };
test.after(() => {
  for (const k of ["CONTROL_BASE_URL", "NODE_ENV"]) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
  resetControlFlagsCache();
});
function memDb() {
  const d = new DatabaseSync(":memory:");
  createFeatureFlagTables(d);
  return d;
}

test("rate limit: nad limit se nepřidává a okno se neposouvá", () => {
  const hits = new Map();
  const t0 = 1_000_000;
  for (let i = 0; i < 3; i++) assert.equal(rateLimitHit(hits, "ip", 3, t0 + i), true);
  for (let i = 0; i < 50; i++) assert.equal(rateLimitHit(hits, "ip", 3, t0 + 10 + i), false);
  assert.equal(hits.get("ip").length, 3, "odmítnuté požadavky seznam nenafukují");
  // Po vypršení okna od povolených požadavků je zase místo.
  assert.equal(rateLimitHit(hits, "ip", 3, t0 + 60_001), true);
});

test("rate limit: prošlé klíče se mažou (prune), čerstvé zůstávají", () => {
  const hits = new Map();
  const t0 = 2_000_000;
  rateLimitHit(hits, "stara-ip", 30, t0);
  rateLimitHit(hits, "jina-ip", 30, t0);
  assert.equal(hits.size, 2);
  // Další požadavek po okně spustí promazání celé mapy.
  rateLimitHit(hits, "nova-ip", 30, t0 + 60_001);
  assert.equal(hits.has("stara-ip"), false);
  assert.equal(hits.has("jina-ip"), false);
  assert.deepEqual([...hits.keys()], ["nova-ip"]);
  pruneRateLimitHits(hits, t0 + 120_002);
  assert.equal(hits.size, 0);
});

test("produkce + prázdné CONTROL_BASE_URL: citlivé fail-closed, varování jednou", async () => {
  process.env.NODE_ENV = "production";
  process.env.CONTROL_BASE_URL = "";
  resetControlFlagsCache();
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...a) => warnings.push(a.join(" "));
  try {
    const r = await resolveFeatureFlags(memDb());
    assert.equal(r.resolver.mode, "fail-closed");
    assert.equal(r.flags.registration, false, "citlivá registrace zavřená");
    assert.equal(r.flags.serverAi, false, "citlivá serverová AI zavřená");
    assert.equal(r.flags.safetyExit, false);
    assert.equal(r.flags.freeCall, false, "volný hovor je citlivý: bez Controlu zavřený (P0)");
    assert.equal(r.flags.sync, true);
    assert.equal(r.flags.feedback, true);
    await resolveFeatureFlags(memDb());
  } finally {
    console.warn = origWarn;
  }
  const prod = warnings.filter((w) => w.includes("CONTROL_BASE_URL") && w.includes("production"));
  assert.equal(prod.length, 1, `varování právě jednou, bylo: ${warnings.join(" | ")}`);
});

test("test/dev + prázdné CONTROL_BASE_URL: local-only dál platí", async () => {
  for (const env of ["test", "development", undefined]) {
    if (env === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = env;
    process.env.CONTROL_BASE_URL = "";
    resetControlFlagsCache();
    const r = await resolveFeatureFlags(memDb());
    assert.equal(r.resolver.mode, "local-only", `NODE_ENV=${env}`);
    assert.equal(r.flags.registration, true, `NODE_ENV=${env}`);
    assert.equal(r.flags.serverAi, true, `NODE_ENV=${env}`);
    assert.equal(r.flags.safetyExit, false, "SAFETY_EXIT je vypnutý vždy");
  }
});

test("Dockerfile: všechny backend testy (test-*.mjs), hlavička 1.20.0", () => {
  const dockerfile = readFileSync(new URL("./Dockerfile", import.meta.url), "utf8");
  assert.match(dockerfile, /COPY server\.mjs test-\*\.mjs verze-sluzeb\.json \.\//);
  assert.match(dockerfile, /backend \(1\.20\.0\)/);
  assert.doesNotMatch(dockerfile, /1\.17\.0/);
});
