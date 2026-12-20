// Noční fáze 17. 12. 2026 03:30: detailní nápověda a funkce.
// Rozcestník podle oblastí, související a nedávno čtená témata,
// kontextové odkazy, roadmapa, paleta se šipkami, offline stav.
import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN_CSS, ADMIN_HTML } from "../src/admin.mjs";
import { HELP_TOPICS, CHANGELOG } from "../src/help.mjs";

test("nápověda: 35 témat po sloučení, skupiny a platná související témata", () => {
  // 20 témat finální 1.20.12 + agentní tokeny + 13 témat konektoru a rolí
  // + rozcestník projektů (1.20.17).
  assert.equal(HELP_TOPICS.length, 35);
  const ids = new Set(HELP_TOPICS.map((t) => t.id));
  assert.equal(ids.size, HELP_TOPICS.length, "unikátní id");
  for (const id of ["pozornost-oznameni", "nastaveni-systemu",
    "ucet-session", "roadmapa", "agentni-tokeny", "konektor-co-je",
    "konektor-politika", "konektor-schranka", "role-dobrovolnik",
    "role-sofie", "rozcestnik-projektu"]) {
    assert.ok(ids.has(id), id);
  }
  for (const topic of HELP_TOPICS) {
    assert.ok(topic.group, topic.id + " skupina");
    assert.ok(Array.isArray(topic.related) && topic.related.length >= 2,
      topic.id + " související");
    for (const rel of topic.related) {
      assert.ok(ids.has(rel), topic.id + " -> " + rel);
      assert.notEqual(rel, topic.id);
    }
    assert.ok(topic.sections.length >= 1, topic.id);
  }
  const groups = new Set(HELP_TOPICS.map((t) => t.group));
  assert.ok(groups.size >= 4, "rozcestník podle oblastí");
});

test("nápověda: pravdivost podle funkcí 1.20.13, roadmapa s prioritami", () => {
  const all = JSON.stringify(HELP_TOPICS);
  // Archivace zatím nevypíná veřejné čtení — otevřené rozhodnutí.
  assert.ok(all.includes("archivace zatím sama nevypíná veřejné čtení"));
  // Zneplatněný klíč nejde rotovat, expirace zatím není.
  assert.ok(all.includes("Zneplatněný klíč rotovat nejde"));
  assert.ok(all.includes("Klíče zatím nemají expiraci"));
  // Obnovit na mobilu je v nabídce Účet.
  assert.ok(all.includes("na mobilu v nabídce Účet"));
  const roadmap = HELP_TOPICS.find((t) => t.id === "roadmapa");
  const text = JSON.stringify(roadmap);
  for (const item of ["Vysoká priorita", "Střední priorita",
    "Nízká priorita", "dvoufázové ověření", "štítky",
    "e-mailová oznámení", "export a import", "hromadné akce"]) {
    assert.ok(text.includes(item), item);
  }
  assert.ok(!/syn_(prod|test)_/.test(all), "žádné hodnoty klíčů");
  assert.equal(CHANGELOG[0].version, "1.20.23");
  assert.ok(CHANGELOG.find((c) => c.version === "1.20.13").items.some((i) => i.includes("20 témat")));
});

test("kontextové odkazy na nápovědu v sekcích", () => {
  const topics = [...ADMIN_HTML.matchAll(/data-help-topic="([^"]+)"/g)]
    .map((m) => m[1]);
  assert.ok(topics.length >= 18, "kontextových odkazů: " + topics.length);
  const ids = new Set(HELP_TOPICS.map((t) => t.id));
  for (const topic of topics) assert.ok(ids.has(topic), topic);
  for (const topic of ["prepinace", "licence", "uzivatele-rbac",
    "podpora", "statistiky", "obsah", "provoz", "audit",
    "nastaveni-systemu", "ucet-session", "pozornost-oznameni"]) {
    assert.ok(topics.includes(topic), topic);
  }
});

test("rozcestník, nedávno čtená, související a počet výsledků", () => {
  assert.ok(ADMIN_HTML.includes('id="helpCount"'));
  assert.ok(ADMIN_HTML.includes('id="helpRecent"'));
  assert.ok(ADMIN_HTML.includes('id="helpRelated"'));
  assert.ok(ADMIN_HTML.includes("synthesis-control-help-recent"));
  assert.ok(ADMIN_HTML.includes("Související témata:"));
  assert.ok(ADMIN_HTML.includes("Nedávno čtená témata:"));
  assert.ok(ADMIN_HTML.includes("helpgroup"));
  // Čitelnost na mobilu: větší řádkování a cíle karet.
  assert.ok(ADMIN_CSS.includes(".helptopic li{margin:8px 0;overflow-wrap:anywhere;line-height:1.55"));
  assert.ok(ADMIN_CSS.includes(".helpcard{min-height:72px"));
  assert.ok(ADMIN_CSS.includes("#helpSearch{min-height:52px;font-size:16px"));
  // Mobilní sloupec toolbaru nesmí hledací pole natáhnout do výšky.
  assert.ok(ADMIN_CSS.includes("#helpBox .toolbar .field{flex:none;max-width:none}"));
});

test("paleta: šipky, changelog cíl, akce obnovit, zkratka ?", () => {
  assert.ok(ADMIN_HTML.includes('"ArrowDown"'));
  assert.ok(ADMIN_HTML.includes('"ArrowUp"'));
  assert.ok(ADMIN_HTML.includes("paletteActive"));
  assert.ok(ADMIN_HTML.includes('"changelog", "Sekce"'));
  assert.ok(!ADMIN_HTML.includes('"help:zaciname", "nápověda"'),
    "changelog už nevede na Začínáme");
  assert.ok(ADMIN_HTML.includes('"Obnovit potvrzený stav"'));
  assert.ok(ADMIN_HTML.includes('"Nedávné"'));
  assert.ok(ADMIN_HTML.includes('ev.key === "?"'));
});

test("stav připojení prohlížeče (offline pruh)", () => {
  assert.ok(ADMIN_HTML.includes('id="connectionState"'));
  assert.ok(ADMIN_HTML.includes("Bez připojení k internetu"));
  assert.ok(ADMIN_HTML.includes('addEventListener("offline"'));
  assert.ok(ADMIN_HTML.includes('addEventListener("online"'));
  assert.ok(ADMIN_CSS.includes(".offlinebar{"));
});
