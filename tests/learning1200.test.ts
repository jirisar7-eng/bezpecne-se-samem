import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { LEARNING_MODULES } from "../src/data/learningModules";
import {
  LEARNING_MODES,
  LEARNING_MODE_CONFIGS,
  SKILL_LEVEL_LABELS,
  fromSyncProgress,
  learningProgressKey,
  loadLearningProgress,
  mergeLearningProgress,
  mergeLearningProgressByProfile,
  parseLearningProgressKey,
  portfolioSummary,
  recommendNextActivity,
  recordActivityResult,
  saveLearningProgress,
  skillRecord,
  toSyncProgress,
  validateLearningModules,
  type LearningProfileProgress,
  type LearningStorageLike,
} from "../src/lib/learning";

/**
 * Naučné moduly 1.20.0: Co řeknu dispečerovi, Bezpečí doma
 * místo, Emoce/hranice/říct si o pomoc. Testy hlídají data
 * (3 moduly, dovednosti, SK texty, obecné osoby, zákaz tvrzení
 * o pomoci na cestě), režimy podle potřeb bez horní věkové
 * hranice, klidné opakování a slučování pokroku max.
 */

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) =>
  existsSync(join(c, "src", "data", "learningModules.ts")),
);
assert.ok(root, "kořen projektu s src/data/learningModules.ts nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

function allStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(allStrings);
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).flatMap(allStrings);
  }
  return [];
}

test("1.20.0 data: 6 modulů podle návrhu kap. 11 a katalogu, validní tvar", () => {
  assert.deepEqual(
    LEARNING_MODULES.map((m) => m.id),
    [
      "prvni-veta",
      "bezpecny-domov",
      "emoce-hranice-pomoc",
      "pocitani-a-tvary",
      "rocni-obdobi-a-pocasi",
      "cas-a-denni-plan",
    ],
  );
  assert.deepEqual(validateLearningModules(LEARNING_MODULES), []);
  for (const module of LEARNING_MODULES) {
    assert.ok(module.skills.length >= 3 && module.skills.length <= 7);
    assert.ok(module.lessons.length >= 1, `${module.id}: chybí výklad`);
    assert.ok(module.activities.length >= module.skills.length);
    assert.equal(module.reviewStatus, "pending-review");
    assert.match(module.reviewNote.cs, /čeká na odbornou revizi/i);
    assert.match(module.reviewNote.sk, /čaká na odbornú revíziu/i);
    for (const activity of module.activities) {
      assert.ok(
        activity.options.length >= 2 && activity.options.length <= 3,
        `${module.id}/${activity.id}: max. 3 odpovědi`,
      );
      assert.equal(activity.options.filter((o) => o.correct).length, 1);
      assert.ok(activity.hint.cs && activity.hint.sk);
      assert.ok(activity.unknownFeedback.cs && activity.unknownFeedback.sk);
    }
  }
});

test("1.20.0 data: SK překlady u všech textů, obecné osoby, žádná pomoc na cestě", () => {
  const forbiddenPerson = /brášk|babičk|mamk|taťk|sourozenec/i;
  const arriving = /pomoc (už )?(jede|jedou)|sanitka (už )?jede|hasiči (už )?jedou|už jede|už jedou/i;
  for (const module of LEARNING_MODULES) {
    for (const value of allStrings(module)) {
      assert.ok(!forbiddenPerson.test(value), `${module.id}: zakázaná osoba „${value}"`);
      assert.ok(!arriving.test(value), `${module.id}: zakázaná formulace „${value}"`);
    }
    // Každý lokalizovaný text má neprázdné cs i sk.
    const stack: unknown[] = [module];
    while (stack.length) {
      const item = stack.pop();
      if (Array.isArray(item)) stack.push(...item);
      else if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        if ("cs" in rec || "sk" in rec) {
          assert.equal(typeof rec.cs, "string", `${module.id}: chybí cs`);
          assert.equal(typeof rec.sk, "string", `${module.id}: chybí sk`);
          assert.ok((rec.cs as string).trim(), `${module.id}: prázdné cs`);
          assert.ok((rec.sk as string).trim(), `${module.id}: prázdné sk`);
        } else {
          stack.push(...Object.values(rec));
        }
      }
    }
  }
});

test("1.20.0 obsah: Co řeknu dispečerovi, bezpečné místo, Linka bezpečí jen informace", () => {
  const [first, home, emotions] = LEARNING_MODULES;
  const firstText = allStrings(first).join(" ");
  assert.match(firstText, /co se stalo/i);
  assert.match(firstText, /Bojím se a nevím, co říct/);
  assert.match(firstText, /trénink/i);
  const homeText = allStrings(home).join(" ");
  assert.match(homeText, /bezpečné místo/i);
  assert.match(homeText, /150/);
  const emotionsText = allStrings(emotions).join(" ");
  assert.match(emotionsText, /116 111/);
  assert.match(emotionsText, /jen jako informace/i);
  assert.match(emotionsText, /není terapie ani diagnóza/i);
  // Žádný volací odkaz v komponentě ani datech modulů.
  const component = read("src/components/LearningModules.tsx");
  assert.ok(!/href\s*=\s*["']tel:/.test(component), "komponenta nesmí volat");
  assert.ok(!/tel:/.test(read("src/data/learningModules.ts")));
});

test("1.20.0 režimy: preschool s dospělým bez AI/volání, bez horní hranice", () => {
  assert.deepEqual([...LEARNING_MODES], [
    "preschool",
    "school",
    "simple",
    "adult",
    "senior",
  ]);
  const preschool = LEARNING_MODE_CONFIGS.preschool;
  assert.equal(preschool.withAdult, true);
  assert.equal(preschool.pictureFirst, true);
  assert.equal(preschool.aiAllowed, false);
  assert.equal(preschool.realCallAllowed, false);
  for (const mode of LEARNING_MODES) {
    const config = LEARNING_MODE_CONFIGS[mode];
    assert.equal(config.aiAllowed, false, `${mode}: moduly bez AI`);
    assert.equal(config.realCallAllowed, false, `${mode}: bez skutečného volání`);
    assert.ok(config.maxAnswers <= 3);
    assert.match(config.ageHint.cs, /bez|není/i);
    assert.ok(
      !/\b6\s*[–-]\s*12\b/.test(config.ageHint.cs),
      `${mode}: věk nesmí být strop 6–12`,
    );
  }
  assert.equal(LEARNING_MODE_CONFIGS.adult.dignifiedTone, true);
  assert.equal(LEARNING_MODE_CONFIGS.senior.dignifiedTone, true);
  assert.equal(LEARNING_MODE_CONFIGS.senior.largeTargets, true);
  for (const module of LEARNING_MODULES) {
    assert.deepEqual([...module.modes].sort(), [...LEARNING_MODES].sort());
    assert.match(module.ageHint.cs, /horní věková hranice není/i);
  }
});

test("1.20.0 dovednosti: stavy a přechody bez poklesu úrovně", () => {
  assert.equal(SKILL_LEVEL_LABELS[0].cs, "Nezačato");
  assert.equal(SKILL_LEVEL_LABELS[1].cs, "S pomocí");
  assert.equal(SKILL_LEVEL_LABELS[2].cs, "Samostatně");
  assert.equal(SKILL_LEVEL_LABELS[3].cs, "Jistě i po čase");

  let progress: LearningProfileProgress = {};
  progress = recordActivityResult(
    progress, "prvni-veta", "rict-kde", "unsure", "2026-12-14T10:00:00.000Z",
  );
  assert.equal(skillRecord(progress, "prvni-veta", "rict-kde").level, 1);
  progress = recordActivityResult(
    progress, "prvni-veta", "rict-kde", "incorrect", "2026-12-14T10:05:00.000Z",
  );
  assert.equal(
    skillRecord(progress, "prvni-veta", "rict-kde").level, 1,
    "chybná volba úroveň nesnižuje",
  );
  progress = recordActivityResult(
    progress, "prvni-veta", "rict-kde", "correct-independent", "2026-12-14T10:10:00.000Z",
  );
  assert.equal(skillRecord(progress, "prvni-veta", "rict-kde").level, 2);
  progress = recordActivityResult(
    progress, "prvni-veta", "rict-kde", "correct-independent", "2026-12-14T11:00:00.000Z",
  );
  assert.equal(
    skillRecord(progress, "prvni-veta", "rict-kde").level, 2,
    "stejný den ještě není „jistě i po čase\"",
  );
  progress = recordActivityResult(
    progress, "prvni-veta", "rict-kde", "correct-independent", "2026-12-16T10:00:00.000Z",
  );
  const record = skillRecord(progress, "prvni-veta", "rict-kde");
  assert.equal(record.level, 3);
  assert.equal(record.attempts, 5);
  assert.equal(record.correct, 3);
});

test("1.20.0 pokrok: klíče learning:<module>:<skill> a sync tvar byProfile", () => {
  assert.equal(
    learningProgressKey("prvni-veta", "rict-kde"),
    "learning:prvni-veta:rict-kde",
  );
  assert.deepEqual(parseLearningProgressKey("learning:prvni-veta:rict-kde"), {
    moduleId: "prvni-veta",
    skillId: "rict-kde",
  });
  assert.equal(parseLearningProgressKey("pozar"), null);

  let progress: LearningProfileProgress = {};
  progress = recordActivityResult(
    progress, "bezpecny-domov", "bezpecne-misto", "correct-with-help",
    "2026-12-14T10:00:00.000Z",
  );
  const syncShape = toSyncProgress(progress);
  assert.deepEqual(syncShape["learning:bezpecny-domov:bezpecne-misto"], {
    stars: 1,
    count: 1,
    skills: {},
  });
  const back = fromSyncProgress({
    ...syncShape,
    pozar: { stars: 3, count: 9, skills: {} },
  });
  assert.deepEqual(Object.keys(back), ["learning:bezpecny-domov:bezpecne-misto"]);
  assert.equal(back["learning:bezpecny-domov:bezpecne-misto"].level, 1);
  assert.equal(back["learning:bezpecny-domov:bezpecne-misto"].attempts, 1);
});

test("1.20.0 slučování: max úrovně i pokusů, per profil", () => {
  const a: LearningProfileProgress = {
    "learning:prvni-veta:rict-kde": {
      level: 2, attempts: 4, correct: 3,
      lastOutcome: "correct-independent", lastAt: "2026-12-14T10:00:00.000Z",
    },
  };
  const b: LearningProfileProgress = {
    "learning:prvni-veta:rict-kde": {
      level: 1, attempts: 7, correct: 2,
      lastOutcome: "unsure", lastAt: "2026-12-15T10:00:00.000Z",
    },
    "learning:prvni-veta:rict-co-se-stalo": {
      level: 1, attempts: 1, correct: 0,
      lastOutcome: "unsure", lastAt: "2026-12-15T10:00:00.000Z",
    },
  };
  const merged = mergeLearningProgress(a, b);
  const record = merged["learning:prvni-veta:rict-kde"];
  assert.equal(record.level, 2, "úroveň max, nikdy pokles");
  assert.equal(record.attempts, 7, "pokusy max");
  assert.equal(record.correct, 3);
  assert.equal(record.lastOutcome, "unsure", "poslední výsledek podle času");
  assert.ok(merged["learning:prvni-veta:rict-co-se-stalo"]);

  const byProfile = mergeLearningProgressByProfile(
    { p1: a },
    { p1: b, p2: a },
  );
  assert.deepEqual(Object.keys(byProfile).sort(), ["p1", "p2"]);
  assert.equal(byProfile.p1["learning:prvni-veta:rict-kde"].level, 2);
  assert.equal(byProfile.p2["learning:prvni-veta:rict-kde"].attempts, 4);
});

test("1.20.0 lokální uložení per profil (byProfile tvar)", () => {
  const store = new Map<string, string>();
  const storage: LearningStorageLike = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => void store.set(key, value),
  };
  let progress: LearningProfileProgress = {};
  progress = recordActivityResult(
    progress, "emoce-hranice-pomoc", "pojmenovat-pocit",
    "correct-independent", "2026-12-14T10:00:00.000Z",
  );
  saveLearningProgress("profil-a", progress, storage);
  saveLearningProgress("profil-b", {}, storage);
  const loaded = loadLearningProgress("profil-a", storage);
  assert.equal(
    skillRecord(loaded, "emoce-hranice-pomoc", "pojmenovat-pocit").level, 2,
  );
  assert.deepEqual(loadLearningProgress("profil-b", storage), {});
  const raw = JSON.parse(store.get("mz_learning_progress") ?? "{}") as object;
  assert.deepEqual(Object.keys(raw).sort(), ["profil-a", "profil-b"]);
});

test("1.20.0 klidné opakování: nejistá dřív, jistá později, s vysvětlením", () => {
  const fresh = recommendNextActivity(LEARNING_MODULES, {});
  assert.ok(fresh);
  assert.equal(fresh.kind, "new");
  assert.equal(fresh.moduleId, "prvni-veta");
  assert.match(fresh.reason.cs, /Nová dovednost/);
  assert.ok(fresh.reason.sk.trim());

  let progress: LearningProfileProgress = {};
  progress = recordActivityResult(
    progress, "bezpecny-domov", "bezpecne-misto", "unsure",
    "2026-12-14T10:00:00.000Z",
  );
  const repeat = recommendNextActivity(LEARNING_MODULES, progress, Date.parse("2026-12-16T10:00:00.000Z"));
  assert.ok(repeat);
  assert.equal(repeat.kind, "repeat-unsure");
  assert.equal(repeat.skillId, "bezpecne-misto");
  assert.match(repeat.reason.cs, /Opakujeme/);
  assert.ok(
    !/streak|série|ztrat|prohr|pozdě|musíš/i.test(repeat.reason.cs),
    "doporučení bez tlaku a streaků",
  );

  // Vše jisté → nabídka klidného zopakování nejstarší dovednosti.
  const allConfident: LearningProfileProgress = {};
  let day = 1;
  for (const module of LEARNING_MODULES) {
    for (const skill of module.skills) {
      allConfident[learningProgressKey(module.id, skill.id)] = {
        level: 3, attempts: 3, correct: 3,
        lastOutcome: "correct-independent",
        lastAt: `2026-12-${String(day++).padStart(2, "0")}T10:00:00.000Z`,
      };
    }
  }
  const review = recommendNextActivity(LEARNING_MODULES, allConfident, Date.parse("2027-01-15T10:00:00.000Z"));
  assert.ok(review);
  assert.equal(review.kind, "review-confident");
  assert.equal(review.skillId, LEARNING_MODULES[0].skills[0].id);
});

test("1.20.0 portfolio: přehled bez srovnávání", () => {
  let progress: LearningProfileProgress = {};
  for (const skill of LEARNING_MODULES[0].skills) {
    progress = recordActivityResult(
      progress, "prvni-veta", skill.id, "correct-independent",
      "2026-12-14T10:00:00.000Z",
    );
  }
  const portfolio = portfolioSummary(LEARNING_MODULES, progress);
  assert.equal(portfolio.modules.length, 6);
  assert.equal(portfolio.modules[0].completed, true);
  assert.equal(portfolio.completedModules, 1);
  assert.equal(portfolio.byLevel[2], LEARNING_MODULES[0].skills.length);
  assert.equal(
    portfolio.totalSkills,
    LEARNING_MODULES.reduce((sum, m) => sum + m.skills.length, 0),
  );
});

test("1.20.0 komponenta: props, ukončení, Nevím, předčítání, seznam pro domov", () => {
  const component = read("src/components/LearningModules.tsx");
  assert.match(component, /profileId: string/);
  assert.match(component, /mode: LearningMode/);
  assert.match(component, /language: AppLanguage/);
  assert.match(component, /onBack: \(\) => void/);
  assert.match(component, /onProgress\?:/);
  assert.match(component, /export function learningModuleCards/);
  assert.match(component, /✕ Ukončit/);
  assert.match(component, /unknown: "Nevím"/);
  assert.match(component, /aria-live="polite"/);
  assert.match(component, /speakSystem/);
  assert.match(component, /reviewPending/);
});
