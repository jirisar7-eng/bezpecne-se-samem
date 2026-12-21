import test from "node:test";
import assert from "node:assert/strict";
import {
  GEMINI_TTS_FALLBACK_MODEL,
  GEMINI_TTS_MODEL,
  audioBytesToWav,
  fetchGeminiTtsWav,
  isWavBytes,
  pcmToWav,
  ttsStylePrompt,
  voiceCacheKey,
} from "../src/lib/voice";

/** Přechod TTS 16. 12. 2026: starý preview model končí 18. 12. 2026. */

const voice = { source: "ai", gender: "female", geminiVoice: "Kore", speed: "slow", tone: "calm" } as const;

function wavBytes(): Uint8Array {
  return new Uint8Array(pcmToWav(new Uint8Array([0, 0, 2, 0])));
}
function okFetch(calls: { url: string; init?: RequestInit }[], data: Uint8Array) {
  return (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from(data).toString("base64"), mimeType: "audio/wav" } }] } }] }) };
  }) as unknown as typeof fetch;
}

test("TTS model je gemini-3.8-flash-tts, záloha Flash-Lite", () => {
  assert.equal(GEMINI_TTS_MODEL, "gemini-3.8-flash-tts");
  assert.equal(GEMINI_TTS_FALLBACK_MODEL, "gemini-3.8-flash-lite-tts");
});

test("TTS požadavek: text doslovně, styl v speechMetadata, hlas voiceConfig.voice, jazyk", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const out = await fetchGeminiTtsWav("Co se stalo?", voice, "sk", "tajny-klic", okFetch(calls, wavBytes()));
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.endsWith("/gemini-3.8-flash-tts:generateContent"));
  assert.ok(!calls[0].url.includes("tajny-klic"));
  const body = JSON.parse(String(calls[0].init?.body));
  assert.equal(body.contents[0].parts[0].text, "Co se stalo?", "styl nesmí být v textu, model ho čte doslovně");
  assert.ok(body.contents[0].parts[0].speechMetadata.style.includes("slovensky"));
  assert.equal(body.generationConfig.speechConfig.voiceConfig.voice, "Kore");
  assert.equal(body.generationConfig.speechConfig.languageCode, "sk-SK");
  assert.deepEqual(body.generationConfig.responseModalities, ["AUDIO"]);
  // Kompletní WAV se neobalí druhou hlavičkou.
  assert.equal(out.byteLength, wavBytes().byteLength);
  assert.ok(isWavBytes(new Uint8Array(out)));
});

test("TTS surové PCM se jako pojistka obalí do WAV", () => {
  const out = audioBytesToWav(new Uint8Array([0, 0, 2, 0]));
  assert.equal(out.byteLength, 48);
  assert.ok(isWavBytes(new Uint8Array(out)));
});

test("TTS fallback: chyba primárního modelu → Flash-Lite, chyba obou → výjimka pro systémový hlas", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const flaky = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (url.includes("gemini-3.8-flash-tts")) return { ok: false, status: 429, json: async () => ({}) };
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from(wavBytes()).toString("base64") } }] } }] }) };
  }) as unknown as typeof fetch;
  const out = await fetchGeminiTtsWav("Pomoc!", voice, "cs", "klic", flaky);
  assert.equal(calls.length, 2);
  assert.ok(calls[1].url.includes("gemini-3.8-flash-lite-tts"));
  assert.ok(out.byteLength > 44);
  const dead = (async () => ({ ok: false, status: 404, json: async () => ({}) })) as unknown as typeof fetch;
  await assert.rejects(() => fetchGeminiTtsWav("Pomoc!", voice, "cs", "klic", dead));
});

test("TTS styl a cache klíč nesou nový model (stará cache se nepoužije)", () => {
  assert.ok(!ttsStylePrompt(voice, "cs").startsWith("Přečti následující text"));
  assert.ok(voiceCacheKey("A", voice, "cs").startsWith("gemini-3.8-flash-tts|"));
});
