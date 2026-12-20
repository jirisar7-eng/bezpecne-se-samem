/** Vypnuté funkce zešednou s údržbovou hláškou (1.19.3, Jiří
 * 13. 12. 2026): jednotný text a třída, vstupní body freeCall /
 * feedback / registration zešednou a nejdou otevřít, serverAi a
 * sync zešednou, ale zůstanou klikací (výmaz účtu, odvolání
 * souhlasu a export dat jsou práva uživatele). Nenastavená AI
 * rodičem se od vypnutí správcem liší a dál vede do nastavení. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  FEATURE_DISABLED_CLASS,
  FEATURE_DISABLED_MESSAGE,
  featureDisabledClassName,
} from "../src/lib/featureFlags";
import { translateSk } from "../src/lib/i18n";

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [process.cwd(), join(here, "..")];
const root = candidates.find((c) => existsSync(join(c, "src/lib/featureFlags.ts"))) ?? candidates[0];
const read = (p: string) => readFileSync(join(root, p), "utf8");

test("jednotná hláška a třída zešednutí, slovensky bez hybridů", () => {
  assert.equal(
    FEATURE_DISABLED_MESSAGE,
    "Dočasně vypnuté — probíhá údržba. Zkuste to prosím později.",
  );
  assert.equal(FEATURE_DISABLED_CLASS, "feature-disabled");
  assert.equal(featureDisabledClassName(true), "");
  assert.equal(featureDisabledClassName(false), "feature-disabled");
  assert.equal(
    translateSk(FEATURE_DISABLED_MESSAGE),
    "Dočasne vypnuté — prebieha údržba. Skúste to prosím neskôr.",
  );
  const css = read("src/styles.css");
  assert.match(css, /\.feature-disabled \{[^}]*grayscale/);
  assert.match(css, /\.feature-disabled \{[^}]*cursor: not-allowed/);
  // Hláška musí zůstat čitelná: mírné zešednutí a tučný ink text,
  // .btn:disabled nesmí přidat vlastní opacity 0.45.
  assert.match(css, /\.feature-disabled \{[^}]*opacity: 0\.78/);
  assert.match(css, /button\.feature-disabled:disabled \{ opacity: 0\.78;/);
  assert.match(css, /\.feature-disabled-note \{[^}]*color: var\(--ink\); font-weight: 700;/);
});

test("Domov a Další trénink: vypnutý volný hovor zešedne, nenastavená AI vede do nastavení", () => {
  const app = read("src/App.tsx");
  // aiReady už neslévá nastavení AI s přepínačem správce.
  assert.ok(app.includes("aiReady={canStartFreeCall(settings.ai)}"));
  assert.ok(app.includes("freeCallEnabled={featureFlags.freeCall}"));
  assert.ok(app.includes("feedbackEnabled={featureFlags.feedback}"));
  const home = read("src/components/HomeScreen.tsx");
  assert.ok(home.includes("freeCallEnabled: boolean"));
  assert.ok(home.includes("disabled={!freeCallAllowed}"));
  assert.ok(home.includes("featureDisabledClassName(freeCallAllowed)"));
  assert.ok(home.includes('aria-describedby={!freeCallAllowed ? "home-freecall-disabled" : undefined}'));
  assert.ok(home.includes("FEATURE_DISABLED_MESSAGE"));
  // Nenastavená AI rodičem: hint a cesta do nastavení zůstávají.
  assert.ok(home.includes("onClick={aiReady ? onFreeCall : onAiSettings}"));
  assert.ok(home.includes("aiHint.replace"));
  assert.ok(home.includes("featureDisabledClassName(freeCallAllowed)"));
  const section = read("src/components/MoreTrainingSection.tsx");
  assert.ok(section.includes("freeCallEnabled: boolean"));
  assert.ok(section.includes("featureDisabledClassName(freeCallEnabled)"));
  assert.ok(section.includes('className="btn ghost feature-disabled"'));
  assert.ok(section.includes('aria-describedby="train-freecall-disabled"'));
  assert.ok(section.includes("FEATURE_DISABLED_MESSAGE"));
  assert.ok(section.includes("Nastavit AI dispečera"));
});

test("Více: vypnutý Podnět zešedne, je disabled a nese hlášku", () => {
  const more = read("src/components/MoreScreen.tsx");
  assert.ok(more.includes("feedbackEnabled: boolean"));
  assert.ok(more.includes("sub: props.feedbackEnabled ? undefined : FEATURE_DISABLED_MESSAGE"));
  assert.ok(more.includes("disabled: !props.feedbackEnabled"));
  assert.ok(more.includes("disabled={row.disabled}"));
  assert.ok(more.includes("featureDisabledClassName(!row.disabled)"));
  assert.ok(more.includes("more-row-${row.id}-disabled"));
});

test("registrace: tlačítka zešednou a hláška je jednotná", () => {
  const account = read("src/components/settings/SettingsAccount.tsx");
  assert.ok(account.includes("featureDisabledClassName(featureFlags.registration)"));
  assert.ok(account.includes("disabled={!featureFlags.registration}"));
  assert.ok(account.includes('id="registration-disabled-note"'));
  assert.ok(account.includes("FEATURE_DISABLED_MESSAGE"));
  assert.ok(!account.includes("Registrace nových účtů je dočasně vypnutá"));
  const login = read("src/components/settings/account/SettingsAccountLogin.tsx");
  assert.ok(login.includes("featureDisabledClassName(registrationEnabled)"));
  assert.ok(login.includes("disabled={!registrationEnabled}"));
  // I odesílací a Google registrační tlačítko jsou při vypnuté
  // registraci disabled, přihlášení existujícího účtu běží dál.
  assert.ok(login.includes("!registrationEnabled ||"));
  assert.ok(login.includes('mode === "register" && (!termsAccepted || !parentGuardian || !registrationEnabled || usageTypes.length === 0)'));
  assert.ok(login.includes("FEATURE_DISABLED_MESSAGE"));
});

test("serverová AI a sync: řádky zešednou, ale zůstanou klikací kvůli právům", () => {
  const account = read("src/components/settings/SettingsAccount.tsx");
  assert.ok(account.includes("featureDisabledClassName(featureFlags.serverAi)"));
  assert.ok(account.includes("featureDisabledClassName(featureFlags.sync)"));
  assert.ok(account.includes("Souhlas a výmaz účtu zůstávají dostupné."));
  assert.ok(account.includes("Export dat a odvolání souhlasu zůstávají dostupné."));
  // Řádky nejsou disabled — kliknutí dál otevře podstránku.
  assert.ok(!/menu-row \$\{featureDisabledClassName\(featureFlags\.serverAi\)\}[^>]*disabled/.test(account));
  assert.ok(!/menu-row \$\{featureDisabledClassName\(featureFlags\.sync\)\}[^>]*disabled/.test(account));
  assert.ok(account.includes("serverAiEnabled={featureFlags.serverAi}"));
  assert.ok(account.includes("syncEnabled={featureFlags.sync}"));

  const consent = read("src/components/settings/account/SettingsAccountConsent.tsx");
  assert.ok(consent.includes("feature-disabled-banner"));
  assert.ok(consent.includes("FEATURE_DISABLED_MESSAGE"));
  // Nový souhlas nejde udělit, odvolání (serverConsent=true) jde.
  assert.ok(consent.includes("disabled={!getSessionToken() || (!serverAiEnabled && !serverConsent)}"));
  assert.ok(consent.includes("Export celého účtu a smazání celého účtu"));

  const sync = read("src/components/settings/account/SettingsAccountSync.tsx");
  assert.ok(sync.includes("feature-disabled-banner"));
  assert.ok(sync.includes("FEATURE_DISABLED_MESSAGE"));
  // Nové zapnutí nejde, vypnutí zapnuté synchronizace jde.
  assert.ok(sync.includes("disabled={!loggedIn || accountBusy || (!syncEnabled && !state.enabled)}"));
  assert.ok(sync.includes("disabled={accountBusy || !syncEnabled}"));
  // Export dat zůstává dostupný i při vypnuté synchronizaci.
  assert.ok(sync.includes("Stáhnout export dat (JSON)"));
  assert.ok(!sync.includes("disabled={accountBusy || !syncEnabled}\n            onClick={() => void exportData()}"));
});

test("obrazovky vypnutého volného hovoru a podnětů mají jednotnou hlášku", () => {
  const app = read("src/App.tsx");
  assert.ok(app.includes("<h2>Volný hovor je dočasně vypnutý</h2>"));
  assert.ok(app.includes("FEATURE_DISABLED_MESSAGE} Scénáře a trénink dál fungují."));
  assert.ok(app.includes("předškolním režimu vypnuté"), "předškolní brána volného hovoru v App");
  assert.ok(app.includes("<h2>Podněty jsou dočasně vypnuté</h2>"));
  assert.ok(app.includes('<p className="sub">{FEATURE_DISABLED_MESSAGE}</p>'));
  assert.ok(!app.includes("dočasně vypnul pro všechny"));
  // SAFETY_EXIT zůstává neaktivní beze změny.
  const flags = read("src/lib/featureFlags.ts");
  assert.ok(flags.includes("safetyExit: false"));
});

test("verze 1.20.8 a changelog CZ+SK", () => {
  const changelog = read("src/data/changelog.ts");
  // Verze žije v data/version.ts (code-splitting), changelog ji re-exportuje.
  assert.ok(read("src/data/version.ts").includes('APP_VERSION = "1.20.10"'));
  assert.ok(changelog.includes('version: "1.20.7 beta"'));
  const entry = changelog.match(/version: "1\.19\.4 beta",\s+date: "[^"]+",\s+changes: \[\s+"([^"]+)"/)?.[1] ?? "";
  assert.ok(entry.includes("dočasně vypnutý"), "changelog 1.20.0 chybí zmínka o vypnutí volného hovoru");
  const sk = translateSk(entry);
  assert.ok(sk.includes("dočasne vypnutý"), "slovenský changelog 1.20.0 není přeložený");
  assert.ok(!sk.includes("dočasně vypnutý"));
  assert.ok(read("CHANGELOG.md").includes("## 1.20.8 beta"));
  assert.ok(read("README.md").includes("Stav platforem (1.20.8)"));
});
