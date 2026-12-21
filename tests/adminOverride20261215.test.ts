/**
 * Osobní odemčení přepínačů jen pro admin účet + plná
 * automatická synchronizace (Jiří 15. 12. 2026).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_FEATURE_FLAGS,
  SENSITIVE_FEATURE_KEYS,
  decideAdminAutoSync,
  fetchFeatureFlagsState,
  initialFeatureFlags,
  mergeFeatureFlags,
  mergeFeatureFlagsWithOverride,
  normalizeFeatureFlags,
} from "../src/lib/featureFlags";

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [process.cwd(), join(here, ".."), join(here, "..", "..", "maly-zachranar-pwa"), join(here, "..", "..", "maly-zachranar")];
const root = candidates.find((c) => existsSync(join(c, "src/lib/featureFlags.ts"))) ?? candidates[0];
const read = (p: string) => readFileSync(join(root, p), "utf8");

test("sofieChat: citlivý, výchozí vypnutý, při startu zavřený", () => {
  assert.equal(DEFAULT_FEATURE_FLAGS.sofieChat, false);
  assert.ok(SENSITIVE_FEATURE_KEYS.includes("sofieChat"));
  assert.equal(normalizeFeatureFlags(null).sofieChat, false);
  assert.equal(normalizeFeatureFlags({ flags: { sofieChat: true } }).sofieChat, true);
  const cachedOn = { ...DEFAULT_FEATURE_FLAGS, sofieChat: true, freeCall: true };
  const initial = initialFeatureFlags(cachedOn, cachedOn);
  assert.equal(initial.sofieChat, false, "chat se Sofií se z mezipaměti při startu neaktivuje");
  assert.equal(initial.freeCall, false);
});

test("merge s override: Control odemčený klíč nezavře, bez override zavře", () => {
  const backend = { ...DEFAULT_FEATURE_FLAGS, freeCall: true, sofieChat: true, sync: true };
  const control = { ...DEFAULT_FEATURE_FLAGS, freeCall: false, sofieChat: false, sync: false };
  const withOverride = mergeFeatureFlagsWithOverride(backend, control, ["freeCall", "sofieChat"]);
  assert.equal(withOverride.freeCall, true, "odemčený volný hovor Control nezavře");
  assert.equal(withOverride.sofieChat, true);
  assert.equal(withOverride.sync, false, "neodemčený klíč dál platí AND obou zdrojů");
  const without = mergeFeatureFlagsWithOverride(backend, control, []);
  assert.equal(without.freeCall, false);
  assert.deepEqual(without, mergeFeatureFlags(backend, control));
});

test("merge s override: zamčený klíč Control neotevře, safetyExit nikdy", () => {
  const backend = { ...DEFAULT_FEATURE_FLAGS, freeCall: false, safetyExit: true };
  const control = { ...DEFAULT_FEATURE_FLAGS, freeCall: true, safetyExit: true };
  const merged = mergeFeatureFlagsWithOverride(backend, control, ["freeCall", "safetyExit"]);
  assert.equal(merged.freeCall, false, "osobně zamčené zůstává zamčené");
  assert.equal(merged.safetyExit, false, "SAFETY_EXIT je v kódu neaktivní i po odemčení");
  assert.equal(mergeFeatureFlagsWithOverride(null, control, ["freeCall"]).safetyExit, false);
});

test("fetchFeatureFlagsState: Authorization, override klíče a cache bez odemčení", async () => {
  const store = new Map<string, string>([["mz_server_session", "test-token"]]);
  const g = globalThis as Record<string, unknown>;
  const prevStorage = g.localStorage;
  const prevFetch = g.fetch;
  g.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  };
  let seenAuth: string | null = null;
  g.fetch = async (_url: string, init?: RequestInit) => {
    seenAuth = (init?.headers as Record<string, string> | undefined)?.Authorization ?? null;
    return {
      ok: true,
      json: async () => ({
        ok: true,
        flags: { freeCall: true, sync: true, safetyExit: true },
        adminOverride: { active: true, keys: ["freeCall", "neznamyKlic"] },
        resolver: null,
      }),
    };
  };
  try {
    const state = await fetchFeatureFlagsState("");
    assert.equal(seenAuth, "Bearer test-token", "přihlášená session se posílá backendu");
    assert.equal(state.flags.freeCall, true);
    assert.equal(state.flags.safetyExit, false);
    assert.deepEqual(state.overrideKeys, ["freeCall"], "neznámé klíče se zahodí");
    const cache = JSON.parse(store.get("mz_feature_flags") ?? "{}") as {
      flags?: Record<string, boolean>;
      overrideKeys?: unknown;
    };
    assert.equal(cache.flags?.freeCall, false, "odemčení se do mezipaměti neukládá jako zapnuté");
    assert.equal(cache.flags?.sync, true);
    assert.equal(cache.overrideKeys, undefined, "override klíče se necachují");

    // Anonym: bez session bez Authorization, override neplatí.
    store.delete("mz_server_session");
    seenAuth = null;
    g.fetch = async (_url: string, init?: RequestInit) => {
      seenAuth = (init?.headers as Record<string, string> | undefined)?.Authorization ?? null;
      return {
        ok: true,
        json: async () => ({
          ok: true,
          flags: { freeCall: false },
          adminOverride: { active: false, keys: ["freeCall"] },
        }),
      };
    };
    const anon = await fetchFeatureFlagsState("");
    assert.equal(seenAuth, null);
    assert.deepEqual(anon.overrideKeys, []);
    assert.equal(anon.flags.freeCall, false);
  } finally {
    g.localStorage = prevStorage;
    g.fetch = prevFetch;
  }
});

test("plná automatická synchronizace: rozhodnutí podle override a ručního vypnutí", () => {
  const flagsOn = { ...DEFAULT_FEATURE_FLAGS, sync: true, extendedSync: true };
  const both = decideAdminAutoSync({
    overrideKeys: ["sync", "extendedSync", "freeCall"],
    flags: flagsOn,
    accountEmail: "admin@example.cz",
    manuallyDisabledFor: null,
  });
  assert.deepEqual(both, { enable: true, extendedSync: true });

  const noOverride = decideAdminAutoSync({
    overrideKeys: [],
    flags: flagsOn,
    accountEmail: "admin@example.cz",
    manuallyDisabledFor: null,
  });
  assert.deepEqual(noOverride, { enable: false, extendedSync: false }, "bez override se nic samo nezapne");

  const onlySync = decideAdminAutoSync({
    overrideKeys: ["sync"],
    flags: flagsOn,
    accountEmail: "admin@example.cz",
    manuallyDisabledFor: null,
  });
  assert.equal(onlySync.enable, false, "chybí odemčený extendedSync");

  const lockedEffective = decideAdminAutoSync({
    overrideKeys: ["sync", "extendedSync"],
    flags: { ...flagsOn, extendedSync: false },
    accountEmail: "admin@example.cz",
    manuallyDisabledFor: null,
  });
  assert.equal(lockedEffective.enable, false, "účinně zamčené se nezapne");

  const manuallyOff = decideAdminAutoSync({
    overrideKeys: ["sync", "extendedSync"],
    flags: flagsOn,
    accountEmail: "Admin@Example.cz",
    manuallyDisabledFor: "admin@example.cz",
  });
  assert.deepEqual(manuallyOff, { enable: false, extendedSync: false }, "ruční vypnutí pro účet auto-zapnutí blokuje");

  const otherAccountOff = decideAdminAutoSync({
    overrideKeys: ["sync", "extendedSync"],
    flags: flagsOn,
    accountEmail: "admin@example.cz",
    manuallyDisabledFor: "jiny@example.cz",
  });
  assert.equal(otherAccountOff.enable, true, "ruční vypnutí jiného účtu neblokuje");
});

test("zapojení: App, hub, admin sekce a sync respektují override", () => {
  const app = read("src/App.tsx");
  assert.ok(app.includes("fetchFeatureFlagsState"));
  assert.ok(app.includes("mergeFeatureFlagsWithOverride(prev, result.features!, overrideKeysRef.current)"),
    "heartbeat Controlu nesmí zavřít override klíče");
  assert.ok(app.includes("maybeEnableAdminAutoSync"));
  assert.ok(app.includes("initAutoSync(settings.ai?.apiBase ?? \"\", () => extendedSyncRef.current)"));

  const hub = read("src/components/settings/SettingsAccount.tsx");
  assert.ok(hub.includes("fetchFeatureFlagsState"));
  assert.ok(hub.includes("mergeFeatureFlagsWithOverride"));
  assert.ok(hub.includes("adminOverrideSync="));

  const admin = read("src/components/settings/account/AdminFeatureFlags.tsx");
  assert.ok(admin.includes("Odemčení jen pro můj účet"));
  assert.ok(admin.includes("Odemknout vše pro můj účet"));
  assert.ok(admin.includes("Zamknout vše pro můj účet"));
  assert.ok(admin.includes("Odemknout pro můj účet:"));
  assert.ok(admin.includes("účinný stav pro mě"));
  assert.ok(admin.includes("v kódu neaktivní"));
  assert.ok(admin.includes("sám bez vaší fráze"), "trezor se sám neodemyká");

  const lib = read("src/lib/featureFlags.ts");
  assert.ok(lib.includes("/api/admin/features/override/${key}"));
  assert.ok(lib.includes("/api/admin/features/override-all"));
  assert.ok(lib.includes("myOverrides"));
  assert.ok(lib.includes("effectiveForMe"));

  const sync = read("src/lib/sync.ts");
  assert.ok(sync.includes("maybeEnableAdminAutoSync"));
  assert.ok(sync.includes("manuallyDisabledFor"));
  assert.ok(sync.includes('syncNow(apiBase, "merge", { extendedSync: extendedSyncNow() })'),
    "automatické běhy respektují účinný extendedSync");

  const syncUi = read("src/components/settings/account/SettingsAccountSync.tsx");
  assert.ok(syncUi.includes("Plná automatická synchronizace je pro váš účet zapnutá"));
  assert.ok(syncUi.includes("manuallyDisabledFor = form.accountEmail"));
  assert.ok(syncUi.includes("manuallyDisabledFor = null"), "ruční zapnutí příznak ruší");

  const vaultUi = read("src/components/settings/account/SettingsAccountVault.tsx");
  assert.ok(vaultUi.includes("unlockRememberedVault"));
  assert.ok(vaultUi.includes("vaultSyncNow(base, vault, { enabled: true })"),
    "trezor se sladí až po odemčení na zařízení");
});
