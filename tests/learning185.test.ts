import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SPOT_DANGER_SCENES } from "../src/data/spotDanger185";
import { DECISION_STORIES } from "../src/data/decisionStories185";
import { SOCIAL_STORIES } from "../src/data/socialStories185";
import {
  isTopicVisible,
  visibleItems,
} from "../src/data/learning185";

/**
 * Nová výuka 1.18.5: Najdi nebezpečí (N01–N30), Rozhodovací příběhy
 * (R01–R30), Sociální příběhy (S01–S30) + preference témat rodiče.
 * Texty jsou doslova z návrhu obsahu 1.18.5; testy hlídají počty,
 * výchozí viditelnost, značky revize, zakázaná slova a napojení.
 */

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

/** Všechny texty z datových polí jedné položky. */
function allStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(allStrings);
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).flatMap(allStrings);
  }
  return [];
}

const FORBIDDEN = /brášk|babičk|mamk|taťk|kamarád|sourozenec/i;
const ARRIVING = /už jede|už jedou/;

const DEFAULT_A = ["N01", "N03", "N04", "N05", "N06", "N07", "N09", "N13", "N15", "N17", "N25", "N30"];
const DEFAULT_B = ["R01", "R02", "R03", "R07", "R09", "R13", "R14", "R16", "R17", "R20", "R22", "R23"];
const DEFAULT_C = ["S01", "S02", "S03", "S04", "S05", "S09", "S11", "S13", "S14", "S18", "S22", "S24"];

test("1.18.5 A: 30 scén N01–N30, každá přesně 4 nebezpečná místa", () => {
  assert.equal(SPOT_DANGER_SCENES.length, 30);
  assert.deepEqual(SPOT_DANGER_SCENES.map((s) => s.id), Array.from({ length: 30 }, (_, i) => `N${String(i + 1).padStart(2, "0")}`));
  for (const s of SPOT_DANGER_SCENES) {
    assert.equal(s.spots.length, 4, `${s.id}: má ${s.spots.length} míst, ne 4`);
    assert.ok(s.title.trim(), `${s.id}: prázdný název`);
    assert.ok(s.environment.trim(), `${s.id}: prázdné prostředí`);
    assert.ok(s.illustration.trim(), `${s.id}: prázdný popis ilustrace`);
    for (const spot of s.spots) {
      assert.ok(spot.label.trim(), `${s.id}: místo bez popisku`);
      assert.ok(spot.text.trim(), `${s.id}: místo „${spot.label}" bez textu`);
    }
  }
});

test("1.18.5 B: 30 příběhů R01–R30, větvený model 1.18.24", () => {
  assert.equal(DECISION_STORIES.length, 30);
  assert.deepEqual(DECISION_STORIES.map((s) => s.id), Array.from({ length: 30 }, (_, i) => `R${String(i + 1).padStart(2, "0")}`));
  for (const s of DECISION_STORIES) {
    assert.ok(s.situation.trim(), `${s.id}: prázdná situace`);
    assert.ok(s.nodes[s.start], `${s.id}: start neexistuje`);
    assert.equal(s.card.length, 3, `${s.id}: výuková karta nemá 3 body`);
    for (const node of Object.values(s.nodes)) {
      assert.ok(node.question.trim(), `${s.id}: uzel bez otázky`);
      assert.ok(node.options.length >= 1 && node.options.length <= 3, `${s.id}: uzel má ${node.options.length} voleb`);
      for (const o of node.options) {
        assert.ok(o.label.trim(), `${s.id}: volba bez textu`);
        assert.ok(o.result.trim(), `${s.id}: volba „${o.label}" bez následku`);
        assert.ok(o.next === "end" || s.nodes[o.next], `${s.id}: next ${o.next} neexistuje`);
      }
    }
  }
});

test("1.18.5 C: 30 příběhů S01–S30, každý 5–8 kroků", () => {
  assert.equal(SOCIAL_STORIES.length, 30);
  assert.deepEqual(SOCIAL_STORIES.map((s) => s.id), Array.from({ length: 30 }, (_, i) => `S${String(i + 1).padStart(2, "0")}`));
  for (const s of SOCIAL_STORIES) {
    assert.ok(s.steps.length >= 5 && s.steps.length <= 8, `${s.id}: ${s.steps.length} kroků`);
    assert.ok(s.topic.trim(), `${s.id}: prázdné téma`);
    for (const step of s.steps) assert.ok(step.trim(), `${s.id}: prázdný krok`);
  }
});

test("1.18.5 výchozí viditelnost: přesně 12 u každé funkce", () => {
  assert.deepEqual(SPOT_DANGER_SCENES.filter((s) => s.defaultVisible).map((s) => s.id), DEFAULT_A);
  assert.deepEqual(DECISION_STORIES.filter((s) => s.defaultVisible).map((s) => s.id), DEFAULT_B);
  assert.deepEqual(SOCIAL_STORIES.filter((s) => s.defaultVisible).map((s) => s.id), DEFAULT_C);
});

test("1.18.5 značky revize: zdraví 52, požární 13, unikátně označených 63", () => {
  const all = [...SPOT_DANGER_SCENES, ...DECISION_STORIES, ...SOCIAL_STORIES];
  const health = all.filter((i) => i.review.includes("health"));
  const fire = all.filter((i) => i.review.includes("fire"));
  const marked = all.filter((i) => i.review.length > 0);
  assert.equal(health.length, 52, `zdraví: ${health.length}, ne 52`);
  assert.equal(fire.length, 13, `požární: ${fire.length}, ne 13`);
  assert.equal(marked.length, 63, `označených: ${marked.length}, ne 63`);
  const both = all.filter((i) => i.review.includes("health") && i.review.includes("fire")).map((i) => i.id);
  assert.deepEqual(both, ["N07", "N23"]);
  // Bez značky je 27 položek.
  assert.equal(all.filter((i) => i.review.length === 0).length, 27);
});

test("1.18.5 nový obsah: žádné konkrétní osoby (jen obecné)", () => {
  const all = [...SPOT_DANGER_SCENES, ...DECISION_STORIES, ...SOCIAL_STORIES];
  for (const item of all) {
    for (const text of allStrings(item)) {
      assert.ok(!FORBIDDEN.test(text), `${item.id}: zakázané slovo v textu „${text}"`);
    }
  }
  // Nové komponenty, nastavení témat a nová sekce nápovědy.
  const newFiles = [
    "src/components/learning/ReviewBadge.tsx",
    "src/components/learning/SpotDangerList.tsx",
    "src/components/learning/SpotDangerDetail.tsx",
    "src/components/learning/DecisionStoriesList.tsx",
    "src/components/learning/DecisionStoryDetail.tsx",
    "src/components/learning/SocialStoriesList.tsx",
    "src/components/learning/SocialStoryDetail.tsx",
    "src/components/settings/SettingsTopics.tsx",
    "src/data/learning185.ts",
  ];
  for (const f of newFiles) {
    assert.ok(existsSync(join(root as string, f)), `chybí soubor ${f}`);
    assert.ok(!FORBIDDEN.test(read(f)), `${f}: zakázané slovo`);
  }
  const help = read("src/components/help/HelpTraining.tsx");
  const section = help.slice(help.indexOf("Najdi nebezpečí, Rozhodovací příběhy"));
  assert.ok(section.length > 100, "nápověda: chybí sekce o nové výuce");
  assert.ok(!FORBIDDEN.test(section), "nápověda: zakázané slovo v nové sekci");
});

test("1.18.5 nový obsah: nikde se netvrdí, že pomoc je na cestě", () => {
  const all = [...SPOT_DANGER_SCENES, ...DECISION_STORIES, ...SOCIAL_STORIES];
  for (const item of all) {
    for (const text of allStrings(item)) {
      assert.ok(!ARRIVING.test(text), `${item.id}: „už jede/jedou" v textu „${text}"`);
    }
  }
  // Větvený model 1.18.24: žádný příběh netvrdí příjezd pomoci.
  const r22 = DECISION_STORIES.find((s) => s.id === "R22");
  assert.ok(r22, "R22 chybí");
  assert.ok(r22.nodes[r22.start], "R22 start neexistuje");
  for (const f of [
    "src/components/learning/SpotDangerDetail.tsx",
    "src/components/learning/DecisionStoryDetail.tsx",
    "src/components/learning/SocialStoryDetail.tsx",
    "src/components/settings/SettingsTopics.tsx",
  ]) {
    assert.ok(!ARRIVING.test(read(f)), `${f}: „už jede/jedou"`);
  }
});

test("1.18.5 viditelnost: výchozí vs. přepínač rodiče", () => {
  // Bez preferencí = výchozí.
  assert.equal(isTopicVisible(SPOT_DANGER_SCENES[0]), true); // N01
  assert.equal(isTopicVisible(SPOT_DANGER_SCENES[1]), false); // N02 v zásobě
  assert.equal(visibleItems(SPOT_DANGER_SCENES).length, 12);
  assert.equal(visibleItems(DECISION_STORIES).length, 12);
  assert.equal(visibleItems(SOCIAL_STORIES).length, 12);
  // Přepínač rodiče přepíše výchozí oběma směry.
  assert.equal(isTopicVisible(SPOT_DANGER_SCENES[1], { N02: true }), true);
  assert.equal(isTopicVisible(SPOT_DANGER_SCENES[0], { N01: false }), false);
  assert.equal(visibleItems(SPOT_DANGER_SCENES, { N02: true, N01: false }).length, 12);
  assert.deepEqual(
    visibleItems(SPOT_DANGER_SCENES, { N02: true, N01: false }).map((s) => s.id).slice(0, 2),
    ["N02", "N03"],
  );
  // Poškozená hodnota = výchozí.
  assert.equal(isTopicVisible(SPOT_DANGER_SCENES[0], { N01: "ano" } as never), true);
  assert.equal(isTopicVisible(SPOT_DANGER_SCENES[1], { N01: true }), false);
});

test("1.18.5 napojení: karty v Dalším tréninku na Domově (1.19.2), obrazovky v App, témata v nastavení", () => {
  const list = read("src/components/MoreTrainingSection.tsx");
  for (const card of ["Najdi nebezpečí", "Rozhodovací příběhy", "Sociální příběhy"]) {
    assert.ok(list.includes(card), `Další trénink: chybí karta „${card}"`);
  }
  for (const prop of ["onSpotDanger", "onDecisionStories", "onSocialStories"]) {
    assert.ok(list.includes(prop), `Další trénink: sekce nemá ${prop}`);
  }
  const app = read("src/App.tsx");
  for (const screen of ["spotDanger", "spotDangerDetail", "decisionStories", "decisionDetail", "socialStories", "socialDetail"]) {
    assert.ok(app.includes(`"${screen}"`), `App: chybí obrazovka ${screen}`);
  }
  // Code-splitting: viditelnost řeší obálky storyScreens, App předává topics.
  const wrappers = read("src/components/learning/storyScreens.tsx");
  assert.ok(wrappers.includes("visibleItems(SPOT_DANGER_SCENES, topics)"), "storyScreens: seznam A nebere viditelnost z nastavení");
  assert.ok(wrappers.includes("visibleItems(DECISION_STORIES, topics)"), "storyScreens: seznam B nebere viditelnost z nastavení");
  assert.ok(wrappers.includes("visibleItems(SOCIAL_STORIES, topics)"), "storyScreens: seznam C nebere viditelnost z nastavení");
  assert.ok(app.includes("topics={settings.topics}"), "App: nepředává topics příběhovým obrazovkám");
  const types = read("src/types.ts");
  assert.ok(types.includes('"topics"'), 'types: Screen settings section nemá „topics“');
  assert.ok(types.includes("spotDangerDetail"), "types: chybí obrazovka detailu scény");
  assert.ok(types.includes("topics?: TopicPreferences"), "types: Settings nemá topics");
  const settings = read("src/components/SettingsScreen.tsx");
  assert.ok(settings.includes("Témata výuky"), "nastavení: chybí stránka „Témata výuky“");
  assert.ok(settings.includes("SettingsTopics"), "nastavení: chybí SettingsTopics");
  const validator = read("src/lib/storageValidator.ts");
  assert.ok(validator.includes("validateTopics"), "storageValidator: chybí validateTopics");
  const storage = read("src/lib/storage.ts");
  assert.ok(storage.includes("topics: {}"), "storage: DEFAULT_SETTINGS nemá topics");
  const topicsPage = read("src/components/settings/SettingsTopics.tsx");
  assert.ok(topicsPage.includes("SPOT_DANGER_SCENES"), "Témata: chybí skupina Najdi nebezpečí");
  assert.ok(topicsPage.includes("DECISION_STORIES"), "Témata: chybí skupina Rozhodovací příběhy");
  assert.ok(topicsPage.includes("SOCIAL_STORIES"), "Témata: chybí skupina Sociální příběhy");
  // Odznak revize dítěti nepatří (1.18.8 audit): v dětské výuce
  // není, zůstává v rodičovském nastavení „Témata výuky".
  for (const f of [
    "src/components/learning/SpotDangerList.tsx",
    "src/components/learning/SpotDangerDetail.tsx",
    "src/components/learning/DecisionStoriesList.tsx",
    "src/components/learning/DecisionStoryDetail.tsx",
    "src/components/learning/SocialStoriesList.tsx",
    "src/components/learning/SocialStoryDetail.tsx",
  ]) {
    assert.ok(!read(f).includes("ReviewBadge"), `${f}: odznak revize v dětském UI`);
  }
  assert.ok(topicsPage.includes("ReviewBadge"), "Témata výuky: chybí odznak revize pro rodiče");
});

test("1.18.6 verze: 1.18.6 všude, 1.18.5 zůstává v historii, žádná zmínka o VPS v src/", () => {
  const pkg = JSON.parse(read("package.json")) as { version: string };
  assert.equal(pkg.version, "1.20.10");
  const changelog = read("src/data/changelog.ts");
  assert.ok(read("src/data/version.ts").includes('export const APP_VERSION = "1.20.10"'), "version.ts: APP_VERSION není 1.18.6");
  assert.ok(changelog.includes('version: "1.18.5 beta"'), "changelog.ts: chybí záznam 1.18.5 beta v historii");
  assert.ok(changelog.includes('version: "1.18.6 beta"'), "changelog.ts: chybí záznam 1.18.6 beta");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.6 beta — 2026-12-11"), "CHANGELOG.md: chybí sekce 1.18.6");
  assert.ok(read("CHANGELOG.md").includes("## 1.18.5 beta — 2026-12-10"), "CHANGELOG.md: chybí sekce 1.18.5 v historii");
  const versionJson = JSON.parse(read("version.json")) as { apkUrl?: string; version: string; versionCode: number };
  assert.equal(versionJson.version, "1.20.10");
  assert.equal(versionJson.versionCode, 12014);
  assert.equal(versionJson.apkUrl, undefined, "version.json: vadná APK se nesmí nabízet");
  const apk = read("src/components/DownloadApkScreen.tsx");
  assert.ok(apk.includes("APK) 1.20.7 beta"), "DownloadApkScreen: chybí upozornění o nedostupnosti");
  assert.ok(apk.includes("známé vážné vady"), "DownloadApkScreen: chybí vady APK 1.18.7");
  assert.ok(!apk.includes("1.18.7.apk") && apk.includes("checkApkUpdate"), "DownloadApkScreen: stažení jen přes serverové apkUrl, stará APK se nenabízí");
  assert.ok(apk.includes("Stáhnout APK"), "DownloadApkScreen: chybí stažení nové APK beta");
  assert.ok(read("src/components/TermsScreen.tsx").includes("verze {APP_VERSION_LABEL}"), "TermsScreen: verze není 1.18.6");
  // 0× „VPS" v src/ (kromě historických komentářů o serveru — grep přes soubory).
  const walk = (dir: string): string[] =>
    readdirSync(join(root as string, dir), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
    );
  const srcFiles = walk("src").filter((f) => /\.(ts|tsx|css)$/.test(f));
  assert.ok(srcFiles.length > 50, "src/: podezřele málo souborů");
  for (const f of srcFiles) {
    assert.ok(!read(f).includes("VPS"), `${f}: obsahuje „VPS"`);
  }
});
