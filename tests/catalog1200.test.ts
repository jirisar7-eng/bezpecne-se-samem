import { test } from "node:test";
import assert from "node:assert/strict";
import { LEARNING_MODULES } from "../src/data/learningModules";
import {
  CONTENT_PACKS,
  EXISTING_SAFETY_MODULE_IDS,
  FORBIDDEN_CATALOG_PATTERN,
  TOPIC_CATALOG,
  TOPIC_LEVELS,
  TOPIC_WORLDS,
  topicById,
  topicsInWorld,
  validateTopicCatalog,
} from "../src/data/topicCatalog";
import {
  LEARNING_MODES,
  validateLearningModules,
} from "../src/lib/learning";

/**
 * Katalog témat 1.20.0: osm světů podle návrhu celoživotní
 * platformy, témata s prioritou/úrovní/režimy/stavem revize a
 * obsahové balíčky. Témata vyžadující odbornou revizi jsou jen
 * katalogové návrhy označené jako čekající, ne nový aktivní
 * obsah; aktivní jsou jen moduly z learningModules.ts, z toho
 * nově tři bezpečná prioritní témata bez odborného postupu.
 * Žádné AAC, laboratoř, studio ani třídy.
 */

const moduleIds = LEARNING_MODULES.map((m) => m.id);
const SAFE_MODULE_IDS = [
  "pocitani-a-tvary",
  "rocni-obdobi-a-pocasi",
  "cas-a-denni-plan",
];

test("katalog 1.20.0: osm světů podle návrhu, bezpečnost první", () => {
  assert.equal(TOPIC_WORLDS.length, 8);
  assert.deepEqual(
    TOPIC_WORLDS.map((w) => w.id),
    [
      "bezpecnost-a-pomoc",
      "komunikace-a-porozumeni",
      "emoce-vztahy-a-hranice",
      "domov-a-samostatnost",
      "venku-doprava-a-priroda",
      "poznani",
      "digitalni-svet-a-media",
      "tvoreni-pohyb-a-zdravi",
    ],
  );
  assert.deepEqual(
    TOPIC_WORLDS.map((w) => w.order),
    [1, 2, 3, 4, 5, 6, 7, 8],
  );
  for (const world of TOPIC_WORLDS) {
    assert.ok(world.title.cs.trim() && world.title.sk.trim(), world.id);
    assert.ok(
      world.description.cs.trim() && world.description.sk.trim(),
      world.id,
    );
    assert.ok(topicsInWorld(world.id).length > 0, `${world.id}: bez témat`);
  }
  // První témata katalogu patří bezpečnostnímu světu.
  assert.equal(TOPIC_CATALOG[0].worldId, "bezpecnost-a-pomoc");
});

test("katalog 1.20.0: validní tvar, unikátní id, CZ+SK, režimy a úrovně", () => {
  assert.deepEqual(validateTopicCatalog(moduleIds), []);
  assert.equal(TOPIC_CATALOG.length, 72);
  assert.equal(new Set(TOPIC_CATALOG.map((t) => t.id)).size, 72);
  for (const topic of TOPIC_CATALOG) {
    assert.ok(topic.title.cs.trim() && topic.title.sk.trim(), topic.id);
    assert.ok(topic.goal.cs.trim() && topic.goal.sk.trim(), topic.id);
    assert.ok(["P0", "P1", "P2"].includes(topic.priority), topic.id);
    assert.ok(topic.levels.length >= 1, topic.id);
    for (const level of topic.levels) {
      assert.ok(TOPIC_LEVELS.includes(level), `${topic.id}: ${level}`);
    }
    assert.ok(topic.modes.length >= 1, topic.id);
    for (const mode of topic.modes) {
      assert.ok(LEARNING_MODES.includes(mode), `${topic.id}: ${mode}`);
    }
    // Věk je jen orientační doporučení, žádný strop.
    assert.ok(
      topic.ageFrom === null || (topic.ageFrom >= 2 && topic.ageFrom <= 12),
      topic.id,
    );
    assert.ok(
      !FORBIDDEN_CATALOG_PATTERN.test(topic.id) &&
        !FORBIDDEN_CATALOG_PATTERN.test(topic.title.cs) &&
        !FORBIDDEN_CATALOG_PATTERN.test(topic.title.sk),
      `${topic.id}: žádné AAC/laboratoř/studio/třídy`,
    );
  }
  // Každá priorita i úroveň je v katalogu zastoupená.
  for (const priority of ["P0", "P1", "P2"] as const) {
    assert.ok(
      TOPIC_CATALOG.some((t) => t.priority === priority),
      `priorita ${priority}`,
    );
  }
  for (const level of TOPIC_LEVELS) {
    assert.ok(
      TOPIC_CATALOG.some((t) => t.levels.includes(level)),
      `úroveň ${level}`,
    );
  }
});

test("katalog 1.20.0: revize — R témata jen návrhy čekající, ne aktivní", () => {
  const existingSafety = new Set<string>(EXISTING_SAFETY_MODULE_IDS);
  for (const topic of TOPIC_CATALOG) {
    if (topic.contentStatus === "catalog-proposal") {
      assert.equal(topic.moduleId, undefined, topic.id);
      if (topic.requiresExpertReview) {
        assert.equal(topic.reviewStatus, "pending-review", topic.id);
        assert.notEqual(topic.reviewArea, "none", topic.id);
      } else {
        assert.equal(
          topic.reviewStatus,
          "no-expert-review-required",
          topic.id,
        );
      }
    } else {
      assert.ok(topic.moduleId, topic.id);
      assert.ok(moduleIds.includes(topic.moduleId as string), topic.id);
      assert.equal(topic.reviewStatus, "pending-review", topic.id);
      if (topic.requiresExpertReview) {
        // Aktivní smí být jen dříve vydané bezpečnostní moduly.
        assert.ok(
          existingSafety.has(topic.moduleId as string),
          `${topic.id}: nové R téma nesmí být aktivní`,
        );
      }
    }
  }
  // Citlivá témata návrhu nejsou aktivní obsah.
  for (const id of [
    "moje-telo-a-soukrome-casti",
    "cizi-osoba-darek-tajemstvi",
    "scenare-volani-pomoci",
    "leky-a-chemikalie",
    "maly-zdravotnik",
    "cizi-zpravy-a-lakani-online",
    "senior-leky-jako-pripominka",
  ]) {
    const topic = topicById(id);
    assert.ok(topic, id);
    assert.equal(topic.contentStatus, "catalog-proposal", id);
    assert.equal(topic.reviewStatus, "pending-review", id);
    assert.equal(topic.requiresExpertReview, true, id);
  }
});

test("katalog 1.20.0: tři bezpečná prioritní témata jsou aktivní moduly", () => {
  assert.deepEqual(validateLearningModules(LEARNING_MODULES), []);
  assert.equal(LEARNING_MODULES.length, 6);
  for (const moduleId of SAFE_MODULE_IDS) {
    const module = LEARNING_MODULES.find((m) => m.id === moduleId);
    assert.ok(module, moduleId);
    assert.equal(module.reviewStatus, "pending-review", moduleId);
    assert.match(module.reviewNote.cs, /čeká na odbornou revizi/i);
    assert.match(module.reviewNote.sk, /čaká na odbornú revíziu/i);
    assert.deepEqual([...module.modes].sort(), [...LEARNING_MODES].sort());
    assert.match(module.ageHint.cs, /horní věková hranice není/i);
    assert.ok(module.lessons.length >= 1, `${moduleId}: chybí výklad`);
    assert.ok(module.skills.length >= 3 && module.skills.length <= 7);
    for (const activity of module.activities) {
      assert.ok(
        activity.options.length >= 2 && activity.options.length <= 3,
        `${moduleId}/${activity.id}: max. 3 odpovědi`,
      );
      assert.equal(
        activity.options.filter((o) => o.correct).length,
        1,
        `${moduleId}/${activity.id}: právě jedna správná cesta`,
      );
      // Cesta „Nevím" má vysvětlení v CZ i SK.
      assert.ok(activity.unknownFeedback.cs.trim());
      assert.ok(activity.unknownFeedback.sk.trim());
      assert.ok(activity.hint.cs.trim() && activity.hint.sk.trim());
    }
    // Katalogové téma/témata modulu: aktivní, bez odborné podmínky.
    const topics = TOPIC_CATALOG.filter((t) => t.moduleId === moduleId);
    assert.ok(topics.length >= 1, `${moduleId}: chybí v katalogu`);
    for (const topic of topics) {
      assert.equal(topic.contentStatus, "active", topic.id);
      assert.equal(topic.requiresExpertReview, false, topic.id);
      assert.equal(topic.reviewArea, "none", topic.id);
      assert.equal(topic.reviewStatus, "pending-review", topic.id);
    }
  }
  // Konkrétní vazby katalog ↔ modul.
  assert.equal(topicById("pocitani-a-mnozstvi")?.moduleId, "pocitani-a-tvary");
  assert.equal(topicById("tvary-prostor-a-logika")?.moduleId, "pocitani-a-tvary");
  assert.equal(
    topicById("rocni-obdobi-a-pocasi")?.moduleId,
    "rocni-obdobi-a-pocasi",
  );
  assert.equal(topicById("cas-kalendar-a-denni-plan")?.moduleId, "cas-a-denni-plan");
  // Světy nových témat podle návrhu.
  assert.equal(topicById("pocitani-a-mnozstvi")?.worldId, "poznani");
  assert.equal(
    topicById("rocni-obdobi-a-pocasi")?.worldId,
    "venku-doprava-a-priroda",
  );
  assert.equal(
    topicById("cas-kalendar-a-denni-plan")?.worldId,
    "domov-a-samostatnost",
  );
});

test("katalog 1.20.0: obsah bezpečných témat bez odborných postupů", () => {
  const textOf = (moduleId: string) =>
    JSON.stringify(LEARNING_MODULES.find((m) => m.id === moduleId));
  const counting = textOf("pocitani-a-tvary");
  assert.match(counting, /Čísla a tvary/);
  assert.match(counting, /Čísla a tvary/);
  assert.match(counting, /trojúhelník/i);
  const seasons = textOf("rocni-obdobi-a-pocasi");
  assert.match(seasons, /Příroda a počasí/);
  assert.match(seasons, /Príroda a počasie/);
  assert.match(seasons, /pláštěnka|deštník/i);
  // Žádný postup pro bouřku/povodeň/horko — to vyžaduje revizi.
  assert.ok(!/bouřk|povodeň|blesk/i.test(seasons));
  const time = textOf("cas-a-denni-plan");
  assert.match(time, /Můj den a hodiny/);
  assert.match(time, /Môj deň a hodiny/);
  assert.match(time, /pondělí/i);
  assert.ok(!/odpočítáv|trest/i.test(time.replace(/tresty|trestů|odpočítávání|odpočítavanie/g, "")));
  // Obecné osoby a žádná pomoc na cestě ve všech modulech.
  const forbiddenPerson = /brášk|babičk|mamk|taťk|sourozenec/i;
  const arriving = /pomoc (už )?(jede|jedou)|už jede|už jedou/i;
  for (const module of LEARNING_MODULES) {
    const text = JSON.stringify(module);
    assert.ok(!forbiddenPerson.test(text), module.id);
    assert.ok(!arriving.test(text), module.id);
    assert.ok(!/tel:/.test(text), `${module.id}: žádné volání z modulu`);
  }
});

test("katalog 1.20.0: obsahové balíčky podle vln návrhu", () => {
  assert.deepEqual(
    CONTENT_PACKS.map((p) => p.id),
    [
      "bezpecnostni-jadro-1200",
      "bezpecna-prioritni-temata-1200",
      "vlna-2-samostatnost-a-pristupnost",
      "vlna-3-skola-a-praxe",
    ],
  );
  const byId = new Map(TOPIC_CATALOG.map((t) => [t.id, t]));
  for (const pack of CONTENT_PACKS) {
    assert.ok(pack.title.cs.trim() && pack.title.sk.trim(), pack.id);
    assert.ok(
      pack.description.cs.trim() && pack.description.sk.trim(),
      pack.id,
    );
    assert.ok(pack.topicIds.length > 0, pack.id);
    for (const topicId of pack.topicIds) {
      assert.ok(byId.has(topicId), `${pack.id}: neznámé téma ${topicId}`);
    }
  }
  const [core, safe, wave2, wave3] = CONTENT_PACKS;
  assert.equal(core.wave, 1);
  assert.ok(core.topicIds.every((id) => byId.get(id)?.priority === "P0"));
  assert.ok(core.topicIds.includes("prvni-veta-dispecerovi"));
  // Bezpečný balíček: jen aktivní témata bez odborné podmínky.
  assert.deepEqual(safe.topicIds, [
    "pocitani-a-mnozstvi",
    "tvary-prostor-a-logika",
    "rocni-obdobi-a-pocasi",
    "cas-kalendar-a-denni-plan",
  ]);
  for (const id of safe.topicIds) {
    assert.equal(byId.get(id)?.contentStatus, "active", id);
    assert.equal(byId.get(id)?.requiresExpertReview, false, id);
  }
  assert.equal(wave2.wave, 2);
  assert.ok(wave2.topicIds.every((id) => byId.get(id)?.priority === "P1"));
  assert.equal(wave3.wave, 3);
  assert.ok(wave3.topicIds.every((id) => byId.get(id)?.priority === "P2"));
  // Balíčky podle priorit pokrývají celý katalog.
  const covered = new Set([
    ...core.topicIds,
    ...wave2.topicIds,
    ...wave3.topicIds,
  ]);
  assert.equal(covered.size, TOPIC_CATALOG.length);
});
