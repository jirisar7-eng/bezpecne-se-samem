import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { LEARNING_MODULES } from "../src/data/learningModules";
import { TOPIC_CATALOG, TOPIC_WORLDS, topicsInWorld } from "../src/data/topicCatalog";
import {
  canUseFreeCall,
  canUseRealCall,
  isReviewDue,
  learningGoalFor,
  learningProgressKey,
  orderedActivityOptions,
  recommendNextActivity,
  recordActivityResult,
  resolveActivityAnswer,
  reviewIntervalDays,
  type LearningProfileProgress,
} from "../src/lib/learning";

/**
 * Opravy z auditu modulů/světů 14. 12. 2026 (P1 + bezpečné P2):
 * míchání odpovědí, katalog světů v UI, předškolní brána,
 * důstojný tón, 17px feedback, druhý pokus, opakování
 * s odstupem, přístupnost, doporučení rovnou na aktivitu.
 */

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) =>
  existsSync(join(c, "src", "data", "learningModules.ts")),
);
assert.ok(root, "kořen projektu nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

test("P1-1 míchání odpovědí: správná není vždy první, deterministicky podle aktivity+profilu", () => {
  const positions = [0, 0, 0];
  let total = 0;
  for (const module of LEARNING_MODULES) {
    for (const activity of module.activities) {
      const shown = orderedActivityOptions(activity, "profil-a", 3);
      assert.equal(shown.length, activity.options.length);
      assert.deepEqual(
        shown.map((o) => o.id).sort(),
        activity.options.map((o) => o.id).sort(),
        "permutace, žádné odpovědi nechybí",
      );
      const pos = shown.findIndex((o) => o.correct);
      assert.ok(pos >= 0);
      positions[pos] += 1;
      total += 1;
      // Deterministické: stejný profil+aktivita = stejné pořadí.
      assert.deepEqual(
        orderedActivityOptions(activity, "profil-a", 3).map((o) => o.id),
        shown.map((o) => o.id),
      );
    }
  }
  assert.equal(total, 36);
  for (const count of positions) {
    assert.ok(count > 0, `pozice správné odpovědi se vyskytuje: ${positions}`);
    assert.ok(count <= total / 2, `žádná pozice nad 50 %: ${positions}`);
  }
  const ui = read("src/components/LearningModules.tsx");
  assert.match(ui, /orderedActivityOptions\(/);
  // „Nevím" zůstává poslední, oddělené za odpověďmi.
  assert.ok(ui.indexOf("shownOptions.map") < ui.indexOf("onClick={() => answerUnknown"));
});

test("P1-2 katalog světů/témat je v UI: 8 světů, detail, návrhy neklikatelné", () => {
  assert.equal(TOPIC_WORLDS.length, 8);
  assert.equal(TOPIC_CATALOG.length, 72);
  for (const world of TOPIC_WORLDS) {
    assert.ok(topicsInWorld(world.id).length > 0, world.id);
  }
  const ui = read("src/components/LearningModules.tsx");
  for (const needle of [
    "TOPIC_WORLDS",
    "topicsInWorld",
    'kind: "worlds"',
    'kind: "world"',
    "Připravuje se",
    "Pripravuje sa",
    "Čeká na odbornou revizi",
    "topic-proposal",
    "contentStatus === \"active\"",
  ]) assert.ok(ui.includes(needle), `UI katalogu: chybí ${needle}`);
  // Citlivá témata zůstávají návrhy čekající na revizi.
  for (const id of ["moje-telo-a-soukrome-casti", "maly-zdravotnik"]) {
    const topic = TOPIC_CATALOG.find((t) => t.id === id);
    assert.ok(topic, id);
    assert.equal(topic.contentStatus, "catalog-proposal");
    assert.equal(topic.reviewStatus, "pending-review");
    assert.equal(topic.moduleId, undefined);
  }
});

test("P1-3 předškolní režim vynucuje zákaz volné AI i skutečného volání", () => {
  assert.equal(canUseFreeCall("preschool", true), false);
  assert.equal(canUseFreeCall("preschool", false), false);
  assert.equal(canUseRealCall("preschool", true), false);
  assert.equal(canUseFreeCall("school", true), true);
  assert.equal(canUseFreeCall("senior", true), true);
  assert.equal(canUseFreeCall("school", false), false);
  const home = read("src/components/HomeScreen.tsx");
  assert.match(home, /canUseFreeCall\(learningMode, freeCallEnabled\)/);
  assert.match(home, /disabled=\{!freeCallAllowed\}/);
  assert.match(home, /předškolním režimu vypnuté — společně s dospělým/);
  const app = read("src/App.tsx");
  assert.match(app, /screen\.name === "freeCall" && featureFlags\.freeCall && .* !== "preschool"/);
  const i18n = read("src/lib/i18n.ts");
  assert.match(i18n, /predškolskom režime vypnuté — spoločne s dospelým/);
});

test("P1-4 důstojný tón adult/senior na Domově, adultNote zachován", () => {
  const home = read("src/components/HomeScreen.tsx");
  assert.match(home, /dignified \? "Pokrok" : "Pokrok a hvězdičky"/);
  assert.match(home, /dignified \? "Vítejte\." : "Ahoj! Já jsem Sam\."/);
  assert.match(home, /\{!dignified && <SamMascot/);
  const ui = read("src/components/LearningModules.tsx");
  assert.match(ui, /dignifiedTone[\s\S]*adultNote/);
  assert.ok(!ui.includes("hvězdič"), "v učení žádné hvězdičky");
});

test("P2-1 feedback/nápověda min. 17 px, ovládání min. 56 px", () => {
  const css = read("src/styles.css");
  assert.match(css, /\.learning-screen \.notice \{ font-size: 17px/);
  assert.match(css, /\.btn \{[^}]*min-height: 56px/);
  assert.match(css, /\.scen \{[^}]*min-height: 56px/);
});

test("P2-5 druhý pokus po chybě bez trestu, správná až potom", () => {
  assert.deepEqual(
    resolveActivityAnswer({ correct: false, hintShown: false, secondAttempt: false }),
    { outcome: null, allowRetry: true, showCorrect: false },
  );
  assert.deepEqual(
    resolveActivityAnswer({ correct: false, hintShown: true, secondAttempt: true }),
    { outcome: "incorrect", allowRetry: false, showCorrect: true },
  );
  assert.equal(
    resolveActivityAnswer({ correct: true, hintShown: false, secondAttempt: true }).outcome,
    "correct-with-help",
  );
  assert.equal(
    resolveActivityAnswer({ correct: true, hintShown: false, secondAttempt: false }).outcome,
    "correct-independent",
  );
  const ui = read("src/components/LearningModules.tsx");
  assert.match(ui, /wrongFirst/);
  assert.match(ui, /retryFeedback/);
  assert.match(ui, /Správná odpověď/);
});

test("P2-4 opakování s odstupem 1/3/7, bez zacyklení při Nevím", () => {
  const t0 = Date.parse("2026-12-14T10:00:00.000Z");
  const day = 24 * 60 * 60 * 1000;
  assert.equal(reviewIntervalDays({ level: 1, attempts: 1, correct: 0, lastOutcome: "unsure", lastAt: null }), 1);
  assert.equal(reviewIntervalDays({ level: 2, attempts: 1, correct: 1, lastOutcome: "correct-independent", lastAt: null }), 3);
  assert.equal(reviewIntervalDays({ level: 3, attempts: 2, correct: 2, lastOutcome: "correct-independent", lastAt: null }), 7);
  assert.equal(learningGoalFor("m", "s", { level: 2, attempts: 1, correct: 1, lastOutcome: null, lastAt: null }).reviewAfterDays, 3);

  let progress: LearningProfileProgress = {};
  progress = recordActivityResult(progress, "prvni-veta", "promluvit-po-pozdravu", "unsure", new Date(t0).toISOString());
  const record = progress[learningProgressKey("prvni-veta", "promluvit-po-pozdravu")];
  assert.equal(isReviewDue(record, t0 + day - 1), false);
  assert.equal(isReviewDue(record, t0 + day), true);

  // Hned po „Nevím" se tatáž dovednost nenabízí znovu (žádná smyčka),
  // nabídne se nová; po odstupu má opakování přednost před novou.
  const immediate = recommendNextActivity(LEARNING_MODULES, progress, t0 + 60_000);
  assert.ok(immediate);
  assert.notEqual(immediate.skillId, "promluvit-po-pozdravu");
  assert.equal(immediate.kind, "new");
  const afterGap = recommendNextActivity(LEARNING_MODULES, progress, t0 + day);
  assert.ok(afterGap);
  assert.equal(afterGap.kind, "repeat-unsure");
  assert.equal(afterGap.skillId, "promluvit-po-pozdravu");

  // Opakované „Nevím" (3 pokusy, žádný úspěch) ustoupí nové dovednosti.
  let stuck: LearningProfileProgress = {};
  for (let i = 0; i < 3; i++) {
    stuck = recordActivityResult(stuck, "prvni-veta", "promluvit-po-pozdravu", "unsure", new Date(t0 + i * day).toISOString());
  }
  const escaped = recommendNextActivity(LEARNING_MODULES, stuck, t0 + 10 * day);
  assert.ok(escaped);
  assert.equal(escaped.kind, "new");
  assert.notEqual(escaped.skillId, "promluvit-po-pozdravu");
  assert.ok(!/streak|série|ztrat|prohr/i.test(escaped.reason.cs));
});

test("P2-6 přístupnost: fokus na feedback, progressbar, bez aria-pressed, odlišené předčítání", () => {
  const ui = read("src/components/LearningModules.tsx");
  assert.match(ui, /role="progressbar"/);
  assert.match(ui, /aria-valuenow=\{step \+ 1\}/);
  assert.match(ui, /tabIndex=\{-1\}/);
  assert.match(ui, /feedbackRef\.current\?\.focus/);
  assert.ok(!ui.includes("aria-pressed"), "jednorázové odpovědi bez toggle sémantiky");
  assert.match(ui, /aria-label=\{t\.readQuestion\}/);
  assert.match(ui, /aria-label=\{t\.readFeedback\}/);
  assert.match(ui, /Přečíst nahlas otázku a odpovědi/);
  assert.match(ui, /Prečítať nahlas spätnú väzbu/);
});

test("P2-9 doporučení z Domova otevírá aktivitu, ne jen modul", () => {
  const home = read("src/components/HomeScreen.tsx");
  assert.match(home, /onLearning\(recommendation\.moduleId, recommendation\.activityId\)/);
  const app = read("src/App.tsx");
  assert.match(app, /initialActivityId=\{screen\.activityId\}/);
  const ui = read("src/components/LearningModules.tsx");
  assert.match(ui, /initialActivityId/);
});

test("bod 10 shoda obrázek↔otázka↔odpověď: přesné vizuály místo zkreslující ilustrace", () => {
  const byId = new Map(
    LEARNING_MODULES.flatMap((m) => m.activities.map((a) => [a.id, a] as const)),
  );
  const correctText = (id: string) =>
    byId.get(id)?.options.find((o) => o.correct)?.text.cs ?? "";

  // Počítání teček: vykreslený počet = tečky v zadání CZ i SK = správná odpověď.
  const dots = byId.get("pt-spocitej-tecky");
  assert.deepEqual(dots?.visual, { kind: "dots", count: 3 });
  assert.equal((dots?.situation?.cs.match(/●/g) ?? []).length, 3);
  assert.equal((dots?.situation?.sk.match(/●/g) ?? []).length, 3);
  assert.equal(correctText("pt-spocitej-tecky"), "Tři.");

  // Porovnání: 5 vs 3 jablka, správně miska s pěti.
  assert.deepEqual(byId.get("pt-vic-nebo-min")?.visual, {
    kind: "compare", left: 5, right: 3,
  });
  assert.match(correctText("pt-vic-nebo-min"), /pěti/);

  // Tvary, vzor, řada, hodiny přesně podle otázky.
  assert.deepEqual(byId.get("pt-kruh")?.visual, { kind: "shape", shape: "circle" });
  assert.equal(correctText("pt-kruh"), "Kruh.");
  assert.deepEqual(byId.get("pt-ctverec-strany")?.visual, { kind: "shape", shape: "square" });
  assert.equal(correctText("pt-ctverec-strany"), "Čtyři.");
  assert.deepEqual(byId.get("pt-vzor")?.visual, {
    kind: "pattern", sequence: ["circle", "square", "circle", "square"],
  });
  assert.equal(correctText("pt-vzor"), "Kruh.");
  assert.deepEqual(byId.get("pt-rada-cisel")?.visual, {
    kind: "number-sequence", numbers: [1, 2, 3],
  });
  assert.equal(correctText("pt-rada-cisel"), "Číslo 4.");
  assert.deepEqual(byId.get("cd-hodiny-tri")?.visual, {
    kind: "clock", hour: 3, minute: 0,
  });
  assert.equal(correctText("cd-hodiny-tri"), "Tři hodiny.");

  // Bezpečnostní scény, kde ilustrace ukazovala opak situace.
  assert.deepEqual(byId.get("bd-lahev")?.visual, { kind: "warning-bottle" });
  assert.deepEqual(byId.get("bd-svicka")?.visual, { kind: "candle-curtain" });
  assert.deepEqual(byId.get("bd-zapach-plynu")?.visual, { kind: "gas-leave" });

  // Právě těchto 10 aktivit má přesný vizuál, ostatní ilustraci se Samem.
  const withVisual = [...byId.values()].filter((a) => a.visual).map((a) => a.id).sort();
  assert.deepEqual(withVisual, [
    "bd-lahev", "bd-svicka", "bd-zapach-plynu", "cd-hodiny-tri",
    "pt-ctverec-strany", "pt-kruh", "pt-rada-cisel", "pt-spocitej-tecky",
    "pt-vic-nebo-min", "pt-vzor",
  ]);

  // Vizuál se vykresluje místo ilustrace bez ohledu na volbu obrázků
  // (funguje i ARASAAC/bez obrázků) a nese strojově ověřitelný počet.
  const ui = read("src/components/LearningModules.tsx");
  assert.match(ui, /activity\.visual \? \(/);
  assert.match(ui, /<ActivityVisual visual=\{activity\.visual\}/);
  const visual = read("src/components/learning/ActivityVisual.tsx");
  assert.match(visual, /data-count/);
  assert.match(visual, /Array\.from\(\{ length: visual\.count \}/);
  assert.match(visual, /Obrázek k aktivitě: tečky k počítání/);
  assert.match(visual, /Obrázok k aktivite: bodky na počítanie/);
});
