import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Přeskupení nastavení do kategorií (1.18.6).
 *
 * Hub má oddíly (Výuka, Volání a AI, Zvuk a hovor, Vzhled,
 * Dítě a rodina, Rodič a účet, Data a soukromí, Aplikace), každá
 * stránka je právě jedno téma a z každé stránky vede „← Zpět"
 * zpátky do hubu. Žádná funkce se neztratila — jen se přeskládala:
 * účet, souhlas a ChatGPT účet jsou na nové stránce „Rodič a účet"
 * místo sekce v AI dispečerovi; verze, nápověda, podmínky, podpora
 * a kontakt jsou v oddílu Aplikace.
 */

const candidates = [
  process.cwd(),
  join(dirname(fileURLToPath(import.meta.url)), ".."),
];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu s src/data/changelog.ts nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

test("1.18.6 nastavení: hub má všech 8 oddílů ve správném pořadí", () => {
  const hub = read("src/components/SettingsScreen.tsx");
  // Jen nadpisy oddílů v JSX (ne komentář s mapou nahoře).
  const jsx = hub.slice(hub.indexOf("return ("));
  // Duplicity 14. 12. 2026: kategorie jsou data (CATEGORIES), Rodič a účet
  // žije ve Více jako Účet rodiče a v nastavení se neopakuje.
  const sections = ["Výuka", "Volání a AI", "Zvuk, jazyk a vzhled", "Dítě a rodina", "Zabezpečení a data", "Aplikace"];
  let last = -1;
  for (const s of sections) {
    const idx = hub.indexOf(`label: "${s}"`);
    assert.ok(idx > last, `hub: kategorie „${s}" chybí nebo je ve špatném pořadí`);
    last = idx;
  }
  // AI je pořád před adresou (1.15.1: AI první na očích).
  assert.ok(hub.indexOf('title: "AI dispečer"') < hub.indexOf('title: "Adresa a tahák"'), "hub: AI není před adresou");
});

test("1.18.6 nastavení: hub vede na všech 7 podstránek včetně nové stránky účtu", () => {
  const hub = read("src/components/SettingsScreen.tsx");
  for (const page of ['"ai"', '"address"', '"appearance"', '"sound"', '"privacy"', '"topics"']) {
    assert.ok(hub.includes(`page: ${page}`), `hub: nevede na podstránku ${page}`);
  }
  assert.ok(hub.includes('"account"'), "hub: chybí stránka account v typu (přímý vstup z Více)");
  assert.ok(hub.includes("Klidný režim"), "hub: chybí klidný režim ve Vzhledu");
  // Duplicity pryč: vlastní situace, Co je nového, podmínky a kontakt
  // žijí ve Více, v nastavení se neopakují.
  for (const gone of ["Vlastní situace", "Co je nového", "Podmínky užití", "Kontakt"]) {
    assert.ok(!hub.includes(`title: "${gone}"`), `hub: duplicita „${gone}"`);
  }
});

test("1.18.6 nastavení: každá stránka je právě jedno téma a má zpět do hubu", () => {
  const pages: Array<[string, string[]]> = [
    ["src/components/settings/SettingsAi.tsx", ["AI dispečer"]],
    ["src/components/settings/SettingsAccount.tsx", ["Účet rodiče (Synthesis ID)"]],
    ["src/components/settings/SettingsAddress.tsx", ["Adresa a tahák"]],
    ["src/components/settings/SettingsAppearance.tsx", ["Vzhled"]],
    ["src/components/settings/SettingsSound.tsx", ["Zvuk a hovor"]],
    ["src/components/settings/SettingsPrivacy.tsx", ["Soukromí a data"]],
    ["src/components/settings/SettingsTopics.tsx", ["Témata výuky"]],
  ];
  for (const [p, titles] of pages) {
    assert.ok(existsSync(join(root as string, p)), `chybí stránka ${p}`);
    const src = read(p);
    for (const t of titles) {
      assert.ok(src.includes(t), `${p}: chybí nadpis ${t}`);
    }
    assert.ok(src.includes("← Zpět"), `${p}: chybí tlačítko Zpět do hubu`);
    assert.ok(src.includes("onBack"), `${p}: zpět není napojené na onBack`);
  }
  // Stránka účtu nepřebírá témata AI stránky a naopak.
  const ai = read("src/components/settings/SettingsAi.tsx");
  assert.ok(!ai.includes("Založit účet"), "SettingsAi: účet pořád v AI stránce");
  assert.ok(!ai.includes("Zapomněl/a jsem heslo"), "SettingsAi: reset hesla pořád v AI stránce");
  const account = read("src/components/settings/SettingsAccount.tsx");
  assert.ok(!account.includes("Poskytovatel AI"), "SettingsAccount: poskytovatelé patří na AI stránku");
  const login = read("src/components/settings/account/SettingsAccountLogin.tsx");
  assert.ok(login.includes("Založit účet"), "SettingsAccount: chybí založení účtu");
  assert.ok(login.includes("Přihlásit se"), "SettingsAccount: chybí přihlášení");
  assert.ok(login.includes("Odhlásit se"), "SettingsAccount: chybí odhlášení");
  assert.ok(login.includes("Zapomněl/a jsem heslo"), "SettingsAccount: chybí reset hesla");
});

test("1.18.6 nastavení: App zapojuje nové stránky a oddíl Aplikace", () => {
  const app = read("src/App.tsx");
  const settingsStart = app.indexOf("<SettingsScreen");
  const settingsBlock = app.slice(settingsStart, app.indexOf("/>", settingsStart));
  // Duplicity 14. 12. 2026: seznam změn, nápověda, podpora a kontakt
  // jsou ve Více; nastavení dostává jen onTerms pro stránku účtu.
  assert.ok(settingsBlock.includes("onTerms"), "App: nastavení nevede na podmínky");
  for (const gone of ["onChangelog", "onAppHelp", "onSupport", "onContact"]) {
    assert.ok(!settingsBlock.includes(gone), `App: duplicita ${gone} v nastavení`);
  }
  const types = read("src/types.ts");
  assert.ok(types.includes('"account"'), "types: settings nemá section account");
  assert.ok(types.includes('section?: "ai"'), "types: settings nemá section ai");
});

test("1.18.6: AI dispečer je hub + 4 podstránky, každá právě jedno téma", () => {
  const hub = read("src/components/settings/SettingsAi.tsx");
  // Hub: zapnutí + stav + rozcestník, žádný formulář poskytovatele/klíče/modelu/serveru.
  assert.ok(hub.includes("Zapnout AI dispečera"), "AI hub: chybí zapnutí");
  assert.ok(hub.includes("Stav:"), "AI hub: chybí stav");
  for (const page of ["Poskytovatel a klíč", "Model", "Chování dispečera", "Serverová cesta"]) {
    assert.ok(hub.includes(page), `AI hub: chybí podstránka „${page}"`);
  }
  assert.ok(hub.includes('setSubpage("provider")'), "AI hub: nevede na poskytovatele");
  assert.ok(hub.includes('setSubpage("model")'), "AI hub: nevede na model");
  assert.ok(hub.includes('setSubpage("behavior")'), "AI hub: nevede na chování");
  assert.ok(hub.includes('setSubpage("server")'), "AI hub: nevede na serverovou cestu");
  assert.ok(!hub.includes('id="set-apikey"'), "AI hub: pole na klíč patří na podstránku");
  assert.ok(!hub.includes('id="set-aimodel"'), "AI hub: pole na model patří na podstránku");
  assert.ok(!hub.includes('id="set-apibase"'), "AI hub: adresa backendu patří na podstránku");
  // Podstránky existují, každá má vlastní nadpis a zpět na hub AI.
  const pages: Array<[string, string]> = [
    ["src/components/settings/ai/SettingsAiProvider.tsx", "Poskytovatel a klíč"],
    ["src/components/settings/ai/SettingsAiModel.tsx", "Model"],
    ["src/components/settings/ai/SettingsAiBehavior.tsx", "Chování dispečera"],
    ["src/components/settings/ai/SettingsAiServer.tsx", "Serverový AI dispečer"],
  ];
  for (const [file, title] of pages) {
    assert.ok(existsSync(join(root, file)), `chybí ${file}`);
    const src = read(file);
    assert.ok(src.includes(title), `${file}: chybí nadpis „${title}"`);
    assert.ok(src.includes("Zpět na AI dispečera"), `${file}: chybí zpět na hub AI`);
  }
  // Jedno téma na podstránku: klíč a test jen u poskytovatele, model jen u modelu, server jen u serveru.
  const provider = read("src/components/settings/ai/SettingsAiProvider.tsx");
  assert.ok(provider.includes('id="set-apikey"'), "Poskytovatel: chybí pole na klíč");
  assert.ok(provider.includes("Otestovat připojení"), "Poskytovatel: chybí test připojení");
  assert.ok(!provider.includes('id="set-aimodel"'), "Poskytovatel: model patří na vlastní podstránku");
  assert.ok(!provider.includes("Serverový AI dispečer"), "Poskytovatel: server patří na vlastní podstránku");
  const model = read("src/components/settings/ai/SettingsAiModel.tsx");
  assert.ok(model.includes('id="set-aimodel"'), "Model: chybí pole na model");
  assert.ok(!model.includes('id="set-apikey"'), "Model: klíč patří na vlastní podstránku");
  const server = read("src/components/settings/ai/SettingsAiServer.tsx");
  assert.ok(server.includes('id="set-apibase"'), "Server: chybí adresa backendu");
  assert.ok(server.includes("Používat serverového dispečera"), "Server: chybí přepínač serverového dispečera");
  assert.ok(!server.includes('id="set-apikey"'), "Server: klíč patří na vlastní podstránku");
  const behavior = read("src/components/settings/ai/SettingsAiBehavior.tsx");
  assert.ok(behavior.includes("Volný hovor"), "Chování: chybí volný hovor");
  assert.ok(behavior.includes("Adresa z krizové karty se AI předat může"), "Chování: chybí pravdivý text o adrese");
  assert.ok(!behavior.includes('id="set-'), "Chování: popisná stránka nemá žádný formulář");
});

test("1.18.6: Rodič a účet je hub + 3 podstránky, každá právě jedno téma", () => {
  const hub = read("src/components/settings/SettingsAccount.tsx");
  for (const page of ["Účet rodiče", "Souhlas se serverovou cestou AI", "ChatGPT účet"]) {
    assert.ok(hub.includes(page), `Účet hub: chybí podstránka „${page}"`);
  }
  assert.ok(hub.includes('setSubpage("login")'), "Účet hub: nevede na účet rodiče");
  assert.ok(hub.includes('openSubpage("consent")'), "Účet hub: nevede na souhlas");
  assert.ok(hub.includes('openSubpage("chatgpt")'), "Účet hub: nevede na ChatGPT účet");
  assert.ok(!hub.includes('id="set-account-email"'), "Účet hub: e-mail patří na podstránku");
  assert.ok(!hub.includes('id="set-apibase"'), "Účet hub: adresa backendu je jen v AI → Serverová cesta");
  const pages: Array<[string, string]> = [
    ["src/components/settings/account/SettingsAccountLogin.tsx", "Účet rodiče"],
    ["src/components/settings/account/SettingsAccountConsent.tsx", "Souhlas se serverovým ukládáním"],
    ["src/components/settings/account/SettingsAccountChatgpt.tsx", "ChatGPT účet"],
  ];
  for (const [file, title] of pages) {
    assert.ok(existsSync(join(root, file)), `chybí ${file}`);
    const src = read(file);
    assert.ok(src.includes(title), `${file}: chybí nadpis „${title}"`);
    assert.ok(src.includes("Zpět na Účet rodiče (Synthesis ID)"), `${file}: chybí zpět na hub účtu`);
  }
  const consent = read("src/components/settings/account/SettingsAccountConsent.tsx");
  assert.ok(!consent.includes("Založit účet"), "Souhlas: účet patří na vlastní podstránku");
  assert.ok(!consent.includes("Připojit ChatGPT účet"), "Souhlas: ChatGPT patří na vlastní podstránku");
  const chatgpt = read("src/components/settings/account/SettingsAccountChatgpt.tsx");
  assert.ok(!chatgpt.includes("Založit účet"), "ChatGPT: účet patří na vlastní podstránku");
  assert.ok(!chatgpt.includes("Souhlasím, aby se hovory"), "ChatGPT: souhlas patří na vlastní podstránku");
});
