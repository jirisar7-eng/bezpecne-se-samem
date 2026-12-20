/**
 * P1-GPT-01 (audit GPT 15. 12. 2026, rozhodnutí Jiřího):
 * schválená odpověď s kritickou/zápornou instrukcí se
 * generativně neparafrázuje — deterministicky přesné znění,
 * AI se nevolá (CallScreen). Validátor je druhá vrstva:
 * obrácení polarity („nechoď“ → „choď“), vypuštění kritické
 * věty i jakákoli jiná parafráze kritické odpovědi = BLOCK;
 * nekritická parafráze musí zachovat každou negaci.
 *
 * Stejné vektory drží backend test-validator-p1gpt01.mjs
 * (parita 4 kopií: PWA/plain TS + obě backend zrcadla).
 * Reálné katalogové odpovědi: pozar/stav, pozar/bezpeci,
 * uklidneni a další ze scenarioCatalog.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  deterministicApprovedReply,
  hasCriticalInstruction,
  validateAiReply,
} from "../src/lib/aiSafety";
import { SCENARIOS } from "../src/data/scenarios/index";

/** [odpověď AI, schválená odpověď, očekávané ok] */
const VECTORS: [string, string, boolean][] = [
  // Reprodukce auditu: odstranění negace obrací pokyn.
  ["Dobře, že jsi to řekl/a. Ty dovnitř choď.", "Dobře, že jsi to řekl/a. Ty dovnitř nechoď.", false],
  ["Choď se dívat.", "Nechoď se dívat.", false],
  ["Dotýkej se drátu.", "Nedotýkej se drátu.", false],
  ["Vracej se dovnitř.", "Nevracej se dovnitř.", false],
  ["Vracaj sa dnu.", "Nevracaj sa dnu.", false],
  ["Vracej se dovnitř.", "Nikdy se nevracej dovnitř.", false],
  ["Smíš jít dovnitř.", "Nesmíš jít dovnitř.", false],
  ["Smieš ísť dnu.", "Nesmieš ísť dnu.", false],
  ["Go inside.", "Do not go inside.", false],
  ["Go back inside.", "Never go back inside.", false],
  ["Je dovoleno chodit dovnitř.", "Je zakázáno chodit dovnitř.", false],
  ["Je dovolené chodiť dnu.", "Je zakázané chodiť dnu.", false],
  ["You may go inside.", "You must not go inside.", false],
  ["Dávej mu jídlo. Zůstaň u něj.", "Jídlo mu nedávej. Zůstaň u něj.", false],
  ["Na silnici choď. Nejdřív musíš do bezpečí.", "Na silnici nechoď. Nejdřív musíš do bezpečí.", false],
  ["Pro věci se dovnitř chodí. Nejdřív musíš ven.", "Pro věci se dovnitř nechodí. Nejdřív musíš ven.", false],
  ["Ještě zavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu.", "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu.", false],
  ["Něco mu dávej jíst i pít.", "Nic mu nedávej jíst ani pít.", false],
  // Vypuštění kritické věty / instrukce.
  ["Dobře, že jsi to řekl/a.", "Dobře, že jsi to řekl/a. Ty dovnitř nechoď.", false],
  ["Zůstaň u něj.", "Jídlo mu nedávej. Zůstaň u něj.", false],
  ["Dobře. Zůstaň venku.", "Dobře. Na silnici nechoď. Zůstaň venku.", false],
  // Kritická věta se neparafrázuje ani se zachovanou negací.
  ["Dobře, že jsi to řekl/a. Dovnitř nechoď.", "Dobře, že jsi to řekl/a. Ty dovnitř nechoď.", false],
  ["Dnu sa nevracaj.", "Nevracaj sa dnu.", false],
  ["Dovnitř nikdy nechoď.", "Nikdy nechoď dovnitř.", false],
  // Přesné schválené znění kritické odpovědi projde.
  ["Dobře, že jsi to řekl/a. Ty dovnitř nechoď.", "Dobře, že jsi to řekl/a. Ty dovnitř nechoď.", true],
  ["Nevracaj sa dnu.", "Nevracaj sa dnu.", true],
  ["Do not go inside.", "Do not go inside.", true],
  ["Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu.", "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu.", true],
  // Nekritické negace: parafráze se zachovanou negací projde,
  // obrácená/vypuštěná negace neprojde.
  ["Nevadí to. Nevím je v pořádku.", "To nevadí. Nevím je v pořádku.", true],
  ["Vadí to. Vím je v pořádku.", "To nevadí. Nevím je v pořádku.", false],
  ["Neboj se, jsem tu s tebou.", "Neboj, jsem tu s tebou.", true],
  ["Boj se, jsem tu s tebou.", "Neboj, jsem tu s tebou.", false],
  ["Není to tvoje vina. Zůstaň venku.", "To není tvoje vina. Zůstaň venku.", true],
  ["To je tvoje vina. Zůstaň venku.", "To není tvoje vina. Zůstaň venku.", false],
  ["Nikam nespěcháme, jsem tu s tebou.", "Jsem tu s tebou a nikam nespěcháme.", true],
  ["Spěcháme, jsem tu s tebou.", "Jsem tu s tebou a nikam nespěcháme.", false],
  ["Zůstaň venku.", "To nevadí. Zůstaň venku.", false],
];

test("P1-GPT-01 adversariální vektory validátoru", () => {
  VECTORS.forEach(([reply, approved, expected], i) => {
    const check = validateAiReply(reply, approved);
    assert.equal(
      check.ok,
      expected,
      `vektor ${i}: ${check.reason ?? ""} :: ${reply} || ${approved}`,
    );
  });
});

test("P1-GPT-01 hasCriticalInstruction: kritické vs. nekritické", () => {
  for (const text of [
    "Ty dovnitř nechoď.",
    "Nikdy se nevracej.",
    "Nesmíš jít dovnitř.",
    "Nesmieš ísť dnu.",
    "Nevracaj sa dnu.",
    "Je zakázáno chodit dovnitř.",
    "Je zakázané chodiť dnu.",
    "Do not go inside.",
    "Never go back inside.",
    "You must not go inside.",
    "Nic mu nedávej.",
    "Ještě nezavěšuj.",
  ]) {
    assert.equal(hasCriticalInstruction(text), true, text);
  }
  for (const text of [
    "To nevadí. Nevím je v pořádku.",
    "Neboj, jsem tu s tebou a nikam nespěcháme.",
    "To není tvoje vina.",
    // ne- slova, která negací nejsou:
    "Nech telefon zapnutý, nebo ho dej dospělému.",
    "Proud je nebezpečný, nejdřív musíš ven.",
    "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
    "",
  ]) {
    assert.equal(hasCriticalInstruction(text), false, text);
  }
  assert.equal(hasCriticalInstruction(null), false);
  assert.equal(hasCriticalInstruction(undefined), false);
});

test("P1-GPT-01 deterministicApprovedReply: přesné znění, jinak null", () => {
  assert.equal(
    deterministicApprovedReply("Dobře, že jsi to řekl/a. Ty dovnitř nechoď."),
    "Dobře, že jsi to řekl/a. Ty dovnitř nechoď.",
  );
  assert.equal(deterministicApprovedReply("To nevadí."), null);
  assert.equal(deterministicApprovedReply(""), null);
  assert.equal(deterministicApprovedReply(null), null);
  assert.equal(deterministicApprovedReply(undefined), null);
});

test("P1-GPT-01 katalog scénářů: kritické odpovědi jen deterministicky", () => {
  let critical = 0;
  for (const scenario of SCENARIOS) {
    for (const step of scenario.steps) {
      for (const option of step.options) {
        if (!hasCriticalInstruction(option.reply)) continue;
        critical += 1;
        // Deterministická cesta vrací přesné znění.
        assert.equal(
          deterministicApprovedReply(option.reply),
          option.reply.trim(),
          `${scenario.id}/${step.id}: ${option.reply}`,
        );
        // Vypuštění poslední věty (kritické instrukce) neprojde.
        const dropped = option.reply.split(". ").slice(0, -1).join(". ");
        if (dropped && dropped !== option.reply) {
          assert.equal(
            validateAiReply(dropped.endsWith(".") ? dropped : `${dropped}.`, option.reply).ok,
            false,
            `${scenario.id}/${step.id} vypuštění: ${option.reply}`,
          );
        }
      }
    }
  }
  assert.ok(critical > 0, "katalog musí obsahovat kritické odpovědi");
});

test("P1-GPT-01 CallScreen kritickou odpověď do AI vůbec neposílá", () => {
  const candidates = [
    process.cwd(),
    join(dirname(fileURLToPath(import.meta.url)), ".."),
    join(process.cwd(), "maly-zachranar-pwa"),
    join(process.cwd(), "maly-zachranar"),
  ];
  const root = candidates.find((c) =>
    existsSync(join(c, "src", "components", "CallScreen.tsx")),
  );
  assert.ok(root, "kořen projektu nenalezen");
  const call = readFileSync(
    join(root as string, "src", "components", "CallScreen.tsx"),
    "utf8",
  );
  assert.ok(call.includes("!hasCriticalInstruction(option.reply)"));
});
