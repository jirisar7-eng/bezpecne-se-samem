import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SPOT_DANGER_SCENES } from "../src/data/spotDanger185";
import { spotImage } from "../src/data/spotDangerChoices";

const root = process.cwd();

test("Najdi nebezpečí: vlastní obrázek každé scény", () => {
  const byId = Object.fromEntries(SPOT_DANGER_SCENES.map((s) => [s.id, spotImage(s)]));
  // Každá scéna má vlastní obrázek, žádný se neopakuje.
  assert.equal(new Set(Object.values(byId)).size, SPOT_DANGER_SCENES.length);
  for (const scene of SPOT_DANGER_SCENES) {
    assert.equal(byId[scene.id], `images/spot-danger/${scene.id.toLowerCase()}.webp`);
  }
  if (process.env.MZ_CI_BEZ_BINAREK === "1") {
    // CI z čistého repa: binární webp nejsou v repozitáři
    // (REPRODUKOVATELNY-BUILD.md), existence obrázků se tu neověřuje.
    console.log("POZNÁMKA CI: přeskočena kontrola existence webp obrázků (binárky mimo repo).");
  } else {
    for (const scene of SPOT_DANGER_SCENES) {
      assert.ok(existsSync(join(root, "public", spotImage(scene))), scene.id);
    }
  }
  const detail = readFileSync(join(root, "src/components/learning/SpotDangerDetail.tsx"), "utf8");
  assert.ok(detail.includes("spot-hotspot"), "klikací místa přímo v obrázku (Jiří 14. 12. 2026)");
  assert.ok(detail.includes("alt={scene.illustration}"), "alt popisuje skutečný obrázek scény");
  const list = readFileSync(join(root, "src/components/learning/SpotDangerList.tsx"), "utf8");
  assert.ok(list.includes("spotImage(s)"), "seznam používá stejný obrázek scény jako detail");
  assert.ok(!list.includes("SpotDangerArt"), "žádné prázdné SVG schéma v seznamu");
});
