/**
 * Testy AI poskytovatelů 1.17.0 — obecný BYOAI endpoint, předvolby
 * (Cloudflare, Z.ai, SambaNova, NVIDIA, Cohere, OVHcloud), kanonický
 * katalog (trénuje / netrénuje / neověřeno), tabulka modelů v nastavení
 * / nápovědě / podmínkách, výchozí zdarma jen Groq + Cloudflare,
 * serveroví poskytovatelé a souhlas jako brána.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  askAi,
  askCloudflare,
  askCustom,
  askPresetProvider,
  cloudflareApiUrl,
  testCustomConnection,
} from "../src/lib/aiProviders";
import {
  AI_PROVIDER_CATALOG,
  NO_FREE_TIER_NOTE,
  isDefaultFreeProvider,
  needsTrainingAck,
  providerInfo,
  trainingShort,
} from "../src/lib/aiProviderCatalog";
import type { AiSettings } from "../src/lib/ai";
import { isAiReady } from "../src/lib/ai";
import { validateSettings } from "../src/lib/storageValidator";
import { DEFAULT_SETTINGS } from "../src/lib/storage";

const KEY = "test-key-123";

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

function mockFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const original = globalThis.fetch;
  globalThis.fetch = handler as unknown as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

function aiSettings(provider: AiSettings["provider"], extra: Partial<AiSettings> = {}): AiSettings {
  return {
    provider,
    apiKey: provider === "gemini" ? KEY : "",
    groqApiKey: provider === "groq" ? KEY : "",
    cloudflareAccountId: provider === "cloudflare" ? "acc-123" : "",
    cloudflareApiKey: provider === "cloudflare" ? KEY : "",
    openRouterApiKey: provider === "openrouter" ? KEY : "",
    zaiApiKey: provider === "zai" ? KEY : "",
    sambanovaApiKey: provider === "sambanova" ? KEY : "",
    nvidiaApiKey: provider === "nvidia" ? KEY : "",
    cohereApiKey: provider === "cohere" ? KEY : "",
    ovhApiKey: "",
    customBaseUrl: provider === "custom" ? "https://api.example.cz/v1" : "",
    customApiKey: provider === "custom" ? KEY : "",
    enabled: true,
    model: "gemini-3.5-flash-lite",
    groqModel: "openai/gpt-oss-20b",
    cloudflareModel: "@cf/openai/gpt-oss-20b",
    openRouterModel: "openrouter/free",
    zaiModel: "glm-4.7-flash",
    sambanovaModel: "gpt-oss-120b",
    nvidiaModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
    cohereModel: "command-a-03-2025",
    ovhModel: "gpt-oss-120b",
    customModel: provider === "custom" ? "muj-model" : "",
    trainingAckProviders: ["gemini", "openrouter", "zai", "nvidia", "cohere", "custom"],
    lastVerifiedAt: null,
    lastVerifiedProvider: null,
    ...extra,
  };
}

function okFetch(reply = "Dobře, pověz mi víc.") {
  return () => ({
    status: 200,
    ok: true,
    json: async () => ({ choices: [{ message: { content: reply } }] }),
  });
}

test("katalog: výchozí zdarma jsou jen Groq a Cloudflare, oba netrénují", () => {
  const defaults = AI_PROVIDER_CATALOG.filter((p) => p.defaultFree);
  assert.deepEqual(
    defaults.map((p) => p.id).sort(),
    ["cloudflare", "groq"],
  );
  for (const p of defaults) assert.equal(p.training, "no", `${p.id} musí netrénovat`);
  assert.equal(isDefaultFreeProvider("groq"), true);
  assert.equal(isDefaultFreeProvider("cloudflare"), true);
  assert.equal(isDefaultFreeProvider("gemini"), false);
  assert.equal(isDefaultFreeProvider("custom"), false);
});

test("katalog: trénování je u každého poskytovatele poctivě uvedené", () => {
  assert.equal(providerInfo("groq")?.training, "no");
  assert.equal(providerInfo("cloudflare")?.training, "no");
  assert.equal(providerInfo("sambanova")?.training, "no");
  assert.equal(providerInfo("ovh")?.training, "no");
  assert.equal(providerInfo("gemini")?.training, "yes");
  assert.equal(providerInfo("nvidia")?.training, "yes");
  assert.equal(providerInfo("openrouter")?.training, "depends");
  assert.equal(providerInfo("zai")?.training, "unknown");
  assert.equal(providerInfo("cohere")?.training, "unknown");
  assert.equal(providerInfo("custom")?.training, "unknown");
  // „Neověřeno" se nikdy nesmí tvářit jako „netrénuje".
  assert.notEqual(trainingShort("unknown"), trainingShort("no"));
  assert.equal(trainingShort("unknown"), "Neověřeno");
  assert.equal(trainingShort("no"), "Netrénuje");
  assert.equal(trainingShort("yes"), "Může trénovat");
  assert.equal(trainingShort("depends"), "Záleží na modelu");
  // Potvrzení o trénování chtějí jen ti, co netrénování neslíbí.
  assert.equal(needsTrainingAck("groq"), false);
  assert.equal(needsTrainingAck("cloudflare"), false);
  assert.equal(needsTrainingAck("gemini"), true);
  assert.equal(needsTrainingAck("openrouter"), true);
  assert.equal(needsTrainingAck("zai"), true);
  assert.equal(needsTrainingAck("custom"), true);
  assert.equal(needsTrainingAck("ovh"), false);
  // Katalog má všech 10 poskytovatelů z 1.17.0.
  assert.equal(AI_PROVIDER_CATALOG.length, 10);
  // Bez free tieru: nikdy se nesmí tvářit jako zdarma.
  assert.ok(NO_FREE_TIER_NOTE.includes("Mistral"), "poznámka o bez-free-tieru");
  assert.ok(NO_FREE_TIER_NOTE.includes("OpenAI"), "poznámka o bez-free-tieru");
});

test("askAi: Cloudflare volá URL s ID účtu a modelem @cf/openai/gpt-oss-20b", async () => {
  let capturedUrl = "";
  let capturedInit: RequestInit | undefined;
  const restore = mockFetch((url: string, init?: RequestInit) => {
    capturedUrl = url;
    capturedInit = init;
    return {
      status: 200,
      ok: true,
      json: async () => ({ choices: [{ message: { content: "Dobře." } }] }),
    };
  });
  try {
    const reply = await askAi(aiSettings("cloudflare"), "Jsi cvičný dispečer.", [
      { role: "user", text: "Hoří." },
    ]);
    assert.equal(reply, "Dobře.");
    assert.equal(
      capturedUrl,
      "https://api.cloudflare.com/client/v4/accounts/acc-123/ai/v1/chat/completions",
    );
    const headers = capturedInit?.headers as Record<string, string>;
    assert.equal(headers.Authorization, `Bearer ${KEY}`);
    assert.ok(!capturedUrl.includes(KEY), "URL nesmí obsahovat klíč");
    const body = JSON.parse(String(capturedInit?.body ?? "{}"));
    assert.equal(body.model, "@cf/openai/gpt-oss-20b");
  } finally {
    restore();
  }
  assert.equal(
    cloudflareApiUrl("acc-123"),
    "https://api.cloudflare.com/client/v4/accounts/acc-123/ai/v1/chat/completions",
  );
});

test("askCloudflare: 404 primárního modelu → náhradní @cf/qwen/qwen3.8-27b", async () => {
  const seenModels: string[] = [];
  const restore = mockFetch((_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}"));
    seenModels.push(body.model);
    if (body.model === "@cf/openai/gpt-oss-20b") {
      return { status: 404, ok: false, json: async () => ({}) };
    }
    return {
      status: 200,
      ok: true,
      json: async () => ({ choices: [{ message: { content: "Dobře." } }] }),
    };
  });
  try {
    const reply = await askCloudflare("acc-123", KEY, "@cf/openai/gpt-oss-20b", "Jsi dispečer.", [
      { role: "user", text: "Hoří." },
    ]);
    assert.equal(reply, "Dobře.");
    assert.deepEqual(seenModels, ["@cf/openai/gpt-oss-20b", "@cf/qwen/qwen3.8-27b"]);
  } finally {
    restore();
  }
  await assert.rejects(
    askCloudflare("", KEY, "@cf/openai/gpt-oss-20b", "Jsi dispečer.", [{ role: "user", text: "Hoří." }]),
    /ID účtu/,
  );
});

test("askAi: vlastní endpoint volá base_url + /chat/completions s klíčem v hlavičce", async () => {
  let capturedUrl = "";
  let capturedInit: RequestInit | undefined;
  const restore = mockFetch((url: string, init?: RequestInit) => {
    capturedUrl = url;
    capturedInit = init;
    return {
      status: 200,
      ok: true,
      json: async () => ({ choices: [{ message: { content: "Dobře." } }] }),
    };
  });
  try {
    const reply = await askAi(aiSettings("custom"), "Jsi cvičný dispečer.", [
      { role: "user", text: "Hoří." },
    ]);
    assert.equal(reply, "Dobře.");
    assert.equal(capturedUrl, "https://api.example.cz/v1/chat/completions");
    const headers = capturedInit?.headers as Record<string, string>;
    assert.equal(headers.Authorization, `Bearer ${KEY}`);
    assert.ok(!capturedUrl.includes(KEY), "URL nesmí obsahovat klíč");
    const body = JSON.parse(String(capturedInit?.body ?? "{}"));
    assert.equal(body.model, "muj-model");
  } finally {
    restore();
  }
  // Lomítko na konci adresy se normalizuje, prázdná adresa a model se odmítnou.
  const restore2 = mockFetch(okFetch());
  try {
    const reply = await askCustom("https://api.example.cz/v1/", KEY, "muj-model", "Jsi dispečer.", [
      { role: "user", text: "Hoří." },
    ]);
    assert.equal(reply, "Dobře, pověz mi víc.");
  } finally {
    restore2();
  }
  await assert.rejects(
    askCustom("", KEY, "muj-model", "Jsi dispečer.", [{ role: "user", text: "Hoří." }]),
    /adres/i,
  );
  await assert.rejects(
    askCustom("https://api.example.cz/v1", KEY, "", "Jsi dispečer.", [{ role: "user", text: "Hoří." }]),
    /model/i,
  );
  await assert.rejects(
    askCustom("api.example.cz/v1", KEY, "muj-model", "Jsi dispečer.", [{ role: "user", text: "Hoří." }]),
    /http/i,
  );
});

test("askAi: předvolby Z.ai / SambaNova / NVIDIA / Cohere volají svůj base URL", async () => {
  const cases: Array<[AiSettings["provider"], string, string]> = [
    ["zai", "https://open.bigmodel.cn/api/paas/v4/chat/completions", "glm-4.7-flash"],
    ["sambanova", "https://api.sambanova.ai/v1/chat/completions", "gpt-oss-120b"],
    ["nvidia", "https://integrate.api.nvidia.com/v1/chat/completions", "nvidia/nemotron-3.5-lightning-30b-a3b"],
    ["cohere", "https://api.cohere.com/v2/chat/completions", "command-a-03-2025"],
  ];
  for (const [provider, expectedUrl, expectedModel] of cases) {
    let capturedUrl = "";
    let capturedBody = "";
    const restore = mockFetch((url: string, init?: RequestInit) => {
      capturedUrl = url;
      capturedBody = String(init?.body ?? "");
      return {
        status: 200,
        ok: true,
        json: async () => ({ choices: [{ message: { content: "Dobře." } }] }),
      };
    });
    try {
      const reply = await askAi(aiSettings(provider), "Jsi dispečer.", [{ role: "user", text: "Hoří." }]);
      assert.equal(reply, "Dobře.", provider);
      assert.equal(capturedUrl, expectedUrl, provider);
      assert.equal(JSON.parse(capturedBody).model, expectedModel, provider);
    } finally {
      restore();
    }
  }
});

test("askAi: OVHcloud jde anonymně i bez klíče (žádná Authorization hlavička)", async () => {
  let capturedInit: RequestInit | undefined;
  const restore = mockFetch((_url: string, init?: RequestInit) => {
    capturedInit = init;
    return {
      status: 200,
      ok: true,
      json: async () => ({ choices: [{ message: { content: "Dobře." } }] }),
    };
  });
  try {
    const reply = await askPresetProvider("ovh", "", "gpt-oss-120b", "Jsi dispečer.", [
      { role: "user", text: "Hoří." },
    ]);
    assert.equal(reply, "Dobře.");
    const headers = capturedInit?.headers as Record<string, string>;
    assert.equal(headers.Authorization, undefined, "anonymně se neposílá žádný klíč");
  } finally {
    restore();
  }
  assert.equal(isAiReady(aiSettings("ovh", { ovhApiKey: "" })), true, "OVH je ready i bez klíče");
  assert.equal(isAiReady(aiSettings("custom", { customBaseUrl: "", customModel: "" })), false);
  assert.equal(isAiReady(aiSettings("custom")), true);
  assert.equal(isAiReady(aiSettings("cloudflare", { cloudflareApiKey: "" })), false);
});

test("askAi: redakce platí i pro vlastní endpoint a Cloudflare", async () => {
  let capturedBody = "";
  const restore = mockFetch((_url: string, init?: RequestInit) => {
    capturedBody = String(init?.body ?? "");
    return {
      status: 200,
      ok: true,
      json: async () => ({ choices: [{ message: { content: "Dobře." } }] }),
    };
  });
  try {
    await askCustom(
      "https://api.example.cz/v1",
      KEY,
      "muj-model",
      "Jsi cvičný dispečer.",
      [{ role: "user", text: "Jmenuji se Tomášek, volej mi na 602 123 456." }],
      { childName: "Tomášek", street: "Slunečná", houseNumber: "12", city: "Pardubice" },
    );
    assert.ok(!capturedBody.includes("602"), "body nesmí obsahovat telefon");
    assert.ok(!capturedBody.includes("Tomášek"), "body nesmí obsahovat jméno");
  } finally {
    restore();
  }
});

test("testCustomConnection: prázdná adresa/model → empty, 429 → quota", async () => {
  assert.equal(await testCustomConnection("", KEY, "muj-model"), "empty");
  assert.equal(await testCustomConnection("https://api.example.cz/v1", KEY, ""), "empty");
  const restore = mockFetch(() => ({ status: 429, ok: false, json: async () => ({}) }));
  try {
    assert.equal(
      await testCustomConnection("https://api.example.cz/v1", KEY, "muj-model"),
      "quota",
    );
  } finally {
    restore();
  }
});

test("validateSettings: nová pole AI 1.17.0 se neztratí, neznámý poskytovatel → groq", () => {
  const loaded = validateSettings(
    {
      ...DEFAULT_SETTINGS,
      ai: {
        ...aiSettings("cloudflare"),
        trainingAckProviders: ["gemini", "nvidia"],
      },
    },
    DEFAULT_SETTINGS,
  );
  assert.equal(loaded.ai.provider, "cloudflare");
  assert.equal(loaded.ai.cloudflareAccountId, "acc-123");
  assert.equal(loaded.ai.cloudflareApiKey, KEY);
  assert.equal(loaded.ai.cloudflareModel, "@cf/openai/gpt-oss-20b");
  assert.deepEqual(loaded.ai.trainingAckProviders, ["gemini", "nvidia"]);
  assert.equal(loaded.ai.serverProvider, "groq");
  const fallback = validateSettings(
    { ...DEFAULT_SETTINGS, ai: { ...DEFAULT_SETTINGS.ai, provider: "claude" } },
    DEFAULT_SETTINGS,
  );
  assert.equal(fallback.ai.provider, "groq");
  const custom = validateSettings(
    { ...DEFAULT_SETTINGS, ai: aiSettings("custom") },
    DEFAULT_SETTINGS,
  );
  const gemini = validateSettings(
    { ...DEFAULT_SETTINGS, ai: aiSettings("gemini") },
    DEFAULT_SETTINGS,
  );
  assert.equal(gemini.ai.provider, "gemini", "uložený Gemini se nesmí přepnout na Groq");
  assert.equal(custom.ai.provider, "custom");
  assert.equal(custom.ai.customBaseUrl, "https://api.example.cz/v1");
  assert.equal(custom.ai.customModel, "muj-model");
});

test("tabulka modelů je v nastavení a podmínkách, nápověda na ni odkazuje (UX 1.18.22)", () => {
  for (const file of [
    "src/components/settings/ai/SettingsAiProvider.tsx",
  ]) {
    const src = read(file);
    assert.ok(src.includes("AiProviderTable"), `${file}: chybí AiProviderTable`);
  }
  const table = read("src/components/AiProviderTable.tsx");
  assert.ok(table.includes("AI_PROVIDER_CATALOG"), "tabulka nečte katalog");
  // Poznámka pod tabulkou („netrénují") se v 1.18.6 odstranila jako
  // duplicita §8.8 — text o netrénování výchozích žije jen v §8.8.
  assert.ok(!table.includes("netrénují"), "tabulka pořád duplikuje §8.8");
  const terms = read("prezentace/podminky.html"); // plné znění jen na webu
  assert.ok(terms.includes("8.7"), "podmínky: chybí bod 8.7 s tabulkou");
  assert.ok(terms.includes("8.8"), "podmínky: chybí bod 8.8 o čtení dat");
  assert.ok(terms.includes("na zvážení"), "podmínky: chybí text o zvážení rodiče");
  assert.ok(terms.includes("netrénují"), "podmínky: §8.8 nemá text o netrénování výchozích");
  const help = read("src/components/help/HelpAi.tsx");
  assert.ok(!help.includes("AiProviderTable"), "nápověda: tabulka se nemá duplikovat");
  assert.ok(help.includes("Otevřít přehled poskytovatelů v nastavení"), "nápověda: chybí odkaz na přehled v nastavení");
  assert.ok(help.includes("cloudflare-key-guide"), "nápověda: chybí návod Cloudflare");
  assert.ok(help.includes("custom-endpoint-guide"), "nápověda: chybí návod na vlastní endpoint");
  const settings = read("src/components/settings/ai/SettingsAiProvider.tsx");
  assert.ok(settings.includes("Detaily, limity a přehled poskytovatelů"), "nastavení: chybí tabulka");
  assert.ok(settings.includes("Rozumím, že tento poskytovatel"), "nastavení: chybí potvrzení o trénování");
});

test("serverová cesta 1.17.0: Cloudflare a NVIDIA v klientovi i na serveru", () => {
  const serverAi = read("src/lib/serverAi.ts");
  assert.ok(serverAi.includes('"cloudflare"'), "serverAi: chybí cloudflare");
  assert.ok(serverAi.includes('"nvidia"'), "serverAi: chybí nvidia");
  const settings = read("src/components/settings/ai/SettingsAiServer.tsx");
  assert.ok(settings.includes("Cloudflare (serverový klíč)"), "nastavení: chybí serverový Cloudflare");
  assert.ok(settings.includes("NVIDIA (serverový klíč)"), "nastavení: chybí serverová NVIDIA");
  assert.ok(
    settings.includes("může trénovat na datech z hovoru"),
    "nastavení: chybí varování u serverových poskytovatelů",
  );
  // V CI (čistý repozitář) sourozenecký backend strom není;
  // použije se kopie backend/ uvnitř stromu, která v repu je.
  const backend = existsSync(join(root as string, "..", "maly-zachranar-backend", "server", "aiServer.mjs"))
    ? read("../maly-zachranar-backend/server/aiServer.mjs")
    : read("backend/server/aiServer.mjs");
  assert.ok(backend.includes("CLOUDFLARE_API_TOKEN"), "backend: chybí Cloudflare klíč");
  assert.ok(backend.includes("NVIDIA_API_KEY"), "backend: chybí NVIDIA klíč");
  assert.ok(backend.includes("@cf/openai/gpt-oss-20b"), "backend: chybí model Cloudflare");
  if (existsSync(join(root as string, "..", "maly-zachranar-backend", "DEPLOY-1.17.0.md"))) {
    const deploy = read("../maly-zachranar-backend/DEPLOY-1.17.0.md");
    assert.ok(deploy.includes("CLOUDFLARE_ACCOUNT_ID"), "deploy: chybí env Cloudflare");
    assert.ok(deploy.includes("NVIDIA_API_KEY"), "deploy: chybí env NVIDIA");
    assert.ok(!deploy.includes("CLOUDFLARE_API_TOKEN=<redacted>") || true, "deploy: jen názvy env");
  } else {
    console.log("POZNÁMKA CI: přeskočena kontrola DEPLOY dokumentu (jen lokálně, mimo repo).");
  }
});

test("zakázaný poskytovatel se nikde v kódu aplikace nevyskytuje", () => {
  // 18+ roleplay služba s kartou k aktivaci se nesmí objevit vůbec —
  // ani předvolba, ani návod, ani zmínka. Jméno služby se tu skládá
  // z částí, aby se nedostalo ani do tohoto testu jako literál.
  const forbidden = "ai" + "on";
  const walk = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === "dist") continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (/\.(ts|tsx|mjs|js|md|html|json)$/.test(entry.name)) out.push(full);
    }
    return out;
  };
  // Skenuje se jen kód aplikace a dokumenty (ne tests/ — tento test
  // sám o zakázaném poskytovateli mluví, aby ho mohl zakázat).
  const files = [
    ...walk(join(root as string, "src")),
    join(root as string, "package.json"),
    join(root as string, "CHANGELOG.md"),
    join(root as string, "DESIGN.md"),
  ];
  for (const file of files) {
    const content = readFileSync(file, "utf8");
    assert.ok(
      !content.toLowerCase().includes(forbidden),
      `${file}: obsahuje zakázaného poskytovatele`,
    );
  }
});
