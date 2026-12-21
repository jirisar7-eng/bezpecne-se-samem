#!/usr/bin/env node
/**
 * Generátor sekcí rolí a funkcí na stránce dobrovolníků
 * (15. 12. 2026, Jiří: role a funkce podle RBAC).
 *
 * Zdroj pravdy je skutečné RBAC backendu:
 * server/volunteerAdmin.mjs (VOLUNTEER_ROLES, výchozí
 * oprávnění VOLUNTEER_PERMISSIONS a katalog
 * VOLUNTEER_PERMISSION_CATALOG s CZ+SK popisky) a
 * scripts/sofie-editor-access.mjs (oprávnění Sofie
 * redaktorky). Funkce každé administrátorské role se
 * generují z jejích oprávnění, ne ručně — když se RBAC
 * změní, stránka se po přegenerování změní s ním.
 * Princip nejmenšího přístupu: v katalogu nejsou dětské
 * profily, záznamy hovorů, trezor, přepínače ani licence,
 * takže je žádná role na webu neslibuje.
 *
 * Role dobrovolníků (oblasti pomoci) nemají vlastní
 * oprávnění; přístup do administrace vzniká až přidělením
 * RBAC role administrátorem po schválení e-smlouvy a
 * školení. Jejich funkce jsou úkoly oblasti.
 *
 * Generuje do všech kopií prezentace (CZ + SK) mezi značky
 * <!-- role-funkce:start --> a <!-- role-funkce:end -->;
 * při prvním běhu nahradí stávající sekci „Dobrovolníci
 * podle rolí“. Po přegenerování je nutné přegenerovat i
 * registr editovatelných bloků (generate-web-blocks.mjs),
 * aby nové prvky šly editovat z administrace.
 *
 * Použití: node scripts/generate-volunteer-roles-web.mjs
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  VOLUNTEER_BADGES,
  VOLUNTEER_PERMISSION_CATALOG,
  VOLUNTEER_PERMISSIONS,
  VOLUNTEER_ROLES,
} from "../server/volunteerAdmin.mjs";
import { SOFIE_EDITOR_PERMISSIONS } from "./sofie-editor-access.mjs";

const here = dirname(fileURLToPath(import.meta.url));
let vibecoding = resolve(here, "..", "..");
while (!existsSync(join(vibecoding, "maly-zachranar-prezentace")) && vibecoding !== dirname(vibecoding)) {
  vibecoding = dirname(vibecoding);
}

export const PRESENTATION_COPIES = [
  join(vibecoding, "maly-zachranar-prezentace"),
  join(vibecoding, "maly-zachranar-pwa", "prezentace"),
  join(vibecoding, "maly-zachranar", "prezentace"),
];

/** Oblasti pomoci dobrovolníků a jejich funkce (úkoly). */
export const VOLUNTEER_AREAS = [
  {
    cs: "Odborná revize", sk: "Odborná revízia",
    functionsCs: "Posouzení zdravotnického a požárního obsahu, scénářů, tipů a AI dispečera; schválit, opravit s náhradním zněním, nebo zamítnout s důvodem.",
    functionsSk: "Posúdenie zdravotníckeho a požiarneho obsahu, scenárov, tipov a AI dispečera; schváliť, opraviť s náhradným znením, alebo zamietnuť s dôvodom.",
  },
  {
    cs: "Speciální pedagogika a psychologie", sk: "Špeciálna pedagogika a psychológia",
    functionsCs: "Vhodnost a bezpečnost tréninku pro děti s PAS a ADHD, klidný design, tón, věkové úrovně a bezpečné hranice.",
    functionsSk: "Vhodnosť a bezpečnosť tréningu pre deti s PAS a ADHD, pokojný dizajn, tón, vekové úrovne a bezpečné hranice.",
  },
  {
    cs: "Vývoj a technologie", sk: "Vývoj a technológie",
    functionsCs: "Kód, testy, přístupnost, bezpečnost a automatizace; nasazení jen po schválení konkrétní verze.",
    functionsSk: "Kód, testy, prístupnosť, bezpečnosť a automatizácia; nasadenie len po schválení konkrétnej verzie.",
  },
  {
    cs: "Obsah a komunita", sk: "Obsah a komunita",
    functionsCs: "Texty, ilustrace, písničky, články a novinky, sociální sítě a odpovědi rodičům přes schválené kanály.",
    functionsSk: "Texty, ilustrácie, pesničky, články a novinky, sociálne siete a odpovede rodičom cez schválené kanály.",
  },
  {
    cs: "Testování", sk: "Testovanie",
    functionsCs: "Testování na telefonech a tabletech, hlášení chyb, zpětná vazba rodičů a retesty po opravách.",
    functionsSk: "Testovanie na telefónoch a tabletoch, hlásenie chýb, spätná väzba rodičov a retesty po opravách.",
  },
  {
    cs: "Překlady", sk: "Preklady",
    functionsCs: "Slovenština a další jazyky, kontrola odborných a dětských formulací v obou jazycích.",
    functionsSk: "Slovenčina a ďalšie jazyky, kontrola odborných a detských formulácií v oboch jazykoch.",
  },
];

const TEXT = {
  cs: {
    adminTitle: "Role administrátorů a jejich funkce",
    adminLead: "Oprávnění odpovídají skutečnému RBAC v backendu a Synthesis Controlu a principu nejmenšího přístupu: každý vidí jen práci a funkce, které ke své roli potřebuje. Oprávnění lze nastavit zvlášť pro web a zvlášť pro aplikaci i individuálně; správní oprávnění (role, e-smlouvy, audit) nejdou přidat ne-adminovi. Žádná role nemá přístup k dětským profilům, záznamům hovorů ani trezoru, žádná neopravňuje ke kontaktu s dítětem a přepínače funkcí ani licence v katalogu oprávnění dobrovolníků nejsou.",
    volunteerTitle: "Role dobrovolníků a jejich funkce",
    volunteerLead: "Oblasti pomoci nemají samy o sobě žádná oprávnění. Přístup do administrace vzniká až přidělením administrátorské role administrátorem po schválení e-smlouvy a školení podle role; komunikace s uživateli běží výhradně přes ticket systém a jen s dospělými.",
    functions: "Funkce",
    sofie: "Sofie redaktorka",
    sofieNote: "Osobní AI asistentka Sofie píše obsah webu jako koncepty; vlastní obsah si neschválí ani nepublikuje, publikuje editor. Každá její akce se audituje.",
    roleNames: { volunteer: "Dobrovolník", reviewer: "Reviewer", editor: "Editor", moderator: "Moderátor", admin: "Admin" },
  },
  sk: {
    adminTitle: "Roly administrátorov a ich funkcie",
    adminLead: "Oprávnenia zodpovedajú skutočnému RBAC v backende a Synthesis Controle a princípu najmenšieho prístupu: každý vidí len prácu a funkcie, ktoré k svojej role potrebuje. Oprávnenia možno nastaviť zvlášť pre web a zvlášť pre aplikáciu aj individuálne; správne oprávnenia (roly, e-zmluvy, audit) nejdú pridať ne-adminovi. Žiadna rola nemá prístup k detským profilom, záznamom hovorov ani trezoru, žiadna neoprávňuje na kontakt s dieťaťom a prepínače funkcií ani licencie v katalógu oprávnení dobrovoľníkov nie sú.",
    volunteerTitle: "Roly dobrovoľníkov a ich funkcie",
    volunteerLead: "Oblasti pomoci nemajú samy osebe žiadne oprávnenia. Prístup do administrácie vzniká až pridelením administrátorskej roly administrátorom po schválení e-zmluvy a školení podľa roly; komunikácia s používateľmi beží výhradne cez ticket systém a len s dospelými.",
    functions: "Funkcie",
    sofie: "Sofie redaktorka",
    sofieNote: "Osobná AI asistentka Sofie píše obsah webu ako koncepty; vlastný obsah si neschváli ani nepublikuje, publikuje editor. Každá jej akcia sa audituje.",
    roleNames: { volunteer: "Dobrovoľník", reviewer: "Reviewer", editor: "Editor", moderator: "Moderátor", admin: "Admin" },
  },
};

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function permissionLabels(keys, lang) {
  return keys.map((key) => {
    const entry = VOLUNTEER_PERMISSION_CATALOG.find((p) => p.key === key);
    if (!entry) throw new Error(`Oprávnění ${key} není v katalogu RBAC.`);
    return lang === "sk" ? entry.labelSk : entry.labelCs;
  });
}

/** Vygeneruje HTML sekcí rolí a funkcí pro daný jazyk. */
export function renderRolesSection(lang) {
  const t = TEXT[lang];
  const order = ["admin", "moderator", "editor", "reviewer", "volunteer"];
  const adminCards = order.map((role) => {
    const fns = permissionLabels(VOLUNTEER_PERMISSIONS[role], lang)
      .map((label) => `<li>${esc(label)}</li>`).join("");
    return `<div class="card"><h3>${esc(t.roleNames[role])}</h3><p><strong>${t.functions}:</strong></p><ul style="margin:0;padding-left:1.2em">${fns}</ul></div>`;
  });
  const sofieFns = permissionLabels(SOFIE_EDITOR_PERMISSIONS, lang)
    .map((label) => `<li>${esc(label)}</li>`).join("");
  adminCards.push(`<div class="card"><h3>${esc(t.sofie)}</h3><p>${esc(t.sofieNote)}</p><p><strong>${t.functions}:</strong></p><ul style="margin:0;padding-left:1.2em">${sofieFns}</ul></div>`);
  const areaCards = VOLUNTEER_AREAS.map((area) => {
    const name = lang === "sk" ? area.sk : area.cs;
    const fns = lang === "sk" ? area.functionsSk : area.functionsCs;
    return `<div class="card"><h3>${esc(name)}</h3><p><strong>${t.functions}:</strong> ${esc(fns)}</p></div>`;
  }).join("");
  return `<!-- role-funkce:start --><h2>${esc(t.adminTitle)}</h2><p>${esc(t.adminLead)}</p><div class="support-grid">${adminCards.join("")}</div><h2>${esc(t.volunteerTitle)}</h2><p>${esc(t.volunteerLead)}</p><div class="support-grid">${areaCards}</div><!-- role-funkce:end -->`;
}

/** Vloží vygenerovanou sekci do HTML stránky (idempotentně). */
export function applyRolesSection(html, lang) {
  const section = renderRolesSection(lang);
  const marked = /<!-- role-funkce:start -->[\s\S]*?<!-- role-funkce:end -->/;
  if (marked.test(html)) return html.replace(marked, section);
  const old = lang === "sk"
    ? /<h2>Dobrovoľníci podľa rolí<\/h2>[\s\S]*?(?=<h2>Ako spolupráca funguje<\/h2>)/
    : /<h2>Dobrovolníci podle rolí<\/h2>[\s\S]*?(?=<h2>Jak spolupráce funguje<\/h2>)/;
  if (!old.test(html)) throw new Error(`Sekce rolí ani značky v stránce (${lang}) nenalezeny.`);
  return html.replace(old, section);
}

export function generateAll(copies = PRESENTATION_COPIES) {
  const written = [];
  for (const copy of copies) {
    for (const [lang, rel] of [["cs", "dobrovolnici.html"], ["sk", join("sk", "dobrovolnici.html")]]) {
      const path = join(copy, rel);
      if (!existsSync(path)) throw new Error(`Chybí ${path}`);
      const before = readFileSync(path, "utf8");
      const after = applyRolesSection(before, lang);
      if (after !== before) writeFileSync(path, after);
      written.push(path);
    }
  }
  return written;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const roles = VOLUNTEER_ROLES.map((r) => `${r} (${VOLUNTEER_BADGES[r].labelCs}, ${VOLUNTEER_PERMISSIONS[r].length} oprávnění)`).join(", ");
  console.log(`RBAC role: ${roles}; Sofie: ${SOFIE_EDITOR_PERMISSIONS.join(", ")}`);
  for (const path of generateAll()) console.log(`vygenerováno: ${path}`);
}
