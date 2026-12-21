import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SCENARIOS } from "../src/data/scenarios";
import { validateScenarios } from "../src/lib/scenarioValidator";
import { shouldAutoSpeak } from "../src/lib/tts";
import { DEFAULT_SETTINGS } from "../src/lib/storage";
import { validateSettings } from "../src/lib/storageValidator";
import { FEAR_REPLY, FEAR_SENTENCE } from "../src/components/FearCard";
import { RESCUE_REPLY, RESCUE_SENTENCE } from "../src/components/RescueCard";

/**
 * Trénink podle návrhu 1.18.2 (E5, E6, E7 + hlas dispečera):
 * jen aktuální otázka, brzda „Bojím se", menu pod hamburgerem,
 * hlas zapnutý s přepínačem v hovoru, proužek 5 dílků, 3 odpovědi
 * v posledním kroku, odznak TRÉNINK. Pípnutí z 1.18.1 zůstává.
 */

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

// ---------- E5: jen aktuální otázka ----------

test("1.18.2 (E5): hovor ukazuje jen aktuální otázku — žádná historie chatu", () => {
  const call = read("src/components/CallScreen.tsx");
  assert.ok(!call.includes("messages.map"), "CallScreen: historie chatu (messages.map) se pořád vykresluje");
  assert.ok(call.includes("q-title"), "CallScreen: chybí velký nadpis otázky (.q-title)");
  assert.ok(call.includes("currentQuestion"), "CallScreen: chybí stav aktuální otázky");
  assert.ok(call.includes("lastDisp"), "CallScreen: chybí jedna bublina dispečera (lastDisp)");
  assert.ok(call.includes("Jen trénink"), "CallScreen: chybí odznak Jen trénink (1.18.23, jako na číselníku)");
  assert.ok(!call.includes("Hraje:"), "CallScreen: řádek „Hraje: <jméno>“ se má smazat");
  assert.ok(!call.includes("● Tréninkový hovor"), "CallScreen: starý řádek „● Tréninkový hovor“ má nahradit odznak");
  assert.ok(call.includes("Nezavěšuj první"), "CallScreen: bezpečnostní pravidlo „Nezavěšuj první“ musí zůstat");
  assert.ok(
    call.includes("Odpověz v klidu. Nezavěšuj první."),
    "CallScreen: chybí poznámka „Odpověz v klidu. Nezavěšuj první.“",
  );
  // Hlavička dispečera (varianta B 1.18.24): jméno jednou + odznak linky.
  assert.ok(call.includes("call-line-badge"), "CallScreen: chybí odznak linky");
});

test("1.18.2 (E5): bublina dispečera je bílá s linkou, radius 18/18/18/6; nadpis Nunito 900", () => {
  const css = read("src/styles.css");
  assert.ok(
    css.includes(".bubble.disp { background: var(--surface); border: 2px solid var(--border); border-radius: 18px 18px 18px 6px;"),
    "styles.css: bublina dispečera není bílá s 2px linkou a radiusem 18/18/18/6",
  );
  assert.ok(css.includes('.q-title { font-family: "Nunito"'), "styles.css: .q-title není Nunito");
  assert.ok(css.includes("font-weight: 900"), "styles.css: .q-title není Nunito 900");
  assert.ok(css.includes("text-align: center"), "styles.css: .q-title není centrovaný");
});

// ---------- E6: brzda „Bojím se" ----------

test("1.18.2 (E6): brzda „Bojím se“ má přesné texty podle rozhodnutí", () => {
  assert.equal(FEAR_SENTENCE, "Bojím se. Můžete mi prosím pomalu říct, co mám dělat?");
  assert.equal(FEAR_REPLY, "To je v pořádku, bát se můžeš. Zůstaň na lince, pomůžu ti krok za krokem.");
  const fear = read("src/components/FearCard.tsx");
  assert.ok(fear.includes("To je v pořádku, bát se můžeš."), "FearCard: chybí nadpis");
  assert.ok(
    fear.replace(/\s+/g, " ").includes("Zastav se. Nadechni se. Tohle je jen trénink, nic se doopravdy neděje. Jsi statečný/á, že trénuješ."),
    "FearCard: chybí uklidňující text",
  );
  assert.ok(fear.includes("Říct dispečerovi: „"), "FearCard: chybí tlačítko s větou pro dispečera");
  assert.ok(fear.includes("Zpátky k hovoru"), "FearCard: chybí „Zpátky k hovoru“");
  assert.ok(!fear.includes("😟") && !fear.includes("💛") && !fear.includes("🤔"), "FearCard: emoji do brzdy nepatří");
  const call = read("src/components/CallScreen.tsx");
  assert.ok(call.includes("FearCard"), "CallScreen: FearCard není zapojená");
  assert.ok(call.includes("Bojím se"), "CallScreen: chybí tlačítko „Bojím se“");
  assert.ok(call.includes("sayFearSentence"), "CallScreen: chybí odeslání věty „Bojím se“");
  // Použití brzdy se nepočítá jako chyba: krok se neposouvá, hvězdička se neubírá.
  assert.ok(call.includes("setShowFear(false)"), "CallScreen: brzda „Bojím se“ se nezavírá po odeslání");
});

test("1.18.2 (E6): karta „Nevím, co říct“ je bez emoji, věty se nemění", () => {
  assert.equal(RESCUE_SENTENCE, "Nevím, co se stalo, ale potřebuju pomoc.");
  assert.equal(RESCUE_REPLY, "To je v pořádku. Nemusíš to zvládnout dokonale. Řekni mi, co vidíš — pomůžu ti.");
  const rescue = read("src/components/RescueCard.tsx");
  assert.ok(!rescue.includes("😟"), "RescueCard: nadpis má pořád 😟");
  assert.ok(rescue.includes("To je v pořádku, nic se neděje."), "RescueCard: nadpis se změnil víc, než měl");
});

test("1.18.2 (E6): styl brzd podle mockupu — #FFF7E8 / #F0D48A / #6B4E00, radius 14", () => {
  const css = read("src/styles.css");
  assert.ok(css.includes("--brake-bg: #FFF7E8"), "styles.css: brzdy nemají pozadí #FFF7E8");
  assert.ok(css.includes("--brake-border: #F0D48A"), "styles.css: brzdy nemají linku #F0D48A");
  assert.ok(css.includes("--brake-ink: #6B4E00"), "styles.css: brzdy nemají text #6B4E00");
  assert.ok(css.includes(".brake-btn { background: var(--brake-bg);"), "styles.css: chybí .brake-btn");
  assert.ok(css.includes("border-radius: 14px"), "styles.css: brzdy nemají radius 14");
  assert.ok(css.includes(".rescue-card {\n  background: var(--brake-bg);"), "styles.css: karta brzdy nemá teplé barvy mockupu");
  const call = read("src/components/CallScreen.tsx");
  assert.ok(call.includes('className="brake-btn"'), "CallScreen: brzdy nepoužívají .brake-btn");
  assert.ok(call.includes('className="brake-row"'), "CallScreen: brzdy nejsou v řádku vedle sebe");
});

// ---------- E7: menu pod hamburgerem ----------

test("1.18.2 (E7): během tréninku je menu pod ikonou hamburgeru", () => {
  const app = read("src/App.tsx");
  assert.ok(app.includes("trainingNavOpen"), "App: chybí stav otevřeného menu během tréninku");
  assert.ok(app.includes("showTrainingNavToggle"), "App: chybí přepínač menu během tréninku");
  assert.ok(app.includes("Otevřít menu"), "App: hamburger nemá popisek „Otevřít menu“");
  assert.ok(app.includes("Zavřít menu"), "App: otevřené menu nemá „Zavřít menu“");
  assert.ok(app.includes("M4 7h16M4 12h16M4 17h16"), "App: hamburger není SVG se třemi čarami");
  assert.ok(app.includes('className="training-nav"'), "App: chybí kontejner menu během tréninku");
  assert.ok(app.includes('className="training-nav-toggle"'), "App: chybí tlačítko hamburgeru");
  // Menu se během tréninku ukazuje jen pod hamburgerem, ne celé rovnou.
  assert.ok(
    app.includes('screen.name === "dial" || screen.name === "call" || screen.name === "freeCall"'),
    "App: hamburger neplatí pro číselník + hovor + volný hovor",
  );
  const css = read("src/styles.css");
  assert.ok(css.includes(".training-nav { position: fixed;"), "styles.css: chybí .training-nav");
});

// ---------- Hlas dispečera ----------

test("1.18.2 (hlas): výchozí zapnuto, klidný režim hlas nevypíná", () => {
  assert.equal(DEFAULT_SETTINGS.tts, true);
  assert.equal(DEFAULT_SETTINGS.calmMode, true);
  assert.equal(shouldAutoSpeak(true, true), true);
  assert.equal(shouldAutoSpeak(true, false), true);
  assert.equal(shouldAutoSpeak(false, true), false);
});

test("1.18.2 (hlas): jednorázová migrace starých instalací na zapnuto", () => {
  // Stará instalace bez příznaku: uložené „vypnuto" byl jen výchozí stav → zapnuto.
  const migrated = validateSettings({ tts: false }, DEFAULT_SETTINGS);
  assert.equal(migrated.tts, true);
  assert.equal(migrated.ttsMigrated182, true);
  // Po migraci si uživatel hlas vypne a vypnutý zůstane — migrace se neopakuje.
  const off = validateSettings({ tts: false, ttsMigrated182: true }, DEFAULT_SETTINGS);
  assert.equal(off.tts, false);
  assert.equal(off.ttsMigrated182, true);
  // Zapnutý hlas s příznakem zůstane zapnutý.
  const on = validateSettings({ tts: true, ttsMigrated182: true }, DEFAULT_SETTINGS);
  assert.equal(on.tts, true);
});

test("1.18.2 (hlas): přepínač hlasu je přímo v hovoru a mění nastavení", () => {
  const toggle = read("src/components/VoiceToggle.tsx");
  assert.ok(toggle.includes("IconSound"), "VoiceToggle: chybí ikona reproduktoru (SVG)");
  assert.ok(toggle.includes("IconSoundOff"), "VoiceToggle: chybí ikona ztlumeného reproduktoru");
  assert.ok(toggle.includes("Hlas dispečera:"), "VoiceToggle: chybí slovní stav hlasu");
  assert.ok(toggle.includes("aria-pressed"), "VoiceToggle: chybí aria-pressed");
  for (const f of ["src/components/CallScreen.tsx", "src/components/FreeCallScreen.tsx"]) {
    const src = read(f);
    assert.ok(src.includes("VoiceToggle"), `${f}: chybí přepínač hlasu`);
    assert.ok(src.includes("onSettingsChange"), `${f}: přepínač nemění nastavení`);
    assert.ok(src.includes("toggleVoice"), `${f}: chybí handler přepínače`);
  }
  const app = read("src/App.tsx");
  assert.ok(app.includes("handleSettingsChange"), "App: chybí uložení nastavení z hovoru bez odchodu");
  assert.ok(app.includes("onSettingsChange={handleSettingsChange}"), "App: hovor není napojený na uložení nastavení");
});

test("1.18.2 (hlas): texty o klidném režimu už nelžou", () => {
  const sound = read("src/components/settings/SettingsSound.tsx");
  assert.ok(!sound.includes("dispečer nemluví sám"), "SettingsSound: klidný režim pořád slibuje ticho");
  assert.ok(!sound.includes('aria-label="Klidný režim"'), "SettingsSound: duplicitní klidný režim (QA FAIL 4)");
  assert.ok(sound.includes("Výchozí zapnuto: dispečer mluví sám"), "SettingsSound: chybí výchozí stav hlasu");
  const help = read("src/components/help/HelpTraining.tsx");
  assert.ok(help.includes("Hlas dispečera"), "HelpTraining: chybí kapitola o hlasu dispečera");
  assert.ok(help.includes("Klidný režim vypíná animace a hudbu na pozadí"), "HelpTraining: klidný režim a hlas nejsou vysvětlené");
  const parents = read("src/components/help/HelpParents.tsx");
  assert.ok(!parents.includes("automatické předčítání — u bublin"), "HelpParents: klidný režim pořád slibuje vypnutí předčítání");
  assert.ok(parents.includes("Na hlas dispečera nemá vliv"), "HelpParents: chybí pravda o klidném režimu a hlasu");
});

// ---------- Proužek kroků, odpovědi, pípnutí ----------

test("1.18.2 (od 1.18.6: 7 otázek): proužek kroků — vytočení + otázky, popisek „Krok X z 8 · nikam nespěcháme“", () => {
  const call = read("src/components/CallScreen.tsx");
  assert.ok(call.includes("call-progress"), "CallScreen: chybí proužek kroků");
  assert.ok(call.includes("totalSteps = scenario.steps.length + 1"), "CallScreen: proužek není vytočení + otázky");
  assert.ok(call.includes("Krok {currentStep} z {totalSteps}"), "CallScreen: chybí popisek „Krok X z 5 · nikam nespěcháme“");
  const css = read("src/styles.css");
  assert.ok(css.includes(".call-progress i.on { background: var(--blue); }"), "styles.css: hotový dílek není teal");
  assert.ok(css.includes(".call-progress i { height: 8px;"), "styles.css: dílky proužku nemají 8 px");
});

test("1.18.2: poslední krok každého z 23 scénářů má přesně 3 odpovědi", () => {
  assert.equal(SCENARIOS.length, 23);
  for (const s of SCENARIOS) {
    const last = s.steps[s.steps.length - 1];
    assert.equal(last.options.length, 3, `${s.id}: poslední krok nemá 3 odpovědi (má ${last.options.length})`);
    for (const o of last.options) {
      assert.ok(o.text.trim().length > 0, `${s.id}: prázdný text odpovědi`);
      assert.ok(o.reply.trim().length > 0, `${s.id}: prázdná replika dispečera`);
    }
  }
  assert.deepEqual(validateScenarios(SCENARIOS), [], "scénáře s 3. odpovědí neprojdou validací");
});

test("1.18.2: „✕ Ukončit trénink“ a odpovědi mají barvy z mockupu", () => {
  const css = read("src/styles.css");
  assert.ok(css.includes("--quit-border: #F3C4B4"), "styles.css: Ukončit trénink nemá linku #F3C4B4");
  assert.ok(css.includes("--quit-ink: #8F2F18"), "styles.css: Ukončit trénink nemá text #8F2F18");
  assert.ok(css.includes("--opt-border: #CFE3DB"), "styles.css: odpovědi nemají linku #CFE3DB");
  assert.ok(css.includes("border: 2.5px solid var(--control-border);"), "styles.css: odpovědi nemají linku 2,5 px (WCAG 1.4.11)");
});

test("1.18.2: pípnutí z 1.18.1 zůstává — číselník pípne před přechodem do nového hovoru", () => {
  const dialer = read("src/components/Dialer.tsx");
  assert.ok(dialer.includes('import { playDialBeep } from "../lib/beep"'), "Dialer: chybí import beep");
  const callBody = dialer.slice(dialer.indexOf("const call = ()"));
  assert.ok(callBody.includes("playDialBeep()"), "Dialer: call() nevolá playDialBeep()");
  assert.ok(
    callBody.indexOf("playDialBeep()") < callBody.indexOf("onCall(dialed, wrongNumberAttempts)"),
    "Dialer: pípnutí musí zaznít před onCall()",
  );
});
