/**
 * P1-GPT-01 (audit GPT 15. 12. 2026, rozhodnutí Jiřího):
 * serverová parita ke klientskému tests/p1gpt01Validator.test.ts.
 * Kritická schválená odpověď z katalogu se generativně
 * neparafrázuje — server.mjs ji vrací deterministicky v přesném
 * znění bez volání poskytovatele a bez čerpání kvóty;
 * validátor jako druhá vrstva blokuje obrácení polarity,
 * vypuštění kritické věty i jakoukoli parafrázi kritické
 * odpovědi. Nekritická parafráze musí zachovat negace.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  deterministicApprovedReply,
  hasCriticalInstruction,
  validateServerReply,
} from "./server/aiServer.mjs";
import { APPROVED_REPLIES } from "./server/scenarioCatalog.mjs";

/** Stejné vektory jako klientský test (parita 4 kopií). */
const VECTORS = [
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
  ["Dobře, že jsi to řekl/a.", "Dobře, že jsi to řekl/a. Ty dovnitř nechoď.", false],
  ["Zůstaň u něj.", "Jídlo mu nedávej. Zůstaň u něj.", false],
  ["Dobře. Zůstaň venku.", "Dobře. Na silnici nechoď. Zůstaň venku.", false],
  ["Dobře, že jsi to řekl/a. Dovnitř nechoď.", "Dobře, že jsi to řekl/a. Ty dovnitř nechoď.", false],
  ["Dnu sa nevracaj.", "Nevracaj sa dnu.", false],
  ["Dovnitř nikdy nechoď.", "Nikdy nechoď dovnitř.", false],
  ["Dobře, že jsi to řekl/a. Ty dovnitř nechoď.", "Dobře, že jsi to řekl/a. Ty dovnitř nechoď.", true],
  ["Nevracaj sa dnu.", "Nevracaj sa dnu.", true],
  ["Do not go inside.", "Do not go inside.", true],
  ["Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu.", "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu.", true],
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

test("P1-GPT-01 adversariální vektory serverového validátoru", () => {
  VECTORS.forEach(([reply, approved, expected], i) => {
    const check = validateServerReply(reply, approved);
    assert.equal(
      check.ok,
      expected,
      `vektor ${i}: ${check.reason ?? ""} :: ${reply} || ${approved}`,
    );
  });
});

test("P1-GPT-01 deterministická cesta a detekce kritické instrukce", () => {
  assert.equal(hasCriticalInstruction("Ty dovnitř nechoď."), true);
  assert.equal(hasCriticalInstruction("Nesmieš ísť dnu."), true);
  assert.equal(hasCriticalInstruction("To nevadí. Nevím je v pořádku."), false);
  assert.equal(
    hasCriticalInstruction("Nech telefon zapnutý, nebo ho dej dospělému."),
    false,
  );
  assert.equal(
    deterministicApprovedReply("Ty dovnitř nechoď."),
    "Ty dovnitř nechoď.",
  );
  assert.equal(deterministicApprovedReply("To nevadí."), null);
  assert.equal(deterministicApprovedReply(""), null);
  assert.equal(deterministicApprovedReply(null), null);
});

test("P1-GPT-01 katalog: každá kritická odpověď jen deterministicky", () => {
  let critical = 0;
  for (const [scenarioId, steps] of Object.entries(APPROVED_REPLIES)) {
    for (const [stepId, replies] of Object.entries(steps)) {
      for (const reply of replies) {
        if (!hasCriticalInstruction(reply)) continue;
        critical += 1;
        assert.equal(
          deterministicApprovedReply(reply),
          reply.trim(),
          `${scenarioId}/${stepId}: ${reply}`,
        );
        const dropped = reply.split(". ").slice(0, -1).join(". ");
        if (dropped && dropped !== reply) {
          assert.equal(
            validateServerReply(
              dropped.endsWith(".") ? dropped : `${dropped}.`,
              reply,
            ).ok,
            false,
            `${scenarioId}/${stepId} vypuštění: ${reply}`,
          );
        }
      }
    }
  }
  assert.ok(critical > 0, "katalog musí obsahovat kritické odpovědi");
});

test("P1-GPT-01 server.mjs vrací kritickou odpověď před poskytovatelem", () => {
  const server = readFileSync(
    new URL("./server.mjs", import.meta.url),
    "utf8",
  );
  const gate = server.indexOf("deterministicApprovedReply(approvedReply)");
  const quota = server.indexOf("aiRateLimit(req.user.id");
  const provider = server.indexOf("await callProvider(");
  assert.ok(gate > -1, "deterministická brána chybí");
  assert.ok(gate < quota, "brána musí být před čerpáním kvóty");
  assert.ok(gate < provider, "brána musí být před voláním poskytovatele");
});
