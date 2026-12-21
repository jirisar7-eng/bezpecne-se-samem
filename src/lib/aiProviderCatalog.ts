/**
 * Katalog AI poskytovatelů (1.17.0) — JEDINÝ ZDROJ PRAVDY.
 *
 * Stejná data se ukazují v nastavení AI (tabulka pod volbou
 * poskytovatele), v nápovědě (kategorie AI dispečer) i v podmínkách
 * užití (bod 8.7) — všechna tři místa vykreslují tuto tabulku přes
 * komponentu AiProviderTable, takže se nikdy nemůžou rozejít.
 *
 * Podklad: deep research 10. 12. 2026 (report.md) — čísla platí
 * k 10. 12. 2026. Kde průzkum říká „neověřeno", je tu „unknown"
 * a UI to tak poctivě ukazuje — „neověřeno" se nikdy netváří
 * jako „netrénuje".
 *
 * Výchozí zdarma jsou JEN Groq a Cloudflare — oba netrénují.
 * Všechno ostatní je volitelné: rodič ho musí sám zapnout, vložit
 * klíč a u poskytovatele, který může trénovat (nebo to není
 * ověřené), před prvním voláním potvrdit, že tomu rozumí.
 *
 * Poskytovatel, který se tu NESMÍ objevit vůbec (ani předvolba,
 * ani vlastní endpoint s návodem, ani zmínka v nápovědě):
 * 18+ roleplay služba s kartou k aktivaci — pro dětskou aplikaci
 * nevhodná. (Jméno tu záměrně není napsané, aby se nemohlo
 * dostat do UI ani omylem.)
 */

import type { AiProvider } from "./ai";

/** Zda poskytovatel používá texty hovoru k učení (trénování) modelů. */
export type TrainingStatus = "no" | "yes" | "depends" | "unknown";

/** Zda je free tier vhodný pro běžné používání v aplikaci. */
export type ProductionStatus = "yes" | "conditional" | "no";

export interface AiProviderInfo {
  id: Exclude<AiProvider, "off">;
  label: string;
  /** OpenAI-kompatibilní base URL; "" = nativní cesta (Gemini) nebo zadává rodič (vlastní endpoint). */
  baseUrl: string;
  defaultModel: string;
  fallbackModel?: string;
  models: string[];
  training: TrainingStatus;
  production: ProductionStatus;
  /** Limity free tieru, jak je uvádí průzkum k 10. 12. 2026. */
  limits: string;
  cardRequired: boolean;
  /** Výchozí zdarma — jen Groq a Cloudflare. */
  defaultFree: boolean;
  /** Cloudflare potřebuje ID účtu + API token (dvě pole, ne hack). */
  needsAccountId?: boolean;
  /** OVHcloud jde anonymně i bez klíče. */
  needsKey: boolean;
  /** Kde rodič klíč získá (stručně, pro placeholder/nápovědu). */
  keyHint: string;
  keyPrefix?: string;
  /** Věta pro rodiče — srozumitelně, bez žargonu. */
  parentNote: string;
}

/** Krátký štítek trénování pro tabulku. */
export function trainingShort(status: TrainingStatus): string {
  if (status === "no") return "Netrénuje";
  if (status === "yes") return "Může trénovat";
  if (status === "depends") return "Záleží na modelu";
  return "Neověřeno";
}

/** Věta pro rodiče o trénování. */
export function trainingLabel(status: TrainingStatus): string {
  if (status === "no") return "Netrénuje — texty hovoru se nepoužívají k učení modelů.";
  if (status === "yes")
    return "Může trénovat — poskytovatel může texty hovoru použít ke zlepšování svých modelů.";
  if (status === "depends")
    return "Záleží na modelu — některé modely zdarma můžou trénovat, jiné ne. Berte to, jako by trénovat mohl.";
  return "Není ověřeno, zda trénuje — berte to, jako by trénovat mohl.";
}

/** Krátký štítek vhodnosti pro běžné používání. */
export function productionShort(status: ProductionStatus): string {
  if (status === "yes") return "Pro aplikaci vhodný";
  if (status === "conditional") return "Podmíněně";
  return "Jen na zkoušení";
}

/** Věta pro rodiče o vhodnosti. */
export function productionLabel(status: ProductionStatus): string {
  if (status === "yes") return "Vhodný pro běžné používání v aplikaci.";
  if (status === "conditional")
    return "Podmíněně — bez záruky kapacity, limity se můžou měnit.";
  return "Jen na zkoušení — není určený pro běžné používání.";
}

export const AI_PROVIDER_CATALOG: AiProviderInfo[] = [
  {
    id: "groq",
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "openai/gpt-oss-20b",
    fallbackModel: "openai/gpt-oss-120b",
    models: ["openai/gpt-oss-20b", "openai/gpt-oss-120b", "qwen/qwen3.8-27b"],
    training: "no",
    production: "yes",
    limits: "30 dotazů/min, 1 000/den, 8 000 tokenů/min",
    cardRequired: false,
    defaultFree: true,
    needsKey: true,
    keyHint: "console.groq.com/keys",
    keyPrefix: "gsk_",
    parentNote:
      "Výchozí poskytovatel zdarma. Texty hovoru se nepoužívají k učení modelů a karta není potřeba.",
  },
  {
    id: "cloudflare",
    label: "Cloudflare Workers AI",
    baseUrl: "https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1",
    defaultModel: "@cf/openai/gpt-oss-20b",
    fallbackModel: "@cf/qwen/qwen3.8-27b",
    models: [
      "@cf/openai/gpt-oss-20b",
      "@cf/qwen/qwen3.8-27b",
    ],
    training: "no",
    production: "conditional",
    limits: "10 000 Neuronů/den, 300/min",
    cardRequired: false,
    defaultFree: true,
    needsAccountId: true,
    needsKey: true,
    keyHint: "ID účtu + API token z Cloudflare dashboardu",
    parentNote:
      "Výchozí poskytovatel zdarma. Texty hovoru se nepoužívají k učení modelů. Místo jednoho klíče potřebuje ID účtu a API token — obě pole jsou v nastavení.",
  },
  {
    id: "gemini",
    label: "Gemini (Google)",
    baseUrl: "",
    defaultModel: "gemini-3.5-flash-lite",
    fallbackModel: "gemini-3.6-flash",
    models: ["gemini-3.5-flash-lite", "gemini-3.6-flash"],
    training: "yes",
    production: "conditional",
    limits: "limity jen v AI Studiu (orientačně Flash ~15/min, 1 500/den)",
    cardRequired: false,
    defaultFree: false,
    needsKey: true,
    keyHint: "aistudio.google.com/apikey",
    keyPrefix: "AIza",
    parentNote:
      "Ve free tieru může Google použít texty hovoru ke zlepšování svých služeb (kromě EEA, Švýcarska a UK). Zapněte ho jen když s tím souhlasíte.",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "openrouter/free",
    models: ["openrouter/free"],
    training: "depends",
    production: "no",
    limits: "20/min, 50/den bez dobití / 1 000/den po dobití 10 $",
    cardRequired: false,
    defaultFree: false,
    needsKey: true,
    keyHint: "openrouter.ai/keys",
    keyPrefix: "sk-or-",
    parentNote:
      "Router vybírá free modely různých tvůrců — a jestli ten vybraný trénuje, záleží právě na něm. Pro dětská data jen když s tím vědomě souhlasíte.",
  },
  {
    id: "zai",
    label: "Z.ai (GLM)",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4/",
    defaultModel: "glm-4.7-flash",
    models: ["glm-4.7-flash", "glm-4.6v-flash"],
    training: "unknown",
    production: "conditional",
    limits: "nepublikované",
    cardRequired: false,
    defaultFree: false,
    needsKey: true,
    keyHint: "z.ai (platforma Zhipu AI)",
    parentNote:
      "Modely zdarma (0 $), ale výrobce nezveřejnil limity ani to, zda texty používá k učení. Berte to, jako by trénovat mohl.",
  },
  {
    id: "sambanova",
    label: "SambaNova",
    baseUrl: "https://api.sambanova.ai/v1",
    defaultModel: "gpt-oss-120b",
    models: ["gpt-oss-120b", "gemma-4-31B-it"],
    training: "no",
    production: "no",
    limits: "20/min, 20 dotazů/den",
    cardRequired: false,
    defaultFree: false,
    needsKey: true,
    keyHint: "cloud.sambanova.ai",
    parentNote:
      "Netrénuje na obsahu hovoru, ale všechny modely jsou jen náhledové (Preview) a limit je jen 20 dotazů denně — hodí se spíš jako náhrada než jako hlavní volba.",
  },
  {
    id: "nvidia",
    label: "NVIDIA NIM",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    defaultModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
    models: ["nvidia/nemotron-3.5-lightning-30b-a3b"],
    training: "yes",
    production: "no",
    limits: "až 40/min",
    cardRequired: false,
    defaultFree: false,
    needsKey: true,
    keyHint: "build.nvidia.com",
    keyPrefix: "nvapi-",
    parentNote:
      "Jen na prototypování a zkoušení — a ve zkušebních podmínkách může NVIDIA použít texty hovoru ke zlepšování svých produktů. Pro běžné používání nevhodný.",
  },
  {
    id: "cohere",
    label: "Cohere (trial)",
    baseUrl: "https://api.cohere.com/v2",
    defaultModel: "command-a-03-2025",
    models: ["command-a-03-2025", "command-r-plus-08-2024", "command-r-08-2024", "command-r7b-12-2024"],
    training: "unknown",
    production: "no",
    limits: "1 000 volání/měsíc, Chat 20/min",
    cardRequired: false,
    defaultFree: false,
    needsKey: true,
    keyHint: "dashboard.cohere.com/api-keys",
    parentNote:
      "Jen zkušební klíč (trial) — 1 000 volání měsíčně, jen pro nekomerční zkoušení. Není ověřeno, zda trénuje — berte to, jako by trénovat mohl. OpenAI-kompatibilita je jen částečná, funkčnost není ověřená.",
  },
  {
    id: "ovh",
    label: "OVHcloud",
    baseUrl: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1",
    defaultModel: "gpt-oss-120b",
    models: ["gpt-oss-120b", "gpt-oss-20b", "qwen3.8-27b"],
    training: "no",
    production: "no",
    limits: "anonymně 2/min na IP na model (bez klíče)",
    cardRequired: false,
    defaultFree: false,
    needsKey: false,
    keyHint: "klíč není potřeba — anonymní přístup",
    parentNote:
      "Netrénuje na datech a klíč vůbec není potřeba, ale anonymně jde jen 2 dotazy za minutu na model — spíš nouzová náhrada než hlavní volba. Data zůstávají v EU.",
  },
  {
    id: "custom",
    label: "Vlastní endpoint",
    baseUrl: "",
    defaultModel: "",
    models: [],
    training: "unknown",
    production: "conditional",
    limits: "podle poskytovatele, kterého zadáte",
    cardRequired: false,
    defaultFree: false,
    needsKey: true,
    keyHint: "adresa, klíč a model vašeho poskytovatele",
    parentNote:
      "Libovolný OpenAI-kompatibilní endpoint (adresa + klíč + model). Zda trénuje, záleží na poskytovateli, kterého zadáte — ověřte si to u něj, než ho zapnete pro dítě.",
  },
];

/** Info o poskytovateli podle id; "off" vrátí null. */
export function providerInfo(id: AiProvider | undefined | null): AiProviderInfo | null {
  if (!id || id === "off") return null;
  return AI_PROVIDER_CATALOG.find((p) => p.id === id) ?? null;
}

/** Výchozí poskytovatelé zdarma — jen Groq a Cloudflare (oba netrénují). */
export const DEFAULT_FREE_PROVIDERS: Array<Exclude<AiProvider, "off">> = ["groq", "cloudflare"];

/** Zda je poskytovatel výchozí zdarma. */
export function isDefaultFreeProvider(id: AiProvider | undefined | null): boolean {
  return id === "groq" || id === "cloudflare";
}

/**
 * Zda musí rodič před prvním voláním výslovně potvrdit, že rozumí
 * trénování — u každého poskytovatele, který netrénování neumí
 * slíbit (trénuje / záleží na modelu / neověřeno).
 */
export function needsTrainingAck(id: AiProvider | undefined | null): boolean {
  const info = providerInfo(id);
  if (!info) return false;
  return info.training !== "no";
}

/**
 * Poskytovatelé bez free tieru (ověřeno průzkumem 10. 12. 2026):
 * přes vlastní endpoint je rodič může použít s vlastním placeným
 * klíčem, ale UI je nikdy nesmí označovat za zdarma.
 */
export const NO_FREE_TIER_NOTE =
  "OpenAI, Claude, Grok, DeepSeek a Mistral nemají free tier — přes vlastní endpoint je můžete použít jen s vlastním placeným klíčem. Aplikace je nikdy neoznačuje za zdarma.";
