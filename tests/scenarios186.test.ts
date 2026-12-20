import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SCENARIOS } from "../src/data/scenarios";
import { DISPATCHER_TOPICS } from "../src/lib/dispatcherDb";
import { validateScenarios } from "../src/lib/scenarioValidator";
import { APP_VERSION, APP_VERSION_LABEL, CHANGELOG } from "../src/data/changelog";

/**
 * Rozšíření scénářů, odznaky a verzování (1.18.6).
 *
 * Každý z 23 scénářů má hlavní cestu 7 fází (historicky 1.18.6: 10 scénářů,
 * vložené za krok 1, 2 a 3, v původním pořadí). Nové kroky mají
 * max. 3 odpovědi a jen stávající tagy dovedností. 21 nových kroků
 * (B01, B02, B03, B05, B07, B08, B09) čeká na odborné schválení
 * a nese odznak v seznamu i v hovoru. Krok 3 „Ztratil jsem se"
 * (2 odpovědi) se nemění.
 */

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

/**
 * Větvený model 1.18.24 nahradil lineární kroky 1.18.6: hlavní
 * cesta má 7 fází (co se stalo → vlastní bezpečí → kde → stav →
 * pokyn podle větve → změna stavu → uklidnění) a odbočky se na
 * ni vracejí. Graf jako celek testuje scenarios1824.test.ts.
 */
const STAGE_IDS = ["co", "bezpeci", "kde", "stav", "pokyn-a", "zmena", "uklidneni"];
const ALLOWED_SKILLS = new Set(["popsal-situaci", "uvedl-adresu", "overil-dech-vedomi", "sel-do-bezpeci"]);

test("1.18.24 scénáře: hlavní cesta 7 fází, uzly grafu, max. 3 odpovědi", () => {
  assert.equal(SCENARIOS.length, 23);
  for (const s of SCENARIOS) {
    assert.equal(s.steps.length, 7, `${s.id}: hlavní cesta nemá 7 fází`);
    assert.deepEqual(s.steps.map((step) => step.id), STAGE_IDS, `${s.id}: fáze hlavní cesty`);
    assert.ok(s.nodes && s.startNode === "co", `${s.id}: chybí graf`);
    for (const node of Object.values(s.nodes ?? {})) {
      assert.ok(node.options.length >= 2 && node.options.length <= 3, `${s.id}/${node.id}: nemá 2–3 odpovědi`);
      if (node.skill) {
        assert.ok(ALLOWED_SKILLS.has(node.skill) || node.skill === "nezavesil-prvni", `${s.id}: nový tag dovednosti ${node.skill}`);
      }
    }
  }
  assert.deepEqual(validateScenarios(SCENARIOS), [], "větvené scénáře neprojdou validací");
});

test("1.18.24 scénáře: „Ztratil jsem se“ — stav i pokyn mají poctivé Nevím", () => {
  const ztraceny = SCENARIOS.find((s) => s.id === "ztraceny");
  assert.ok(ztraceny?.nodes);
  assert.ok(ztraceny.nodes.stav.options.some((o) => o.text === "Nevím." && o.ok));
  assert.equal(ztraceny.nodes.zmena.question, "Změnilo se něco? Vidíš už někoho známého?");
  assert.equal(ztraceny.nodes.zmena.options.length, 3);
});

test("1.18.24 odznaky: stav a pokyn podle větve čekají na odborné schválení", () => {
  let pending = 0;
  for (const s of SCENARIOS) {
    const nodes = Object.values(s.nodes ?? {});
    for (const id of ["stav", "pokyn-a", "pokyn-b", "pokyn-nevim"]) {
      assert.equal(s.nodes?.[id].pendingReview, true, `${s.id}/${id}: chybí pendingReview`);
    }
    pending += nodes.filter((node) => node.pendingReview === true).length;
  }
  // 23 scénářů × (stav + 3 pokyny) = 92, plus vlastní bezpečí a
  // změna stavu u zdravotnických/požárních scénářů.
  assert.ok(pending >= 92, `označených uzlů je jen ${pending}`);
});

test("1.18.6/1.18.8 odznaky: dítěti se štítek revize nezobrazuje", () => {
  const list = read("src/components/ScenarioList.tsx");
  assert.ok(!list.includes("ReviewBadge"), "ScenarioList: odznak revize v dětském UI");
  const call = read("src/components/CallScreen.tsx");
  assert.ok(!call.includes("ReviewBadge"), "CallScreen: odznak revize v dětském UI");
  assert.ok(call.includes("totalSteps = scenario.steps.length + 1"), "CallScreen: proužek není vytočení + otázky");
});

test("1.18.6/1.20.0 nápověda: volný hovor dočasně vypnutý a větvené scénáře", () => {
  const help = read("src/components/help/HelpTraining.tsx");
  assert.ok(help.includes("Volný hovor s AI dispečerem"), "HelpTraining: chybí volný hovor");
  assert.ok(help.includes("Volný hovor je v této verzi dočasně vypnutý"), "HelpTraining: chybí vypnutí volného hovoru");
  assert.ok(help.includes("větví podle odpovědí dítěte"), "HelpTraining: chybí větvení scénářů");
  assert.ok(help.includes("nehodnotí"), "HelpTraining: chybí, že se volný hovor nehodnotí");
  assert.ok(help.includes("bez AI"), "HelpTraining: chybí, že volný hovor bez AI nejde");
  const freeCall = read("src/components/FreeCallScreen.tsx");
  assert.ok(freeCall.includes("Tréninkový hovor"), "FreeCallScreen: chybí podoba telefonního hovoru (1.18.8)");
});

test("1.18.6 nový obsah: žádné VPS, žádné konkrétní osoby, žádné „už jede/jedou“", () => {
  const forbiddenPerson = /brášk|babičk|mamk|taťk|kamarád|sourozenec/i;
  const goes = /už jede|už jedou/i;
  // Nový obsah = databáze dispečera + všechny uzly větvených scénářů.
  const texts: string[] = [];
  const collect = (v: unknown): void => {
    if (typeof v === "string") texts.push(v);
    else if (Array.isArray(v)) for (const x of v) collect(x);
    else if (typeof v === "object" && v !== null) {
      for (const x of Object.values(v as Record<string, unknown>)) collect(x);
    }
  };
  collect(DISPATCHER_TOPICS);
  for (const s of SCENARIOS) collect(s.nodes);
  assert.ok(texts.length > 0, "nový obsah je prázdný");
  for (const t of texts) {
    assert.ok(!forbiddenPerson.test(t), `nový obsah: zakázaná osoba: „${t}"`);
    assert.ok(!goes.test(t), `nový obsah: „už jede/jedou": „${t}"`);
  }
  // „VPS" nesmí být nikde v src/.
  const walk = (dir: string): string[] => {
    const out: string[] = [];
    for (const e of readdirSync(dir)) {
      const p = join(dir, e);
      if (statSync(p).isDirectory()) out.push(...walk(p));
      else if (/\.(ts|tsx|css)$/.test(e)) out.push(p);
    }
    return out;
  };
  for (const f of walk(join(root as string, "src"))) {
    assert.ok(!readFileSync(f, "utf8").includes("VPS"), `${f}: obsahuje „VPS"`);
  }
});

test("1.18.6 verze: 1.18.6 všude, SHA-256 APK prázdné (doplní se po buildu)", () => {
  assert.equal(APP_VERSION, "1.20.10");
  assert.equal(APP_VERSION_LABEL, "1.20.10 beta");
  assert.ok(CHANGELOG.some((e) => e.version === "1.18.6 beta"), "changelog.ts: chybí záznam 1.18.6 beta");
  const entry = CHANGELOG.find((e) => e.version === "1.18.6 beta");
  assert.equal(entry?.date, "2026-12-11");
  assert.ok(entry && entry.changes.length >= 5, "changelog.ts: záznam 1.18.6 má málo položek");
  const pkg = JSON.parse(read("package.json")) as { version: string };
  assert.equal(pkg.version, "1.20.10");
  const versionJson = JSON.parse(read("version.json")) as { version: string; versionCode: number; apkUrl?: string };
  assert.equal(versionJson.version, "1.20.10");
  assert.equal(versionJson.versionCode, 12014);
  assert.equal(versionJson.apkUrl, undefined, "version.json: vadná APK se nesmí nabízet");
  const apk = read("src/components/DownloadApkScreen.tsx");
  assert.ok(apk.includes("APK) 1.20.8 beta"), "DownloadApkScreen: chybí upozornění o nedostupnosti");
  assert.ok(apk.includes("známé vážné vady"), "DownloadApkScreen: chybí vady APK 1.18.7");
  assert.ok(!apk.includes("1.18.7.apk") && apk.includes("checkApkUpdate"), "DownloadApkScreen: stažení jen přes serverové apkUrl, stará APK se nenabízí");
  assert.ok(apk.includes("Stáhnout APK"), "DownloadApkScreen: chybí stažení nové APK beta");
  const terms = read("src/components/TermsScreen.tsx");
  assert.ok(terms.includes("APP_VERSION_LABEL"), "TermsScreen: chybí verze 1.18.6 beta");
  const md = read("CHANGELOG.md");
  assert.ok(md.includes("## 1.18.6 beta"), "CHANGELOG.md: chybí sekce 1.18.6 beta");
});

test("15. 12. 2026: dispečer se neptá, jestli má dítě u sebe telefon (právě volá)", () => {
  const banned = /máš u sebe telefon/i;
  for (const s of SCENARIOS) {
    for (const node of Object.values(s.nodes ?? {})) {
      assert.ok(!banned.test(node.question), `${s.id}/${node.id}: nesmyslná otázka na telefon`);
      for (const o of node.options) assert.ok(!/nemám telefon/i.test(o.text), `${s.id}/${node.id}: nesmyslná odpověď bez telefonu`);
    }
  }
  for (const topic of DISPATCHER_TOPICS) {
    for (const q of [topic.openingQuestion, ...topic.followUpQuestions]) {
      assert.ok(!banned.test(q), `${topic.id}: nesmyslná otázka na telefon`);
    }
  }
});
