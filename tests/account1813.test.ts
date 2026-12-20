import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("1.18.15 účet rodiče je viditelný na domově i ve Více", () => {
  const home = readFileSync("src/components/HomeScreen.tsx", "utf8");
  assert.ok(!home.includes("account-card"), "účet přesunutý z Domova do Více");
  const more = readFileSync("src/components/MoreScreen.tsx", "utf8");
  assert.ok(more.includes("Účet rodiče") && more.includes("onAccount"));
  assert.ok(more.includes("Účet rodiče"), "účet ve Více");
  assert.ok(more.indexOf("Účet rodiče (Synthesis ID)") > more.indexOf('title: "Pro rodiče"'), "účet je v rodičovské skupině Pro rodiče");
  const app = readFileSync("src/App.tsx", "utf8");
  // 1.20.9 kontrakt Účtu rodiče: přihlášení bez PINu, správa za PINem uvnitř.
  assert.ok(app.includes('onAccount={() => setScreen({ name: "settings", section: "account" })}'), "účet bez PINu");
  assert.ok(app.includes("parseAccountDeepLink"), "přímý odkaz z webu /app/?ucet=1 (lib/deepLink)");
  const css = readFileSync("src/styles.css", "utf8");
  assert.ok(css.includes(".path-card.account-card"));
  assert.ok(css.includes(".menu-row.account-row"));
});
