import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isChristmasSeason, resolveChristmasTheme } from "../src/lib/christmas";

test("vánoční vzhled: prosinec automaticky, volba rodiče platí vždy", () => {
  assert.equal(isChristmasSeason(new Date(2026, 11, 12)), true);
  assert.equal(isChristmasSeason(new Date(2026, 0, 12)), false);
  assert.equal(resolveChristmasTheme(undefined, new Date(2026, 11, 1)), true);
  assert.equal(resolveChristmasTheme(undefined, new Date(2026, 5, 1)), false);
  assert.equal(resolveChristmasTheme(false, new Date(2026, 11, 24)), false);
  assert.equal(resolveChristmasTheme(true, new Date(2026, 5, 1)), true);
});

test("vánoční vzhled: statický, bez animací, přepínač ve Vzhledu", () => {
  const css = readFileSync("src/styles.css", "utf8");
  const xmas = css.slice(css.indexOf("body.christmas"));
  assert.ok(xmas.includes("sam-snow 15s"), "sníh jen 15 vteřin");
  assert.ok(xmas.includes("body.calm.christmas::after"), "klidný režim sníh vypíná");
  assert.ok(!/animation:[^;]*infinite/.test(xmas), "žádná nekonečná animace");
  const settings = readFileSync("src/components/settings/SettingsAppearance.tsx", "utf8");
  assert.ok(settings.includes("Vánoční vzhled"));
  assert.ok(settings.includes('role="switch"'));
  const sam = readFileSync("src/components/SamMascot.tsx", "utf8");
  assert.ok(sam.includes("sam-hat"));
});

test("čepice sedí na hlavě: překryv nad WebP Samem a vejde se do viewBoxu", () => {
  const sam = readFileSync("src/components/SamMascot.tsx", "utf8");
  const head = sam.indexOf("images/sam-hlava.webp");
  const hat = sam.indexOf("sam-hat");
  assert.ok(head >= 0 && hat > head, "čepice musí být až za obrázkem hlavy, jinak ji hlava překryje");
  const hatSvg = sam.slice(hat, sam.indexOf("</svg>", hat));
  assert.ok(!/\s-\d/.test(hatSvg), "žádné záporné souřadnice (ořez viewBoxem)");
  assert.ok(hatSvg.includes('cx="175" cy="49" r="12"'), "bambule uvnitř viewBoxu");
});

test("vánoční bezpečnostní připomenutí na Domově jen v prosinci, CZ+SK", () => {
  const home = readFileSync("src/components/HomeScreen.tsx", "utf8");
  assert.ok(home.includes("isChristmasSeason()"), "karta jen v prosinci");
  assert.ok(home.includes("home-christmas-safety"));
  assert.ok(home.includes("Svíčku zapaluje a zhasíná jen někdo dospělý"));
  assert.ok(home.includes("Sviečku zapaľuje a zhasína len niekto dospelý"));
  assert.ok(home.includes("150 nebo 112"));
  assert.ok(home.includes("150 alebo 112"));
  // Trénink tísňových hovorů zůstává před kartou.
  assert.ok(home.indexOf("Trénink tísňových hovorů") < home.indexOf("home-christmas-safety"));
  const css = readFileSync("src/styles.css", "utf8");
  const card = css.slice(css.indexOf(".home-christmas-safety"));
  assert.ok(card.includes("max(17px"), "text dítěte min. 17 px");
  assert.ok(!/animation/.test(card.slice(0, 600)), "bez animace");
});
