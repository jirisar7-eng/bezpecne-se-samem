import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { APP_VERSION_LABEL } from "../src/data/changelog";

/**
 * Nálezy vizuální kontroly živého webu 1.18.6 — statické ověření
 * proti aktuálnímu kódu. Audit běžel na ZASTARALÉ verzi z cache
 * prohlížeče (service worker): viděl 6 scénářů místo 10, žádného
 * Sama, žádné spodní menu, větu „Hasiči už jedou“ a žádný PIN.
 * Většina jeho nálezů se v aktuálním kódu NEPOTVRDILA — tenhle
 * soubor zamyká skutečný stav, aby se nálezy ze staré cache
 * nevracely jako nové opravy.
 *
 * Běží přes `npm test` (run-tests.mjs bundluje esbuildem a pouští
 * `node --test`). Chování v prohlížeči nad skutečným buildem
 * ověřuje `scripts/jsdom-address-quiz.mjs`.
 */

const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

function allFiles(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(join(root as string, dir), { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) allFiles(p, out);
    else if (e.isFile() && e.name.endsWith(".ts")) out.push(p);
  }
  return out;
}

test("audit 1.18.6 (2a): „už jed“ není v žádném obsahu pro uživatele — jen meta-zmínka v changelogu", () => {
  const contentFiles = allFiles("src/data").filter((p) => !p.endsWith("src/data/changelog.ts"));
  const hits: string[] = [];
  for (const f of contentFiles) {
    if (read(f).includes("už jed")) hits.push(f);
  }
  assert.deepEqual(hits, [], `„už jed“ v datech scénářů: ${hits.join(", ")}`);
  // Jediný povolený výskyt: meta-zmínka v changelogu 1.18.0 o pravidle,
  // ne věta pro uživatele — tu neměnit.
  const changelog = read("src/data/changelog.ts");
  const count = changelog.split("už jede").length - 1;
  assert.equal(count, 1, `changelog: čekán právě 1 výskyt „už jede“ (meta-zmínka), je jich ${count}`);
  assert.ok(
    changelog.includes("pravidla o „už jede“"),
    "changelog: meta-zmínka o pravidle „už jede“ má jiný tvar než čekáno",
  );
});

test("audit 1.18.6 (2b): prázdný stav vlastních situací končí tečkou", () => {
  // Vlastní situace má jen PWA — plain web je nemá (tam test přeskočí).
  const p = "src/components/CustomList.tsx";
  if (!existsSync(join(root as string, p))) return;
  const src = read(p);
  assert.ok(
    src.includes("vašeho dítěte."),
    "CustomList: prázdný stav nekončí tečkou za „vašeho dítěte“",
  );
});

test("audit 1.18.6 (2c): klidný režim v nastavení nelže o zvuku", () => {
  const hub = read("src/components/SettingsScreen.tsx");
  assert.ok(!hub.includes("Méně zvuků"), "hub nastavení pořád tvrdí „Méně zvuků“ — klidný režim zvuky nemění");
  assert.ok(
    hub.includes("na hlas nemá vliv"),
    "hub nastavení: u klidného režimu chybí, že na hlas nemá vliv",
  );
  // QA FAIL 4: klidný režim je jen v Klid a vzhled, ne duplicitně
  // i ve Zvuku a hovoru.
  const sound = read("src/components/settings/SettingsSound.tsx");
  assert.ok(!sound.includes('aria-label="Klidný režim"'), "Zvuk a hovor: duplicitní přepínač klidného režimu");
});

test("audit 1.18.6 (2d): verze je vidět v nastavení, oddíl Aplikace", () => {
  assert.equal(APP_VERSION_LABEL, "1.20.10 beta");
  // Duplicity 14. 12. 2026: řádek verze žije ve Více, ne v nastavení.
  const more = read("src/components/MoreScreen.tsx");
  assert.ok(more.includes("Co je nového"), "Více: chybí řádek Co je nového");
  assert.ok(more.includes("value: APP_VERSION_LABEL"), "Více: řádek verze neukazuje APP_VERSION_LABEL");
  const hub = read("src/components/SettingsScreen.tsx");
  assert.ok(hub.includes("Aplikace"), "hub nastavení: chybí kategorie Aplikace");
  assert.ok(!hub.includes('title: "Co je nového"'), "hub nastavení: duplicita Co je nového");
  const app = read("src/App.tsx");
  assert.ok(app.includes('onChangelog={() => setScreen({ name: "changelog" })}'), "App: Více nedostává onChangelog");
});

test("audit 1.18.6 (1): hooky AddressQuiz jsou nad early returny (oprava 1.8.0)", () => {
  const src = read("src/components/AddressQuiz.tsx");
  const iMemo = src.indexOf("useMemo");
  const iEffect = src.indexOf("useEffect");
  const iEarly = src.indexOf("if (!hasAddress)");
  assert.ok(iMemo > 0 && iMemo < iEarly, "useMemo je až za early returnem — React error #310");
  assert.ok(iEffect > 0 && iEffect < iEarly, "useEffect je až za early returnem — React error #310");
});

test("audit 1.18.6 (2. průchod, bod 1): ScoreScreen předává jméno syrové, bez dvojité čárky", () => {
  const src = read("src/components/ScoreScreen.tsx");
  assert.ok(
    src.includes("scoreTitle(audience, settings.childName, stars)"),
    "ScoreScreen: jméno se do scoreTitle nepředává syrové",
  );
  assert.ok(
    !src.includes("`, ${settings.childName}`"),
    "ScoreScreen: jméno se pořád předformátuje s čárkou — dvojitá čárka v nadpisu",
  );
});

test("audit 1.18.6 (2. průchod, 2a): nadpis úvodu neopakuje slovo beta", () => {
  const intro = read("src/components/IntroScreen.tsx");
  assert.ok(intro.includes("Verze {APP_VERSION_LABEL}"), "IntroScreen: nadpis „Verze …“ chybí");
  assert.ok(!intro.includes("Beta verze {APP_VERSION_LABEL}"), "IntroScreen: nadpis pořád „Beta verze 1.18.6 beta“");
});

test("audit 1.18.6 (2. průchod, 2b): průvodce krok 1 — jednotná 2. osoba", () => {
  const steps = read("src/data/parentsGuideSteps.ts");
  assert.ok(
    steps.includes("Na obrazovce Profily přepnete, které dítě právě hraje."),
    "průvodce krok 1: opravená věta chybí",
  );
  assert.ok(!steps.includes("Kdo právě hraje, přepnete"), "průvodce krok 1: míchaná věta pořád v textu");
});

test("audit 1.18.6 (2. průchod, 2c): závěr Požáru a Cizince neopakuje větu z „Po hovoru“", () => {
  for (const [file, sentence] of [
    ["src/data/scenarios/pozar.ts", "Zůstaň venku, nechoď dovnitř a nech telefon zapnutý"],
    ["src/data/scenarios/cizinec.ts", "Neotvírej nikomu, koho neznáš, a nech telefon zapnutý"],
  ] as const) {
    const src = read(file);
    const closing = (src.match(/closing:\s*"([^"]*)"/) ?? [])[1] ?? "";
    const safetyAfter = (src.match(/safetyAfter:\s*"([^"]*)"/) ?? [])[1] ?? "";
    assert.ok(closing.length > 0, `${file}: closing nenačten`);
    assert.ok(!closing.includes(sentence), `${file}: closing pořád opakuje větu z „Po hovoru“`);
    assert.ok(safetyAfter.includes(sentence), `${file}: rada se ztratila i z „Po hovoru“ — má zůstat právě tam`);
    assert.ok(closing.includes("Tohle byl trénink."), `${file}: closing ztratil závěr tréninku`);
  }
});

test("audit 1.18.6 (2. průchod, 2d): zpětná vazba bez duplicit, nadpisy bez ✅/💡", () => {
  const skills = read("src/components/SkillsFeedback.tsx");
  assert.ok(skills.includes("<h3>Co se povedlo</h3>"), "SkillsFeedback: nadpis „Co se povedlo“ není holý nadpis");
  assert.ok(!skills.includes("✅ Co se povedlo"), "SkillsFeedback: nadpis pořád nese ✅");
  assert.ok(skills.includes("<h3>Na čem příště jemně zapracovat</h3>"), "SkillsFeedback: druhý nadpis není holý");
  const score = read("src/components/ScoreScreen.tsx");
  assert.ok(
    score.includes('r.skill !== "popsal-situaci"') && score.includes('r.skill !== "uvedl-adresu"'),
    "ScoreScreen: dovednosti z checklistu se pořád předávají do zpětné vazby",
  );
});

test("audit 1.18.6 (2. průchod, 2e): StepsBar jen v průběhu tréninku", () => {
  const app = read("src/App.tsx");
  assert.ok(
    app.includes('screen.name === "dial" || screen.name === "freeCall" || screen.name === "score"'),
    "App: StepsBar nemá podmínku na tréninkové obrazovky",
  );
  assert.ok(
    !app.includes("\n      <StepsBar active={activeStep} />"),
    "App: StepsBar se pořád vykresluje bez podmínky na každé obrazovce",
  );
});

test("audit 1.18.6 (2. průchod, 2f): bublina neopakuje otázku z nadpisu", () => {
  const call = read("src/components/CallScreen.tsx");
  assert.ok(
    call.includes("if (stepIndex === 0) setLastDisp(persona.intro);"),
    "CallScreen: bublina v kroku 0 nemá být uvítací otázka, ale jen představení",
  );
  assert.ok(!call.includes("setLastDisp(q)"), "CallScreen: bublina se pořád přepisuje otázkou");
  assert.ok(
    call.includes("const spoken = stepIndex === 0"),
    "CallScreen: mluvený text nemá sjednocenou podobu (představení + otázka / otázka)",
  );
});
