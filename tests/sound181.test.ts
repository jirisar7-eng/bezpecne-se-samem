import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BEEP_DURATION_MS,
  BEEP_FREQUENCY_HZ,
  BEEP_VOLUME,
  playDialBeep,
} from "../src/lib/beep";
import {
  isCzechVoiceAvailable,
  pickCzechVoice,
  shouldAutoSpeak,
  speak,
  watchCzechVoiceAvailability,
} from "../src/lib/tts";
import { APP_VERSION, APP_VERSION_LABEL, CHANGELOG } from "../src/data/changelog";
import { DEFAULT_SETTINGS } from "../src/lib/storage";

/**
 * Zvuková cesta 1.18.1: pípnutí po vytočení (bug z 10. 12. 2026 —
 * číselník pípnutí sliboval, ale nikde v kódu nebylo), automatické
 * mluvení dispečera, tlačítko „Přečíst" a pád TTS bez českého hlasu.
 */

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

// ---------- pípnutí ----------

function mockContext() {
  const gainCalls: Array<{ op: string; value: number; time: number }> = [];
  const gain = {
    gain: {
      setValueAtTime(value: number, time: number) {
        gainCalls.push({ op: "set", value, time });
      },
      linearRampToValueAtTime(value: number, time: number) {
        gainCalls.push({ op: "linear", value, time });
      },
      exponentialRampToValueAtTime(value: number, time: number) {
        gainCalls.push({ op: "exp", value, time });
      },
    },
    connect(_dest: unknown) {
      // napojení na destination
    },
  };
  const osc = {
    frequency: { value: 0 },
    type: "",
    connectedTo: null as unknown,
    startedAt: -1,
    stoppedAt: -1,
    connect(dest: unknown) {
      this.connectedTo = dest;
    },
    start(when?: number) {
      this.startedAt = when ?? 0;
    },
    stop(when?: number) {
      this.stoppedAt = when ?? 0;
    },
  };
  const ctx = {
    state: "running",
    currentTime: 10,
    destination: {},
    resumed: false,
    resume() {
      this.resumed = true;
    },
    createOscillator() {
      return osc;
    },
    createGain() {
      return gain;
    },
  };
  return { ctx, osc, gain, gainCalls };
}

test("1.18.1: pípnutí — 880 Hz, sinus, 150 ms, jemná hlasitost s náběhem a dozníváním", () => {
  assert.equal(BEEP_FREQUENCY_HZ, 880);
  assert.equal(BEEP_DURATION_MS, 150);
  const { ctx, osc, gainCalls } = mockContext();
  assert.equal(playDialBeep(() => ctx), true);
  assert.equal(osc.type, "sine");
  assert.equal(osc.frequency.value, 880);
  assert.equal(osc.startedAt, 10);
  assert.ok(Math.abs(osc.stoppedAt - osc.startedAt - 0.15) < 1e-9, "délka pípnutí není 150 ms");
  // Náběh z 0 na hlasitost, na konci doznívání skoro do ticha.
  assert.ok(gainCalls.some((c) => c.op === "set" && c.value === 0), "gain: chybí začátek z 0");
  assert.ok(
    gainCalls.some((c) => c.op === "linear" && c.value === BEEP_VOLUME),
    "gain: chybí náběh na hlasitost",
  );
  assert.ok(
    gainCalls.some((c) => c.op === "exp" && c.value < 0.01 && c.time === 10.15),
    "gain: chybí doznívání do ticha na konci",
  );
});

test("1.18.1: pípnutí — bez Web Audio se nic nestane (false, žádný pád)", () => {
  assert.equal(
    playDialBeep(() => {
      throw new Error("no audio");
    }),
    false,
  );
  // Bez předané továrny a bez window (node) taky false, ne výjimka.
  const g = globalThis as Record<string, unknown>;
  const saved = g.window;
  delete g.window;
  try {
    assert.equal(playDialBeep(), false);
  } finally {
    if (saved !== undefined) g.window = saved;
  }
});

test("1.18.1: pípnutí — pozastavený AudioContext se obnoví (gesto uživatele)", () => {
  const { ctx } = mockContext();
  ctx.state = "suspended";
  assert.equal(playDialBeep(() => ctx), true);
  assert.equal(ctx.resumed, true);
});

test("1.18.1: číselník volá playDialBeep před přechodem do hovoru", () => {
  const dialer = read("src/components/Dialer.tsx");
  assert.ok(dialer.includes('import { playDialBeep } from "../lib/beep"'), "Dialer: chybí import beep");
  const callBody = dialer.slice(dialer.indexOf("const call = ()"));
  assert.ok(callBody.includes("playDialBeep()"), "Dialer: call() nevolá playDialBeep()");
  assert.ok(
    callBody.indexOf("playDialBeep()") < callBody.indexOf("onCall(dialed, wrongNumberAttempts)"),
    "Dialer: pípnutí musí zaznít před onCall()",
  );
  // Jen při správném čísle — při špatném se jen ukáže nápověda.
  assert.ok(
    callBody.indexOf("playDialBeep()") < callBody.indexOf("EMERGENCY_NUMBERS.includes"),
    "Dialer: pípnutí patří jen na správné číslo",
  );
});

// ---------- automatické mluvení dispečera ----------

test("1.18.2: dispečer mluví sám, když je předčítání zapnuté — klidný režim hlas nevypíná", () => {
  assert.equal(shouldAutoSpeak(true, false), true);
  assert.equal(shouldAutoSpeak(true, true), true);
  assert.equal(shouldAutoSpeak(false, false), false);
  assert.equal(shouldAutoSpeak(false, true), false);
  assert.equal(shouldAutoSpeak(true, undefined), true);
});

test("1.18.2: hovor používá shouldAutoSpeak, tlačítko „Přečíst\" mluví vždy", () => {
  const call = read("src/components/CallScreen.tsx");
  assert.ok(
    call.includes("shouldAutoSpeak(settings.tts, settings.calmMode)"),
    "CallScreen: automatické mluvení nejde přes shouldAutoSpeak",
  );
  assert.ok(
    call.includes("speakWithVoice(readText, settings)"),
    "CallScreen: tlačítko „Přečíst\" musí mluvit i při vypnutém předčítání / klidném režimu",
  );
  const free = read("src/components/FreeCallScreen.tsx");
  assert.ok(
    free.includes("shouldAutoSpeak(settings.tts, settings.calmMode)"),
    "FreeCallScreen: automatické mluvení nejde přes shouldAutoSpeak",
  );
  assert.ok(free.includes("speakLine(dispatcherLine)"), "FreeCallScreen: chybí „Přečíst\" titulku (1.18.8)");
});

// ---------- český hlas a TTS bez něj ----------

test("1.18.1: výběr českého hlasu — cs-CZ první, pak jméno, jinak null", () => {
  assert.equal(
    pickCzechVoice([{ lang: "en-US", name: "Google US English" }, { lang: "cs-CZ", name: "Google čeština" }])?.lang,
    "cs-CZ",
  );
  assert.equal(pickCzechVoice([{ lang: "cs", name: "Czech" }])?.lang, "cs");
  assert.equal(
    pickCzechVoice([{ lang: "en-GB", name: "Microsoft Czech" }])?.name,
    "Microsoft Czech",
  );
  assert.equal(pickCzechVoice([{ lang: "en-US", name: "Google US English" }]), null);
  assert.equal(pickCzechVoice([]), null);
});

/** Mock okna s Web Speech API pro testy speak(). */
function mockWindow(voices: Array<{ lang: string; name: string }>) {
  const spoken: Array<{ text: string; lang: string; voice?: { lang: string; name: string } }> = [];
  const g = globalThis as Record<string, unknown>;
  const savedWindow = g.window;
  const savedUtterance = g.SpeechSynthesisUtterance;
  class Utterance {
    text: string;
    lang = "";
    rate = 1;
    voice?: { lang: string; name: string };
    constructor(text: string) {
      this.text = text;
    }
  }
  g.SpeechSynthesisUtterance = Utterance;
  const synth = {
    cancelled: 0,
    onvoiceschanged: null as (() => void) | null,
    getVoices: () => voices,
    cancel() {
      this.cancelled += 1;
    },
    speak(u: { text: string; lang: string; voice?: { lang: string; name: string } }) {
      spoken.push({ text: u.text, lang: u.lang, voice: u.voice });
    },
  };
  g.window = { speechSynthesis: synth };
  return {
    synth,
    spoken,
    restore() {
      if (savedWindow === undefined) delete g.window;
      else g.window = savedWindow;
      if (savedUtterance === undefined) delete g.SpeechSynthesisUtterance;
      else g.SpeechSynthesisUtterance = savedUtterance;
    },
  };
}

test("1.18.1: speak mluví česky a jen když je zapnuté; vypnuté = ticho", () => {
  const m = mockWindow([{ lang: "cs-CZ", name: "Google čeština" }]);
  try {
    speak("Ahoj, tady Lucka.", true);
    assert.equal(m.spoken.length, 1);
    assert.equal(m.spoken[0].text, "Ahoj, tady Lucka.");
    assert.equal(m.spoken[0].lang, "cs-CZ");
    assert.equal(m.spoken[0].voice?.lang, "cs-CZ");
    speak("Tohle se nemá ozvat.", false);
    assert.equal(m.spoken.length, 1);
  } finally {
    m.restore();
  }
});

test("1.18.1: bez českého hlasu aplikace nespadne — speak nic neudělá, ale nehodí výjimku", () => {
  const m = mockWindow([]);
  try {
    assert.equal(isCzechVoiceAvailable(), false);
    assert.doesNotThrow(() => speak("Ahoj, tady Lucka.", true));
    // Bez českého hlasu se speak pokusí promluvit s lang cs-CZ, ale nic nespadne.
    assert.equal(m.spoken.length, 1);
    assert.equal(m.spoken[0].voice, undefined);
  } finally {
    m.restore();
  }
});

test("1.18.1: bez speechSynthesis aplikace nespadne", () => {
  const g = globalThis as Record<string, unknown>;
  const savedWindow = g.window;
  const savedUtterance = g.SpeechSynthesisUtterance;
  g.window = {};
  delete g.SpeechSynthesisUtterance;
  try {
    assert.equal(isCzechVoiceAvailable(), false);
    assert.doesNotThrow(() => speak("Ahoj.", true));
  } finally {
    if (savedWindow === undefined) delete g.window;
    else g.window = savedWindow;
    if (savedUtterance === undefined) delete g.SpeechSynthesisUtterance;
    else g.SpeechSynthesisUtterance = savedUtterance;
  }
});

test("1.18.1: dostupnost českého hlasu se sleduje i po asynchronním načtení (onvoiceschanged)", () => {
  const voices: Array<{ lang: string; name: string }> = [];
  const m = mockWindow(voices);
  try {
    const seen: boolean[] = [];
    const off = watchCzechVoiceAvailability((v) => seen.push(v));
    // Hlasy zatím prázdné — nic se nehlásí (ne „není", jen „zatím nevím").
    assert.deepEqual(seen, []);
    voices.push({ lang: "cs-CZ", name: "Google čeština" });
    m.synth.onvoiceschanged?.();
    assert.deepEqual(seen, [true]);
    off();
    voices.length = 0;
    m.synth.onvoiceschanged?.();
    assert.deepEqual(seen, [true]); // po odhlášení už nic
  } finally {
    m.restore();
  }
});

test("1.18.1: nastavení „Zvuk a hovor\" ukazuje hlášku, když český hlas není", () => {
  const sound = read("src/components/settings/SettingsSound.tsx");
  assert.ok(sound.includes("watchCzechVoiceAvailability"), "SettingsSound: nesleduje dostupnost českého hlasu");
  assert.ok(
    sound.includes("není český hlas pro předčítání k dispozici"),
    "SettingsSound: chybí hláška pro rodiče o nedostupném předčítání",
  );
});

// ---------- výchozí nastavení a verze ----------

test("1.18.2: výchozí nastavení — předčítání zapnuté, klidný režim zapnutý, migrace hotová", () => {
  assert.equal(DEFAULT_SETTINGS.tts, true);
  assert.equal(DEFAULT_SETTINGS.calmMode, true);
  assert.equal(DEFAULT_SETTINGS.ttsMigrated182, true);
});

test("1.18.6: verze 1.18.6 beta všude, 1.18.5 zůstává v historii", () => {
  assert.equal(APP_VERSION, "1.20.10");
  assert.equal(APP_VERSION_LABEL, "1.20.10 beta");
  assert.ok(CHANGELOG[0].version.startsWith("1.20.10"), "první záznam changelogu není 1.18.6");
  assert.ok(CHANGELOG.some((e) => e.version.startsWith("1.18.5")), "changelog nemá záznam 1.18.5 v historii");
  assert.ok(
    CHANGELOG.some(
      (e) => e.version.startsWith("1.18.4") && e.changes.some((c) => c.includes("Kontakt")),
    ),
    "changelog nemá záznam 1.18.4 o kontaktním formuláři",
  );
  assert.ok(CHANGELOG.some((e) => e.version.startsWith("1.18.2")), "changelog nemá záznam 1.18.2");
  assert.ok(CHANGELOG.some((e) => e.version.startsWith("1.18.3")), "changelog nemá záznam 1.18.3");
  const pkg = JSON.parse(read("package.json")) as { version: string };
  assert.equal(pkg.version, "1.20.10");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.6 beta"), "CHANGELOG.md nemá 1.18.6 beta");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.5 beta"), "CHANGELOG.md nemá 1.18.5 beta v historii");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.4 beta"), "CHANGELOG.md nemá 1.18.4 beta");
});

test("1.18.1: žádná zastaralá zmínka o Gemini jako výchozím zdarma", () => {
  // Výchozí zdarma jsou Groq a Cloudflare (oba netrénují), Gemini je jen
  // volitelný poskytovatel — nesmí se tvářit jako výchozí ani jediný.
  const files = [
    "src/components/SettingsScreen.tsx",
    "src/components/HelpScreen.tsx",
    "src/components/LandingInfo.tsx",
    "src/components/help/HelpAi.tsx",
    "src/components/MoreScreen.tsx",
  ];
  for (const f of files) {
    const content = read(f);
    for (const stale of ["klíč Gemini zdarma", "Gemini zdarma", "AI dispečer (Gemini)", "Prvním podporovaným AI je Google Gemini"]) {
      assert.ok(!content.includes(stale), `${f}: zastaralé „${stale}"`);
    }
  }
  assert.ok(
    read("src/components/LandingInfo.tsx").includes("Groq a Cloudflare zdarma"),
    "LandingInfo: chybí Groq a Cloudflare zdarma",
  );
  assert.ok(
    read("src/components/LandingInfo.tsx").includes("Výchozí Groq a Cloudflare jsou zdarma a netrénují"),
    "LandingInfo: chybí upřesnění o netrénování",
  );
  assert.ok(
    read("src/components/help/HelpAi.tsx").includes("Google Gemini je jeden z volitelných poskytovatelů"),
    "HelpAi: Gemini musí být označený jako volitelný",
  );
});
