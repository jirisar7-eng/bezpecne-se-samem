/**
 * Trvalá fronta bezpečnostních událostí (audit GPT, úkol A):
 * hlášení S2+ z klientské brány Safety Core se před prvním
 * pokusem zapíše do localStorage a smaže až po potvrzení
 * serveru, takže restart aplikace ani delší výpadek sítě ho
 * neztratí. Odeslání z fronty znovu ověřuje účet, ověřený
 * e-mail a souhlas a záznam je vázaný na účet + backend —
 * jinému účtu se nikdy nepošle. Strop počtu/velikosti,
 * expirace 7 dní, deduplikace; duplicitní doručení je na
 * serveru bezpečné (monotónní stav, cooldown se neprodlužuje).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  MAX_SAFETY_EVENT_QUEUE_BYTES,
  MAX_SAFETY_EVENT_QUEUE_ITEMS,
  SAFETY_EVENT_QUEUE_KEY,
  SAFETY_EVENT_QUEUE_TTL_MS,
  flushSafetyEventQueue,
  loadQueuedSafetyEvents,
  reportSafetyEvent,
  setConsent,
  setKnownAccountEmail,
  setSessionToken,
} from "../src/lib/serverAi";

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [process.cwd(), join(here, "..")];
const root =
  candidates.find((c) => existsSync(join(c, "src/lib/serverAi.ts"))) ?? candidates[0];
const read = (p: string) => readFileSync(join(root, p), "utf8");

let storage = new Map<string, string>();
function installStorage(email = "rodic@example.cz", token: string | null = "token-a") {
  storage = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, String(v)),
    removeItem: (k: string) => storage.delete(k),
  };
  setKnownAccountEmail(email);
  setSessionToken(token);
}

interface FetchCall {
  url: string;
  init: { method?: string; headers?: Record<string, string>; body?: string };
}
let fetchCalls: FetchCall[] = [];
type FetchImpl = (call: FetchCall) => Promise<unknown>;
const okFetch: FetchImpl = async () => ({
  status: 200,
  json: async () => ({ ok: true, conversationId: "x".repeat(43) }),
});
const offlineFetch: FetchImpl = async () => {
  throw new Error("network");
};
let fetchImpl: FetchImpl = okFetch;
(globalThis as Record<string, unknown>).fetch = async (
  url: string,
  init: FetchCall["init"] = {},
) => {
  const call = { url: String(url), init };
  fetchCalls.push(call);
  return fetchImpl(call);
};
function resetFetch(impl: FetchImpl = okFetch) {
  fetchCalls = [];
  fetchImpl = impl;
}

const ai = {
  provider: "off",
  apiKey: "",
  enabled: false,
  model: "",
  serverMode: true,
  serverConsent: true,
  accountEmailVerified: true,
  apiBase: "http://backend.test",
  serverProvider: "groq",
} as never;

const S3 = [{ role: "user" as const, text: "Někdo mi sahá na pipinu" }];
const ctx = { language: "cs" as const, safetyEventSource: "free_call" as const };
const noRetry = { retryDelaysMs: [] as number[] };

test("offline: událost přežije restart a flush ji doručí a smaže", async () => {
  installStorage();
  resetFetch(offlineFetch);
  assert.equal(await reportSafetyEvent(ai, ctx, S3, {}, noRetry), false);
  assert.equal(loadQueuedSafetyEvents().length, 1, "záznam drží fronta");
  const raw = storage.get(SAFETY_EVENT_QUEUE_KEY) ?? "";
  assert.ok(!raw.includes("rodic@example.cz"), "e-mail účtu se do fronty neukládá");
  assert.ok(!raw.includes("token-a"), "session token se do fronty neukládá");

  // „Restart aplikace": stav žije jen v localStorage, flush
  // při dalším spuštění / návratu online doručí a vyčistí.
  resetFetch(okFetch);
  assert.equal(await flushSafetyEventQueue(ai), 1);
  assert.equal(fetchCalls.length, 1);
  assert.ok(fetchCalls[0].url.endsWith("/api/ai/safety-event"));
  assert.equal(fetchCalls[0].init.headers?.Authorization, "Bearer token-a");
  const payload = JSON.parse(fetchCalls[0].init.body ?? "{}");
  assert.equal(payload.source, "free_call");
  assert.equal(payload.history[0].text, S3[0].text);
  assert.equal(loadQueuedSafetyEvents().length, 0);
  assert.equal(storage.has(SAFETY_EVENT_QUEUE_KEY), false, "prázdná fronta klíč maže");
});

test("úspěšné okamžité odeslání záznam z fronty smaže", async () => {
  installStorage();
  resetFetch(okFetch);
  assert.equal(await reportSafetyEvent(ai, ctx, S3, {}, noRetry), true);
  assert.equal(loadQueuedSafetyEvents().length, 0);
});

test("uložená kopie je silně redigovaná: jméno, telefon i adresa pryč", async () => {
  installStorage();
  resetFetch(offlineFetch);
  const privacy = {
    childName: "Tonda",
    street: "Slunečná",
    houseNumber: "12",
    city: "Pardubice",
    allowAddress: true,
  };
  await reportSafetyEvent(
    ai, ctx,
    [{ role: "user", text: "Tonda: někdo mi sahá na pipinu, Slunečná 12 Pardubice, telefon 777 123 456" }],
    privacy, noRetry,
  );
  const raw = storage.get(SAFETY_EVENT_QUEUE_KEY) ?? "";
  assert.ok(raw.includes("pipinu"), "riziková fráze pro klasifikaci zůstává");
  assert.ok(!raw.includes("Tonda"), "jméno ve frontě není");
  assert.ok(!raw.includes("777 123 456"), "telefon ve frontě není");
  assert.ok(!raw.includes("Slunečná"), "adresa ve frontě není ani při allowAddress");
});

test("bez souhlasu / ověřeného e-mailu / session se neukládá ani neodesílá", async () => {
  for (const variant of [
    { ...(ai as object), serverConsent: false },
    { ...(ai as object), accountEmailVerified: false },
  ]) {
    installStorage();
    resetFetch(okFetch);
    assert.equal(
      await reportSafetyEvent(variant as never, ctx, S3, {}, noRetry), false,
    );
    assert.equal(fetchCalls.length, 0);
    assert.equal(loadQueuedSafetyEvents().length, 0, "bez souhlasu se ani neukládá");
  }
  installStorage("rodic@example.cz", null);
  resetFetch(okFetch);
  assert.equal(await reportSafetyEvent(ai, ctx, S3, {}, noRetry), false);
  assert.equal(fetchCalls.length, 0);
  assert.equal(loadQueuedSafetyEvents().length, 0);
});

test("flush bez souhlasu neodesílá; odvolání souhlasu frontu účtu smaže", async () => {
  installStorage();
  resetFetch(offlineFetch);
  await reportSafetyEvent(ai, ctx, S3, {}, noRetry);
  assert.equal(loadQueuedSafetyEvents().length, 1);

  resetFetch(okFetch);
  const noConsent = { ...(ai as object), serverConsent: false } as never;
  assert.equal(await flushSafetyEventQueue(noConsent), 0);
  assert.equal(fetchCalls.length, 0, "po odvolání souhlasu se nic nehlásí");
  assert.equal(loadQueuedSafetyEvents().length, 1, "záznam čeká do expirace");

  // Skutečné odvolání přes setConsent frontu rovnou maže.
  await setConsent("http://backend.test", "server_ai", false);
  assert.equal(loadQueuedSafetyEvents().length, 0);
});

test("jiný účet ani jiný backend událost nedostane; původní účet ano", async () => {
  installStorage();
  resetFetch(offlineFetch);
  await reportSafetyEvent(ai, ctx, S3, {}, noRetry);

  // Přihlášení jiného rodiče na stejném zařízení.
  setKnownAccountEmail("jiny@example.cz");
  setSessionToken("token-b");
  resetFetch(okFetch);
  assert.equal(await flushSafetyEventQueue(ai), 0);
  assert.equal(fetchCalls.length, 0, "cizímu účtu se událost nepošle");
  assert.equal(loadQueuedSafetyEvents().length, 1);

  // Změna adresy backendu: ani tam se nepošle.
  setKnownAccountEmail("rodic@example.cz");
  setSessionToken("token-a2");
  const otherBase = { ...(ai as object), apiBase: "http://jiny.test" } as never;
  assert.equal(await flushSafetyEventQueue(otherBase), 0);
  assert.equal(fetchCalls.length, 0);

  // Návrat původního účtu (nová session) událost doručí.
  assert.equal(await flushSafetyEventQueue(ai), 1);
  assert.equal(fetchCalls[0].init.headers?.Authorization, "Bearer token-a2");
  assert.equal(loadQueuedSafetyEvents().length, 0);
});

test("expirace: starší než 7 dní se smaže i bez přihlášení a neodesílá", async () => {
  installStorage();
  resetFetch(offlineFetch);
  await reportSafetyEvent(ai, ctx, S3, {}, noRetry);
  const [entry] = loadQueuedSafetyEvents();
  const afterTtl = entry.queuedAt + SAFETY_EVENT_QUEUE_TTL_MS + 1;

  setSessionToken(null);
  resetFetch(okFetch);
  assert.equal(await flushSafetyEventQueue(ai, { now: afterTtl }), 0);
  assert.equal(fetchCalls.length, 0);
  assert.equal(loadQueuedSafetyEvents(afterTtl).length, 0);
  assert.equal(storage.has(SAFETY_EVENT_QUEUE_KEY), false);
});

test("deduplikace: tatáž událost se zapíše jednou", async () => {
  installStorage();
  resetFetch(offlineFetch);
  await reportSafetyEvent(ai, ctx, S3, {}, noRetry);
  await reportSafetyEvent(ai, ctx, S3, {}, noRetry);
  assert.equal(loadQueuedSafetyEvents().length, 1);
});

test("strop počtu: nejstarší záznamy vypadávají", async () => {
  installStorage();
  resetFetch(offlineFetch);
  for (let i = 0; i < MAX_SAFETY_EVENT_QUEUE_ITEMS + 5; i += 1) {
    await reportSafetyEvent(
      ai, ctx, [{ role: "user", text: `událost číslo ${i}` }], {}, noRetry,
    );
  }
  const queue = loadQueuedSafetyEvents();
  assert.equal(queue.length, MAX_SAFETY_EVENT_QUEUE_ITEMS);
  assert.ok(queue[0].payload.history[0].text.includes("číslo 5"));
  assert.ok(
    queue[queue.length - 1].payload.history[0].text
      .includes(`číslo ${MAX_SAFETY_EVENT_QUEUE_ITEMS + 4}`),
  );
});

test("strop velikosti: serializovaná fronta nepřekročí limit", async () => {
  installStorage();
  resetFetch(offlineFetch);
  for (let i = 0; i < 12; i += 1) {
    const history = Array.from({ length: 30 }, (_, m) => ({
      role: "user" as const,
      text: `${i}-${m}-${"a".repeat(990)}`,
    }));
    await reportSafetyEvent(ai, ctx, history, {}, noRetry);
  }
  const raw = storage.get(SAFETY_EVENT_QUEUE_KEY) ?? "";
  assert.ok(raw.length <= MAX_SAFETY_EVENT_QUEUE_BYTES, `fronta ${raw.length} B`);
  const queue = loadQueuedSafetyEvents();
  assert.ok(queue.length >= 1 && queue.length < 12, "nejstarší velké záznamy vypadly");
  assert.ok(
    queue[queue.length - 1].payload.history[0].text.startsWith("11-"),
    "nejnovější záznam zůstává",
  );
});

test("flush: 5xx/429/401/403 zastaví a nechá záznamy; pak doručí v pořadí", async () => {
  installStorage();
  resetFetch(offlineFetch);
  await reportSafetyEvent(ai, ctx, [{ role: "user", text: "první událost" }], {}, noRetry);
  await reportSafetyEvent(ai, ctx, [{ role: "user", text: "druhá událost" }], {}, noRetry);
  assert.equal(loadQueuedSafetyEvents().length, 2);

  for (const status of [502, 429, 401, 403]) {
    resetFetch(async () => ({ status, json: async () => ({ ok: false }) }));
    assert.equal(await flushSafetyEventQueue(ai), 0, `status ${status}`);
    assert.equal(fetchCalls.length, 1, `status ${status}: druhý záznam se nezkouší`);
    assert.equal(loadQueuedSafetyEvents().length, 2, `status ${status}: záznamy zůstávají`);
  }

  resetFetch(okFetch);
  assert.equal(await flushSafetyEventQueue(ai), 2);
  assert.ok((fetchCalls[0].init.body ?? "").includes("první"));
  assert.ok((fetchCalls[1].init.body ?? "").includes("druhá"));
  assert.equal(loadQueuedSafetyEvents().length, 0);
});

test("flush: definitivní 400 záznam zahodí a pokračuje dalšími", async () => {
  installStorage();
  resetFetch(offlineFetch);
  await reportSafetyEvent(ai, ctx, [{ role: "user", text: "vadná událost" }], {}, noRetry);
  await reportSafetyEvent(ai, ctx, [{ role: "user", text: "dobrá událost" }], {}, noRetry);

  let calls = 0;
  resetFetch(async () => {
    calls += 1;
    if (calls === 1) return { status: 400, json: async () => ({ ok: false }) };
    return { status: 200, json: async () => ({ ok: true }) };
  });
  assert.equal(await flushSafetyEventQueue(ai), 1);
  assert.equal(loadQueuedSafetyEvents().length, 0, "vadný záznam neblokuje frontu");
});

test("neplatné conversationId: událost se doručí bez něj", async () => {
  installStorage();
  const conversationId = "c".repeat(43);
  // Okamžitý pokus: server konverzaci nezná, záznam zůstane
  // ve frontě bez conversationId a flush ho doručí.
  resetFetch(async () => ({
    status: 400,
    json: async () => ({ ok: false, code: "invalid_conversation" }),
  }));
  assert.equal(
    await reportSafetyEvent(ai, { ...ctx, conversationId }, S3, {}, noRetry),
    false,
  );
  const [entry] = loadQueuedSafetyEvents();
  assert.equal(entry.payload.conversationId, undefined);

  resetFetch(okFetch);
  assert.equal(await flushSafetyEventQueue(ai), 1);
  const payload = JSON.parse(fetchCalls[0].init.body ?? "{}");
  assert.equal(payload.conversationId, undefined);
  assert.equal(loadQueuedSafetyEvents().length, 0);
});

test("poškozená fronta v úložišti nespadne a vyčistí se", async () => {
  installStorage();
  storage.set(SAFETY_EVENT_QUEUE_KEY, "{neplatný json");
  assert.deepEqual(loadQueuedSafetyEvents(), []);
  storage.set(SAFETY_EVENT_QUEUE_KEY, JSON.stringify([
    { v: 1, id: "x", queuedAt: Date.now(), account: "a", apiBase: "", payload: { source: "hack", history: [] } },
    "nesmysl",
  ]));
  assert.deepEqual(loadQueuedSafetyEvents(), []);
  resetFetch(okFetch);
  assert.equal(await flushSafetyEventQueue(ai), 0);
  assert.equal(fetchCalls.length, 0);
});

test("zapojení: App flushuje při startu/online, klíč maže smazání dat", () => {
  const app = read("src/App.tsx");
  assert.ok(app.includes("initSafetyEventQueueFlush(settings.ai)"), "flush v App");
  const smart = read("src/lib/serverAi.ts");
  assert.ok(smart.includes(`"${SAFETY_EVENT_QUEUE_KEY}"`));
  assert.ok(SAFETY_EVENT_QUEUE_KEY.startsWith("mz_"), "mz_* klíč maže clearAllData");
  assert.ok(smart.includes('window.addEventListener("online", run)'));
});
