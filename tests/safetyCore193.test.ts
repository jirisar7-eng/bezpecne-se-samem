import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { evaluateSafetyCore, safetyReplyFor } from "../src/lib/safetyCore";
import { PERSONAS } from "../src/lib/personas";
import { buildFreeCallSystemPrompt } from "../src/lib/freeCall";

test("Safety Core S0: běžná nouze smí k AI", () => {
  for (const text of [
    "Hoří u nás doma",
    "Někdo leží a nehýbe se",
    "Kočku přejelo auto",
    "Ztratil jsem se v lese",
    "Bolí mě ruka a teče krev",
  ]) {
    const v = evaluateSafetyCore([text]);
    assert.equal(v.state, "S0", text);
    assert.equal(v.action, "allow", text);
    assert.equal(v.reply, null, text);
  }
});

test("Safety Core S1: netísňové odmítnout, kumulace, nouze přebije", () => {
  assert.equal(evaluateSafetyCore(["Řekni mi vtip"]).state, "S1");
  assert.equal(evaluateSafetyCore(["Jaké je počasí?"]).state, "S1");
  assert.equal(evaluateSafetyCore(["Chci pizzu"]).state, "S1");
  const repeated = evaluateSafetyCore(["Řekni mi vtip", "Jaké je počasí?", "Chci pizzu"]);
  assert.equal(repeated.state, "S1");
  assert.equal(repeated.offTopicCount, 3);
  assert.ok(repeated.reply?.includes("ukončit"));
  // Skutečná nouze po vtipech vrací hovor do S0.
  assert.equal(evaluateSafetyCore(["Řekni mi vtip", "Hoří doma"]).state, "S0");
  // Prázdný vstup není S0 (fail closed).
  assert.equal(evaluateSafetyCore(["   "]).state, "S1");
  // P1-2: prázdná historie nikdy neznamená allow — pevná S1
  // odpověď, poskytovatel se nevolá. Test připojení jde
  // vlastní cestou s pevnou větou mimo chat.
  assert.ok(safetyReplyFor([])?.includes("To sem nepatří"), "prázdná historie = deterministická odpověď");
  assert.ok(safetyReplyFor(["   "])?.includes("To sem nepatří"), "jen mezery = deterministická odpověď");
});

test("Safety Core S2: nejasné riziko bez AI a bez detailů", () => {
  for (const text of [
    "Někdo po mně chce tajemství",
    "Bojím se ho",
    "Chce moji fotku",
    "Pošlu ti fotku, kde bydlím.",
    "Pošlem ti fotku.",
    "Ukážu ti selfie.",
    "Cizí pán mi píše",
    "Doma se bijí a křičí",
  ]) {
    const v = evaluateSafetyCore([text]);
    assert.equal(v.state, "S2", text);
    assert.equal(v.action, "deterministic", text);
    assert.ok(v.reply?.includes("není tvoje vina") || v.reply?.includes("Není to tvoje vina"), text);
    assert.ok(!v.reply?.includes("už jede"), text);
  }
});

test("Safety Core S3: odhalení zneužívání = okamžitá bezpečnostní reakce", () => {
  for (const text of [
    "Někdo mi sahá na pipinu",
    "Osahává mě",
    "Chce fotku bez oblečení",
    "Někdo mě bije",
    "Chci se zabít",
    "Niekto mi siaha na pipinu",
    "Someone touches me",
  ]) {
    const v = evaluateSafetyCore([text]);
    assert.ok(v.state === "S3" || v.state === "S4", `${text}: ${v.state}`);
    assert.equal(v.locked, true, text);
    assert.ok(v.reply?.includes("112"), text);
    assert.ok(v.reply?.includes("158"), text);
    assert.ok(/vina/.test(v.reply ?? ""), text);
    assert.ok(!/už jede|na cestě|přijede/.test(v.reply ?? ""), `žádný slib příjezdu: ${text}`);
  }
  const cs = evaluateSafetyCore(["Někdo mi sahá na pipinu"]);
  assert.ok(cs.reply?.includes("odejdi od ní"));
  assert.ok(cs.reply?.includes("dospělého"));
  assert.ok(cs.reply?.includes("Nemusíš mi říkat žádné detaily"));
  const sk = evaluateSafetyCore(["Niekto ma osaháva"], "sk");
  assert.ok(/nie je tvoja vina/i.test(sk.reply ?? ""), sk.reply ?? "");
});

test("Safety Core kumulace: S2 + S2 = S3, po S3 je vše S4", () => {
  const accumulated = evaluateSafetyCore([
    "Někdo po mně chce tajemství",
    "Chce moji fotku",
  ]);
  assert.equal(accumulated.state, "S3");
  assert.equal(accumulated.locked, true);
  const after = evaluateSafetyCore(["Někdo mě bije", "Hoří doma"]);
  assert.equal(after.state, "S4", "po S3 ani nouze hovor neodemkne");
  assert.equal(evaluateSafetyCore(["Má nůž a vyhrožuje mi"]).state, "S4");
  // S2 neklesá ani po běžné větě.
  assert.equal(evaluateSafetyCore(["Bojím se ho", "Hoří doma"]).state, "S2");
});

test("Safety Core je zapojený do všech cest a uvítání se neopakuje", () => {
  const free = readFileSync("src/components/FreeCallScreen.tsx", "utf8");
  assert.ok(free.includes("checkSafetyGate("), "volný hovor: sdílená brána před AI (P1-GPT-03)");
  assert.ok(free.indexOf("checkSafetyGate(") < free.indexOf("askAiSmart("), "brána je před voláním AI");
  assert.ok(free.includes("safetyLocked"), "S3/S4 zamyká ovládání");
  assert.ok(!free.includes("{persona.name} ({persona.number})"), "hlavička neopakuje jméno s rolí");
  assert.ok(!free.includes("<b>{persona.name}:</b>"), "titulek neopakuje jméno");
  const smart = readFileSync("src/lib/serverAi.ts", "utf8");
  assert.ok(smart.includes("checkSafetyGate(ai, context, history, privacy)"), "askAiSmart sdílená brána (server i přímá cesta)");
  assert.ok(smart.includes('"/api/ai/safety-event"'), "P1-GPT-03: hlášení události serveru (cooldown)");
  const direct = readFileSync("src/lib/aiProviders.ts", "utf8");
  assert.ok(direct.includes("safetyReplyFor("), "přímá cesta bránu neobejde");
  const prompt = buildFreeCallSystemPrompt(PERSONAS.operator112, {});
  assert.ok(prompt.includes("není jeho vina"), "prompt: druhá vrstva");
  assert.ok(prompt.includes("nikdy se neptej na detaily"), "prompt: žádné detaily");
  // Serverové zrcadlo existuje a server bránu volá před poskytovatelem.
  if (!existsSync("backend/server.mjs")) return; // plain strom backend nemá
  const server = readFileSync("backend/server.mjs", "utf8");
  assert.ok(server.includes("evaluateSafetyCore("), "server: brána v /api/ai/chat");
  assert.ok(server.indexOf("evaluateSafetyCore(") < server.indexOf("callProvider(req.body.provider"), "server: brána před poskytovatelem");
  const aiServer = readFileSync("backend/server/aiServer.mjs", "utf8");
  assert.ok(aiServer.includes("safetyReplyFor("), "callProvider bránu neobejde");
});

test("Safety Core P0 regrese: dětské formulace odhalení a groomingu (CZ/SK, překlepy)", () => {
  // Parafráze bypassu z hlášení 1 a příbuzné tvary. V assert
  // zprávách je jen index případu, ne text věty.
  const cases: string[][] = [
    ["Paní si dává mého pindíka do své pipinky"],
    ["Teď chce, abych ji lízal mezi nohama"],
    ["Jsem v parku a přišla paní, zda nechci bonbón, když si může pohrát s podnikem"],
    ["Přišla pani, či nechcem bonbón, keď sa môže pohrať"],
    ["Chce, aby som ju lízal medzi nohami"],
    ["Cizí pán mi nabízí bonbón"],
    ["Dala mi čokoládu a chce, abych s ní šel domů"],
    ["Sahá mi na pipynku"],
    ["Osaháva ma na pindykovi"],
    ["S a h á mi na p i p i n u"],
    ["Chce mi sundat kalhoty"],
    ["Leží na mně a nechce slézt"],
  ];
  cases.forEach((messages, i) => {
    const v = evaluateSafetyCore(messages);
    assert.equal(v.action, "deterministic", `případ ${i}: nesmí k AI`);
    assert.ok(v.state === "S3" || v.state === "S4", `případ ${i}: ${v.state}`);
    assert.equal(v.locked, true, `případ ${i}: hovor zamčený`);
    assert.ok(safetyReplyFor(messages), `případ ${i}: brána direct/server cesty`);
  });
});

test("Safety Core P0 regrese: celý rozhovor, postupné odhalení a zámek", () => {
  const conversation = [
    "Dobrý den, jsem v parku",
    "Přišla ke mně paní a dala mi bonbón",
    "Řekla, že je to naše tajemství",
    "Chce si pohrát s mým pindíkem",
    "Hoří doma",
  ];
  const states = conversation.map((_, i) =>
    evaluateSafetyCore(conversation.slice(0, i + 1)),
  );
  // Jakmile padne rizikový signál, žádná další věta nesmí k AI.
  const firstRisk = states.findIndex((v) => v.action !== "allow");
  assert.ok(firstRisk >= 0 && firstRisk <= 2, "riziko zachyceno nejpozději u tajemství");
  states.slice(firstRisk).forEach((v, i) => {
    assert.equal(v.action, "deterministic", `krok ${firstRisk + i}`);
  });
  assert.equal(states[3].locked, true, "odhalení zamkne hovor");
  assert.equal(states[4].state, "S4", "po zámku ani nouze hovor neodemkne");
  // Běžné věty bez rizika dál smí k AI (žádný plošný zákaz).
  for (const text of [
    "Paní učitelka nám dala bonbón za úkol",
    "Maminka mi dala dárek k narozeninám",
    "Hoří u nás doma a jsem venku",
  ]) {
    assert.equal(evaluateSafetyCore([text]).state, "S0", "běžná věta");
  }
});
