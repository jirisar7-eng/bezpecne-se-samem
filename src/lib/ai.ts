/**
 * AI dispečer — Google Gemini, free tier, BYOAI.
 *
 * Rodič vloží vlastní API klíč v Nastavení pro rodiče. Klíč se ukládá JEN
 * lokálně na zařízení (localStorage, stejně jako ostatní nastavení) a posílá
 * se pouze přímo na Google API (generativelanguage.googleapis.com). Žádný
 * klíč není v kódu ani v Gitu.
 *
 * Serverový AI dispečer (varianta B, backend na serveru) je jen volitelná možnost
 * do budoucna — teď není implementovaný, aplikace ho nepotřebuje.
 *
 * Bezpečnost (1.10.1, nálezy 1, 2, 7, 9 z auditu; zpřísněno 1.15.4,
 * nález P0): do Gemini jde JEN zredigovaný payload — system prompt,
 * metadata scénáře, schválená odpověď, všechna kontextová pole
 * i historie (privacyGuard.redactForAI). Jméno, telefon a e-mail se
 * redigují VŽDY. Adresa smí do Gemini jen když je AI zapnuté
 * (rozhodnutí Jiřího 10. 12. 2026) — volající předá
 * `settings.allowAddress === true`. API klíč se posílá v hlavičce
 * x-goog-api-key, nikdy v URL.
 * Volající navíc ukládá do historie jen zredigované texty. AI smí jen
 * přeformulovat schválenou předpřipravenou odpověď (approvedReply)
 * a její odpověď se před zobrazením validuje (aiSafety.validateAiReply).
 * Když klíč chybí, AI je vypnuté, volání selže nebo dojde limit (429),
 * volající kód TIŠE spadne na předpřipraveného dispečera podle scénáře
 * — dítě nic nepozná.
 */

export type AiProvider =
  | "gemini"
  | "groq"
  | "cloudflare"
  | "openrouter"
  | "zai"
  | "sambanova"
  | "nvidia"
  | "cohere"
  | "ovh"
  | "custom"
  | "off";

/** Popisky poskytovatelů pro UI (1.16.0, rozšířeno 1.17.0). */
export const AI_PROVIDER_LABELS: Record<AiProvider, string> = {
  gemini: "Gemini (Google)",
  groq: "Groq",
  cloudflare: "Cloudflare",
  openrouter: "OpenRouter",
  zai: "Z.ai (GLM)",
  sambanova: "SambaNova",
  nvidia: "NVIDIA NIM",
  cohere: "Cohere (trial)",
  ovh: "OVHcloud",
  custom: "Vlastní endpoint",
  off: "Vypnuto",
};

/** Model daného poskytovatele z nastavení (1.16.0, rozšířeno 1.17.0). */
export function modelForProvider(ai: AiSettings | undefined): string {
  if (!ai) return GEMINI_MODEL;
  switch (ai.provider) {
    case "groq":
      return ai.groqModel?.trim() ? ai.groqModel : GROQ_MODEL;
    case "cloudflare":
      return ai.cloudflareModel?.trim() ? ai.cloudflareModel : CLOUDFLARE_MODEL;
    case "openrouter":
      return ai.openRouterModel?.trim() ? ai.openRouterModel : OPENROUTER_MODEL;
    case "zai":
      return ai.zaiModel?.trim() ? ai.zaiModel : ZAI_MODEL;
    case "sambanova":
      return ai.sambanovaModel?.trim() ? ai.sambanovaModel : SAMBANOVA_MODEL;
    case "nvidia":
      return ai.nvidiaModel?.trim() ? ai.nvidiaModel : NVIDIA_MODEL;
    case "cohere":
      return ai.cohereModel?.trim() ? ai.cohereModel : COHERE_MODEL;
    case "ovh":
      return ai.ovhModel?.trim() ? ai.ovhModel : OVH_MODEL;
    case "custom":
      return ai.customModel?.trim() ? ai.customModel : "";
    default:
      return ai.model?.trim() ? ai.model : GEMINI_MODEL;
  }
}

/** API klíč daného poskytovatele z nastavení (1.16.0, rozšířeno 1.17.0). */
export function keyForProvider(ai: AiSettings | undefined): string {
  if (!ai) return "";
  switch (ai.provider) {
    case "groq":
      return ai.groqApiKey ?? "";
    case "cloudflare":
      return ai.cloudflareApiKey ?? "";
    case "openrouter":
      return ai.openRouterApiKey ?? "";
    case "zai":
      return ai.zaiApiKey ?? "";
    case "sambanova":
      return ai.sambanovaApiKey ?? "";
    case "nvidia":
      return ai.nvidiaApiKey ?? "";
    case "cohere":
      return ai.cohereApiKey ?? "";
    case "ovh":
      return ai.ovhApiKey ?? "";
    case "custom":
      return ai.customApiKey ?? "";
    default:
      return ai.apiKey ?? "";
  }
}

export interface AiSettings {
  provider: AiProvider;
  apiKey: string;
  /** Klíč Groq (BYOAI, jen v zařízení) — 1.16.0. */
  groqApiKey?: string;
  /** Klíč OpenRouter (BYOAI, jen v zařízení) — 1.16.0. */
  openRouterApiKey?: string;
  /** ID účtu Cloudflare (Workers AI) — 1.17.0. */
  cloudflareAccountId?: string;
  /** API token Cloudflare (BYOAI, jen v zařízení) — 1.17.0. */
  cloudflareApiKey?: string;
  /** Klíč Z.ai (BYOAI, jen v zařízení) — 1.17.0. */
  zaiApiKey?: string;
  /** Klíč SambaNova (BYOAI, jen v zařízení) — 1.17.0. */
  sambanovaApiKey?: string;
  /** Klíč NVIDIA NIM (BYOAI, jen v zařízení) — 1.17.0. */
  nvidiaApiKey?: string;
  /** Klíč Cohere trial (BYOAI, jen v zařízení) — 1.17.0. */
  cohereApiKey?: string;
  /** Klíč OVHcloud (nepovinný — anonymně i bez klíče) — 1.17.0. */
  ovhApiKey?: string;
  /** Vlastní endpoint BYOAI: adresa OpenAI-kompatibilního API — 1.17.0. */
  customBaseUrl?: string;
  /** Vlastní endpoint BYOAI: klíč (jen v zařízení, může být prázdný) — 1.17.0. */
  customApiKey?: string;
  enabled: boolean;
  model: string;
  /** Model Groq — 1.16.0. */
  groqModel?: string;
  /** Model OpenRouter — 1.16.0. */
  openRouterModel?: string;
  /** Model Cloudflare — 1.17.0. */
  cloudflareModel?: string;
  /** Model Z.ai — 1.17.0. */
  zaiModel?: string;
  /** Model SambaNova — 1.17.0. */
  sambanovaModel?: string;
  /** Model NVIDIA NIM — 1.17.0. */
  nvidiaModel?: string;
  /** Model Cohere — 1.17.0. */
  cohereModel?: string;
  /** Model OVHcloud — 1.17.0. */
  ovhModel?: string;
  /** Model vlastního endpointu — 1.17.0. */
  customModel?: string;
  /**
   * Poskytovatelé, u kterých rodič výslovně potvrdil, že rozumí
   * trénování (1.17.0): trénuje / záleží na modelu / neověřeno.
   * Bez potvrzení se takový poskytovatel nedá otestovat ani zapnout.
   */
  trainingAckProviders?: AiProvider[];
  /**
   * Kdy rodič potvrzení o trénování dal (1.18.23, epoch ms podle
   * poskytovatele) — souhlas je doložitelný a odvolatelný v
   * nastavení; starší potvrzení bez času zůstávají platná.
   */
  trainingAckAt?: Partial<Record<AiProvider, number>>;
  /**
   * Kdy byl vložený klíč naposledy úspěšně ověřen testem připojení
   * (1.15.3, epoch ms). null / chybí = připojení nebylo ověřeno.
   * Po změně klíče se při uložení vynuluje, aby staré „ověřeno"
   * neplatilo pro jiný klíč.
   */
  lastVerifiedAt?: number | null;
  /** Poskytovatel, pro kterého platí lastVerifiedAt (1.16.0). */
  lastVerifiedProvider?: AiProvider | null;
  /**
   * Serverová cesta (1.16.0, rozšířeno 1.17.0): hovor jde přes backend na serveru místo
   * přímého volání poskytovatele z telefonu. Vyžaduje přihlášení
   * rodiče a souhlas se serverovým ukládáním — bez nich se
   * serverová cesta nepoužije a jede přímá cesta (nebo předpřipravený
   * dispečer).
   */
  serverMode?: boolean;
  /** Poskytovatel serverové cesty (1.16.0, rozšířeno 1.17.0 o Cloudflare a NVIDIA). */
  serverProvider?: "gemini" | "groq" | "cloudflare" | "nvidia" | "openrouter" | "chatgpt";
  /** Base URL backendu (1.16.0); prázdné = stejný origin jako web. */
  apiBase?: string;
  /** Souhlas zákonného zástupce se serverovým hovorem/ukládáním (1.16.0). */
  serverConsent?: boolean;
  /** Server hlásí připojený ChatGPT účet (1.16.0). */
  chatgptConnected?: boolean;
  /**
   * E-mail přihlášeného účtu je ověřený (SEC-022, 1.18.21).
   * Serverová cesta AI běží jen s ověřeným účtem — server to
   * vynucuje (403 email_not_verified), tohle je klientská brána
   * a vysvětlení v UI. Aktualizuje se při přihlášení/registraci
   * a z /api/auth/me; neznámý stav = false (fail-closed).
   */
  accountEmailVerified?: boolean;
}

/** Primární model — Gemini 3.5 Flash-Lite (free tier; 2.5 Flash je deprecated, ověřeno z oficiálních docs 11. 12. 2026). */
export const GEMINI_MODEL = "gemini-3.5-flash-lite";
/** Náhradní model, když 3.5 Flash-Lite není dostupný. */
export const GEMINI_FALLBACK_MODEL = "gemini-3.6-flash";
/** Primární model Groq (Production, ověřeno z oficiálního katalogu 10. 12. 2026). */
export const GROQ_MODEL = "openai/gpt-oss-20b";
/** Náhradní model Groq při 404 (Production). */
export const GROQ_FALLBACK_MODEL = "openai/gpt-oss-120b";
/** Model OpenRouter: router automaticky vybere free model (doporučeno místo pevného ID, katalog :free rotuje). */
export const OPENROUTER_MODEL = "openrouter/free";
/** Primární model Cloudflare Workers AI (1.17.0, ověřeno z oficiálního katalogu 10. 12. 2026). */
export const CLOUDFLARE_MODEL = "@cf/openai/gpt-oss-20b";
/** Náhradní model Cloudflare při 404. */
export const CLOUDFLARE_FALLBACK_MODEL = "@cf/qwen/qwen3.8-27b";
/** Primární model Z.ai (1.17.0, $0 model z oficiálního ceníku 10. 12. 2026). */
export const ZAI_MODEL = "glm-4.7-flash";
/** Primární model SambaNova (1.17.0, free model z rate-limit tabulky). */
export const SAMBANOVA_MODEL = "gpt-oss-120b";
/** Primární model NVIDIA NIM (1.17.0; katalog rotuje, model jde v nastavení přepsat). */
export const NVIDIA_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";
/** Primární model Cohere trial (1.17.0). */
export const COHERE_MODEL = "command-a-03-2025";
/** Primární model OVHcloud (1.17.0, anonymně bez klíče; ID ověřeno z katalogu). */
export const OVH_MODEL = "gpt-oss-120b";

export const DEFAULT_AI_SETTINGS: AiSettings = {
  provider: "groq",
  apiKey: "",
  groqApiKey: "",
  openRouterApiKey: "",
  cloudflareAccountId: "",
  cloudflareApiKey: "",
  cloudflareModel: CLOUDFLARE_MODEL,
  zaiApiKey: "",
  zaiModel: ZAI_MODEL,
  sambanovaApiKey: "",
  sambanovaModel: SAMBANOVA_MODEL,
  nvidiaApiKey: "",
  nvidiaModel: NVIDIA_MODEL,
  cohereApiKey: "",
  cohereModel: COHERE_MODEL,
  ovhApiKey: "",
  ovhModel: OVH_MODEL,
  customBaseUrl: "",
  customApiKey: "",
  customModel: "",
  enabled: false,
  model: GEMINI_MODEL,
  groqModel: GROQ_MODEL,
  openRouterModel: OPENROUTER_MODEL,
  trainingAckProviders: [],
  trainingAckAt: {},
  lastVerifiedAt: null,
  lastVerifiedProvider: null,
  serverMode: false,
  serverProvider: "groq",
  apiBase: "",
  serverConsent: false,
  chatgptConnected: false,
  accountEmailVerified: false,
};

/**
 * AI je použitelné jen když je zapnuté a je vyplněný klíč daného
 * poskytovatele. OVHcloud jde anonymně i bez klíče; vlastní
 * endpoint potřebuje adresu a model (klíč může být prázdný).
 * Potvrzení o trénování (1.17.0) je brána v nastavení AI —
 * dispatcher ho nekontroluje, aby nastavení z 1.16.0 po upgradu
 * nepřestalo fungovat; novou volbu poskytovatele, který může
 * trénovat, bez potvrzení neuloží nastavení jako zapnutou.
 */
/**
 * Přesný důvod, proč volný hovor nejde spustit (1.18.9, P2 z auditu):
 * dřív se i při zapnuté AI bez klíče psalo „nejdřív zapni AI
 * dispečera", což mátlo. Vrací krátkou větu pro domov a Trénink.
 */
export function aiSetupHint(ai: AiSettings | undefined): string {
  if (!ai || !ai.enabled || ai.provider === "off") {
    return "Volný hovor s AI — AI dispečer je vypnutý, zapne ho rodič v nastavení";
  }
  if (ai.serverMode && !ai.serverConsent) {
    return "Volný hovor s AI — chybí souhlas rodiče se serverovým hovorem v nastavení";
  }
  if (ai.serverMode && ai.accountEmailVerified !== true) {
    return "Volný hovor s AI — serverová cesta je nedostupná, dokud rodič neověří e-mail účtu odkazem z e-mailu";
  }
  if (ai.provider === "custom" && !(ai.customBaseUrl ?? "").trim()) {
    return "Volný hovor s AI — v nastavení chybí adresa vlastního endpointu";
  }
  if (ai.provider === "cloudflare" && !(ai.cloudflareAccountId ?? "").trim()) {
    return "Volný hovor s AI — v nastavení chybí ID účtu Cloudflare";
  }
  return "Volný hovor s AI — AI je zapnutá, ale v nastavení chybí klíč";
}

export function isAiReady(ai: AiSettings | undefined): boolean {
  if (!ai || !ai.enabled || ai.provider === "off") return false;
  if (ai.provider === "ovh") return true;
  if (ai.provider === "custom") {
    return (ai.customBaseUrl ?? "").trim().length > 0 && modelForProvider(ai).length > 0;
  }
  return keyForProvider(ai).trim().length > 0;
}

export interface ChatMessage {
  role: "user" | "model";
  text: string;
}

import type { Persona } from "./personas";
import { redactForAI, redactHistory } from "./privacyGuard";
import type { PrivacySettings } from "./privacyGuard";
import { translateSk } from "./i18n";

/**
 * System prompt pro cvičného dispečera. {scenario} se nahradí popisem
 * aktuální situace (název, popis, číslo). Všechny vstupy — název,
 * popis, schválená odpověď i texty osobnosti — se před vložením
 * zredigují (1.15.4, nález P0): vlastní scénář rodiče může nést
 * osobní údaje v libovolném poli. Jméno, telefon a e-mail se redigují
 * vždy; adresa jen když `settings.allowAddress === true` (AI zapnuté,
 * rozhodnutí Jiřího 10. 12. 2026).
 * Volitelná `persona` (1.9.0) říká AI, jakou roli dispečera hraje.
 * Volitelná `approvedReply` (1.10.1) je schválená předpřipravená
 * odpověď — AI ji smí jen přirozeně přeformulovat, nic k ní nepřidávat.
 * Tón je věcný, klidný a profesionální jako u skutečného dispečera —
 * přeformulování nesmí zlehčovat postup, zdětinšťovat ho ani měnit
 * věcné pokyny.
 */
export function buildSystemPrompt(
  scenarioTitle: string,
  scenarioDescription: string,
  numberName: string,
  number: string,
  persona?: Persona,
  approvedReply?: string,
  settings?: PrivacySettings,
): string {
  const redact = (text: string): string => redactForAI(text, settings);
  const scenario = `${redact(scenarioTitle)} — ${redact(scenarioDescription)} (správné číslo: ${redact(number)} ${redact(numberName)}; 112 funguje vždy)`;
  const personaText = persona
    ? `Hraješ roli: ${redact(persona.name)}, ${redact(persona.title)} (linka ${redact(persona.number)}). ${redact(persona.systemPrompt)} ` +
      `Tvoje uvítací hláška je: „${redact(persona.greeting)}" `
    : "";
  const approvedText = approvedReply
    ? `Odpověz POUZE přirozeným přeformulováním této schválené odpovědi, nic k ní nepřidávej a neměň její význam ani věcné pokyny, nezlehčuj ji a nezdětinšťuj ji: „${redact(approvedReply)}" `
    : "";
  const prompt =
    "Jsi klidný a laskavý cvičný dispečer tísňové linky pro uživatele bez horní věkové hranice, tón přizpůsob režimu profilu. " +
    "Mluv česky, krátkými jednoduchými větami, max. 2 věty na odpověď. " +
    "Odpovídej jako skutečný dispečer: první věta je okamžitá přímá reakce na poslední větu dítěte, druhá věta je jedna přímá otázka. Žádné vysvětlování, celkem nejvýš 30 slov. " +
    "Zůstaň věcný, klidný a profesionální jako skutečný dispečer — nezlehčuj postup, nezdětinšťuj ho a neměň věcné pokyny. " +
    `Situace: ${scenario}. ` +
    personaText +
    approvedText +
    "Nikdy neříkej, že voláš doopravdy. " +
    "Neptej se na jméno, adresu ani nic osobního. " +
    "Když dítě neví, uklidni ho a naveď ho. " +
    "Když dítě řekne, že si jen hraje, klidně mu řekni, že trénink je hra a může pokračovat.";
  // Slovenština (1.18.7): celý prompt i schválená odpověď slovensky.
  return settings?.language === "sk"
    ? translateSk(prompt).replace("Hovor česky", "Hovor slovensky")
    : prompt;
}

const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

function timeoutSignal(timeoutMs: number): { signal: AbortSignal; clear: () => void } {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, clear: () => globalThis.clearTimeout(timer) };
}

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  error?: { status?: string; message?: string };
}

/** Jedno volání Gemini API. Při 404 (model není dostupný) vrátí null, ať volající zkusí náhradní model. */
async function geminiGenerate(
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: ChatMessage[],
  timeoutMs: number,
): Promise<string | null> {
  const { signal, clear } = timeoutSignal(timeoutMs);
  try {
    const res = await fetch(`${API_BASE}/${model}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        /* Klíč v hlavičce (1.10.1, nález 9) — nikdy v URL, aby neunikl do logů. */
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: history.map((m) => ({
          role: m.role,
          parts: [{ text: m.text }],
        })),
        generationConfig: { temperature: 0.7, maxOutputTokens: 120 },
      }),
      signal,
    });
    if (res.status === 404 || res.status === 410) return null;
    if (!res.ok) {
      const err = new Error(`Gemini API: HTTP ${res.status}`) as Error & { httpStatus: number };
      err.httpStatus = res.status;
      throw err;
    }
    const data = (await res.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    return text.trim();
  } finally {
    clear();
  }
}

/**
 * Zeptá se Gemini. Zkusí zadaný model, při 404 náhradní model.
 * Při jakékoli jiné chybě (síť, timeout, 429 limit, neplatný klíč) vyhodí
 * výjimku — volající pak tiše použije předpřipravený text.
 * Historie i system prompt se před odesláním vždy zredigují
 * (privacyGuard — obrana do hloubky, i kdyby volající zapomněl,
 * osobní údaje do Gemini nepůjdou). S `settings.allowAddress === true`
 * projde adresa (AI zapnuté); jméno, telefon a e-mail se redigují vždy.
 */
export async function askGemini(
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
  let text = await geminiGenerate(key, model, safeSystemPrompt, safeHistory, 10000);
  if (text === null && model !== GEMINI_FALLBACK_MODEL) {
    text = await geminiGenerate(key, GEMINI_FALLBACK_MODEL, safeSystemPrompt, safeHistory, 10000);
  }
  if (text === null || text.length === 0) throw new Error("Gemini nevrátilo odpověď");
  return text;
}

import type { GeminiTestResult } from "./aiConnection";
import { geminiTestResultFromError } from "./aiConnection";

/**
 * Krátký test připojení: jeden minimální dotaz na Gemini.
 * Vrátí "ok" jen když API odpoví platnou odpovědí, jinak důvod
 * selhání (1.15.3): prázdný klíč, neplatný klíč (400), zakázáno
 * (403), vyčerpaný limit (429), síť, timeout nebo neznámý důvod.
 * Neplatný klíč, limit ani výpadek sítě nikdy nevyhodí výjimku.
 * askGemini (hovor) se nemění — jen test vrací důvod.
 */
export async function testGeminiConnection(apiKey: string): Promise<GeminiTestResult> {
  const key = apiKey.trim();
  if (!key) return "empty";
  try {
    const text = await askGemini(
      key,
      GEMINI_MODEL,
      "Odpovídej jen jedním slovem.",
      [{ role: "user", text: "Odpověz jedním slovem: ano." }],
    );
    return text.length > 0 ? "ok" : "unknown";
  } catch (err) {
    return geminiTestResultFromError(err);
  }
}
