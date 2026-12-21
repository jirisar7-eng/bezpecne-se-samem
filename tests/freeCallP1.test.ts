/**
 * P1-1 (audit C-20261214-05): klient při vypnutém freeCall
 * nepoužije generativní odpověď pro slovenštinu ani vlastní
 * scénáře (deterministický připravený text, viditelně
 * vysvětlené) a odpověď serveru 403 feature_disabled tiše
 * neobchází přímou cestou s vlastním klíčem.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { aiRephraseAvailable } from "../src/lib/serverAi";

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [process.cwd(), join(here, "..")];
const root =
  candidates.find((c) => existsSync(join(c, "src/lib/serverAi.ts"))) ?? candidates[0];
const read = (p: string) => readFileSync(join(root, p), "utf8");

test("aiRephraseAvailable: jen vestavěný český scénář s platnou trojicí ID", () => {
  assert.equal(
    aiRephraseAvailable({ language: "cs", scenarioId: "alergie", stepId: "co", optionIndex: 0 }),
    true,
  );
  // Slovenština bez revidovaného katalogu → deterministický text.
  assert.equal(
    aiRephraseAvailable({ language: "sk", scenarioId: "alergie", stepId: "co", optionIndex: 0 }),
    false,
  );
  // Vlastní scénář / volný hovor ID neposílá → deterministický text.
  assert.equal(aiRephraseAvailable({ language: "cs" }), false);
  assert.equal(aiRephraseAvailable({ language: "cs", scenarioId: "vlastni" }), false);
  assert.equal(
    aiRephraseAvailable({ language: "cs", scenarioId: "alergie", stepId: "co" }),
    false,
  );
  assert.equal(aiRephraseAvailable(undefined), false);
});

test("askAiSmart: 403 feature_disabled se neobchází přímou cestou", () => {
  const serverAi = read("src/lib/serverAi.ts");
  assert.ok(serverAi.includes('code === "feature_disabled"'));
  assert.ok(serverAi.includes('code === "school_ai_disabled"'));
  // Brána je před dynamickým importem přímé cesty.
  const gate = serverAi.indexOf('code === "feature_disabled"');
  const direct = serverAi.indexOf('await import("./aiProviders")');
  assert.ok(gate > 0 && direct > gate, "feature_disabled musí throw před přímou cestou");
});

test("CallScreen: SK a vlastní scénáře deterministicky + viditelné vysvětlení", () => {
  const call = read("src/components/CallScreen.tsx");
  assert.ok(call.includes("aiRephraseAvailable(aiContext)"));
  assert.ok(call.includes("AI přeformulování je pro slovenštinu a vlastní scénáře dočasně vypnuté"));
  assert.ok(call.includes("AI preformulovanie je pre slovenčinu a vlastné scenáre dočasne vypnuté"));
  const settings = read("src/components/settings/ai/SettingsAiServer.tsx");
  assert.ok(settings.includes("server to vynucuje i pro"));
  assert.ok(settings.includes("slovenština a vlastní scénáře"));
});
