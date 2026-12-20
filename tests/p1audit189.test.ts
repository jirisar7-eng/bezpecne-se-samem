import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { APP_VERSION, APP_VERSION_LABEL, CHANGELOG } from "../src/data/changelog";
import { SCENARIOS } from "../src/data/scenarios/index";
import { SPOT_DANGER_SCENES } from "../src/data/spotDanger185";
import { spotChoices, spotImage } from "../src/data/spotDangerChoices";
import { optionOrder } from "../src/lib/optionOrder";
import { upsertSettingsIntoProfiles, profileToSettings, activeProfile } from "../src/lib/profiles";
import { DEFAULT_SETTINGS } from "../src/lib/storage";
import { isMiniPlayerVisible } from "../src/lib/music";
import { safetyTipForScenario } from "../src/data/safetyTeaching";
import type { ProfilesState } from "../src/types";

/**
 * Opravy 6 P1 z předreleaseového auditu 1.18.8 (verze 1.18.9).
 */

const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "package.json"))) ?? candidates[0];
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

test("1.18.9 verze a changelog", () => {
  assert.equal(APP_VERSION, "1.20.10");
  assert.equal(APP_VERSION_LABEL, "1.20.10 beta");
  assert.ok(CHANGELOG[0].version.startsWith("1.20.10"));
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.version, "1.20.10");
});

test("P1-1 uložení adresy nevytvoří druhý profil, tahák = aktivní profil", () => {
  const state: ProfilesState = {
    profiles: [
      { ...profileToSettingsProfile("p1", "Dítě") },
      { ...profileToSettingsProfile("p2", "Jiné") },
    ],
    activeId: "p1",
  };
  const next = upsertSettingsIntoProfiles(state, {
    ...DEFAULT_SETTINGS,
    childName: "Demo Dítě",
    street: "Demo ulice",
    houseNumber: "123",
    city: "Demo město",
  });
  assert.equal(next.profiles.length, 2, "nesmí vzniknout další profil");
  assert.equal(next.activeId, "p1");
  const active = activeProfile(next);
  assert.equal(active.name, "Demo Dítě");
  assert.equal(active.street, "Demo ulice");
  assert.equal(next.profiles[1].name, "Jiné", "druhý profil se nemění");
  const tahak = profileToSettings(active, DEFAULT_SETTINGS);
  assert.equal(tahak.childName, "Demo Dítě");
  assert.equal(tahak.city, "Demo město");
  // App: tahák se odvozuje z aktivního profilu, uložení přes upsert
  const app = read("src/App.tsx");
  assert.ok(app.includes("settings={profileToSettings(profile, settings)}"));
  assert.ok(app.includes("upsertSettingsIntoProfiles(profiles, next)"));
});

function profileToSettingsProfile(id: string, name: string) {
  return {
    id,
    name,
    age: null,
    avatar: "sam" as const,
    street: "",
    houseNumber: "",
    city: "",
    placeNote: "",
    access: { state: "neuvedeno" as const, note: "" },
    healthNotes: "",
    healthNotesAllowed: false,
    adultsAtHome: "",
    closeContact: "",
    theme: { ...DEFAULT_SETTINGS.theme },
  };
}

test("P1-2 mini přehrávač: klidný režim nezastaví ručně puštěnou písničku", () => {
  const music = read("src/lib/music.ts");
  assert.ok(music.includes('settings.calmMode && mode !== "song"'));
  assert.equal(
    isMiniPlayerVisible({ mode: "song", songId: "x", playing: true, pausedByUser: false }, "train"),
    true,
  );
  assert.equal(
    isMiniPlayerVisible({ mode: "song", songId: "x", playing: false, pausedByUser: true }, "home"),
    true,
  );
  const css = read("src/styles.css");
  assert.ok(css.includes(".song-row .btn { flex: 0 0 auto; white-space: nowrap; width: auto;"));
});

test("P1-3 Najdi nebezpečí: 4 nebezpečí + 4 bezpečné volby, obrázek existuje", () => {
  assert.equal(SPOT_DANGER_SCENES.length, 30);
  for (const scene of SPOT_DANGER_SCENES) {
    const choices = spotChoices(scene);
    assert.equal(choices.length, 8, scene.id);
    assert.equal(choices.filter((c) => c.danger).length, 4, scene.id);
    assert.equal(choices.filter((c) => !c.danger).length, 4, scene.id);
    assert.equal(new Set(choices.map((c) => c.label)).size, 8, scene.id);
    if (process.env.MZ_CI_BEZ_BINAREK === "1") {
      // CI z čistého repa bez binárek: existence webp se neověřuje
      // (viz REPRODUKOVATELNY-BUILD.md); ostatní kontroly běží.
      if (scene === SPOT_DANGER_SCENES[0]) {
        console.log("POZNÁMKA CI: přeskočena kontrola existence webp obrázků (binárky mimo repo).");
      }
    } else {
      assert.ok(existsSync(join(root, "public", spotImage(scene))), `${scene.id} ${spotImage(scene)}`);
    }
  }
  const detail = read("src/components/learning/SpotDangerDetail.tsx");
  assert.ok(!detail.includes("spot-dot"), "žádné značky v mřížce (1.18.12)");
  assert.ok(detail.includes("Ne všechno je nebezpečné"));
});

test("P1-4 odpovědi promíchané, správná ne vždy první, žádné ✓/✗ předem", () => {
  let firstOk = 0;
  let total = 0;
  const firstDataPos = [0, 0, 0];
  for (const sc of SCENARIOS) {
    sc.steps.forEach((step, i) => {
      const order = optionOrder(sc.id, i, step.options.length);
      assert.deepEqual([...order].sort(), step.options.map((_, j) => j));
      assert.deepEqual(order, optionOrder(sc.id, i, step.options.length), "deterministické");
      total += 1;
      if (step.options[order[0]].ok) firstOk += 1;
      firstDataPos[order.indexOf(0)] += 1;
    });
  }
  // Od 1.18.24 je většina odpovědí poctivých (pozorování stavu
  // včetně „Nevím"), takže první zobrazená bývá správná často;
  // podstatné je, že původně první odpověď není skoro vždy
  // nahoře a pozice jsou rozložené.
  assert.ok(firstOk > total * 0.5, `správná první ${firstOk}/${total}`);
  assert.ok(firstDataPos[0] < total * 0.5, `původně první nahoře ${firstDataPos[0]}/${total}`);
  assert.ok(firstDataPos.every((n) => n > total * 0.15), `pozice ${firstDataPos}`);
  const picto = read("src/components/Pictograms.tsx");
  assert.ok(!picto.includes('return "ano"') && !picto.includes('return "ne"'));
  const call = read("src/components/CallScreen.tsx");
  assert.ok(call.includes("optionOrder(scenario.id, stepIndex"));
  // Žádná past pravdy (1.18.24): pozorování stavu je vždy
  // správná odpověď, ať dítě vidí cokoli — i „Nevím".
  const pozar = SCENARIOS.find((s) => s.id === "pozar")!;
  assert.ok(pozar.description.includes("sám/sama"));
  assert.ok(pozar.nodes!.stav.options.every((o) => o.ok), "pozar stav: past pravdy");
  const bezvedomi = SCENARIOS.find((s) => s.id === "bezvedomi")!;
  const adult = bezvedomi.nodes!.zmena;
  assert.equal(adult.options.find((o) => o.text.startsWith("Ano,"))!.ok, true);
  assert.equal(adult.options.find((o) => o.text.startsWith("Ne,"))!.ok, true);
});

test("P1-5 závěry a tipy podle scénáře, ne generické 155", () => {
  const kousnuti = SCENARIOS.find((s) => s.id === "kousnuti")!;
  assert.ok(kousnuti.closing.includes("dál od zvířete"));
  assert.ok(!kousnuti.closing.includes("Zůstaň u něj"));
  for (const id of ["cizinec", "cizinec-odvoz", "vloupani", "sikana", "ztraceny"]) {
    const tip = safetyTipForScenario(id) ?? "";
    assert.ok(tip.includes("158") || tip.includes("112"), id);
    assert.ok(!tip.includes("volej 155"), id);
  }
  const card = read("src/components/SafetyTeachingCard.tsx");
  assert.ok(!card.includes("SAFETY_STAY_LINE"));
  assert.ok(card.includes("scenario.number"));
});

test("P1-6 vytočená 112 se hlásí jako 112, uzavírací věta až na konci", () => {
  const call = read("src/components/CallScreen.tsx");
  assert.ok(call.includes("dialedNumber"));
  assert.ok(call.includes("tísňová linka ${lineNumber}"));
  assert.ok(call.includes("personaForNumber(lineNumber)"));
  const dialer = read("src/components/Dialer.tsx");
  assert.ok(dialer.includes("onCall(dialed, wrongNumberAttempts)"));
  for (const sc of SCENARIOS) {
    for (const step of sc.steps) {
      for (const o of step.options) {
        assert.ok(
          !o.reply.includes("pomoc bys úspěšně přivolal"),
          `${sc.id}: uzavírací věta uprostřed hovoru`,
        );
        assert.ok(!o.reply.includes("nikdo doopravdy nejel"), sc.id);
      }
    }
    assert.ok(sc.closing.includes("pomoc bys úspěšně přivolal"), sc.id);
  }
});
