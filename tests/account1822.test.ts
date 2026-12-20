/** Regrese 1.18.22: hub Rodič a účet — stav jednou větou, akce hned, vysvětlení rozbalovací, řádky se šipkou. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const hub = readFileSync("src/components/settings/SettingsAccount.tsx", "utf8");
const login = readFileSync("src/components/settings/account/SettingsAccountLogin.tsx", "utf8");
const i18n = readFileSync("src/lib/i18n.ts", "utf8");
test("text se neopakuje a dlouhý odstavec před akcemi zmizel", () => {
  assert.doesNotMatch(hub, /Účet rodiče je volitelný — aplikace funguje plně i bez něj, jen\s+lokálně\. Synchronizace/);
  assert.equal((hub.match(/Nepřihlášeno\./g) ?? []).length, 1);
});
test("hlavní akce hned pod stavem, obě režimy", () => {
  assert.match(hub, /Přihlásit se/); assert.match(hub, /Založit účet/);
  assert.match(hub, /openLogin\("register"\)/); assert.match(login, /initialMode/);
  assert.ok(hub.indexOf("Přihlásit se") < hub.indexOf("Co účet umí"));
});
test("přihlášený: odhlášení za PINem na konci hubu (1.20.9)", () => {
  assert.match(hub, /logoutParent\(base\)/); assert.match(hub, /Odhlásit se/);
});
test("vysvětlení rozbalovací a poctivé o synchronizaci", () => {
  assert.match(hub, /<details[\s\S]*Co účet umí a co zatím ne/);
  assert.match(hub, /volitelně k synchronizaci mezi zařízeními/);
});
test("souhlas a ChatGPT jako řádky se šipkou", () => {
  assert.equal((hub.match(/className="chev"/g) ?? []).length, 10); // + zařízení/heslo/data (1.20.9) + Administrace
  assert.match(hub, /menu-row[\s\S]*Synchronizace mezi zařízeními/);
});
test("SK fráze existují", () => {
  assert.match(i18n, /Čo účet vie a čo zatiaľ nie/);
  assert.match(i18n, /Synchronizácia medzi zariadeniami/);
});
