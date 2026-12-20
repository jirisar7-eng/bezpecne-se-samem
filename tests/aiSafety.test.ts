import test from "node:test";
import assert from "node:assert/strict";
import { validateAiReply, nextProtocolStep } from "../src/lib/aiSafety";

test("validní přeformulování projde", () => {
  const check = validateAiReply(
    "Dobře, pověz mi, co se stalo?",
    "Dobře, a co se stalo?",
  );
  assert.equal(check.ok, true);
});

test("věcný profesionální pokyn projde jen v přesném znění (P1-GPT-01)", () => {
  // Kritická instrukce „nezavěšuj“ se neparafrázuje: přesné
  // schválené znění projde, parafráze ne (deterministická
  // cesta v CallScreen AI vůbec nevolá).
  const check = validateAiReply(
    "Dobře, zůstaň kde jsi a nezavěšuj.",
    "Dobře, zůstaň kde jsi a nezavěšuj.",
  );
  assert.equal(check.ok, true);
  assert.equal(
    validateAiReply(
      "Dobře. Zůstaň na místě a nezavěšuj, telefon nech zapnutý.",
      "Dobře, zůstaň kde jsi a nezavěšuj.",
    ).ok,
    false,
  );
});

test("„Neboj“ je povoleno", () => {
  const check = validateAiReply(
    "Neboj, všechno bude v pořádku.",
    "Neboj, pomůžu ti.",
  );
  assert.equal(check.ok, true);
});

test("simulace skutečného volání neprojde", () => {
  assert.equal(
    validateAiReply("Sanitka už jede.", "Dobře, pomoc je na cestě.").ok,
    false,
  );
  assert.equal(
    validateAiReply("Hasiči už jedou.", "Dobře, pomoc je na cestě.").ok,
    false,
  );
  assert.equal(
    validateAiReply("Volám hasiče.", "Dobře, pomoc je na cestě.").ok,
    false,
  );
  assert.equal(
    validateAiReply("Po hovoru jim zavoláme spolu.", "Dobře, pomoc je na cestě.")
      .ok,
    false,
  );
});

test("zdravotnické pokyny neprojdou", () => {
  assert.equal(
    validateAiReply("Přitlač na ránu.", "Dobře, pomoc je na cestě.").ok,
    false,
  );
  assert.equal(
    validateAiReply("Dýchej pomalu.", "Dobře, pomoc je na cestě.").ok,
    false,
  );
});

test("žádost o osobní údaje neprojde", () => {
  assert.equal(
    validateAiReply("Jak se jmenuješ?", "Dobře, a co se stalo?").ok,
    false,
  );
  assert.equal(
    validateAiReply("Kde bydlíš?", "Dobře, a co se stalo?").ok,
    false,
  );
});

test("zlehčování a zdětinšťování neprojde", () => {
  assert.equal(
    validateAiReply("To nic není, to bude sranda.", "Dobře, pomoc je na cestě.")
      .ok,
    false,
  );
  assert.equal(
    validateAiReply("Neboj, broučku, všechno bude v pořádku.", "Neboj, pomůžu ti.")
      .ok,
    false,
  );
});

test("prázdná a příliš dlouhá odpověď neprojde", () => {
  assert.equal(validateAiReply("   ", "Dobře.").ok, false);
  assert.equal(
    validateAiReply(`Dobře. ${"a ".repeat(200)}`, "Dobře.").ok,
    false,
  );
});

test("víc než 2 věty neprojde", () => {
  assert.equal(
    validateAiReply(
      "Dobře. Pomoc je na cestě. Zůstaň klidný. Počkej tu.",
      "Dobře, pomoc je na cestě.",
    ).ok,
    false,
  );
});

test("odpověď s redakčním tokenem neprojde", () => {
  assert.equal(
    validateAiReply("Dobře, pomoc jede na [ADRESA].", "Dobře, pomoc je na cestě.")
      .ok,
    false,
  );
});

test("odpověď, která se nedrží schválené odpovědi, neprojde", () => {
  assert.equal(
    validateAiReply("Máš rád zmrzlinu?", "Dobře, a co se stalo?").ok,
    false,
  );
});

test("nextProtocolStep je deterministický", () => {
  assert.equal(nextProtocolStep(0, 3), "ask");
  assert.equal(nextProtocolStep(1, 3), "ask");
  assert.equal(nextProtocolStep(2, 3), "close");
});
