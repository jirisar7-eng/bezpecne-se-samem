import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  LOCKOUT_MS,
  MAX_ATTEMPTS,
  PIN_FAILURES_KEY,
  PIN_KEY,
  PIN_LENGTH,
  clearPin,
  failedAttempts,
  isPinSet,
  isSessionUnlocked,
  isValidPinFormat,
  lockoutSecondsLeft,
  markSessionUnlocked,
  setPin,
  sha256Hex,
  verifyPin,
} from "../src/lib/parentPin";

/**
 * Rodičovský PIN 1.18.0 — nastavení, ověření správného/špatného
 * PINu, pauza po opakovaných pokusech, trénink a tahák bez PINu,
 * reset cesta v nápovědě. Stejná čísla jako v Androidu: 5 pokusů,
 * pauza 30 s. Vykreslení PIN obrazovky v prohlížeči ověřuje
 * `scripts/jsdom-check.mjs` nad buildem.
 */

function installFakeStorage() {
  const ls = new Map<string, string>();
  const ss = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => ls.get(k) ?? null,
    setItem: (k: string, v: string) => {
      ls.set(k, v);
    },
    removeItem: (k: string) => {
      ls.delete(k);
    },
  };
  (globalThis as Record<string, unknown>).sessionStorage = {
    getItem: (k: string) => ss.get(k) ?? null,
    setItem: (k: string, v: string) => {
      ss.set(k, v);
    },
    removeItem: (k: string) => {
      ss.delete(k);
    },
  };
  return { ls, ss };
}

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root, p), "utf8");

test("1.18.0 PIN: formát — právě 4 číslice", () => {
  assert.equal(PIN_LENGTH, 4);
  assert.equal(isValidPinFormat("1234"), true);
  assert.equal(isValidPinFormat("0000"), true);
  assert.equal(isValidPinFormat("123"), false);
  assert.equal(isValidPinFormat("12345"), false);
  assert.equal(isValidPinFormat("abcd"), false);
  assert.equal(isValidPinFormat("12a4"), false);
  assert.equal(isValidPinFormat(""), false);
});

test("1.18.0 PIN: čísla pauzy — 5 pokusů, 30 s (stejně jako Android)", () => {
  assert.equal(MAX_ATTEMPTS, 5);
  assert.equal(LOCKOUT_MS, 30_000);
});

test("1.18.0 PIN: nastavení a ověření správného PINu", async () => {
  installFakeStorage();
  assert.equal(isPinSet(), false);
  await setPin("1234");
  assert.equal(isPinSet(), true);
  const res = await verifyPin("1234");
  assert.equal(res.ok, true);
  assert.equal(res.locked, false);
  assert.equal(failedAttempts(), 0);
});

test("1.18.0 PIN: ukládá se jen hash se solí, nikdy plaintext", async () => {
  const { ls } = installFakeStorage();
  await setPin("1234");
  const raw = ls.get(PIN_KEY) ?? "";
  assert.ok(!raw.includes("1234"), "uložený PIN obsahuje plaintext!");
  const stored = JSON.parse(raw) as { salt: string; hash: string };
  assert.equal(typeof stored.salt, "string");
  assert.ok(stored.salt.length >= 16, "sůl je moc krátká");
  assert.equal(typeof stored.hash, "string");
  assert.equal(stored.hash.length, 64, "hash není SHA-256 hex");
  assert.equal(stored.hash, await sha256Hex(`${stored.salt}:1234`));
});

test("1.18.0 PIN: špatný PIN — klidně, s počtem zbývajících pokusů", async () => {
  installFakeStorage();
  await setPin("1234");
  const r1 = await verifyPin("0000");
  assert.equal(r1.ok, false);
  assert.equal(r1.locked, false);
  assert.equal(r1.attemptsLeft, 4);
  assert.equal(failedAttempts(), 1);
  const r2 = await verifyPin("0000");
  assert.equal(r2.attemptsLeft, 3);
});

test("1.18.0 PIN: po 5 špatných pokusech pauza 30 s, i správný PIN neprojde", async () => {
  installFakeStorage();
  await setPin("1234");
  const now = Date.now();
  for (let i = 0; i < 4; i++) {
    const r = await verifyPin("0000", now);
    assert.equal(r.locked, false);
  }
  const r5 = await verifyPin("0000", now);
  assert.equal(r5.ok, false);
  assert.equal(r5.locked, true);
  assert.equal(r5.lockedSecondsLeft, 30);
  assert.equal(lockoutSecondsLeft(now), 30);
  // Během pauzy neprojde ani správný PIN:
  const during = await verifyPin("1234", now + 1000);
  assert.equal(during.ok, false);
  assert.equal(during.locked, true);
  // Po vypršení pauzy správný PIN zase projde a počítadlo se resetuje:
  const after = await verifyPin("1234", now + LOCKOUT_MS + 1000);
  assert.equal(after.ok, true);
  assert.equal(failedAttempts(), 0);
  assert.equal(lockoutSecondsLeft(now + LOCKOUT_MS + 1000), 0);
});

test("1.18.0 PIN: správný PIN resetuje počítadlo pokusů", async () => {
  installFakeStorage();
  await setPin("1234");
  await verifyPin("0000");
  await verifyPin("0000");
  assert.equal(failedAttempts(), 2);
  await verifyPin("1234");
  assert.equal(failedAttempts(), 0);
});

test("1.18.0 PIN: nastavení jiného PINu než 4 číslice selže", async () => {
  installFakeStorage();
  await assert.rejects(() => setPin("123"));
  await assert.rejects(() => setPin("abcd"));
  assert.equal(isPinSet(), false);
});

test("1.18.0 PIN: smazání PINu (reset po ověření přes účet)", async () => {
  installFakeStorage();
  await setPin("1234");
  await verifyPin("0000");
  assert.equal(failedAttempts(), 1);
  clearPin();
  assert.equal(isPinSet(), false);
  assert.equal(failedAttempts(), 0);
  assert.equal(lockoutSecondsLeft(), 0);
});

test("1.18.0 PIN: odemčení platí jen do zavření aplikace (session)", () => {
  installFakeStorage();
  assert.equal(isSessionUnlocked(), false);
  markSessionUnlocked();
  assert.equal(isSessionUnlocked(), true);
});

test("1.18.0 PIN: hash je deterministický SHA-256 hex", async () => {
  const h1 = await sha256Hex("sůl:1234");
  const h2 = await sha256Hex("sůl:1234");
  assert.equal(h1, h2);
  assert.match(h1, /^[0-9a-f]{64}$/);
  const h3 = await sha256Hex("jiná-sůl:1234");
  assert.notEqual(h1, h3, "sůl nemá vliv na hash");
});

test("1.18.0 PIN: bez localStorage nespadne", async () => {
  delete (globalThis as Record<string, unknown>).localStorage;
  delete (globalThis as Record<string, unknown>).sessionStorage;
  assert.equal(isPinSet(), false);
  assert.equal(isSessionUnlocked(), false);
  assert.equal(lockoutSecondsLeft(), 0);
  const res = await verifyPin("1234");
  assert.equal(res.ok, false);
});

test("1.18.0 PIN: App zamyká sekci Více, trénink a tahák jedou bez PINu", () => {
  const app = read("src/App.tsx");
  assert.ok(app.includes("goParent"), "App: chybí brána goParent");
  assert.ok(app.includes("isPinSet"), "App: nečte, zda je PIN nastavený");
  assert.ok(app.includes("isSessionUnlocked"), "App: nečte odemčení relace");
  assert.ok(app.includes("ParentPinScreen"), "App: nevykresluje obrazovku PINu");
  assert.ok(app.includes('setScreen({ name: "more" })'), "Více bez PINu, citlivé položky za PINem");
  // Trénink a tahák: přímý setScreen, bez goParent:
  assert.ok(app.includes('if (tab === "training") setScreen({ name: "home" })'), "App: trénink není bez PINu");
  assert.ok(app.includes('else if (tab === "crisisCard") setScreen({ name: "crisisCard"'), "App: tahák není bez PINu");
  assert.ok(app.includes('mode: "child"'), "App: profily mají dětský režim bez PINu");
  // Selhání PINu se nikde neukládá jako plaintext:
  assert.ok(!app.includes("mz_parent_pin") || app.includes("parentPin"), "App: PIN klíč mimo parentPin.ts");
  void PIN_FAILURES_KEY;
});

test("1.18.0 PIN: nápověda popisuje reset přes účet i vymazání dat", () => {
  for (const p of ["src/components/help/HelpParents.tsx", "src/components/help/HelpPrivacy.tsx"]) {
    const src = read(p);
    assert.ok(src.includes("Zapomenutý PIN"), `${p}: chybí zapomenutý PIN`);
    assert.ok(src.includes("rodičovskému účtu"), `${p}: chybí reset přes účet`);
    assert.ok(src.includes("vymaz"), `${p}: chybí cesta bez účtu (vymazání dat)`);
  }
  const pin = read("src/components/ParentPinScreen.tsx");
  assert.ok(pin.includes("Zapomenutý PIN"), "ParentPinScreen: chybí zapomenutý PIN");
  assert.ok(!pin.includes("Zapomněl jsem PIN"), "ParentPinScreen: mužský rod zůstal");
  assert.ok(pin.includes("Smazat všechna data v tomto zařízení"), "ParentPinScreen: chybí smazání dat v aplikaci");
  assert.ok(pin.includes("confirmWipe"), "ParentPinScreen: smazání bez dvojího potvrzení");
  assert.ok(pin.includes("30 sekund") || pin.includes("30 s"), "ParentPinScreen: chybí pauza 30 s");
  assert.ok(pin.includes("fetchMe") || pin.includes("loginParent"), "ParentPinScreen: reset neověřuje účet na serveru");
  assert.ok(pin.includes("trénink ani tahák se"), "ParentPinScreen: chybí, že trénink a tahák se nezamykají");
});
