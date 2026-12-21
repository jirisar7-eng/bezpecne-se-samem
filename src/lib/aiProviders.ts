/**
 * AI poskytovatelé — společný dispatcher (1.17.0, dřív 1.16.0).
 *
 * Přímá cesta (telefon → poskytovatel): Gemini (stávající askGemini
 * v ai.ts), Groq, Cloudflare, OpenRouter, Z.ai, SambaNova, NVIDIA,
 * Cohere, OVHcloud a obecný vlastní endpoint (BYOAI: base_url +
 * api_key + model, libovolný OpenAI-kompatibilní). Všichni přes
 * OpenAI-kompatibilní chat completions nebo nativní Gemini API.
 * Klíč je vždy jen v zařízení (BYOAI) a posílá se v hlavičce
 * Authorization: Bearer (nebo x-goog-api-key u Gemini), nikdy
 * v URL ani v logu. U OVHcloud klíč není potřeba vůbec (anonymně).
 *
 * Bezpečnost — stejné pojistky jako u Gemini (1.10.1, 1.15.4):
 * celý payload se před odesláním rediguje (privacyGuard — jméno,
 * telefon a e-mail vždy; adresa jen když `settings.allowAddress`),
 * odpověď se před zobrazením validuje (aiSafety) a při jakékoli
 * chybě volající TIŠE spadne na předpřipraveného dispečera.
 *
 * Výchozí zdarma jsou JEN Groq a Cloudflare — oba netrénují.
 * Ostatní poskytovatelé jsou volitelní (rodič je sám zapne,
 * vloží klíč a u těch, co můžou trénovat, to předem potvrdí
 * v nastavení). Kanonická data (trénuje / limity / produkce)
 * jsou v aiProviderCatalog.ts — dispatcher je jen volá.
 *
 * Groq (ověřeno z oficiální dokumentace 10. 12. 2026):
 * POST https://api.groq.com/openai/v1/chat/completions, modely
 * openai/gpt-oss-20b (primární) a openai/gpt-oss-120b (náhradní při
 * 404), oba Production. Limity podle dokumentace dnes 30/min
 * a 1 000/den na model; podle zpráv se od 14. 12. 2026 limity mění
 * — v nápovědě se to píše poctivě jako neověřené. Klíč zdarma
 * z console.groq.com/keys, free tier bez platební metody. OAuth
 * u Groq neexistuje — jen klíč.
 *
 * OpenRouter (ověřeno z oficiální dokumentace, aktualizováno
 * 2026-12-03): POST https://openrouter.ai/api/v1/chat/completions,
 * model openrouter/free (router automaticky vybere free model —
 * katalog :free modelů rotuje, proto pevné ID nedáváme). Limity:
 * bez dobití 20/min a 50/den; po dobití alespoň 10 $ 20/min
 * a 1 000/den; počítá se na dotazy, den je UTC, neúspěšné dotazy
 * se počítají. OAuth pro API neexistuje — jen klíč sk-or-….
 *
 * Cloudflare Workers AI (1.17.0): POST
 * https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1/chat/completions,
 * model @cf/openai/gpt-oss-20b (náhradní @cf/qwen/qwen3.8-27b).
 * Potřebuje ID účtu + API token. Limity 10 000 Neuronů/den, 300/min.
 * Netrénuje.
 */

import {
  CLOUDFLARE_FALLBACK_MODEL,
  CLOUDFLARE_MODEL,
  COHERE_MODEL,
  GEMINI_FALLBACK_MODEL,
  GROQ_FALLBACK_MODEL,
  GROQ_MODEL,
  NVIDIA_MODEL,
  OPENROUTER_MODEL,
  OVH_MODEL,
  SAMBANOVA_MODEL,
  ZAI_MODEL,
  askGemini,
  keyForProvider,
  modelForProvider,
} from "./ai";
import type { AiProvider, AiSettings, ChatMessage } from "./ai";
import { providerInfo } from "./aiProviderCatalog";
import { aiTestResultFromError } from "./aiConnection";
import type { AiTestResult } from "./aiConnection";
import { redactForAI, redactHistory } from "./privacyGuard";
import type { PrivacySettings } from "./privacyGuard";
import { safetyReplyFor } from "./safetyCore";

export {
  CLOUDFLARE_FALLBACK_MODEL,
  CLOUDFLARE_MODEL,
  COHERE_MODEL,
  GROQ_MODEL,
  GROQ_FALLBACK_MODEL,
  NVIDIA_MODEL,
  OPENROUTER_MODEL,
  OVH_MODEL,
  SAMBANOVA_MODEL,
  ZAI_MODEL,
};

const AI_TIMEOUT_MS = 10000;
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
/** Cloudflare base URL s {account_id} — doplní se z nastavení (1.17.0). */
export const CLOUDFLARE_API_URL_TEMPLATE =
  "https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1/chat/completions";

export function cloudflareApiUrl(accountId: string): string {
  return CLOUDFLARE_API_URL_TEMPLATE.replace("{account_id}", accountId.trim());
}

function timeoutSignal(timeoutMs: number): { signal: AbortSignal; clear: () => void } {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, clear: () => globalThis.clearTimeout(timer) };
}

interface OpenAiChatResponse {
  choices?: Array<{ message?: { content?: string } }>;
  error?: { message?: string };
}

/**
 * Jedno volání OpenAI-kompatibilního chat completions endpointu.
 * Při 404 (model není dostupný) vrátí null, ať volající zkusí
 * náhradní model. Při jiné chybě vyhodí výjimku s httpStatus —
 * volající pak tiše použije předpřipravený text.
 */
async function openAiChatGenerate(
  url: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: ChatMessage[],
  extraHeaders: Record<string, string>,
  timeoutMs: number,
): Promise<string | null> {
  const { signal, clear } = timeoutSignal(timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        /* Klíč v hlavičce Authorization: Bearer — nikdy v URL, aby neunikl do logů.
           Prázdný klíč = žádná hlavička (OVHcloud jde anonymně, vlastní endpoint bez klíče). */
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        ...extraHeaders,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          ...history.map((m) => ({
            role: m.role === "model" ? "assistant" : "user",
            content: m.text,
          })),
        ],
        temperature: 0.7,
        max_tokens: 120,
      }),
      signal,
    });
    if (res.status === 404 || res.status === 410) return null;
    if (!res.ok) {
      const err = new Error(`AI API: HTTP ${res.status}`) as Error & { httpStatus: number };
      err.httpStatus = res.status;
      throw err;
    }
    const data = (await res.json()) as OpenAiChatResponse;
    const text = data.choices?.[0]?.message?.content ?? "";
    return text.trim();
  } finally {
    clear();
  }
}

/**
 * Zeptá se Groq. Zkusí zadaný model, při 404 náhradní model
 * (openai/gpt-oss-120b). Historie i system prompt se před odesláním
 * vždy zredigují (obrana do hloubky, stejně jako u Gemini).
 */
export async function askGroq(
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: ChatMessage[],
  settings?: PrivacySettings,
): Promise<string> {
  const key = apiKey.trim();
  if (!key) throw new Error("Chybí API klíč");
  const safeSystemPrompt = redactForAI(systemPrompt, settings);
  const safeHistory = redactHistory(history, settings);
  let text = await openAiChatGenerate(
    GROQ_API_URL,
    key,
    model,
    safeSystemPrompt,
    safeHistory,
    {},
    AI_TIMEOUT_MS,
  );
  if (text === null && model !== GROQ_FALLBACK_MODEL) {
    text = await openAiChatGenerate(
      GROQ_API_URL,
      key,
      GROQ_FALLBACK_MODEL,
      safeSystemPrompt,
      safeHistory,
      {},
      AI_TIMEOUT_MS,
    );
  }
  if (text === null || text.length === 0) throw new Error("Groq nevrátilo odpověď");
  return text;
}

/**
 * Zeptá se OpenRouter (model openrouter/free — router vybere free
 * model). Bez náhradního modelu: router sám řeší dostupnost.
 */
export async function askOpenRouter(
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: ChatMessage[],
  settings?: PrivacySettings,
): Promise<string> {
  const key = apiKey.trim();
  if (!key) throw new Error("Chybí API klíč");
  const safeSystemPrompt = redactForAI(systemPrompt, settings);
  const safeHistory = redactHistory(history, settings);
  const referer =
    typeof globalThis.window !== "undefined" && globalThis.window.location
      ? globalThis.window.location.origin
      : "https://zachranar.tatovacesta.cz";
  const text = await openAiChatGenerate(
    OPENROUTER_API_URL,
    key,
    model,
    safeSystemPrompt,
    safeHistory,
    { "HTTP-Referer": referer, "X-Title": "Bezpečně se Samem" },
    AI_TIMEOUT_MS,
  );
  if (text === null || text.length === 0) throw new Error("OpenRouter nevrátil odpověď");
  return text;
}

/**
 * Obecná OpenAI-kompatibilní předvolba (1.17.0): Z.ai, SambaNova,
 * NVIDIA, Cohere, OVHcloud — base URL z katalogu, jeden model,
 * bez náhradního modelu (katalog daného poskytovatele je jediný
 * zdroj). Cohere je jen částečně OpenAI-kompatibilní — funkčnost
 * není ověřená, test připojení to ukáže. OVHcloud jde i bez klíče.
 */
export async function askPresetProvider(
  provider: AiProvider,
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: ChatMessage[],
  settings?: PrivacySettings,
): Promise<string> {
  const info = providerInfo(provider);
  if (!info || !info.baseUrl) throw new Error("Neznámý poskytovatel");
  if (info.needsKey && !apiKey.trim()) throw new Error("Chybí API klíč");
  const safeSystemPrompt = redactForAI(systemPrompt, settings);
  const safeHistory = redactHistory(history, settings);
  const text = await openAiChatGenerate(
    `${info.baseUrl.replace(/\/+$/, "")}/chat/completions`,
    apiKey.trim(),
    model,
    safeSystemPrompt,
    safeHistory,
    {},
    AI_TIMEOUT_MS,
  );
  if (text === null || text.length === 0) throw new Error(`${info.label} nevrátilo odpověď`);
  return text;
}

/**
 * Zeptá se Cloudflare Workers AI (1.17.0). Base URL se skládá
 * z ID účtu rodiče; při 404 primárního modelu náhradní model.
 */
export async function askCloudflare(
  accountId: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: ChatMessage[],
  settings?: PrivacySettings,
): Promise<string> {
  const account = accountId.trim();
  const key = apiKey.trim();
  if (!account) throw new Error("Chybí ID účtu Cloudflare");
  if (!key) throw new Error("Chybí API klíč");
  const safeSystemPrompt = redactForAI(systemPrompt, settings);
  const safeHistory = redactHistory(history, settings);
  const url = cloudflareApiUrl(account);
  let text = await openAiChatGenerate(url, key, model, safeSystemPrompt, safeHistory, {}, AI_TIMEOUT_MS);
  if (text === null && model !== CLOUDFLARE_FALLBACK_MODEL) {
    text = await openAiChatGenerate(
      url,
      key,
      CLOUDFLARE_FALLBACK_MODEL,
      safeSystemPrompt,
      safeHistory,
      {},
      AI_TIMEOUT_MS,
    );
  }
  if (text === null || text.length === 0) throw new Error("Cloudflare nevrátilo odpověď");
  return text;
}

/**
 * Obecný vlastní endpoint BYOAI (1.17.0): libovolný
 * OpenAI-kompatibilní endpoint — base_url + api_key + model
 * zadává rodič. Klíč zůstává jen v zařízení, nikdy se neposílá
 * na server (ani v plaintextu). Adresa se normalizuje (bez
 * lomítka na konci), cesta je vždy /chat/completions.
 */
export async function askCustom(
  baseUrl: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: ChatMessage[],
  settings?: PrivacySettings,
): Promise<string> {
  const base = baseUrl.trim().replace(/\/+$/, "");
  if (!base) throw new Error("Chybí adresa vlastního endpointu");
  if (!model.trim()) throw new Error("Chybí model vlastního endpointu");
  if (!/^https?:\/\//i.test(base)) throw new Error("Adresa vlastního endpointu musí začínat http:// nebo https://");
  const safeSystemPrompt = redactForAI(systemPrompt, settings);
  const safeHistory = redactHistory(history, settings);
  const text = await openAiChatGenerate(
    `${base}/chat/completions`,
    apiKey.trim(),
    model.trim(),
    safeSystemPrompt,
    safeHistory,
    {},
    AI_TIMEOUT_MS,
  );
  if (text === null || text.length === 0) throw new Error("Vlastní endpoint nevrátil odpověď");
  return text;
}

/**
 * Společný dispatcher přímé cesty (1.17.0): podle
 * `ai.provider` zavolá Gemini, Groq, Cloudflare, OpenRouter,
 * Z.ai, SambaNovu, NVIDIA, Cohere, OVHcloud nebo vlastní
 * endpoint. Poskytovatel "off" (nebo chybějící klíč) vyhodí
 * výjimku — volající pak tiše použije předpřipraveného
 * dispečera. Redakce, validace odpovědi i tichý fallback
 * zůstávají na volajícím (CallScreen/FreeCallScreen),
 * stejně jako u askGemini.
 */
export async function askAi(
  ai: AiSettings,
  systemPrompt: string,
  history: ChatMessage[],
  privacy?: PrivacySettings,
): Promise<string> {
  /* Safety Core P0: přímá cesta bránu neobejde. */
  const safetyReply = safetyReplyFor(
    history.filter((m) => m.role === "user").map((m) => m.text),
    privacy?.language,
  );
  if (safetyReply) return safetyReply;
  const provider: AiProvider = ai.provider ?? "off";
  const key = keyForProvider(ai);
  const model = modelForProvider(ai);
  if (provider === "gemini") {
    return askGemini(key, model, systemPrompt, history, privacy);
  }
  if (provider === "groq") {
    return askGroq(key, model, systemPrompt, history, privacy);
  }
  if (provider === "cloudflare") {
    return askCloudflare(ai.cloudflareAccountId ?? "", key, model, systemPrompt, history, privacy);
  }
  if (provider === "openrouter") {
    return askOpenRouter(key, model, systemPrompt, history, privacy);
  }
  if (provider === "custom") {
    return askCustom(ai.customBaseUrl ?? "", key, model, systemPrompt, history, privacy);
  }
  if (
    provider === "zai" ||
    provider === "sambanova" ||
    provider === "nvidia" ||
    provider === "cohere" ||
    provider === "ovh"
  ) {
    return askPresetProvider(provider, key, model, systemPrompt, history, privacy);
  }
  throw new Error("AI dispečer je vypnutý");
}

/** Krátký test připojení ke Groq: jeden minimální dotaz, vrátí důvod selhání. */
export async function testGroqConnection(apiKey: string): Promise<AiTestResult> {
  const key = apiKey.trim();
  if (!key) return "empty";
  try {
    const text = await askGroq(key, GROQ_MODEL, "Odpovídej jen jedním slovem.", [
      { role: "user", text: "Odpověz jedním slovem: ano." },
    ]);
    return text.length > 0 ? "ok" : "unknown";
  } catch (err) {
    return aiTestResultFromError(err);
  }
}

/** Krátký test připojení k OpenRouter: jeden minimální dotaz, vrátí důvod selhání. */
export async function testOpenRouterConnection(apiKey: string): Promise<AiTestResult> {
  const key = apiKey.trim();
  if (!key) return "empty";
  try {
    const text = await askOpenRouter(key, OPENROUTER_MODEL, "Odpovídej jen jedním slovem.", [
      { role: "user", text: "Odpověz jedním slovem: ano." },
    ]);
    return text.length > 0 ? "ok" : "unknown";
  } catch (err) {
    return aiTestResultFromError(err);
  }
}

/** Krátký test připojení ke Cloudflare: jeden minimální dotaz, vrátí důvod selhání. */
export async function testCloudflareConnection(
  accountId: string,
  apiKey: string,
): Promise<AiTestResult> {
  if (!accountId.trim() || !apiKey.trim()) return "empty";
  try {
    const text = await askCloudflare(accountId, apiKey, CLOUDFLARE_MODEL, "Odpovídej jen jedním slovem.", [
      { role: "user", text: "Odpověz jedním slovem: ano." },
    ]);
    return text.length > 0 ? "ok" : "unknown";
  } catch (err) {
    return aiTestResultFromError(err);
  }
}

/** Krátký test připojení k předvolbě (Z.ai / SambaNova / NVIDIA / Cohere / OVHcloud). */
export async function testPresetConnection(
  provider: AiProvider,
  apiKey: string,
): Promise<AiTestResult> {
  const info = providerInfo(provider);
  if (!info) return "unknown";
  if (info.needsKey && !apiKey.trim()) return "empty";
  try {
    const text = await askPresetProvider(provider, apiKey, info.defaultModel, "Odpovídej jen jedním slovem.", [
      { role: "user", text: "Odpověz jedním slovem: ano." },
    ]);
    return text.length > 0 ? "ok" : "unknown";
  } catch (err) {
    return aiTestResultFromError(err);
  }
}

/** Krátký test připojení k vlastnímu endpointu (BYOAI). */
export async function testCustomConnection(
  baseUrl: string,
  apiKey: string,
  model: string,
): Promise<AiTestResult> {
  if (!baseUrl.trim() || !model.trim()) return "empty";
  try {
    const text = await askCustom(baseUrl, apiKey, model, "Odpovídej jen jedním slovem.", [
      { role: "user", text: "Odpověz jedním slovem: ano." },
    ]);
    return text.length > 0 ? "ok" : "unknown";
  } catch (err) {
    return aiTestResultFromError(err);
  }
}

/** Test připojení podle poskytovatele (1.17.0). */
export async function testAiConnection(
  provider: AiProvider,
  apiKey: string,
  extra?: { accountId?: string; baseUrl?: string; model?: string },
): Promise<AiTestResult> {
  if (provider === "groq") return testGroqConnection(apiKey);
  if (provider === "openrouter") return testOpenRouterConnection(apiKey);
  if (provider === "cloudflare") return testCloudflareConnection(extra?.accountId ?? "", apiKey);
  if (provider === "custom")
    return testCustomConnection(extra?.baseUrl ?? "", apiKey, extra?.model ?? "");
  if (
    provider === "zai" ||
    provider === "sambanova" ||
    provider === "nvidia" ||
    provider === "cohere" ||
    provider === "ovh"
  ) {
    return testPresetConnection(provider, apiKey);
  }
  const { testGeminiConnection } = await import("./ai");
  return testGeminiConnection(apiKey);
}

/** Zda má daný poskytovatel v nastavení vyplněný klíč. */
export function hasProviderKey(ai: AiSettings | undefined, provider: AiProvider): boolean {
  if (!ai) return false;
  if (provider === "groq") return (ai.groqApiKey ?? "").trim().length > 0;
  if (provider === "cloudflare") return (ai.cloudflareApiKey ?? "").trim().length > 0;
  if (provider === "openrouter") return (ai.openRouterApiKey ?? "").trim().length > 0;
  if (provider === "gemini") return (ai.apiKey ?? "").trim().length > 0;
  if (provider === "zai") return (ai.zaiApiKey ?? "").trim().length > 0;
  if (provider === "sambanova") return (ai.sambanovaApiKey ?? "").trim().length > 0;
  if (provider === "nvidia") return (ai.nvidiaApiKey ?? "").trim().length > 0;
  if (provider === "cohere") return (ai.cohereApiKey ?? "").trim().length > 0;
  // OVHcloud jde anonymně i bez klíče — „klíč" tu není podmínka.
  if (provider === "ovh") return true;
  if (provider === "custom")
    return (ai.customBaseUrl ?? "").trim().length > 0 && (ai.customModel ?? "").trim().length > 0;
  return false;
}

/** Gemini náhradní model — re-export pro volající, kteří chtějí fallback explicitně. */
export { GEMINI_FALLBACK_MODEL };
