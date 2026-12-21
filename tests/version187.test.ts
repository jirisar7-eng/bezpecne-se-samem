import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { HIDDEN_SCENARIO_COUNT, SCENARIOS, TOP_SCENARIO_IDS } from "../src/data/scenarios";
import { NUMBER_SECTIONS } from "../src/data/whichNumber";
import { LINKA_BEZPECI_INFO, LINKA_STEPS } from "../src/data/linkaBezpeci";
import { localize, speechLang, translateSk } from "../src/lib/i18n";
import { dispatcherTopicsFor } from "../src/lib/dispatcherDb";
import { buildFreeCallSystemPrompt } from "../src/lib/freeCall";
import {
  GEMINI_TTS_MODEL,
  GEMINI_VOICES,
  aiVoiceAvailable,
  fetchGeminiTtsWav,
  hasGeminiKey,
  pcmToWav,
  ttsStylePrompt,
  voiceCacheKey,
} from "../src/lib/voice";
import { pickVoiceForLanguage } from "../src/lib/tts";
import { SPOT_DANGER_SCENES } from "../src/data/spotDanger185";
import { DECISION_STORIES } from "../src/data/decisionStories185";
import { SOCIAL_STORIES } from "../src/data/socialStories185";
import { APP_VERSION, APP_VERSION_LABEL } from "../src/data/changelog";
import type { Settings } from "../src/types";

/**
 * Verze 1.18.7: 23 scénářů (5 + 18), Kdy volat které číslo, Linka
 * bezpečí, hlasy předčítání, slovenština a opravy z živého testu.
 */

const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

test("1.18.7 scénáře: 23 celkem, pevné číslování 1–23, horních 5 a 18 skrytých", () => {
  assert.equal(SCENARIOS.length, 23);
  assert.deepEqual(SCENARIOS.map((s) => s.seq), Array.from({ length: 23 }, (_, i) => i + 1));
  assert.deepEqual([...TOP_SCENARIO_IDS], ["pozar", "uraz", "bezvedomi", "ztraceny", "nehoda"]);
  assert.equal(HIDDEN_SCENARIO_COUNT, 18);
  assert.ok(!SCENARIOS.some((s) => s.id === "vypadek-proudu"), "Výpadek proudu nesmí být scénář");
  const dite = SCENARIOS.find((s) => s.id === "dite-samo-doma");
  assert.equal(dite?.seq, 23);
  const sikana = SCENARIOS.find((s) => s.id === "sikana");
  assert.equal(sikana?.number, "158");
  const bourka = SCENARIOS.find((s) => s.id === "bourka");
  assert.equal(bourka?.number, "150");
  for (const s of SCENARIOS) {
    assert.equal(s.steps.length, 7, `${s.id}: nemá 7 kroků`);
    for (const step of s.steps) {
      assert.ok(step.options.length >= 2 && step.options.length <= 3, `${s.id}: krok nemá 2–3 odpovědi`);
    }
    assert.ok(s.illustration, `${s.id}: chybí ilustrace`);
    // SVG ilustrace jsou v repu; webp binárky v CI bez binárek chybí.
    if (process.env.MZ_CI_BEZ_BINAREK !== "1" || (s.illustration as string).endsWith(".svg")) {
      assert.ok(existsSync(join(root as string, "public", s.illustration as string)), `${s.id}: ilustrace neexistuje`);
    }
    if ((s.illustration as string).endsWith(".svg")) {
      const svg = read(join("public", s.illustration as string));
      assert.ok(svg.includes('viewBox="0 0 240 180"'), `${s.id}: ilustrace nemá viewBox 240×180`);
    } else {
      // 1.18.22: generované webp karty (Požár, Někdo nereaguje).
      assert.ok((s.illustration as string).endsWith(".webp"), `${s.id}: ilustrace není SVG ani webp`);
    }
  }
  // Nové scénáře 11–23: přesně 3 odpovědi v každém kroku.
  for (const s of SCENARIOS.filter((x) => (x.seq ?? 0) >= 11)) {
    for (const step of s.steps) assert.equal(step.options.length, 3, `${s.id}: krok nemá 3 odpovědi`);
  }
});

test("1.18.7 seznam Tréninku: tlačítko (18), kategorie, vlastní situace, náhodná z 23", () => {
  const list = read("src/components/ScenarioList.tsx");
  assert.ok(list.includes("Více témat scénářů (${HIDDEN_SCENARIO_COUNT})"), "chybí tlačítko Více témat (18)");
  assert.ok(list.includes("Méně témat"), "chybí Méně témat");
  assert.ok(list.includes("useState(false)"), "rozbalení se nesmí ukládat — sbalený start");
  assert.ok(list.includes("CATEGORY_ORDER"), "rozbalená část není seskupená podle kategorií");
  assert.ok(list.includes("s.seq"), "karta nenese pevné číslo scénáře");
  const app = read("src/App.tsx");
  assert.ok(app.includes("SCENARIOS[Math.floor(Math.random() * SCENARIOS.length)]"), "náhodná situace nelosuje ze všech 23");
});

test("1.18.7 Kdy volat které číslo: dlaždice odpovídají scénářům a linkám, přečtení", () => {
  assert.deepEqual(NUMBER_SECTIONS.map((s) => s.number), ["150", "155", "158", "112"]);
  assert.deepEqual(
    NUMBER_SECTIONS.map((s) => s.color),
    ["#B94A2E", "#C23B4E", "#356FA3", "#18332E"], // 1.18.20: AA kontrast popisku
  );
  const covered = new Set<string>();
  for (const section of NUMBER_SECTIONS) {
    for (const tile of section.tiles) {
      if (process.env.MZ_CI_BEZ_BINAREK !== "1" || tile.illustration.endsWith(".svg")) {
        assert.ok(existsSync(join(root as string, "public", tile.illustration)), `dlaždice ${tile.label}: chybí ilustrace`);
      }
      if (tile.scenarioId) {
        const scenario = SCENARIOS.find((s) => s.id === tile.scenarioId);
        assert.ok(scenario, `dlaždice ${tile.label}: neznámý scénář`);
        assert.equal(scenario.number, section.number, `dlaždice ${tile.label}: linka nesedí se scénářem`);
        covered.add(tile.scenarioId);
      }
    }
  }
  assert.equal(covered.size, 23, "dlaždice nepokrývají všech 23 scénářů");
  const screen = read("src/components/WhichNumberScreen.tsx");
  assert.ok(screen.includes("speakWithVoice"), "ťuknutí na dlaždici nepřečte situaci");
  assert.ok(screen.includes("Trénovat:"), "chybí samostatné tlačítko otevření scénáře");
  assert.ok(!JSON.stringify(NUMBER_SECTIONS).includes("116"), "116 111 nepatří do tísňových čísel");
});

test("1.18.7 Linka bezpečí: modul mimo číselník, ověřená čísla, pravidla", () => {
  assert.equal(LINKA_BEZPECI_INFO.number, "116 111");
  assert.equal(LINKA_BEZPECI_INFO.parentLine.number, "606 021 021");
  assert.ok(LINKA_STEPS.length >= 5);
  for (const step of LINKA_STEPS) assert.equal(step.options.length, 3);
  const texts = JSON.stringify(LINKA_STEPS);
  assert.ok(!/už jede|už jedou|na cestě|přijede/i.test(texts), "modul nesmí slibovat příjezd pomoci");
  const list = read("src/components/MoreTrainingSection.tsx");
  assert.ok(list.includes("Jak mluvit s Linkou bezpečí"), "modul není v Dalším tréninku na Domově");
  const dialer = read("src/components/Dialer.tsx");
  assert.ok(!dialer.includes("116"), "116 111 nesmí být v číselníku");
});

test("1.18.7 hlasy: reproduktor u odpovědí, AI hlas jen s Gemini klíčem, WAV a mezipaměť", async () => {
  const call = read("src/components/CallScreen.tsx");
  assert.ok(call.includes("opt-speaker"), "chybí reproduktor u odpovědi");
  assert.ok(call.includes("Přečíst odpověď:"), "reproduktor nemá popisek");
  assert.equal(GEMINI_TTS_MODEL, "gemini-3.8-flash-tts");
  assert.ok(GEMINI_VOICES.female.length >= 10 && GEMINI_VOICES.male.length >= 10);
  const base = { ai: { apiKey: "" }, voice: { source: "ai", gender: "female", geminiVoice: "Kore", speed: "normal", tone: "calm" } } as unknown as Settings;
  assert.equal(hasGeminiKey(base), false);
  assert.equal(aiVoiceAvailable(base), false, "AI hlas bez klíče nesmí být dostupný");
  const withKey = { ...base, ai: { apiKey: "test" } } as unknown as Settings;
  assert.equal(aiVoiceAvailable(withKey), true);
  // PCM → WAV hlavička
  const wav = pcmToWav(new Uint8Array([0, 0, 1, 0]), 24000);
  const view = new DataView(wav);
  assert.equal(String.fromCharCode(...new Uint8Array(wav, 0, 4)), "RIFF");
  assert.equal(view.getUint32(24, true), 24000);
  // Gemini TTS volání: model, hlas, klíč jen v hlavičce
  let seenUrl = "";
  let seenInit: RequestInit | undefined;
  const fakeFetch = (async (url: string, init: RequestInit) => {
    seenUrl = url;
    seenInit = init;
    return {
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from([0, 0, 2, 0]).toString("base64") } }] } }],
      }),
    };
  }) as unknown as typeof fetch;
  const out = await fetchGeminiTtsWav(
    "Co se stalo?",
    { source: "ai", gender: "female", geminiVoice: "Kore", speed: "slow", tone: "calm" },
    "sk",
    "tajny-klic",
    fakeFetch,
  );
  assert.ok(seenUrl.includes(GEMINI_TTS_MODEL));
  assert.ok(!seenUrl.includes("tajny-klic"), "klíč nesmí být v URL");
  assert.equal((seenInit?.headers as Record<string, string>)["x-goog-api-key"], "tajny-klic");
  assert.ok(String(seenInit?.body).includes("Kore"));
  assert.ok(out.byteLength > 44);
  assert.ok(ttsStylePrompt({ source: "ai", gender: "female", geminiVoice: "Kore", speed: "slow", tone: "cheerful" }, "sk").includes("slovensky"));
  assert.notEqual(
    voiceCacheKey("A", { source: "ai", gender: "female", geminiVoice: "Kore", speed: "slow", tone: "calm" }, "cs"),
    voiceCacheKey("A", { source: "ai", gender: "female", geminiVoice: "Kore", speed: "fast", tone: "calm" }, "cs"),
  );
  const voice = read("src/lib/voice.ts");
  assert.ok(voice.includes("indexedDB"), "chybí IndexedDB mezipaměť");
  assert.ok(voice.includes("cache: false") || voice.includes("useCache"), "chybí rozlišení pevný text vs volný hovor");
  const settingsVoice = read("src/components/settings/SettingsVoice.tsx");
  assert.ok(settingsVoice.includes("AI hlas potřebuje Gemini klíč"), "chybí vysvětlení zašedlé volby");
  assert.ok(settingsVoice.includes("Ženský hlas") && settingsVoice.includes("Mužský hlas"));
});

test("1.18.7 slovenština: překlad, čísla beze změny, parita dat cs/sk", () => {
  assert.equal(translateSk("Vyber, co se stalo:"), "Vyber, čo sa stalo:");
  assert.equal(translateSk("Více témat scénářů (18)"), "Viac tém scenárov (18)");
  assert.equal(translateSk("Volej 112, 150, 155 nebo 158."), "Volaj 112, 150, 155 alebo 158.");
  assert.equal(localize("Co se stalo?", "cs"), "Co se stalo?");
  assert.equal(speechLang("sk"), "sk-SK");
  assert.equal(speechLang("cs"), "cs-CZ");
  // Parita: každý scénář, tip i výuka (90 položek) jde přeložit, čísla linek zůstávají.
  for (const s of SCENARIOS) {
    assert.ok(translateSk(s.title).length > 0);
    assert.ok(translateSk(s.steps[0].question).includes(s.number), `${s.id}: číslo linky se v překladu ztratilo`);
  }
  assert.equal(SPOT_DANGER_SCENES.length + DECISION_STORIES.length + SOCIAL_STORIES.length, 90);
  for (const item of [...SPOT_DANGER_SCENES, ...DECISION_STORIES, ...SOCIAL_STORIES]) {
    const title = (item as { title?: string }).title ?? "";
    assert.ok(translateSk(title).length > 0);
  }
  const topicsSk = dispatcherTopicsFor("sk");
  assert.equal(topicsSk.length, 14);
  assert.deepEqual(topicsSk.map((t) => t.line), dispatcherTopicsFor("cs").map((t) => t.line));
  const persona = { name: "Sam", title: "Operátor", number: "112", systemPrompt: "", greeting: "" } as never;
  const promptSk = buildFreeCallSystemPrompt(persona, { language: "sk" });
  assert.ok(promptSk.includes("slovensky"), "AI prompt není slovensky");
  const terms = read("prezentace/sk/podminky.html");
  assert.ok(terms.includes("čaká na právnu kontrolu"), "v podmínkách chybí slovenská poznámka o právní kontrole");
  const settings = read("src/components/SettingsScreen.tsx");
  assert.ok(settings.includes("SettingsLanguage") && settings.includes("SettingsVoice"));
  // Systémový hlas podle jazyka
  const voices = [
    { lang: "cs-CZ", name: "Vlasta" },
    { lang: "sk-SK", name: "Lukáš" },
  ];
  assert.equal(pickVoiceForLanguage(voices, "sk-SK")?.name, "Lukáš");
  assert.equal(pickVoiceForLanguage(voices, "cs-CZ")?.name, "Vlasta");
});

test("1.18.7 opravy z živého testu a verze", () => {
  assert.equal(APP_VERSION, "1.20.10");
  assert.equal(APP_VERSION_LABEL, "1.20.10 beta");
  const intro = read("src/components/IntroScreen.tsx");
  assert.ok(!intro.includes("BETA · {APP_VERSION_LABEL}"), "odznak má zdvojené beta");
  const free = read("src/components/FreeCallScreen.tsx");
  assert.ok(free.includes("minHeight: 56"), "tlačítko Odeslat není 56 px");
  for (const css of ["src/styles.css", "src/styles/scenarios.css", "src/styles/responsive.css"]) {
    assert.ok(!/font-size:\s*(?:[0-9]|1[0-4])px/.test(read(css)), `${css}: text menší než 15 px`);
  }
  assert.ok(read("DESIGN.md").includes("min. 17 px"), "DESIGN.md nemá pravidlo o písmu");
  const styles = read("src/styles.css");
  assert.ok(styles.includes("aspect-ratio: 4 / 3"), "ilustrace nemá poměr 4:3");
  assert.ok(styles.includes("object-fit: contain"), "ilustrace se ořezává");
  // Větvené scénáře 1.18.24 místo starých replik B02/B07.
  const uraz = read("src/data/scenarios/uraz.ts");
  assert.ok(uraz.includes("Jsi na bezpečném místě, mimo silnici?"), "uraz: chybí vlastní bezpečí");
  const popalenina = read("src/data/scenarios/popalenina.ts");
  assert.ok(popalenina.includes("Chlaď popáleninu vlažnou vodou"), "popalenina: chybí pokyn podle větve");
  const apk = read("src/components/DownloadApkScreen.tsx");
  assert.ok(apk.includes("APK) 1.20.7 beta"), "APK 1.18.7 se pořád nabízí");
  assert.ok(!apk.includes("1.18.7.apk") && apk.includes("checkApkUpdate"), "DownloadApkScreen: stažení jen přes serverové apkUrl, stará APK se nenabízí");
  const versionJson = JSON.parse(read("version.json")) as { version: string; versionCode: number; apkUrl?: string };
  assert.equal(versionJson.version, "1.20.10");
  assert.equal(versionJson.versionCode, 12014);
  assert.equal(versionJson.apkUrl, undefined, "version.json nabízí vadnou APK");
});
