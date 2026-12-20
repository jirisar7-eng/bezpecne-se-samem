import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { APP_VERSION, APP_VERSION_LABEL } from "../src/data/changelog";

/**
 * Struktura 1.15.6 — volný hovor s AI dispečerem: statické kontroly
 * nad zdroji. Chování v prohlížeči (vstup jen s AI+klíčem, odeslání
 * zprávy, fallback, konec se souhrnem) ověřuje
 * `scripts/jsdom-check.mjs` nad skutečným buildem.
 */

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root, p), "utf8");

test("verze je 1.18.6 beta všude, kde se ukazuje", () => {
  assert.equal(APP_VERSION, "1.20.10");
  assert.equal(APP_VERSION_LABEL, "1.20.10 beta");
  assert.ok(read("package.json").includes('"version": "1.20.10"'));
  const changelog = read("src/data/changelog.ts");
  assert.ok(changelog.includes('version: "1.18.6 beta"'));
  assert.ok(changelog.includes('version: "1.18.5 beta"'), "historie 1.18.5 zůstává v changelogu");
  assert.ok(changelog.includes('version: "1.18.2 beta"'), "historie 1.18.2 zůstává v changelogu");
  assert.ok(changelog.includes("PIN"));
  assert.ok(changelog.includes("1.17.0 beta"), "historie 1.17.0 zůstává v changelogu");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.3 beta"));
  assert.ok(read("CHANGELOG.md").includes("## 1.18.2 beta"));
  assert.ok(read("src/components/TermsScreen.tsx").includes("APP_VERSION_LABEL"), "podmínky: verze");
});

test("1.15.6: volný hovor má vlastní modul, obrazovku a validaci", () => {
  assert.ok(existsSync(join(root, "src", "lib", "freeCall.ts")), "chybí src/lib/freeCall.ts");
  assert.ok(existsSync(join(root, "src", "components", "FreeCallScreen.tsx")), "chybí FreeCallScreen.tsx");
  const lib = read("src/lib/freeCall.ts");
  for (const fn of ["canStartFreeCall", "buildFreeCallSystemPrompt", "summarizeFreeCall"]) {
    assert.ok(lib.includes(fn), `freeCall.ts: chybí ${fn}`);
  }
  assert.ok(lib.includes("FREE_CALL_FALLBACK_REPLY"), "freeCall.ts: chybí fallback věta");
  assert.ok(lib.includes("FREE_CALL_TRAINING_NOTE"), "freeCall.ts: chybí tréninková poznámka");
  assert.ok(lib.includes("Jen trénink — nikomu se doopravdy nevolá."), "freeCall.ts: text poznámky");
  const safety = read("src/lib/aiSafety.ts");
  assert.ok(safety.includes("validateFreeCallReply"), "aiSafety.ts: chybí validateFreeCallReply");
  assert.ok(safety.includes("validateAiReply"), "aiSafety.ts: scénářová validace zmizela");
});

test("1.15.6: obrazovka volného hovoru — tréninková poznámka, konec se souhrnem, žádné hvězdičky", () => {
  const screen = read("src/components/FreeCallScreen.tsx");
  assert.ok(screen.includes("Zavěsit"), "FreeCallScreen: chybí tlačítko Zavěsit (1.18.8)");
  assert.ok(screen.includes("FREE_CALL_TRAINING_NOTE"), "FreeCallScreen: chybí tréninková poznámka");
  assert.ok(screen.includes("Konec hovoru"), "FreeCallScreen: chybí závěr hovoru");
  assert.ok(screen.includes("summarizeFreeCall"), "FreeCallScreen: chybí souhrn");
  assert.ok(screen.includes("Co se ti povedlo říct:"), "FreeCallScreen: chybí souhrn, co se povedlo říct");
  assert.ok(screen.includes("Volný hovor s AI dispečerem"), "FreeCallScreen: chybí označení volného hovoru");
  assert.ok(screen.includes("Tréninkový hovor"), "FreeCallScreen: chybí označení tréninkového hovoru (1.18.8)");
  assert.ok(screen.includes("validateFreeCallReply"), "FreeCallScreen: odpověď se nevaliduje");
  assert.ok(screen.includes("FREE_CALL_FALLBACK_REPLY"), "FreeCallScreen: chybí tichý fallback");
  assert.ok(screen.includes("free-call-input"), "FreeCallScreen: chybí textové pole");
  assert.ok(screen.includes("listenOnce"), "FreeCallScreen: chybí hlasový vstup (1.18.8 telefonní hovor)");
  assert.ok(!screen.includes("★"), "FreeCallScreen: souhrn nesmí mít hvězdičky");
  assert.ok(!screen.includes("tel:"), "FreeCallScreen: žádné tel: odkazy");
  assert.ok(screen.includes('aria-live="polite"'), "FreeCallScreen: log hovoru má aria-live");
});

test("1.15.6: vstup do volného hovoru je na domově — jen s AI+klíčem, jinak nabídka zapnutí", () => {
  const list = read("src/components/MoreTrainingSection.tsx");
  assert.ok(list.includes("Volný hovor s AI dispečerem"), "Další trénink: chybí volba volného hovoru");
  assert.ok(list.includes("aiReady"), "Další trénink: chybí brána aiReady");
  assert.ok(list.includes("onFreeCall"), "Další trénink: chybí onFreeCall");
  assert.ok(list.includes("Nastavit AI dispečera") && list.includes("aiHint"), "Další trénink: chybí nabídka nastavení AI");
  assert.ok(list.includes("onAiSettings"), "Další trénink: chybí odkaz do nastavení AI");
  assert.ok(list.includes("AI může chybovat"), "Další trénink: chybí upozornění, že AI může chybovat");
  const app = read("src/App.tsx");
  assert.ok(app.includes("FreeCallScreen"), "App: chybí import FreeCallScreen");
  assert.ok(app.includes('screen.name === "freeCall"'), "App: chybí obrazovka freeCall");
  assert.ok(app.includes('screen.name !== "freeCall"'), "App: menu se během volného hovoru neschovává");
  assert.ok(app.includes("canStartFreeCall(settings.ai)"), "App: brána se nepočítá z canStartFreeCall");
  assert.ok(
    !app.includes("openAiSettingsFromLanding"),
    "App: zavádějící openAiSettingsFromLanding — není to OpenAI (1.15.6)",
  );
  assert.ok(read("src/types.ts").includes('{ name: "freeCall" }'), "Screen nezná freeCall");
});

test("1.15.6: nápověda, nastavení AI i podmínky popisují volný hovor a varují, že AI může chybovat", () => {
  const help = read("src/components/help/HelpAi.tsx");
  assert.ok(help.includes("Volný hovor s AI dispečerem"), "HelpAi: chybí volný hovor");
  assert.ok(help.includes("AI může chybovat"), "HelpAi: chybí varování, že AI může chybovat");
  assert.ok(help.includes("volny-hovor"), "HelpAi: chybí kotva volného hovoru");
  const behavior = read("src/components/settings/ai/SettingsAiBehavior.tsx");
  assert.ok(behavior.includes("Volný hovor"), "SettingsAi: chybí volný hovor");
  assert.ok(behavior.includes("AI může chybovat"), "SettingsAi: chybí varování, že AI může chybovat");
  const settings = read("src/components/settings/SettingsAi.tsx");
  assert.ok(settings.includes("Model:"), "SettingsAi: chybí název aktivního modelu u stavu");
  assert.ok(
    settings.includes("modelForProvider("),
    "SettingsAi: model se nebere z nastavení (modelForProvider)",
  );
  const terms = read("prezentace/podminky.html");
  assert.ok(terms.includes("8.5"), "TermsScreen: chybí bod 8.5 o volném hovoru");
  assert.ok(terms.includes("Volný hovor s AI dispečerem"), "TermsScreen: chybí volný hovor");
  assert.ok(!terms.includes("tel:"), "TermsScreen: žádné tel: odkazy");
});

test("1.18.17: APK 1.18.7 stažená — obrazovka jen informuje, nic ke stažení", () => {
  const apk = read("src/components/DownloadApkScreen.tsx");
  assert.ok(apk.includes("APK) 1.20.8 beta"), "DownloadApkScreen: chybí upozornění o nedostupnosti");
  assert.ok(apk.includes("známé vážné vady"), "DownloadApkScreen: chybí vady APK 1.18.7");
  assert.ok(!apk.includes("1.18.7.apk") && apk.includes("checkApkUpdate"), "DownloadApkScreen: stažení jen přes serverové apkUrl, stará APK se nenabízí");
  assert.ok(apk.includes("Stáhnout APK"), "DownloadApkScreen: chybí stažení nové APK beta");
  assert.ok(apk.includes("webovou verzi nebo PWA"), "stránka APK nedoporučuje web/PWA");
  assert.ok(!read("src/lib/updateManager.ts").includes("checkApkAvailable"), "updateManager: mrtvý helper stažení APK zůstal");
});
