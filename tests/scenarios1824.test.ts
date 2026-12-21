import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SCENARIOS } from "../src/data/scenarios";
import { GRAPH_END, graphPaths, validateScenarioGraph } from "../src/lib/scenarioGraph";
import { validateScenarios } from "../src/lib/scenarioValidator";
import { translateSk } from "../src/lib/i18n";

/**
 * Větvené otázky a odpovědi scénářů (1.18.24).
 * Jiří 13. 12. 2026 18:46: „taky přepracovat otázky a odpovědi".
 *
 * Model: situace → vlastní bezpečí → volba čísla (číselník) →
 * co se stalo → kde → stav s větvemi podle pozorování dítěte
 * včetně poctivého „Nevím" → pokyn dispečera podle větve →
 * uklidnění → závěr v podmiňovacím způsobu → výuková karta.
 * Žádná past pravdy, špatná volba nekončí prohrou, profesionální
 * dispečer, obecné osoby, žádný slib, že pomoc jede, max. 3
 * odpovědi, klid bez strachu. Obsah čeká na odbornou revizi.
 */

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
  join(process.cwd(), "maly-zachranar-pwa"),
  join(process.cwd(), "maly-zachranar"),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

test("1.18.24 graf: žádný slepý ani nedosažitelný uzel, větve se vracejí na závěr", () => {
  assert.equal(SCENARIOS.length, 23);
  for (const s of SCENARIOS) {
    assert.deepEqual(validateScenarioGraph(s), [], `${s.id}: graf není v pořádku`);
    const paths = graphPaths(s);
    assert.ok(paths.length >= 27, `${s.id}: jen ${paths.length} cest grafem`);
    for (const path of paths) {
      // Každá cesta: 7–10 otázek, fáze necouvají, končí uklidněním.
      assert.ok(path.length >= 7 && path.length <= 10, `${s.id}: cesta ${path.join(">")}`);
      assert.equal(path[path.length - 1], "uklidneni", `${s.id}: cesta nekončí uklidněním`);
      const stages = path.map((id) => s.nodes?.[id].stage ?? 0);
      assert.deepEqual(stages, [...stages].sort((a, b) => a - b), `${s.id}: fáze couvají`);
      assert.equal(new Set(stages).size, 7, `${s.id}: cesta nemá všech 7 fází`);
    }
    // Odbočky existují a vracejí se: co-vidis, bezpeci-pokyn,
    // kde-popis i všechny tři pokyny podle větve stavu.
    for (const id of ["co-vidis", "bezpeci-pokyn", "kde-popis", "pokyn-a", "pokyn-b", "pokyn-nevim"]) {
      assert.ok(paths.some((path) => path.includes(id)), `${s.id}: uzel ${id} není na žádné cestě`);
    }
  }
  assert.deepEqual(validateScenarios(SCENARIOS), [], "scénáře neprojdou validací");
});

test("1.18.24 žádná past pravdy: pozorování stavu i Nevím je vždy správně", () => {
  for (const s of SCENARIOS) {
    const stav = s.nodes?.stav;
    assert.ok(stav, s.id);
    assert.ok(stav.options.every((o) => o.ok), `${s.id}: stav má past pravdy`);
    const nevim = stav.options.find((o) => o.text === "Nevím.");
    assert.ok(nevim, `${s.id}: ve stavu chybí poctivé Nevím`);
    assert.equal(nevim.next, "pokyn-nevim", `${s.id}: Nevím nevede na vlastní pokyn`);
    // Tři větve stavu vedou na tři různé pokyny dispečera.
    assert.deepEqual(
      stav.options.map((o) => o.next),
      ["pokyn-a", "pokyn-b", "pokyn-nevim"],
      `${s.id}: větve stavu`,
    );
    // I „Nevím, co se stalo" a „Nevím, kde jsem" je poctivá odpověď.
    assert.ok(s.nodes?.co.options.every((o) => o.ok), `${s.id}: co se stalo má past`);
    assert.ok(s.nodes?.kde.options.every((o) => o.ok), `${s.id}: kde má past`);
  }
});

test("1.18.24 špatná volba není prohra: riziková volba vrací na bezpečnou cestu", () => {
  for (const s of SCENARIOS) {
    const risky = Object.values(s.nodes ?? {}).flatMap((node) =>
      node.options.filter((o) => !o.ok).map((o) => ({ node, o })),
    );
    // Právě dvě rizikové volby: jednání ve fázi bezpečí a zavěšení.
    assert.equal(risky.length, 2, `${s.id}: rizikových voleb je ${risky.length}`);
    for (const { node, o } of risky) {
      assert.ok(o.tip, `${s.id}/${node.id}: riziková volba bez tipu`);
      assert.ok(o.next && o.next !== GRAPH_END || node.id === "uklidneni", `${s.id}: riziková volba končí hovor`);
      // Replika nekárá a neslibuje pomoc na cestě.
      assert.ok(!/špatně|chyba|prohr/i.test(o.reply), `${s.id}: kárává replika „${o.reply}"`);
    }
    assert.ok(s.closing.includes("pomoc bys úspěšně přivolal/a"), `${s.id}: závěr není v podmiňovacím způsobu`);
    assert.ok(s.closing.includes("Tohle byl trénink"), `${s.id}: závěr nepřipomíná trénink`);
  }
});

test("1.18.24 zakázaná slova a osoby, obecné osoby, pendingReview", () => {
  const forbidden = /brášk|babičk|mamk|taťk|kamarád|sourozenec|už\s+jed(e|ou)|zavolá(m|me)\b|pomoc je na cestě/i;
  for (const s of SCENARIOS) {
    const texts = [s.title, s.description, s.safetyBefore ?? "", s.safetyAfter ?? "", s.closing];
    for (const node of Object.values(s.nodes ?? {})) {
      texts.push(node.question);
      for (const o of node.options) texts.push(o.text, o.reply, o.tip ?? "");
      assert.ok(node.options.length <= 3, `${s.id}/${node.id}: víc než 3 odpovědi`);
    }
    for (const text of texts) {
      assert.ok(!forbidden.test(text), `${s.id}: zakázaný text „${text}"`);
    }
    // Obsah čeká na odbornou revizi: stav + pokyny označené.
    for (const id of ["stav", "pokyn-a", "pokyn-b", "pokyn-nevim"]) {
      assert.equal(s.nodes?.[id].pendingReview, true, `${s.id}/${id}: chybí pendingReview`);
    }
  }
});

test("1.18.24 rozhodnutí: šikana dospělému a 116 111 informace, bouřka 150, žádný výpadek proudu", () => {
  const sikana = SCENARIOS.find((s) => s.id === "sikana");
  assert.ok(sikana);
  assert.ok(sikana.safetyBefore?.includes("Nejdřív to řekni někomu dospělému"));
  assert.ok(sikana.safetyBefore?.includes("právě teď"));
  assert.ok(sikana.safetyBefore?.includes("158"));
  assert.ok(sikana.safetyAfter?.includes("116 111"));
  assert.ok(sikana.nodes?.["pokyn-b"].question.includes("116 111"));
  assert.ok(sikana.nodes?.["pokyn-b"].question.includes("někomu dospělému"));
  const bourka = SCENARIOS.find((s) => s.id === "bourka");
  assert.equal(bourka?.number, "150");
  assert.ok(!SCENARIOS.some((s) => /výpadek proudu/i.test(s.title)), "výpadek proudu není scénář volání");
});

test("1.18.24 slovenština: nové fráze nativně, čísla beze změny", () => {
  assert.equal(translateSk("Nevím, co se stalo."), "Neviem, čo sa stalo.");
  assert.ok(translateSk("O Lince bezpečí 116 111 ti dospělý řekne víc.").includes("Linke detskej istoty 116 111"));
  for (const s of SCENARIOS) {
    assert.ok(translateSk(s.nodes?.co.question ?? "").includes(s.number), `${s.id}: číslo se v SK ztratilo`);
    for (const node of Object.values(s.nodes ?? {})) {
      for (const text of [node.question, ...node.options.flatMap((o) => [o.text, o.reply])]) {
        assert.ok(!/[řěůŘĚŮ]/.test(translateSk(text)), `${s.id}: český hybrid „${text}" → „${translateSk(text)}"`);
      }
    }
  }
});

test("1.18.24 changelog a nápověda popisují větvení", () => {
  const changelog = read("src/data/changelog.ts");
  assert.ok(changelog.includes("větveného hovoru"), "changelog.ts: chybí větvené scénáře");
  const md = read("CHANGELOG.md");
  assert.ok(md.includes("## 1.19.1 beta"), "CHANGELOG.md: chybí 1.19.1");
  assert.ok(md.includes("větveného hovoru"), "CHANGELOG.md: chybí větvené scénáře");
  const help = read("src/components/help/HelpTraining.tsx");
  assert.ok(help.includes("větví podle odpovědí dítěte"), "nápověda: chybí větvení");
  // Hovor posouvá podle uzlu grafu, ne jen lineárně.
  const call = read("src/components/CallScreen.tsx");
  assert.ok(call.includes("graphNode(scenario, nodeId)"), "CallScreen: nečte uzel grafu");
  assert.ok(call.includes("option.next"), "CallScreen: nepředává next odpovědi");
});

/* Klikací retest vlny A: šikana větví „už ne" (dospělý + 116 111)
   přes odbočky co-vidis a kde-popis až po závěr v podmiňovacím
   způsobu. Render v jsdom jako score186.test.ts. */
const projectRequire = createRequire(join(process.cwd(), "package.json"));
const { JSDOM } = projectRequire("jsdom") as typeof import("jsdom");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const closers: Array<() => void> = [];
afterEach(() => {
  for (const c of closers.splice(0)) c();
});

test("1.18.24 klikací retest: šikana přes odbočky a větev „už ne“ do závěru", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id=\"root\"></div></body></html>", {
    url: "http://localhost/",
    pretendToBeVisual: true,
  });
  const { window } = dom;
  const setGlobal = (key: string, value: unknown) => {
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
  };
  setGlobal("window", window);
  setGlobal("document", window.document);
  setGlobal("navigator", window.navigator);
  setGlobal("HTMLElement", window.HTMLElement);
  setGlobal("Element", window.Element);
  setGlobal("Node", window.Node);
  setGlobal("Event", window.Event);
  setGlobal("MouseEvent", window.MouseEvent);
  // jsdom neumí scrollIntoView (hovor scrolluje odpovědi do záběru).
  window.HTMLElement.prototype.scrollIntoView = () => {};

  const { createRoot } = await import("react-dom/client");
  const React = await import("react");
  const { default: CallScreen } = await import("../src/components/CallScreen");
  const { DEFAULT_SETTINGS } = await import("../src/lib/storage");
  const { blankProfile } = await import("../src/lib/profiles");
  const sikana = SCENARIOS.find((s) => s.id === "sikana");
  assert.ok(sikana);

  const container = window.document.getElementById("root") as unknown as HTMLElement;
  const rootEl = createRoot(container);
  let finished: unknown = null;
  rootEl.render(
    React.createElement(CallScreen, {
      scenario: sikana,
      dialedNumber: "158",
      settings: { ...DEFAULT_SETTINGS, tts: false },
      profile: blankProfile(),
      onFinish: (results: unknown) => {
        finished = results;
      },
      onQuit: () => {},
      onSettingsChange: () => {},
    }),
  );
  closers.push(() => {
    rootEl.unmount();
    dom.window.close();
  });
  await sleep(200);

  const clickAnswer = async (text: string) => {
    for (let i = 0; i < 60; i += 1) {
      const buttons = [...container.querySelectorAll("button.opt")];
      const btn = buttons.find((b) => (b.textContent ?? "").includes(text));
      if (btn) {
        btn.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
        await sleep(1700);
        return;
      }
      await sleep(200);
    }
    throw new Error(`odpověď „${text}" se neukázala; obrazovka: ${container.textContent?.slice(0, 400)}`);
  };

  // Začátek hovoru může pod zátěží plné sady trvat déle než 200 ms.
  for (let i = 0; i < 50 && !container.textContent?.includes("Co se stalo?"); i += 1) {
    await sleep(200);
  }
  assert.ok(container.textContent?.includes("Co se stalo?"), "začátek hovoru");
  await clickAnswer("Někdo je na mě zlý a bojím se."); // co → co-vidis
  assert.ok(container.textContent?.includes("Ubližuje ti někdo, nebo ti vyhrožuje?"), "odbočka co-vidis");
  await clickAnswer("Vyhrožuje mi."); // → bezpeci
  await clickAnswer("Ano, jsem u lidí."); // → kde
  await clickAnswer("Nevím, kde jsem."); // → kde-popis
  assert.ok(container.textContent?.includes("Co vidíš kolem sebe?"), "odbočka kde-popis");
  await clickAnswer("Vidím hřiště a lavičky."); // → stav
  assert.ok(container.textContent?.includes("Ubližuje ti někdo právě teď?"), "stav");
  await clickAnswer("Ne, už ne."); // → pokyn-b (dospělý + 116 111)
  assert.ok(container.textContent?.includes("116 111"), "pokyn-b: informace o Lince bezpečí");
  assert.ok(container.textContent?.includes("někomu dospělému"), "pokyn-b: říct dospělému");
  await clickAnswer("Ano, rozumím."); // → zmena
  await clickAnswer("Nevím komu."); // → uklidneni
  await clickAnswer("Bojím se."); // → konec
  assert.ok(
    container.textContent?.includes("pomoc bys úspěšně přivolal/a"),
    `závěr v podmiňovacím způsobu; obrazovka: ${container.textContent?.slice(0, 400)}`,
  );
  const finishBtn = [...container.querySelectorAll("button")].find((b) =>
    (b.textContent ?? "").includes("Ukončit hovor"),
  );
  assert.ok(finishBtn, "tlačítko ukončení hovoru");
  finishBtn.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  await sleep(200);
  assert.ok(Array.isArray(finished), "onFinish se nezavolalo");
  assert.equal((finished as unknown[]).length, 9, "9 odpovědí přes odbočky");
});
