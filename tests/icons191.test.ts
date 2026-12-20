/** Testy 1.19.1 — tematické duotónové ikony místo emoji. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");

test("všech 23 scénářů má tematickou SVG ikonu", () => {
  const src = read("src/components/ScenarioIcon.tsx");
  const ids = readdirSync(join(root, "src/data/scenarios"))
    .filter((f) => f.endsWith(".ts"))
    .map((f) => readFileSync(join(root, "src/data/scenarios", f), "utf8").match(/^  id: "([^"]+)"/m)?.[1])
    .filter(Boolean);
  assert.equal(ids.length, 23);
  for (const id of ids) assert.ok(src.includes(`${id}:`) || src.includes(`"${id}":`), `chybí ikona ${id}`);
  assert.ok(src.includes('aria-hidden="true"'));
});

test("emoji scénáře se nevykresluje v číselníku ani seznamu", () => {
  assert.ok(!read("src/components/Dialer.tsx").includes("scenario.icon"));
  assert.ok(read("src/components/Dialer.tsx").includes("ScenarioIcon"));
  assert.ok(read("src/components/ScenarioList.tsx").includes("ScenarioIcon"));
});

test("navigace, kategorie a piktogramy sjednocené, bez textových ?/!", () => {
  const nav = read("src/components/BottomNav.tsx");
  assert.ok(nav.includes("M4 11.2 12 3.8"), "Domov = domeček");
  assert.ok(nav.includes('width="7" height="7"'), "Více = mřížka");
  assert.ok(!read("src/components/Pictograms.tsx").includes("<text"));
  assert.ok(read("src/components/MenuIcons.tsx").includes("fillOpacity"));
  assert.ok(read("src/components/CategoryIcon.tsx").includes("15.5 8.5l-2 5"), "Jiné = kompas");
});

test("jednotná sada ilustrací, avatarů a odznaků (1.20.0)", () => {
  for (const dir of ["illustrations", "avatars", "badges"]) {
    const files = readdirSync(join(root, "public", dir)).filter((f) => f.endsWith(".svg"));
    assert.ok(files.length >= (dir === "avatars" ? 5 : 6), `${dir}: málo souborů`); // avatars/sam.svg odstraněn 14. 12. 2026 (mrtvý, Sam je WebP)
    for (const f of files) {
      const svg = readFileSync(join(root, "public", dir, f), "utf8");
      assert.match(svg, /role="img"/, `${dir}/${f}: chybí role img`);
      assert.match(svg, /aria-label="[^"]+"/, `${dir}/${f}: chybí aria-label`);
      assert.ok(svg.includes("#1E4E7E"), `${dir}/${f}: mimo paletu Sama`);
      assert.ok(!svg.includes("<animate"), `${dir}/${f}: animace/blikání zakázáno`);
    }
  }
  assert.equal(readdirSync(join(root, "public", "illustrations")).filter((f) => f.endsWith(".svg")).length, 24); // fire/unresponsive/landing-apk odstraněny 14. 12. 2026
});

test("žádné obrázkové emoji jako ikony v komponentách (1.20.0)", () => {
  const emoji = /[\u{1F300}-\u{1FAFF}]/u;
  const walk = (dir: string): string[] =>
    readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith(".tsx") ? [join(dir, e.name)] : [],
    );
  for (const f of walk("src/components")) {
    assert.ok(!emoji.test(readFileSync(join(root, f), "utf8")), `${f}: obrázkové emoji`);
  }
  const topic = read("src/components/TopicIcons.tsx");
  for (const id of ["prvni-veta", "bezpecny-domov", "emoce-hranice-pomoc", "pocitani-a-tvary", "rocni-obdobi-a-pocasi", "cas-a-denni-plan"]) {
    assert.ok(topic.includes(id), `TopicIcons: chybí ${id}`);
  }
  assert.ok(read("src/components/LearningModules.tsx").includes("ModuleIcon"));
});
