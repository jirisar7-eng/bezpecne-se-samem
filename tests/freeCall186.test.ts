import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildFreeCallSystemPrompt } from "../src/lib/freeCall";
import { validateFreeCallReply } from "../src/lib/aiSafety";
import { DISPATCHER_TOPICS, DISPATCHER_REVIEW_TOPIC_IDS } from "../src/lib/dispatcherDb";
import { SCENARIOS } from "../src/data/scenarios";
import { PERSONAS } from "../src/lib/personas";

/**
 * Volný hovor jako hlavní režim + databáze dispečera (1.18.6).
 *
 * Část A návrhu: 14 témat D01–D14, každé pozdrav + 1 úvodní
 * otázka + 8 doptávacích otázek + 5 modelových reakcí. Všech 70
 * reakcí musí projít validátorem validateFreeCallReply jako ok:true
 * (3 reakce z návrhu se musely přeformulovat — viz dispatcherDb.ts).
 * Část B: všech 90 odpovědí dispečera v nových krocích scénářů
 * musí projít stejným validátorem (3 odpovědi se přeformulovaly).
 * Validátor se neměnil.
 */

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

test("1.18.6 databáze: 14 témat, každé 1 úvodní + 8 doptávacích otázek + 5 reakcí", () => {
  assert.equal(DISPATCHER_TOPICS.length, 14);
  assert.deepEqual(
    DISPATCHER_TOPICS.map((t) => t.id),
    ["D01", "D02", "D03", "D04", "D05", "D06", "D07", "D08", "D09", "D10", "D11", "D12", "D13", "D14"],
  );
  let questions = 0;
  let reactions = 0;
  for (const t of DISPATCHER_TOPICS) {
    assert.ok(t.greeting.length > 0, `${t.id}: chybí pozdrav`);
    assert.ok(t.openingQuestion.length > 0, `${t.id}: chybí úvodní otázka`);
    assert.equal(t.followUpQuestions.length, 8, `${t.id}: nemá 8 doptávacích otázek`);
    assert.equal(t.reactions.length, 5, `${t.id}: nemá 5 modelových reakcí`);
    assert.ok(["112", "150", "155", "158"].includes(t.line), `${t.id}: neznámá linka ${t.line}`);
    assert.ok(t.persona.length > 0, `${t.id}: chybí osobnost`);
    questions += 1 + t.followUpQuestions.length;
    reactions += t.reactions.length;
  }
  assert.equal(questions, 126, `databáze nemá 126 otázek (má ${questions})`);
  assert.equal(reactions, 70, `databáze nemá 70 reakcí (má ${reactions})`);
});

test("1.18.6 databáze: 10 témat čeká na odborné schválení", () => {
  assert.deepEqual(DISPATCHER_REVIEW_TOPIC_IDS, [
    "D01", "D02", "D03", "D05", "D07", "D08", "D09", "D12", "D13", "D14",
  ]);
  for (const t of DISPATCHER_TOPICS) {
    assert.equal(t.needsReview, DISPATCHER_REVIEW_TOPIC_IDS.includes(t.id), `${t.id}: nesedí needsReview`);
  }
});

test("1.18.6 validátor: všech 70 modelových reakcí z části A projde jako ok:true", () => {
  let checked = 0;
  for (const t of DISPATCHER_TOPICS) {
    for (const r of t.reactions) {
      const check = validateFreeCallReply(r.reply);
      assert.ok(check.ok, `${t.id} („${r.child}"): reakce neprošla validátorem (${check.reason}): „${r.reply}"`);
      checked += 1;
    }
  }
  assert.equal(checked, 70);
});

test("1.18.24 repliky větvených scénářů: žádné zakázané sliby pomoci na cestě", () => {
  // Původní část B (90 odpovědí nových kroků 1.18.6) nahradil
  // větvený model 1.18.24. Repliky scénářového dispečera nejsou
  // volný hovor, ale nesmí slibovat pomoc na cestě ani volat
  // někomu doopravdy — hlídá scenarioValidator nad všemi uzly.
  let nodes = 0;
  let replies = 0;
  for (const s of SCENARIOS) {
    for (const node of Object.values(s.nodes ?? {})) {
      nodes += 1;
      for (const o of node.options) {
        replies += 1;
        assert.ok(!/už\s+jed(e|ou)/i.test(o.reply), `${s.id}/${node.id}: „už jede/jedou"`);
        assert.ok(!/zavolá(m|me)\b/i.test(o.reply), `${s.id}/${node.id}: „zavolám/zavoláme"`);
      }
    }
  }
  assert.equal(nodes, 23 * 12, `uzlů grafů je ${nodes}`);
  assert.equal(replies, 23 * 12 * 3, `replik je ${replies}`);
});

test("1.18.6 prompt: systémový prompt volného hovoru nese databázi a pořadí protokolu", () => {
  const prompt = buildFreeCallSystemPrompt(PERSONAS.operator112);
  assert.ok(prompt.includes("VOLNÝ hovor"), "prompt: není označený jako volný");
  assert.ok(prompt.includes("Operátor Sam"), "prompt: chybí Operátor Sam");
  assert.ok(prompt.includes("Jen trénink"), "prompt: chybí jen trénink");
  assert.ok(prompt.includes("Nikdy netvrď, že pomoc je na cestě"), "prompt: chybí zákaz simulace pomoci na cestě");
  assert.ok(prompt.includes("Neptej se na jméno, telefon ani e-mail"), "prompt: chybí zákaz osobních údajů");
  assert.ok(
    prompt.includes("Nikdy nedávej zdravotnické pokyny ani postupy první pomoci"),
    "prompt: chybí zákaz zdravotnických pokynů",
  );
  // Pořadí protokolu.
  assert.ok(prompt.includes("co se stalo, pak kde, pak kdo"), "prompt: chybí pořadí protokolu");
  assert.ok(prompt.includes("zůstaň na lince"), "prompt: chybí závěr protokolu");
  // Celá databáze: všechna témata, všechny úvodní otázky a všechny reakce.
  for (const t of DISPATCHER_TOPICS) {
    assert.ok(prompt.includes(t.title), `prompt: chybí téma ${t.id} ${t.title}`);
    assert.ok(prompt.includes(t.openingQuestion), `prompt: chybí úvodní otázka ${t.id}`);
    for (const q of t.followUpQuestions) {
      assert.ok(prompt.includes(q), `prompt: chybí otázka ${t.id}: „${q}"`);
    }
    for (const r of t.reactions) {
      assert.ok(prompt.includes(r.reply), `prompt: chybí reakce ${t.id}: „${r.reply}"`);
    }
  }
});

test("1.20.0 domov: pokračování učení první, bezpečnostní trénink pod ním", () => {
  const home = read("src/components/HomeScreen.tsx");
  assert.ok(home.includes("Zavolat dispečerovi"), "domov: chybí hlavní karta Zavolat dispečerovi");
  assert.ok(home.includes("Trénink tísňových hovorů"), "domov: chybí dlaždice Trénink tísňových hovorů");
  assert.ok(
    home.indexOf('aria-label="Bezpečí a pomoc"') < home.indexOf("Trénink tísňových hovorů") && home.indexOf("Trénink tísňových hovorů") < home.indexOf("Zavolat dispečerovi") && home.indexOf("Zavolat dispečerovi") < home.indexOf('aria-label="Pokračovat v učení"'),
    "domov: nové pořadí pokračování/situace/volný hovor nedrží",
  );
  assert.ok(home.includes("onFreeCall"), "domov: hlavní karta nevede na volný hovor");
  assert.ok(home.includes("aiReady"), "domov: karta neřeší zapnutou AI");
  assert.ok(home.includes("aiHint"), "domov: bez AI chybí přesný důvod (aiHint)");
  const app = read("src/App.tsx");
  const homeStart = app.indexOf("<HomeScreen");
  const homeBlock = app.slice(homeStart, app.indexOf("/>", homeStart));
  assert.ok(homeBlock.includes("onFreeCall"), "App: domov není napojený na volný hovor");
  assert.ok(homeBlock.includes("aiReady"), "App: domov nedostává stav AI");
  assert.ok(homeBlock.includes('onAiSettings'), "App: domov bez AI nevede do nastavení AI");
  assert.ok(homeBlock.includes('onTrain={() => setScreen({ name: "train" })'), "App: scénáře nevedou na seznam situací");
});

/** Otázky 30 nových kroků z části B, po scénářích (pořadí: za krok 1, 2, 3). */
