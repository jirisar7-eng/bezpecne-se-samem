import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveScrollBehavior } from "../src/lib/motion";
import {
  COLOR_SCHEMES,
  contrastRatio,
  DEFAULT_THEME,
  resolveColors,
} from "../src/lib/theme";

/**
 * Přístupnost 16. 12. 2026 (proud 1): viditelný fokus pro
 * klávesnici a respektování prefers-reduced-motion.
 *
 * Audit našel mezery, které tenhle test hlídá proti návratu:
 * 1. `*` v klidném režimu i reduced-motion nekrylo pseudo-prvky,
 *    takže knoflík přepínače (.toggle::after) klouzal dál.
 * 2. JS smooth scroll (scrollToId vždy, CallScreen bez
 *    reduced-motion) — CSS scroll-behavior explicitní
 *    behavior:"smooth" nepřepíše.
 * 3. Průhledný color input v omalovánkách (opacity:0) neměl
 *    viditelný fokus.
 * 4. Outline ořezávaný okrajem obrazovky / overflow:hidden
 *    rodičem (spodní navigace, řádky Více, paleta omalovánek).
 */
const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "styles.css")));
assert.ok(root, "kořen projektu nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");
const css = read("src/styles.css");

test("reduced-motion + klidný režim kryjí i ::before/::after", () => {
  assert.ok(
    css.includes("body.calm *, body.calm *::before, body.calm *::after"),
    "klidný režim nekryje pseudo-prvky (toggle knoflík klouže)",
  );
  const reduced = css.match(
    /@media \(prefers-reduced-motion: reduce\) \{\s*\/\*[\s\S]*?\*\/\s*([^{]+)\{/,
  );
  assert.ok(reduced, "blok prefers-reduced-motion chybí");
  assert.ok(
    reduced[1].includes("*::before") && reduced[1].includes("*::after"),
    "reduced-motion nekryje pseudo-prvky",
  );
  assert.ok(
    css.includes("transition: none !important; animation: none !important; scroll-behavior: auto !important"),
    "reduced-motion nevypíná přechody/animace/scroll-behavior",
  );
});

test("JS posun: smooth jen mimo klidný režim a bez reduced-motion", () => {
  assert.equal(resolveScrollBehavior(false, false), "smooth");
  assert.equal(resolveScrollBehavior(true, false), "auto");
  assert.equal(resolveScrollBehavior(false, true), "auto");
  assert.equal(resolveScrollBehavior(true, true), "auto");

  const motion = read("src/lib/motion.ts");
  assert.ok(motion.includes('matchMedia("(prefers-reduced-motion: reduce)")'), "motion.ts nečte systémovou redukci pohybu");

  const scrollTo = read("src/lib/scrollTo.ts");
  assert.ok(scrollTo.includes("currentScrollBehavior()"), "scrollToId nepoužívá motion helper");
  assert.ok(!scrollTo.includes('behavior: "smooth"'), "scrollToId má natvrdo smooth");

  const call = read("src/components/CallScreen.tsx");
  assert.ok(call.includes("currentScrollBehavior(settings.calmMode)"), "CallScreen nepoužívá motion helper");
  assert.ok(!call.includes('calmMode ? "auto" : "smooth"'), "CallScreen ignoruje reduced-motion");
});

test("fokus: globální :focus-visible, žádné odebírání outline bez náhrady", () => {
  assert.ok(
    css.includes(":focus-visible { outline: 3px solid var(--blue-dark); outline-offset: 2px; }"),
    "globální fokus chybí nebo je slabší než 3px",
  );
  // outline:none smí mít jen programově fokusovaný hlavní kontejner
  // (tabIndex=-1, po změně obrazovky / skip-linku), nic ovládacího.
  const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const noneRules = [...cssNoComments.matchAll(/([^{}]+)\{\s*outline: none;?\s*\}/g)].map((m) => m[1].trim());
  assert.deepEqual(
    noneRules.sort(),
    ["#obsah:focus", ".wrap:focus"].sort(),
    `outline:none má nečekaný selektor: ${noneRules.join(", ")}`,
  );
  assert.ok(css.includes(".skip-link:focus"), "skip-link se při fokusu nezobrazí");
  assert.ok(
    css.includes(":focus-visible { outline: 3px solid Highlight !important;"),
    "forced-colors fokus chybí",
  );
});

test("fokus: obrys neořezává okraj ani overflow:hidden rodič", () => {
  for (const sel of [
    ".bottom-nav button:focus-visible",
    ".more-group .menu-row:focus-visible",
    ".coloring-palette .coloring-swatch:focus-visible",
    ".coloring-more .btn:focus-visible",
  ]) {
    assert.ok(css.includes(sel), `chybí vnitřní obrys pro ${sel}`);
  }
  assert.ok(
    /\.bottom-nav button:focus-visible,[\s\S]*?\{ outline-offset: -3px; \}/.test(css),
    "vnitřní obrys nemá offset -3px",
  );
  // Průhledný color input: fokus ukazuje celý řádek.
  assert.ok(
    css.includes(".coloring-custom-row:focus-within { outline: 3px solid var(--blue-dark); outline-offset: 2px; }"),
    "coloring-custom-row nemá :focus-within obrys (fokus inputu je neviditelný)",
  );
  assert.ok(
    css.includes(".coloring-custom-row:focus-within { outline: 3px solid Highlight !important;"),
    "coloring-custom-row nemá forced-colors obrys",
  );
});

test("fokus: kontrast barev obrysu ≥3:1 ve všech provedeních", () => {
  // Barvy obrysu: --blue-dark (globální) a akcenty train karet.
  const focusKeys = ["blueDark", "blue", "sky", "lilac", "coral", "warnInk"] as const;
  const themes = [
    ...COLOR_SCHEMES.map((s) => ({ id: s.id as string, colorScheme: s.id })),
    { id: "vychozi", colorScheme: null },
  ];
  for (const t of themes) {
    for (const mode of ["light", "dark"] as const) {
      const c = resolveColors({ ...DEFAULT_THEME, mode, colorScheme: t.colorScheme }, mode);
      for (const key of focusKeys) {
        for (const bg of [c.bg, c.surface]) {
          assert.ok(
            contrastRatio(c[key], bg) >= 3,
            `${t.id} ${mode}: fokus ${key} ${c[key]} na ${bg} < 3:1`,
          );
        }
      }
    }
  }
});

test("splash v index.html respektuje reduced-motion i klidný režim", () => {
  const html = read("index.html");
  assert.ok(html.includes('matchMedia("(prefers-reduced-motion: reduce)")'), "splash nečte reduced-motion");
  assert.ok(html.includes("var animate = !calm && !reduced;"), "splash animuje i v klidném/reduced režimu");
});
