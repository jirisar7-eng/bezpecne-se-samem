import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SPOT_DANGER_SCENES } from "../src/data/spotDanger185";
import { spotChoices } from "../src/data/spotDangerChoices";
import { SPOT_POINTS, spotPoint } from "../src/data/spotDangerSpots";

const root = process.cwd();

test("Najdi nebezpečí: klikací místa sedí na volby každé scény", () => {
  assert.equal(SPOT_DANGER_SCENES.length, 30);
  for (const scene of SPOT_DANGER_SCENES) {
    const choices = spotChoices(scene);
    assert.equal(choices.length, 8, scene.id);
    // Všechna 4 nebezpečná místa musí jít ťuknout v obrázku.
    for (const choice of choices.filter((c) => c.danger)) {
      const point = spotPoint(scene.id, choice.label);
      assert.ok(point, `${scene.id} chybí souřadnice: ${choice.label}`);
    }
    // Souřadnice jen pro existující volby, v rozsahu obrázku.
    const labels = new Set(choices.map((c) => c.label));
    for (const [label, point] of Object.entries(SPOT_POINTS[scene.id] ?? {})) {
      assert.ok(labels.has(label), `${scene.id} souřadnice pro neexistující volbu: ${label}`);
      assert.ok(point.x >= 0 && point.x <= 100, `${scene.id} ${label} x`);
      assert.ok(point.y >= 0 && point.y <= 100, `${scene.id} ${label} y`);
    }
    // Aspoň 3 ze 4 bezpečných věcí jdou ťuknout taky.
    const safeWithPoint = choices.filter(
      (c) => !c.danger && spotPoint(scene.id, c.label),
    );
    assert.ok(safeWithPoint.length >= 3, `${scene.id} bezpečná místa v obrázku`);
  }
});

test("Najdi nebezpečí: detail má klikací obrázek i textové volby, CZ+SK nápověda", () => {
  const detail = readFileSync(
    join(root, "src/components/learning/SpotDangerDetail.tsx"),
    "utf8",
  );
  assert.ok(detail.includes("spot-hotspot"), "klikací oblasti v obrázku");
  assert.ok(detail.includes("spotPoint(scene.id, choice.label)"), "souřadnice z dat");
  assert.ok(detail.includes("spot-badge"), "číslo nalezeného místa v obrázku");
  assert.ok(detail.includes("spot-label"), "popisek nalezeného místa v obrázku");
  assert.ok(
    detail.includes("Ťukni na nebezpečné místo v obrázku, nebo vyber odpověď pod ním."),
    "CZ nápověda",
  );
  const css = readFileSync(join(root, "src/styles.css"), "utf8");
  assert.ok(css.includes(".spot-hotspot"), "styly klikacích oblastí");
  assert.ok(css.includes("min-width: 56px"), "dotyková oblast min. 56 px");
  const i18n = readFileSync(join(root, "src/lib/i18n.ts"), "utf8");
  assert.ok(
    i18n.includes("Ťukni na nebezpečné miesto v obrázku, alebo vyber odpoveď pod ním."),
    "SK nápověda",
  );
});
