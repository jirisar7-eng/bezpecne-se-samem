import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read=(p:string)=>readFileSync(p,"utf8");
test("Domov krátký, Více bez PINu pro běžné, citlivé za PINem, Nastavení kompaktní",()=>{
  const home=read("src/components/HomeScreen.tsx");
  for(const gone of ["home-banner","home-worlds","MoreTrainingSection","Písničky se Samem","Omalovánky","Režim podle potřeb"]) assert.ok(!home.includes(gone),gone);
  for(const keep of ["Pokračovat v učení","Trénink tísňových hovorů","Naučné moduly a světy","Pokrok a hvězdičky","home-grid"]) assert.ok(home.includes(keep),keep);
  const app=read("src/App.tsx");
  assert.ok(app.includes('else setScreen({ name: "more" })'));
  for(const pub of ["help","terms","changelog","contact"]) assert.ok(app.includes(`setScreen({ name: "${pub}" })`),pub);
  // Duplicity 14. 12. 2026: ve Více jediná položka Nastavení (bez PINu),
  // citlivé kategorie uvnitř rozcestníku za PINem.
  assert.ok(app.includes('onSettings={() => setScreen({ name: "settings" })}'));
  assert.ok(app.includes("parentUnlocked={isSessionUnlocked()}"));
  const settings=read("src/components/SettingsScreen.tsx");
  assert.ok(settings.includes("settings-categories") && settings.includes("aria-expanded"));
  assert.ok(settings.includes("publicEntry"));
});
