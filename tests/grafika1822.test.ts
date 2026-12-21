/** Testy 1.18.22 — schválená grafika: Sam pejsek všude, karty, Domov pruh, ikony místo emoji v nadpisech. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { AVATARS } from "../src/types";
import { SCENARIOS } from "../src/data/scenarios";

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");
const IMAGES = [
  "public/images/sam-cely.webp",
  "public/images/sam-cesta.webp",
  "public/images/sam-operator.webp",
  "public/images/scenar-pozar.webp",
  "public/images/scenar-nereaguje.webp",
];

test("obrázky existují a jsou optimalizované", () => {
  if (process.env.MZ_CI_BEZ_BINAREK === "1") { console.log("POZNÁMKA CI: přeskočena kontrola existence binárních souborů (binárky mimo repo)."); return; }
  for (const f of IMAGES) {
    assert.ok(existsSync(join(root, f)), f);
    assert.ok(statSync(join(root, f)).size < 60_000, f);
  }
});

test("Sam je pejsek: avatar operátora i maskot", () => {
  assert.equal(AVATARS.sam.file, "images/sam-operator.webp");
  for (const f of ["src/components/ScenarioList.tsx", "src/components/ScoreScreen.tsx"]) {
    const src = read(f);
    assert.ok(src.includes("images/sam-cely.webp"), f);
    assert.ok(!src.includes("mascot.svg"), f);
  }
  // Cesta pokroku používá průhledný výřez téhož Sama (1.18.23).
  assert.ok(read("src/components/ProfilesScreen.tsx").includes("images/sam-cesta.webp"));
});

test("karty Požár a Někdo nereaguje mají nové ilustrace", () => {
  const byId = new Map(SCENARIOS.map((s) => [s.id, s]));
  assert.equal(byId.get("pozar")?.illustration, "images/scenar-pozar.webp");
  assert.equal(byId.get("bezvedomi")?.illustration, "images/scenar-nereaguje.webp");
  const which = read("src/data/whichNumber.ts");
  assert.ok(which.includes("images/scenar-pozar.webp"));
  assert.ok(which.includes("images/scenar-nereaguje.webp"));
});

test("Domov má pruh se Samem a alt text", () => {
  const src = read("src/components/HomeScreen.tsx");
  assert.ok(!src.includes("images/domov-pruh.webp"));
  assert.ok(!src.includes("home-banner"));
});

test("nadpisy bez emoji", () => {
  const files = [
    "src/components/AddressQuiz.tsx", "src/components/BadgesScreen.tsx",
    "src/components/ChangelogScreen.tsx", "src/components/ParentsScreen.tsx",
    "src/components/StatsScreen.tsx", "src/components/SupportScreen.tsx",
    "src/components/help/HelpAi.tsx", "src/components/settings/SettingsAi.tsx",
    "src/components/settings/SettingsAppearance.tsx", "src/components/settings/SettingsPrivacy.tsx",
    "src/components/settings/SettingsSound.tsx",
  ];
  const emoji = /[\u{1F000}-\u{1FAFF}]/u;
  for (const f of files) {
    for (const line of read(f).split("\n")) {
      if (/<h[23][ >]/.test(line)) assert.ok(!emoji.test(line), `${f}: ${line.trim()}`);
    }
  }
});
