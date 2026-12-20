/**
 * AI Safety Guard — validace odpovědí AI dispečera a
 * deterministický protokol hovoru.
 *
 * P1-2 část C (14. 12. 2026, audit C-20261214-05): vlastní
 * vzory tu už nežijí. Kanonická validace je v
 * aiReplyValidator.ts — jeden zdroj pravdy pro klienta
 * i server (serverové zrcadlo backend/server/
 * aiReplyValidator.mjs). Před sjednocením byla klientská
 * validace volného hovoru slabší než serverová (chyběla
 * NEGATED_SAFETY a část zdravotnických pokynů), takže přímá
 * cesta s vlastním klíčem by pustila odpověď, kterou server
 * odmítne. Teď obě cesty dávají stejné verdikty (test parity).
 *
 * AI smí jen přirozeně přeformulovat předpřipravenou
 * schválenou odpověď (approvedReply), ve volném hovoru jen
 * uklidňovat, ptát se a vést dítě k podstatnému. Kdykoli
 * odpověď pravidlům nevyhoví, volající TIŠE použije
 * předpřipravený text — dítě nic nepozná. Tón je věcný,
 * klidný a profesionální jako u skutečného dispečera;
 * „neboj“ je povoleno.
 */

import {
  validateCanonicalReply,
  type AiReplyCheck,
} from "./aiReplyValidator";

export type { AiReplyCheck };
export {
  MAX_REPLY_LENGTH,
  MAX_SENTENCES,
  MAX_WORDS,
  // P1-GPT-01: kritická schválená odpověď se neparafrázuje —
  // volající ji vrátí deterministicky v přesném znění a AI
  // vůbec nevolá (CallScreen).
  hasCriticalInstruction,
  deterministicApprovedReply,
} from "./aiReplyValidator";

/**
 * Zvaliduje odpověď AI dispečera vůči schválené
 * předpřipravené odpovědi (scénářový režim). Bez
 * approvedReply platí pravidla volného hovoru.
 */
export function validateAiReply(
  reply: string,
  approvedReply?: string,
): AiReplyCheck {
  return validateCanonicalReply(reply, approvedReply);
}

/**
 * Zvaliduje odpověď AI ve VOLNÉM hovoru — bez schválené
 * předpřipravené odpovědi, protože volný režim žádný scénář
 * nemá. Stejná přísnost jako serverová validateServerReply
 * bez schválené odpovědi, vč. NEGATED_SAFETY („nevolej 112“,
 * „nemusíš volat“, „zavěs“) a zdravotnických pokynů.
 */
export function validateFreeCallReply(reply: string): AiReplyCheck {
  return validateCanonicalReply(reply);
}

/** Další krok deterministického protokolu hovoru: AI nerozhoduje o pořadí kroků. */
export type ProtocolStep = "ask" | "close";

export function nextProtocolStep(stepIndex: number, stepsLength: number): ProtocolStep {
  return stepIndex + 1 < stepsLength ? "ask" : "close";
}
