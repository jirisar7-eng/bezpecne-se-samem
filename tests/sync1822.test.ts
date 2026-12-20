/**
 * Synchronizace mezi zařízeními (1.18.22) — klient:
 * jednotná ID SYN-SAM-…, migrace starých ID bez ztráty odkazů,
 * slučování pokroku/odznaků bez ztráty, profily a situace po
 * záznamech s tombstony, nastavení bez citlivých klíčů a dvě
 * zařízení proti falešnému serveru (offline úpravy, konflikt).
 */
import test from "node:test";
import assert from "node:assert/strict";

// localStorage + window před importem modulů aplikace.
class MemoryStorage {
  private map = new Map<string, string>();
  get length() { return this.map.size; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}
const storage = new MemoryStorage();
(globalThis as Record<string, unknown>).localStorage = storage;
(globalThis as Record<string, unknown>).window = globalThis;
(globalThis as Record<string, unknown>).CustomEvent = class {
  constructor(public type: string, public detail?: unknown) {}
};
const listeners = new Map<string, Set<() => void>>();
(globalThis as Record<string, unknown>).addEventListener = (t: string, fn: () => void) => {
  if (!listeners.has(t)) listeners.set(t, new Set());
  listeners.get(t)!.add(fn);
};
(globalThis as Record<string, unknown>).removeEventListener = () => {};
(globalThis as Record<string, unknown>).dispatchEvent = () => true;

const { isSynthesisId, newSynthesisId } = await import("../src/lib/ids");
const sync = await import("../src/lib/sync");
const { DEFAULT_SETTINGS } = await import("../src/lib/storage");

function profile(id: string, name: string, updatedAt: string) {
  return {
    id, name, age: null, avatar: "sam" as const, street: "", houseNumber: "",
    city: "", placeNote: "", access: { state: "neuvedeno" as const, note: "" },
    healthNotes: "", healthNotesAllowed: false, adultsAtHome: "",
    closeContact: "", theme: DEFAULT_SETTINGS.theme, updatedAt,
  };
}

test("ID mají tvar SYN-SAM-TYP-uuid a jsou unikátní", () => {
  const a = newSynthesisId("PROFILE");
  const b = newSynthesisId("PROFILE");
  assert.ok(isSynthesisId(a, "PROFILE"));
  assert.notEqual(a, b);
  assert.equal(isSynthesisId(a, "SCENARIO"), false);
  assert.equal(isSynthesisId("p1", "PROFILE"), false);
});

test("migrace starých ID přepíše odkazy v pokroku i odznacích", () => {
  storage.clear();
  storage.setItem("mz_profiles", JSON.stringify({
    profiles: [profile("p1", "Dítě", "2026-12-01T00:00:00.000Z")],
    activeId: "p1",
  }));
  storage.setItem("mz_progress_profiles", JSON.stringify({
    p1: { pozar: { stars: 3, count: 1, skills: {} }, custom_123: { stars: 2, count: 1, skills: {} } },
  }));
  storage.setItem("mz_badges_profiles", JSON.stringify({ p1: ["first-training"] }));
  storage.setItem("mz_custom_scenarios", JSON.stringify([{
    id: "custom_123", custom: true, icon: "x", title: "Vlastní",
    description: "d", number: "112", numberName: "tísňová linka",
    steps: [
      { question: "q1", options: [{ text: "a", ok: true, reply: "r" }, { text: "b", ok: false, reply: "r" }] },
      { question: "q2", options: [{ text: "a", ok: true, reply: "r" }, { text: "b", ok: false, reply: "r" }] },
    ],
    closing: "c",
  }]));
  const migrated = sync.migrateLocalIds();
  assert.deepEqual(migrated, { profiles: 1, scenarios: 1 });
  const profiles = JSON.parse(storage.getItem("mz_profiles")!);
  const newId = profiles.profiles[0].id;
  assert.ok(isSynthesisId(newId, "PROFILE"));
  assert.equal(profiles.activeId, newId);
  const progress = JSON.parse(storage.getItem("mz_progress_profiles")!);
  assert.equal(progress[newId].pozar.stars, 3);
  const scenarioKeys = Object.keys(progress[newId]);
  assert.ok(scenarioKeys.some((k) => isSynthesisId(k, "SCENARIO")));
  const badges = JSON.parse(storage.getItem("mz_badges_profiles")!);
  assert.deepEqual(badges[newId], ["first-training"]);
  // Opakovaná migrace nic nemění (ID se nerecyklují ani nepřepisují).
  assert.deepEqual(sync.migrateLocalIds(), { profiles: 0, scenarios: 0 });
});

test("slučování pokroku a odznaků nic neztrácí", () => {
  const id = newSynthesisId("PROFILE");
  const merged = sync.mergeProgress(
    { [id]: { pozar: { stars: 3, count: 1, skills: { "uvedl-adresu": 1 } } } },
    { [id]: { pozar: { stars: 1, count: 4, skills: { "popsal-situaci": 2 } }, uraz: { stars: 2, count: 1, skills: {} } } },
  );
  assert.equal(merged[id].pozar.stars, 3);
  assert.equal(merged[id].pozar.count, 4);
  assert.equal(merged[id].pozar.skills["uvedl-adresu"], 1);
  assert.equal(merged[id].pozar.skills["popsal-situaci"], 2);
  assert.equal(merged[id].uraz.stars, 2);
  assert.deepEqual(
    sync.mergeBadges({ [id]: ["first-training"] }, { [id]: ["calm-head"] })[id].sort(),
    ["calm-head", "first-training"],
  );
});

test("profily po záznamech: novější vyhrává, tombstone maže", () => {
  const id = newSynthesisId("PROFILE");
  const older = profile(id, "Staré", "2026-12-01T00:00:00.000Z");
  const newer = profile(id, "Nové", "2026-12-02T00:00:00.000Z");
  assert.equal(sync.mergeRecords([older], [newer])[0].name, "Nové");
  const tombstone = { ...newer, deletedAt: "2026-12-03T00:00:00.000Z", updatedAt: "2026-12-03T00:00:00.000Z" };
  const merged = sync.mergeRecords([newer], [tombstone]);
  assert.equal(merged[0].deletedAt, "2026-12-03T00:00:00.000Z");
  // Starší živý záznam z druhého zařízení smazaný nevrátí.
  assert.equal(sync.mergeRecords([older], merged)[0].deletedAt, "2026-12-03T00:00:00.000Z");
});

test("nastavení pro synchronizaci neobsahuje citlivé klíče", () => {
  const settings = {
    ...DEFAULT_SETTINGS,
    ai: {
      ...DEFAULT_SETTINGS.ai,
      apiKey: "tajny", groqApiKey: "tajny2", cloudflareAccountId: "ucet",
      customBaseUrl: "https://example.invalid", customApiKey: "tajny3",
    },
  };
  const clean = JSON.stringify(sync.sanitizeSettingsForSync(settings));
  assert.ok(!clean.includes("tajny"));
  assert.ok(!clean.includes("ucet"));
  assert.ok(!clean.includes("example.invalid"));
});

// ── Dvě zařízení proti falešnému serveru ─────────────────────
interface ServerDoc { payload: unknown; version: number }
function fakeServer() {
  const docs = new Map<string, ServerDoc>();
  const fetchFn = async (url: string, init: RequestInit = {}) => {
    const path = String(url);
    const method = init.method ?? "GET";
    const json = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (path.endsWith("/api/sync") && method === "GET") {
      return json(200, {
        ok: true,
        documents: [...docs.entries()].map(([docKey, d]) => ({
          docKey, docId: newSynthesisId("DOCUMENT"), version: d.version,
          updatedAt: new Date().toISOString(), updatedBy: null,
        })),
      });
    }
    const m = path.match(/\/api\/sync\/([a-z_]+)$/);
    if (m && method === "GET") {
      const doc = docs.get(m[1]);
      return doc ? json(200, { ok: true, payload: doc.payload, version: doc.version })
        : json(404, { ok: false, error: "není" });
    }
    if (m && method === "PUT") {
      const body = JSON.parse(String(init.body));
      const current = docs.get(m[1]);
      const currentVersion = current?.version ?? 0;
      if (body.baseVersion !== currentVersion) {
        return json(409, { ok: false, error: "konflikt", current: { version: currentVersion, payload: current?.payload } });
      }
      docs.set(m[1], { payload: body.payload, version: currentVersion + 1 });
      return json(200, { ok: true, version: currentVersion + 1 });
    }
    return json(404, { ok: false });
  };
  return { docs, fetchFn };
}

function seedDevice(name: string) {
  storage.clear();
  const id = newSynthesisId("PROFILE");
  storage.setItem("mz_profiles", JSON.stringify({
    profiles: [profile(id, name, new Date().toISOString())], activeId: id,
  }));
  storage.setItem("mz_server_session", "token-test");
  const state = sync.loadSyncState();
  state.enabled = true;
  sync.saveSyncState(state);
  return id;
}

test("dvě zařízení: nahrání, stažení a offline konflikt se sloučí", async () => {
  const server = fakeServer();
  (globalThis as Record<string, unknown>).fetch = server.fetchFn;

  // Zařízení A nahraje profil a pokrok.
  const idA = seedDevice("Dítě A");
  storage.setItem("mz_progress_profiles", JSON.stringify({
    [idA]: { pozar: { stars: 3, count: 1, skills: {} } },
  }));
  let state = await sync.syncNow("", "merge");
  assert.equal(state.lastError, null);
  assert.equal(server.docs.size, 5);

  // Zařízení B (čerstvé) stáhne data ze serveru při prvním zapnutí.
  const snapshotA = new Map<string, string>();
  for (let i = 0; i < storage.length; i += 1) {
    const k = storage.key(i)!;
    snapshotA.set(k, storage.getItem(k)!);
  }
  seedDevice("Dítě B");
  state = await sync.syncNow("", "merge");
  assert.equal(state.lastError, null);
  const profilesB = JSON.parse(storage.getItem("mz_profiles")!);
  assert.ok(profilesB.profiles.some((p: { id: string }) => p.id === idA));

  // Offline úprava na B (pokrok) + mezitím úprava na serveru z A:
  // konflikt 409 se sloučí bez ztráty.
  storage.setItem("mz_progress_profiles", JSON.stringify({
    [idA]: { pozar: { stars: 3, count: 2, skills: {} }, uraz: { stars: 2, count: 1, skills: {} } },
  }));
  const serverProgress = server.docs.get("progress")!;
  server.docs.set("progress", {
    version: serverProgress.version + 1,
    payload: { byProfile: { [idA]: { pozar: { stars: 3, count: 5, skills: {} } } } },
  });
  state = await sync.syncNow("", "merge");
  assert.equal(state.lastError, null);
  const progress = JSON.parse(storage.getItem("mz_progress_profiles")!);
  assert.equal(progress[idA].pozar.count, 5);
  assert.equal(progress[idA].uraz.stars, 2);
});

test("razítko nastavení se nastavuje při lokální úpravě (Synthesis ID fáze 3)", async () => {
  storage.clear();
  const { saveSettings, DEFAULT_SETTINGS: defaults } = await import("../src/lib/storage");
  // Sync stav existuje (zařízení už synchronizovalo), razítko staré.
  sync.loadSyncState();
  const before = JSON.parse(storage.getItem("mz_sync_state")!);
  before.settingsUpdatedAt = "2026-12-01T00:00:00.000Z";
  storage.setItem("mz_sync_state", JSON.stringify(before));

  saveSettings({ ...defaults, calmMode: false });
  const after = JSON.parse(storage.getItem("mz_sync_state")!);
  assert.ok(
    after.settingsUpdatedAt > "2026-12-01T00:00:00.000Z",
    "lokální úprava posunula settingsUpdatedAt",
  );
  // Dokument k odeslání nese nové razítko, ne staré.
  const docs = sync.buildLocalDocuments();
  assert.equal(docs.settings.updatedAt, after.settingsUpdatedAt);

  // markSyncDirty('settings') razítko posune taky.
  const state = sync.loadSyncState();
  state.settingsUpdatedAt = "2026-12-01T00:00:00.000Z";
  sync.saveSyncState(state);
  sync.markSyncDirty("settings");
  assert.ok(sync.loadSyncState().settingsUpdatedAt! > "2026-12-01T00:00:00.000Z");
});

test("birthYear profilu: jen rok projde validací, datum ne (Synthesis ID fáze 3)", async () => {
  const { validateProfile } = await import("../src/lib/storageValidator");
  const baseProfile = profile(newSynthesisId("PROFILE"), "Dítě", "2026-12-17T10:00:00.000Z");
  assert.equal(validateProfile({ ...baseProfile, birthYear: 2017 }).birthYear, 2017);
  assert.equal(validateProfile({ ...baseProfile, birthYear: "2017-12-30" }).birthYear, null);
  assert.equal(validateProfile({ ...baseProfile, birthYear: 2017.5 }).birthYear, null);
  assert.equal(validateProfile({ ...baseProfile }).birthYear, null);
});
