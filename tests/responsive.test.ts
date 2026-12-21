import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Responzivita 1.14.0 — statické kontroly nad CSS a texty.
 *
 * Běží přes `npm test` (run-tests.mjs bundluje esbuildem a pouští
 * `node --test` z kořene projektu, takže kořen je `process.cwd()`).
 * Kontrola nad sestaveným CSS v `dist/` se provede jen když `dist/`
 * existuje (jinak ji dělá `scripts/jsdom-check.mjs` po buildu).
 */

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");

const responsive = read("src/styles/responsive.css");
const base = read("src/styles.css");
const mainTsx = read("src/main.tsx");

test("responsive: breakpointy pro všechny 4 kategorie + orientace", () => {
  for (const bp of [
    "@media (min-width: 600px)",
    "@media (min-width: 900px)",
    "@media (min-width: 1200px)",
    "@media (orientation: landscape)",
  ]) {
    assert.ok(responsive.includes(bp), `chybí breakpoint: ${bp}`);
  }
});

test("responsive: naimportováno z main.tsx hned po styles.css", () => {
  const iBase = mainTsx.indexOf('import "./styles.css"');
  const iResp = mainTsx.indexOf('import "./styles/responsive.css"');
  assert.ok(iBase >= 0 && iResp > iBase, "responsive.css není importováno z main.tsx");
});

test("responsive: žádný pevný width v px nad 360 px", () => {
  // Povoleno je jen max-width (kontejner) — pevný width by na malém
  // telefonu přetekl. Kontroluje se zdroj i sestavený CSS (když je).
  const fixedWidth = /(?<![\w-])width:\s*(\d+)px/g;
  for (const [name, css] of [
    ["src/styles.css", base],
    ["src/styles/responsive.css", responsive],
  ] as const) {
    for (const m of css.matchAll(fixedWidth)) {
      assert.ok(
        Number(m[1]) <= 360,
        `${name}: pevný width ${m[1]}px přesahuje 360 px`,
      );
    }
  }
  const distAssets = join(root, "dist", "assets");
  if (existsSync(distAssets)) {
    for (const f of readdirSync(distAssets).filter((x) => x.endsWith(".css"))) {
      const css = readFileSync(join(distAssets, f), "utf8");
      for (const m of css.matchAll(fixedWidth)) {
        assert.ok(
          Number(m[1]) <= 360,
          `dist/${f}: pevný width ${m[1]}px přesahuje 360 px`,
        );
      }
      for (const bp of ["600px", "900px", "1200px"]) {
        assert.ok(css.includes(bp), `dist/${f}: chybí breakpoint ${bp}`);
      }
      assert.ok(css.includes("orientation"), `dist/${f}: chybí orientace`);
    }
  }
});

test("responsive: dotykové cíle min. 56 px v základu", () => {
  for (const cls of [".btn", ".scen", ".opt", ".key"]) {
    const re = new RegExp(`${cls.replace(".", "\\.")}[^{]*\\{[^}]*min-height:\\s*56px`, "s");
    assert.ok(re.test(base), `${cls} nemá min-height 56px`);
  }
});

test("responsive: šířky kontejneru podle breakpointu", () => {
  assert.ok(responsive.includes(".wrap { max-width: 680px; }"), "600px: .wrap 680px");
  assert.ok(responsive.includes(".wrap { max-width: 720px; }"), "900px: .wrap 720px");
  assert.ok(responsive.includes(".wrap { max-width: 960px; }"), "1200px: .wrap 960px");
  assert.ok(responsive.includes(".wrap { max-width: 1080px; }"), "900px landscape: .wrap 1080px");
  assert.ok(responsive.includes(".path {"), "situace ve 2 sloupcích");
  assert.ok(
    responsive.includes(".landing-choices {"),
    "volba tří cest jako mřížka",
  );
});

test("1.18.6: verze všude 1.18.6 (beta), 1.18.5 zůstává v historii", () => {
  const pkg = JSON.parse(read("package.json")) as { version: string };
  assert.equal(pkg.version, "1.20.10");
  assert.ok(read("src/data/version.ts").includes('APP_VERSION = "1.20.10"'));
  assert.ok(read("src/data/version.ts").includes('APP_VERSION_LABEL = "1.20.10 beta"'));
  assert.ok(read("src/data/changelog.ts").includes('version: "1.18.6 beta"'));
  assert.ok(read("src/data/changelog.ts").includes('version: "1.18.5 beta"'), "1.18.5 zůstává v changelogu");
  assert.ok(read("src/data/changelog.ts").includes('version: "1.18.4 beta"'), "1.18.4 zůstává v changelogu");
  assert.ok(read("src/data/changelog.ts").includes('version: "1.18.3 beta"'), "1.18.3 zůstává v changelogu");
  assert.ok(read("src/data/changelog.ts").includes('version: "1.18.2 beta"'), "1.18.2 zůstává v changelogu");
  assert.ok(read("src/data/changelog.ts").includes('version: "1.15.6 beta"'), "1.15.6 zůstává v changelogu");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.6 beta"));
  assert.ok(read("CHANGELOG.md").includes("## 1.18.5 beta"));
  assert.ok(read("CHANGELOG.md").includes("## 1.18.4 beta"));
  assert.ok(read("CHANGELOG.md").includes("## 1.18.3 beta"));
  assert.ok(read("CHANGELOG.md").includes("## 1.18.2 beta"));
});

test("1.14.0: iOS poznámka na landingu a v PWA návodu", () => {
  const landing = read("src/components/LandingScreen.tsx");
  assert.ok(landing.includes("Aplikace pro iOS nebude"), "landing: chybí iOS");
  assert.ok(landing.includes("webová verze"), "landing: chybí webová verze pro Apple");
  const pwa = read("src/components/InstallPwaScreen.tsx");
  assert.ok(pwa.includes("Aplikace pro iOS nebude"), "PWA návod: chybí iOS");
});

test("1.14.0: Synthesis / Táta má právo — patička, landing, nápověda, README, DESIGN", () => {
  const text = "práce studia Synthesis, součást projektu Táta má právo";
  assert.ok(
    read("src/components/MoreScreen.tsx").includes("Práce studia Synthesis"),
    "patička (Více): chybí zmínka",
  );
  assert.ok(
    read("src/components/HelpScreen.tsx").includes("Práce studia Synthesis"),
    "patička (nápověda): chybí zmínka",
  );
  assert.ok(
    read("src/components/LandingScreen.tsx").includes(
      "Bezpečně se Samem je práce studia Synthesis",
    ),
    "landing: chybí zmínka",
  );
  const help = read("src/components/HelpScreen.tsx");
  assert.ok(help.includes("Práce studia Synthesis"), "nápověda: chybí zmínka");
  const app = read("src/components/help/HelpApp.tsx");
  assert.ok(app.includes("<h3>O aplikaci</h3>"), "nápověda: chybí kapitola O aplikaci");
  assert.ok(app.includes(text), "nápověda: chybí text o Synthesis");
  assert.ok(read("README.md").includes(text), "README: chybí zmínka");
  assert.ok(read("DESIGN.md").includes(text), "DESIGN: chybí zmínka");
  assert.ok(
    read("DESIGN.md").includes("## Trvalé pravidlo"),
    "DESIGN: chybí trvalé pravidlo o totožnosti web/PWA/APK",
  );
});

test("1.14.0: žádné tel: odkazy", () => {
  for (const f of [
    "src/components/LandingScreen.tsx",
    "src/components/InstallPwaScreen.tsx",
    "src/components/HelpScreen.tsx",
    "src/components/MoreScreen.tsx",
    "src/styles/responsive.css",
  ]) {
    assert.ok(!read(f).includes("tel:"), `${f}: obsahuje tel:`);
  }
});
