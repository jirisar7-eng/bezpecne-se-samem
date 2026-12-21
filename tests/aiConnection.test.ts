import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { testGeminiConnection } from "../src/lib/ai";
import {
  formatVerifiedTime,
  geminiTestResultFromError,
  GEMINI_TEST_ADVICE,
} from "../src/lib/aiConnection";
import type { GeminiTestResult } from "../src/lib/aiConnection";
import { APP_VERSION, APP_VERSION_LABEL, CHANGELOG } from "../src/data/changelog";
import { validateSettings } from "../src/lib/storageValidator";
import { DEFAULT_SETTINGS } from "../src/lib/storage";

/**
 * Poctivý stav AI dispečera a diagnostika testu (1.15.3).
 *
 * Test připojení vrací důvod místo boolean, stav v Nastavení ukazuje
 * jen ověřenou skutečnost a čas ověření se ukládá jen pro klíč,
 * který testem prošel. V testech jen zjevně falešné klíče („test")
 * jako dosud — žádný skutečný klíč nikde.
 */

/* Stejné hledání kořene jako v aiVisibility.test.ts — test runner
   bundluje testy esbuildem do /tmp a spouští je odtud. */
const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root, p), "utf8");

/** Mock fetch: vrátí daný HTTP status (200 = platná odpověď „ano"). */
function mockFetch(status: number) {
  let calls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    calls += 1;
    return {
      status,
      ok: status >= 200 && status < 300,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: "ano" }] } }],
      }),
    };
  }) as unknown as typeof fetch;
  return {
    calls: () => calls,
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

/** Mock fetch: vždy odmítne danou chybou. */
function mockFetchReject(err: unknown) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw err;
  }) as unknown as typeof fetch;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

test("1.15.3: testGeminiConnection mapuje HTTP statusy na důvod", async () => {
  const cases: Array<{ status: number; expected: GeminiTestResult }> = [
    { status: 200, expected: "ok" },
    { status: 400, expected: "invalid-key" },
    { status: 403, expected: "forbidden" },
    { status: 429, expected: "quota" },
    { status: 500, expected: "unknown" },
  ];
  for (const { status, expected } of cases) {
    const mock = mockFetch(status);
    try {
      assert.equal(await testGeminiConnection("test"), expected, `HTTP ${status}`);
    } finally {
      mock.restore();
    }
  }
});

test("1.15.3: testGeminiConnection — prázdný klíč nevolá API", async () => {
  const mock = mockFetch(200);
  try {
    assert.equal(await testGeminiConnection(""), "empty");
    assert.equal(await testGeminiConnection("   "), "empty");
    assert.equal(mock.calls(), 0, "prázdný klíč nesmí volat API");
  } finally {
    mock.restore();
  }
});

test("1.15.3: testGeminiConnection — síť a timeout", async () => {
  let restore = mockFetchReject(new TypeError("fetch failed"));
  try {
    assert.equal(await testGeminiConnection("test"), "network");
  } finally {
    restore();
  }
  restore = mockFetchReject(new DOMException("Aborted", "AbortError"));
  try {
    assert.equal(await testGeminiConnection("test"), "timeout");
  } finally {
    restore();
  }
  restore = mockFetchReject(new Error("něco jiného"));
  try {
    assert.equal(await testGeminiConnection("test"), "unknown");
  } finally {
    restore();
  }
});

test("1.15.3: geminiTestResultFromError mapuje chyby přímo", () => {
  const withStatus = (status: number) => {
    const err = new Error(`Gemini API: HTTP ${status}`) as Error & { httpStatus: number };
    err.httpStatus = status;
    return err;
  };
  assert.equal(geminiTestResultFromError(withStatus(400)), "invalid-key");
  assert.equal(geminiTestResultFromError(withStatus(403)), "forbidden");
  assert.equal(geminiTestResultFromError(withStatus(429)), "quota");
  assert.equal(geminiTestResultFromError(withStatus(503)), "unknown");
  assert.equal(geminiTestResultFromError(new DOMException("x", "AbortError")), "timeout");
  assert.equal(geminiTestResultFromError(new TypeError("fetch failed")), "network");
  assert.equal(geminiTestResultFromError(new Error("jiná chyba")), "unknown");
  assert.equal(geminiTestResultFromError(undefined), "unknown");
});

test("1.15.3: rady podle důvodu selhání mají přesná znění", () => {
  assert.equal(
    GEMINI_TEST_ADVICE["invalid-key"],
    "Klíč není platný. Zkontrolujte, že jste vložili celý klíč z Google AI Studia — klíče Gemini začínají na „AIza\".",
  );
  assert.equal(
    GEMINI_TEST_ADVICE.forbidden,
    "Klíč je omezený nebo API není v projektu povolené — zkontrolujte omezení klíče v Google AI Studiu.",
  );
  assert.equal(GEMINI_TEST_ADVICE.quota, "Vyčerpali jste free limit — zkuste to později.");
  assert.equal(GEMINI_TEST_ADVICE.network, "Zkontrolujte připojení k internetu a zkuste to znovu.");
  assert.equal(GEMINI_TEST_ADVICE.timeout, "Zkontrolujte připojení k internetu a zkuste to znovu.");
  assert.equal(GEMINI_TEST_ADVICE.empty, "Nejdřív vložte klíč.");
  assert.equal(
    GEMINI_TEST_ADVICE.unknown,
    "Připojení se nezdařilo z neznámého důvodu — zkuste to znovu, případně zkontrolujte klíč.",
  );
});

test("1.15.3: formatVerifiedTime je HH:MM v Europe/Prague", () => {
  // 10. 12. 2026 08:41 UTC = 09:41 SEČ.
  assert.equal(formatVerifiedTime(Date.UTC(2026, 11, 10, 8, 41)), "09:41");
  assert.match(formatVerifiedTime(Date.now()), /^\d{2}:\d{2}$/);
});

test("1.15.3: validateSettings propouští lastVerifiedAt jen jako kladné číslo", () => {
  const withVerified = validateSettings(
    { ...DEFAULT_SETTINGS, ai: { ...DEFAULT_SETTINGS.ai, lastVerifiedAt: 1765350000000 } },
    DEFAULT_SETTINGS,
  );
  assert.equal(withVerified.ai.lastVerifiedAt, 1765350000000);
  const garbage = validateSettings(
    { ...DEFAULT_SETTINGS, ai: { ...DEFAULT_SETTINGS.ai, lastVerifiedAt: "včera" } },
    DEFAULT_SETTINGS,
  );
  assert.equal(garbage.ai.lastVerifiedAt, null);
  const missing = validateSettings(
    { ...DEFAULT_SETTINGS, ai: { ...DEFAULT_SETTINGS.ai } },
    DEFAULT_SETTINGS,
  );
  assert.equal(missing.ai.lastVerifiedAt, null);
});

test("1.15.3: AI podstránka nastavení má poctivý stav a žádné tvrzení o živém dispečerovi", () => {
  const settings = read("src/components/settings/SettingsAi.tsx");
  for (const wording of [
    '"Vypnuto"',
    '"Zapnuto, klíč není vložený"',
    '"Klíč vložený, připojení zatím neověřeno"',
    '`Připojení ověřeno (naposledy ${formatVerifiedTime(verifiedAt)})`',
    '"Připojení se nezdařilo — viz důvod níže"',
  ]) {
    assert.ok(settings.includes(wording), `nastavení: chybí stav ${wording}`);
  }
  const providerPage = read("src/components/settings/ai/SettingsAiProvider.tsx");
  assert.ok(providerPage.includes("TEST_ADVICE[activeProvider][testResult]"), "nastavení: rada se nebere z mapy důvodů");
  assert.ok(settings.includes("lastVerifiedAt"), "nastavení: neukládá lastVerifiedAt");
  assert.ok(settings.includes("verifiedKey"), "nastavení: nedrží ověřený klíč");
  assert.ok(!settings.includes("odpovídá živě"), "nastavení: pořád tvrdí „odpovídá živě\"");
  assert.ok(!settings.includes("živý dispečer"), "nastavení: pořád tvrdí „živý dispečer\"");
  assert.ok(!settings.includes("Nepodařilo se připojit"), "nastavení: zůstala obecná hláška o neúspěchu");
  assert.ok(providerPage.includes("✅ Připojení funguje — klíč je platný."), "nastavení: chybí hláška o úspěchu");
  const ai = read("src/lib/ai.ts");
  assert.ok(ai.includes("lastVerifiedAt?: number | null"), "ai.ts: AiSettings nemá lastVerifiedAt");
  assert.ok(ai.includes("Promise<GeminiTestResult>"), "ai.ts: test nevrací GeminiTestResult");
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
  assert.ok(CHANGELOG.some((e) => e.version.startsWith("1.18.1")), "changelog nemá záznam 1.18.1");
  assert.ok(CHANGELOG.some((e) => e.version.startsWith("1.17.0")), "changelog nemá záznam 1.17.0");
  assert.ok(CHANGELOG.some((e) => e.version.startsWith("1.16.0")), "changelog nemá záznam 1.16.0");
  const pkg = JSON.parse(read("package.json")) as { version: string };
  assert.equal(pkg.version, "1.20.10");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.6 beta"), "CHANGELOG.md nemá 1.18.6 beta");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.5 beta"), "CHANGELOG.md nemá 1.18.5 beta v historii");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.4 beta"), "CHANGELOG.md nemá 1.18.4 beta");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.2 beta"), "CHANGELOG.md nemá 1.18.2 beta");
  assert.ok(read("DESIGN.md").includes("## Verze 1.18.0 beta"), "DESIGN.md nemá sekci 1.18.0");
});

test("1.15.3: v nových textech není žádný tel: odkaz", () => {
  for (const p of ["src/lib/aiConnection.ts", "src/components/SettingsScreen.tsx"]) {
    assert.ok(!read(p).includes("tel:"), `${p}: obsahuje tel:`);
  }
  // „AIza" se smí objevit jen v radě, že klíče Gemini tak začínají —
  // žádný skutečný ani ukázkový klíč v kódu není.
  assert.ok(
    read("src/lib/aiConnection.ts").includes("AIza"),
    "aiConnection: rada o prefixu klíče chybí",
  );
});
