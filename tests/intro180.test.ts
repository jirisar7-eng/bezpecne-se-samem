import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  INTRO_ACK_KEY,
  INTRO_ACK_VERSION,
  acknowledgeIntro,
  clearIntroAcknowledgement,
  hasAcknowledgedIntro,
} from "../src/lib/intro";
import { INTRO_NOT_WORKING, INTRO_WORKS } from "../src/components/IntroScreen";

/**
 * Úvodní obrazovka 1.18.0 — potvrzení jen při prvním spuštění,
 * blokace bez potvrzení, uložení potvrzení, opětovné zobrazení
 * z nápovědy. Vykreslení v prohlížeči (blokace vstupu do aplikace
 * před potvrzením) ověřuje `scripts/jsdom-check.mjs` nad buildem.
 */

function installFakeStorage() {
  const store = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
  return store;
}

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root, p), "utf8");

test("1.18.0 intro: prázdné úložiště = první spuštění (potvrzení chybí)", () => {
  installFakeStorage();
  assert.equal(hasAcknowledgedIntro(), false);
  assert.equal(INTRO_ACK_KEY, "mz_intro_acknowledged");
  assert.equal(INTRO_ACK_VERSION, "1.20.10");
});

test("1.18.0 intro: potvrzení se uloží s aktuální verzí a pak platí", () => {
  const store = installFakeStorage();
  acknowledgeIntro();
  assert.equal(store.get(INTRO_ACK_KEY), INTRO_ACK_VERSION);
  assert.equal(hasAcknowledgedIntro(), true);
});

test("1.18.0 intro: potvrzení starší verze neplatí (ukáže se znovu)", () => {
  const store = installFakeStorage();
  store.set(INTRO_ACK_KEY, "1.17.0");
  assert.equal(hasAcknowledgedIntro(), false);
});

test("1.18.0 intro: poškozená hodnota = nepotvrzeno", () => {
  const store = installFakeStorage();
  store.set(INTRO_ACK_KEY, "nonsense");
  assert.equal(hasAcknowledgedIntro(), false);
});

test("1.18.0 intro: smazání potvrzení = zase první spuštění", () => {
  installFakeStorage();
  acknowledgeIntro();
  assert.equal(hasAcknowledgedIntro(), true);
  clearIntroAcknowledgement();
  assert.equal(hasAcknowledgedIntro(), false);
});

test("1.18.0 intro: bez localStorage nespadne (load i save)", () => {
  delete (globalThis as Record<string, unknown>).localStorage;
  assert.equal(hasAcknowledgedIntro(), false);
  acknowledgeIntro();
  clearIntroAcknowledgement();
});

test("1.18.0 intro: App ukáže úvodní obrazovku jen při prvním spuštění", () => {
  const app = read("src/App.tsx");
  assert.ok(app.includes("hasAcknowledgedIntro"), "App: nečte potvrzení úvodní obrazovky");
  assert.ok(app.includes("acknowledgeIntro"), "App: neukládá potvrzení");
  assert.ok(app.includes("IntroScreen"), "App: nevykresluje IntroScreen");
  assert.ok(app.includes('"Rozumím, pokračovat"') || read("src/components/IntroScreen.tsx").includes("Rozumím, pokračovat"), "IntroScreen: chybí potvrzovací tlačítko");
  assert.ok(app.includes("introRevisit"), "App: chybí opětovné zobrazení z nápovědy");
});

test("1.18.0 intro: nápověda má odkaz Úvodní informace (Začínáme)", () => {
  assert.ok(read("src/components/help/HelpStart.tsx").includes("Úvodní informace"), "HelpStart: chybí Úvodní informace");
  assert.ok(read("src/components/help/HelpStart.tsx").includes("onShowIntro"), "HelpStart: chybí prop onShowIntro");
  assert.ok(read("src/components/HelpScreen.tsx").includes("onShowIntro"), "HelpScreen: nepředává onShowIntro");
});

test("1.18.0 intro: obsah — beta, rizika i oba seznamy, nic nevymyšleného", () => {
  const src = read("src/components/IntroScreen.tsx");
  /* Beta pořád přiznaná — odznakem „BETA · 1.18.6 beta". Nadpis
     „Beta verze 1.18.6 beta" se zdvojeným slovem beta je pryč
     (2. průchod auditu 1.18.6, bod 2a): teď „Verze 1.18.6 beta". */
  assert.ok(src.includes("BETA"), "IntroScreen: chybí beta");
  assert.ok(src.includes("APP_VERSION_LABEL"), "IntroScreen: chybí číslo verze");
  assert.ok(src.includes("odbornou revizi"), "IntroScreen: chybí riziko odborné revize");
  assert.ok(src.includes("nikdy netvrdí, že pomoc je na cestě"), "IntroScreen: chybí pojistka AI");
  assert.ok(src.includes("nenahrazuje skutečné volání"), "IntroScreen: chybí náhrada volání");
  assert.ok(src.includes("Reset hesla e-mailem funguje, jen když je na serveru nastavené odesílání e-mailů"), "IntroScreen: chybí poctivý reset hesla");
  assert.ok(src.includes("Synchronizace mezi zařízeními je vypnutá"), "IntroScreen: chybí synchronizace");
  assert.ok(INTRO_WORKS.length >= 5, "seznam funguje je prázdný");
  assert.ok(INTRO_WORKS.some((s) => s.includes("23 větvených scénářů")), "funguje: chybí scénáře");
  assert.ok(INTRO_WORKS.some((s) => s.includes("vlastním klíčem")), "funguje: chybí BYOAI");
  assert.ok(INTRO_WORKS.some((s) => s.includes("synchronizace mezi zařízeními je volitelná")), "nefunguje: chybí synchronizace");
  assert.ok(INTRO_NOT_WORKING.some((s) => s.includes("Reset hesla e-mailem")), "nefunguje: chybí reset hesla");
  assert.ok(INTRO_NOT_WORKING.some((s) => s.includes("APK 1.18.7")), "nefunguje: chybí pozastavené APK");
  assert.ok(!src.includes("všechno funguje"), "IntroScreen: přehání");
});
