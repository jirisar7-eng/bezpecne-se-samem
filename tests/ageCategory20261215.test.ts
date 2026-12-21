import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AGE_CATEGORIES,
  AGE_CATEGORY_CONFIGS,
  ageCategoryOfProfile,
  applyAgeCategory,
  isAgeCategory,
  shouldAskAgeCategory,
} from "../src/lib/ageCategory";
import { canUseFreeCall, canUseRealCall } from "../src/lib/learning";
import { validateProfile } from "../src/lib/storageValidator";
import type { ChildProfile } from "../src/types";
import { DEFAULT_SETTINGS } from "../src/lib/storage";

const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "lib", "ageCategory.ts")));
assert.ok(root);
const read = (p: string) => readFileSync(join(root, p), "utf8");

function profile(over: Partial<ChildProfile> = {}): ChildProfile {
  return {
    id: "p1", name: "Dítě", age: null, avatar: "sam",
    street: "", houseNumber: "", city: "", placeNote: "",
    access: { state: "neuvedeno", note: "" },
    healthNotes: "", healthNotesAllowed: false,
    adultsAtHome: "", closeContact: "",
    theme: { ...DEFAULT_SETTINGS.theme! },
    ...over,
  };
}

test("věková kategorie: čtyři volby CZ+SK, každá nastaví režim, vzhled a tón", () => {
  assert.deepEqual([...AGE_CATEGORIES], ["preschool", "school", "adult", "senior"]);
  for (const category of AGE_CATEGORIES) {
    const config = AGE_CATEGORY_CONFIGS[category];
    assert.ok(config.label.cs && config.label.sk, category);
    assert.ok(config.hint.cs && config.hint.sk, category);
    const applied = applyAgeCategory(profile(), { ...DEFAULT_SETTINGS }, category);
    assert.equal(applied.profile.ageCategory, category);
    assert.equal(applied.profile.learningMode, config.learningMode);
    assert.deepEqual(applied.settings.theme, applied.profile.theme);
  }
  const adult = applyAgeCategory(profile(), { ...DEFAULT_SETTINGS }, "adult");
  assert.equal(adult.profile.audience, "adult");
  const senior = applyAgeCategory(profile(), { ...DEFAULT_SETTINGS }, "senior");
  assert.equal(senior.profile.audience, "adult");
  assert.equal(senior.settings.theme?.textSize, "large");
  const preschool = applyAgeCategory(profile({ audience: "girl" }), { ...DEFAULT_SETTINGS }, "preschool");
  assert.equal(preschool.profile.audience, "girl", "dětské oslovení se nepřepisuje");
  assert.equal(isAgeCategory("simple"), false);
});

test("předškolní pojistky: žádná volná AI ani skutečné volání", () => {
  const applied = applyAgeCategory(profile(), { ...DEFAULT_SETTINGS }, "preschool");
  assert.equal(applied.profile.learningMode, "preschool");
  assert.equal(canUseFreeCall("preschool", true), false);
  assert.equal(canUseRealCall("preschool", true), false);
  const app = read("src/App.tsx");
  assert.ok(app.includes('!== "preschool"'), "brána volného hovoru v App chybí");
});

test("otázka jen při prvním spuštění, stávající režim se neptá znovu", () => {
  assert.equal(shouldAskAgeCategory(profile(), false, false), true);
  assert.equal(shouldAskAgeCategory(profile(), true, false), false);
  assert.equal(shouldAskAgeCategory(profile({ learningMode: "school" }), false, false), false);
  assert.equal(shouldAskAgeCategory(profile({ ageCategory: "senior" }), false, false), false);
  assert.equal(shouldAskAgeCategory(profile(), false, true), false, "deep link do účtu");
  assert.equal(ageCategoryOfProfile(profile({ learningMode: "simple" })), null);
});

test("kategorie přežije validaci profilu (lokálně i po synchronizaci)", () => {
  const validated = validateProfile({ ...profile(), ageCategory: "senior", learningMode: "senior" });
  assert.equal(validated.ageCategory, "senior");
  const invalid = validateProfile({ ...profile(), ageCategory: "batole" });
  assert.equal(invalid.ageCategory, undefined);
});

test("Sam má varianty podle kategorie, obrázky aktivit se nemění", () => {
  for (const file of ["sam-predskolni.webp", "sam-skolni.webp", "sam-dospely.webp", "sam-senior.webp"]) {
    assert.ok(existsSync(join(root, "public", "images", file)), `chybí ${file}`);
  }
  const mascot = read("src/components/SamMascot.tsx");
  assert.ok(mascot.includes("sam-predskolni.webp"));
  assert.ok(mascot.includes("sam-dospely.webp"));
  assert.ok(mascot.includes("data-learning-mode") || mascot.includes("learningMode"));
  const screen = read("src/components/AgeCategoryScreen.tsx");
  assert.ok(screen.includes("variant={category}"));
  const settings = read("src/components/settings/SettingsAppearance.tsx");
  assert.ok(settings.includes("age-category"), "změna kategorie v nastavení chybí");
});
