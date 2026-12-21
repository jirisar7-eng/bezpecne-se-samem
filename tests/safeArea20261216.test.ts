import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Horní safe-area + tmavší šedý stavový řádek (16. 12. 2026,
 * převzato z Miniher): obsah APK byl moc nahuštěný nahoře a pletl
 * se do stavového řádku s hodinami. Řádek s hodinami má být
 * barevně odlišený tmavší šedou se světlými hodinami/ikonami a
 * obsah odsazený podle skutečných insetů zařízení.
 */
const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "styles.css")));
assert.ok(root, "kořen projektu nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");
const html = read("index.html");
const css = read("src/styles.css");

test("safe-area: viewport-fit=cover, jinak env(safe-area-inset-*) vrací 0", () => {
  assert.ok(
    html.includes('content="width=device-width, initial-scale=1.0, viewport-fit=cover"'),
    "index.html: viewport nemá viewport-fit=cover",
  );
});

test("safe-area: tmavší šedý stavový řádek #3F454A jako theme-color", () => {
  assert.ok(
    html.includes('<meta name="theme-color" content="#3F454A" />'),
    "index.html: theme-color není tmavší šedá #3F454A",
  );
  if (html.includes("apple-mobile-web-app-status-bar-style")) {
    assert.ok(
      html.includes('<meta name="apple-mobile-web-app-status-bar-style" content="black" />'),
      "index.html: iOS stavový řádek nemá světlé hodiny na tmavém (black)",
    );
  }
});

test("safe-area: horní obsah odsazený o safe-area-inset-top nad rámec 16 px", () => {
  assert.ok(
    css.includes("padding: calc(16px + env(safe-area-inset-top, 0px)) calc(16px + env(safe-area-inset-right, 0px)) 16px calc(16px + env(safe-area-inset-left, 0px));"),
    "styles.css: body nemá horní/boční safe-area odsazení",
  );
  assert.ok(
    css.includes("scroll-padding-top: calc(88px + env(safe-area-inset-top, 0px))"),
    "styles.css: scroll-padding-top nepočítá se safe-area",
  );
  assert.ok(
    html.includes("padding:calc(env(safe-area-inset-top,0px) + 16px)"),
    "index.html: loading overlay nemá horní safe-area odsazení",
  );
});

test("safe-area: celoobrazovkový editor omalovánek pod stavovým řádkem", () => {
  assert.ok(
    css.includes(".coloring-editor {") &&
      css.includes("padding: calc(8px + env(safe-area-inset-top, 0px))"),
    "styles.css: .coloring-editor nemá horní safe-area odsazení",
  );
});
