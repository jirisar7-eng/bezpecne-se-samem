/**
 * Hlas předčítání (1.18.7) — systémový TTS zařízení, nebo AI hlas
 * (Gemini TTS, model gemini-3.8-flash-tts, stejný API klíč
 * jako AI dispečer). Groq TTS česky neumí, proto se nepoužívá.
 * Starý gemini-2.5-flash-preview-tts končí 18. 12. 2026; nový
 * model čte text doslovně (styl patří do speechMetadata.style)
 * a unary odpověď vrací kompletní WAV, ne surové PCM.
 *
 * - AI hlas jen když je nastavený Gemini klíč; jinak volba v nastavení
 *   zašedlá s vysvětlením (hasGeminiKey).
 * - Zvuky pevných textů (otázky, odpovědi, repliky scénářů, dlaždice)
 *   se generují jednou a ukládají do mezipaměti v IndexedDB
 *   (klíč = jazyk+hlas+rychlost+tón+text); živě se generuje jen
 *   volný hovor (cache: false).
 * - Gemini TTS vrací kompletní WAV 24 kHz (16bit mono); surové
 *   PCM (kdyby přišlo) se do WAV obalí jako pojistka.
 * - Při chybě primárního modelu záloha gemini-3.8-flash-lite-tts,
 *   při offline/chybě/limitu obou tichý fallback na systémový TTS.
 * - Klíč se posílá jen v hlavičce x-goog-api-key, nikdy do URL/logů.
 */

import { localize, speechLang } from "./i18n";
import { duckMusic, unduckMusic } from "./music";
import { pickVoiceForLanguage, speakSystem, stopSpeaking } from "./tts";
import { DEFAULT_VOICE_SETTINGS } from "../types";
import type { AppLanguage, Settings, VoiceSettings } from "../types";

export const GEMINI_TTS_MODEL = "gemini-3.8-flash-tts";
/** Záložní model se stejným schématem požadavku (chyba/limit primárního). */
export const GEMINI_TTS_FALLBACK_MODEL = "gemini-3.8-flash-lite-tts";
const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

/** Nabídka hlasů Gemini (výběr z 30 hlasů modelu) podle pohlaví. */
export const GEMINI_VOICES: Record<VoiceSettings["gender"], { name: string; label: string }[]> = {
  female: [
    { name: "Kore", label: "Kore (pevný)" },
    { name: "Aoede", label: "Aoede (vzdušný)" },
    { name: "Leda", label: "Leda (mladý)" },
    { name: "Zephyr", label: "Zephyr (jasný)" },
    { name: "Callirrhoe", label: "Callirrhoe (uvolněný)" },
    { name: "Autonoe", label: "Autonoe (jasný)" },
    { name: "Despina", label: "Despina (hladký)" },
    { name: "Erinome", label: "Erinome (jasný)" },
    { name: "Laomedeia", label: "Laomedeia (veselý)" },
    { name: "Achernar", label: "Achernar (měkký)" },
    { name: "Gacrux", label: "Gacrux (zralý)" },
    { name: "Pulcherrima", label: "Pulcherrima (přímý)" },
    { name: "Vindemiatrix", label: "Vindemiatrix (jemný)" },
    { name: "Sulafat", label: "Sulafat (vřelý)" },
  ],
  male: [
    { name: "Puck", label: "Puck (veselý)" },
    { name: "Charon", label: "Charon (informativní)" },
    { name: "Fenrir", label: "Fenrir (vzrušitelný)" },
    { name: "Orus", label: "Orus (pevný)" },
    { name: "Enceladus", label: "Enceladus (dechový)" },
    { name: "Iapetus", label: "Iapetus (jasný)" },
    { name: "Umbriel", label: "Umbriel (uvolněný)" },
    { name: "Algieba", label: "Algieba (hladký)" },
    { name: "Algenib", label: "Algenib (chraplavý)" },
    { name: "Rasalgethi", label: "Rasalgethi (informativní)" },
    { name: "Alnilam", label: "Alnilam (pevný)" },
    { name: "Schedar", label: "Schedar (vyrovnaný)" },
    { name: "Achird", label: "Achird (přátelský)" },
    { name: "Zubenelgenubi", label: "Zubenelgenubi (neformální)" },
    { name: "Sadachbia", label: "Sadachbia (živý)" },
    { name: "Sadaltager", label: "Sadaltager (znalý)" },
  ],
};

export function voiceSettingsOf(settings: Settings): VoiceSettings {
  return { ...DEFAULT_VOICE_SETTINGS, ...(settings.voice ?? {}) };
}

/** Je nastavený Gemini klíč (stejný jako pro AI dispečera)? */
export function hasGeminiKey(settings: Settings): boolean {
  return Boolean(settings.ai?.apiKey?.trim());
}

/** Smí se AI hlas použít právě teď? */
export function aiVoiceAvailable(settings: Settings): boolean {
  return voiceSettingsOf(settings).source === "ai" && hasGeminiKey(settings);
}

const SPEED_RATE: Record<VoiceSettings["speed"], number> = {
  slow: 0.75,
  normal: 0.9,
  fast: 1.1,
};
const TONE_PITCH: Record<VoiceSettings["tone"], number> = {
  calm: 1.0,
  cheerful: 1.15,
  serious: 0.85,
};
const TONE_PROMPT: Record<VoiceSettings["tone"], string> = {
  calm: "klidným, věcným a uklidňujícím tónem",
  cheerful: "veselým, povzbuzujícím tónem",
  serious: "vážným, věcným tónem",
};
const SPEED_PROMPT: Record<VoiceSettings["speed"], string> = {
  slow: "pomalu a zřetelně",
  normal: "normální rychlostí",
  fast: "svižně, ale zřetelně",
};

/** Stylový pokyn pro Gemini TTS (jazyk, tón, rychlost). */
export function ttsStylePrompt(voice: VoiceSettings, language: AppLanguage | undefined): string {
  const langName = language === "sk" ? "slovensky" : "česky";
  return `Mluv ${langName}, ${TONE_PROMPT[voice.tone]}, ${SPEED_PROMPT[voice.speed]}, jako klidný dispečer tísňové linky při tréninku s dítětem.`;
}

/** Klíč mezipaměti zvuku pevného textu. */
export function voiceCacheKey(text: string, voice: VoiceSettings, language: AppLanguage | undefined): string {
  return [GEMINI_TTS_MODEL, language ?? "cs", voice.geminiVoice, voice.speed, voice.tone, text].join("|");
}

/** Obalí PCM 16bit mono 24 kHz do WAV (ArrayBuffer). */
export function pcmToWav(pcm: Uint8Array, sampleRate = 24000): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + pcm.length);
  const view = new DataView(buffer);
  const writeAscii = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + pcm.length, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, "data");
  view.setUint32(40, pcm.length, true);
  new Uint8Array(buffer, 44).set(pcm);
  return buffer;
}

/** Je to už kompletní WAV (RIFF/WAVE)? Nový model ho vrací celý. */
export function isWavBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length > 44 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45
  );
}

/** Zvuk z API → WAV: kompletní WAV nechá být, surové PCM obalí. */
export function audioBytesToWav(bytes: Uint8Array): ArrayBuffer {
  if (isWavBytes(bytes)) return bytes.slice().buffer as ArrayBuffer;
  return pcmToWav(bytes);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/* --- IndexedDB mezipaměť (best-effort, nikdy nehází) --- */
const DB_NAME = "maly-zachranar-voice";
const STORE = "tts-cache";

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function voiceCacheGet(key: string): Promise<ArrayBuffer | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
      req.onsuccess = () => resolve((req.result as ArrayBuffer) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function voiceCachePut(key: string, wav: ArrayBuffer): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    db.transaction(STORE, "readwrite").objectStore(STORE).put(wav, key);
  } catch {
    /* mezipaměť je jen urychlení — chyba nevadí */
  }
}

/** Jeden pokus o Gemini TTS daným modelem; při chybě vyhodí. */
async function fetchGeminiTtsWavModel(
  model: string,
  text: string,
  voice: VoiceSettings,
  language: AppLanguage | undefined,
  apiKey: string,
  fetchFn: typeof fetch,
): Promise<ArrayBuffer> {
  const res = await fetchFn(`${API_BASE}/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(30000) : undefined,
    body: JSON.stringify({
      contents: [{
        role: "user",
        parts: [{ text, speechMetadata: { style: ttsStylePrompt(voice, language) } }],
      }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          languageCode: speechLang(language),
          voiceConfig: { voice: voice.geminiVoice },
        },
      },
    }),
  });
  if (!res.ok) throw new Error(`Gemini TTS ${res.status}`);
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[];
  };
  const b64 = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
  if (!b64) throw new Error("Gemini TTS bez zvuku");
  return audioBytesToWav(base64ToBytes(b64));
}

/**
 * Zavolá Gemini TTS a vrátí WAV. Primární model, při jeho chybě
 * záložní Flash-Lite; když selžou oba, vyhodí a volající spadne
 * na systémový hlas.
 */
export async function fetchGeminiTtsWav(
  text: string,
  voice: VoiceSettings,
  language: AppLanguage | undefined,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<ArrayBuffer> {
  try {
    return await fetchGeminiTtsWavModel(GEMINI_TTS_MODEL, text, voice, language, apiKey, fetchFn);
  } catch {
    return fetchGeminiTtsWavModel(GEMINI_TTS_FALLBACK_MODEL, text, voice, language, apiKey, fetchFn);
  }
}

let currentAudio: HTMLAudioElement | null = null;

function playWav(wav: ArrayBuffer, onEnd?: () => void): void {
  try {
    stopVoice();
    const url = URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
    currentAudio = new Audio(url);
    currentAudio.onended = () => {
      URL.revokeObjectURL(url);
      onEnd?.();
    };
    currentAudio.onerror = () => {
      URL.revokeObjectURL(url);
      onEnd?.();
    };
    void currentAudio.play().catch(() => onEnd?.());
  } catch {
    /* přehrání selhalo — text zůstává vidět */
    onEnd?.();
  }
}

/** Zastaví předčítání (systémové i AI). */
export function stopVoice(): void {
  stopSpeaking();
  try {
    currentAudio?.pause();
    currentAudio = null;
  } catch {
    /* ignore */
  }
}

export interface SpeakOptions {
  /** Pevný text → mezipaměť; volný hovor → živě bez mezipaměti. */
  cache?: boolean;
  /** Zavolá se po domluvení (i při chybě) — stav „dispečer mluví" (1.18.8). */
  onEnd?: () => void;
}

/**
 * Přečte text podle nastavení hlasu a jazyka. Text se nejdřív
 * lokalizuje (sk), pak AI hlas (s mezipamětí pro pevné texty),
 * při jakékoli chybě systémový TTS v jazyce aplikace.
 */
export function speakWithVoice(text: string, settings: Settings, options: SpeakOptions = {}): void {
  /* Hudba na pozadí při předčítání ztichne (1.18.8) — prioritou je
     srozumitelnost hlasu; po domluvení (i při chybě) se vrátí. */
  duckMusic();
  let unducked = false;
  const onEnd = () => {
    if (!unducked) {
      unducked = true;
      unduckMusic();
    }
    options.onEnd?.();
  };
  /* Pojistka: kdyby prohlížeč po zrušení promluvy onEnd nezavolal,
     hudba se po čase sama vrátí (guard výše brání dvojímu vrácení
     hlasitosti; options.onEnd se v tom případě zavolá dvakrát jen
     když dorazí i skutečný konec — volající s tím počítají). */
  if (typeof setTimeout === "function") {
    setTimeout(() => {
      if (!unducked) {
        unducked = true;
        unduckMusic();
      }
    }, 45000);
  }
  const language = settings.language;
  const localized = localize(text, language);
  const voice = voiceSettingsOf(settings);
  const systemFallback = () =>
    speakSystem(localized, {
      lang: speechLang(language),
      rate: SPEED_RATE[voice.speed],
      pitch: TONE_PITCH[voice.tone],
      voiceName: voice.systemVoiceName,
      gender: voice.gender,
      onEnd,
    });
  if (!aiVoiceAvailable(settings)) {
    systemFallback();
    return;
  }
  const apiKey = settings.ai.apiKey.trim();
  const useCache = options.cache !== false;
  const key = voiceCacheKey(localized, voice, language);
  void (async () => {
    try {
      if (useCache) {
        const cached = await voiceCacheGet(key);
        if (cached) {
          playWav(cached, onEnd);
          return;
        }
      }
      const wav = await fetchGeminiTtsWav(localized, voice, language, apiKey);
      if (useCache) void voiceCachePut(key, wav);
      playWav(wav, onEnd);
    } catch {
      systemFallback();
    }
  })();
}

/** Systémové hlasy zařízení pro jazyk aplikace (cs-CZ / sk-SK). */
export function systemVoicesFor(language: AppLanguage | undefined): SpeechSynthesisVoice[] {
  try {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
    const prefix = speechLang(language).slice(0, 2).toLowerCase();
    return window.speechSynthesis
      .getVoices()
      .filter((v) => (v.lang ?? "").toLowerCase().startsWith(prefix));
  } catch {
    return [];
  }
}

export { pickVoiceForLanguage };
