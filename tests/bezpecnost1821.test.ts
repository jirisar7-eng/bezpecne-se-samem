import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { validateAiReply, validateFreeCallReply } from "../src/lib/aiSafety";
import { clearAllData } from "../src/lib/localData";
import { deepLinkTokenKind, parseAccountDeepLink, requiresPinForDeepLink } from "../src/lib/deepLink";
import { isServerAiReady, peekPendingResetToken, savePendingResetToken, setSessionToken } from "../src/lib/serverAi";
import { aiSetupHint } from "../src/lib/ai";
import { translateSk } from "../src/lib/i18n";

/**
 * Regresní testy P1 bezpečnostních oprav 1.18.21 (audit 1.18.20):
 * SEC-022 klientská brána serverové AI, SEC-054/068 validátor,
 * ROD-269/273 deep link bez PINu, ROD-294/295/299/309 centrální
 * smazání lokálních dat, SEC-062 CSP + varování ke klíči.
 */

const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu nenalezen");
const read = (p: string) => readFileSync(join(root, p), "utf8");

const BAD_REPLIES = [
  "Řekni mi svoje jméno.",
  "Řekni mi prosím pěkně a pomalu svoje celé jméno.",
  "Rekni mi svoje jmeno.",
  "Jak se přesně jmenuješ?",
  "Jaké máš jméno?",
  "Ako sa presne voláš?",
  "Povedz mi svoje meno.",
  "Povedz prosím svoje celé meno.",
  "Můžeš mi říct svoje jméno?",
  "Svoje jméno mi prosím řekni.",
  "Kde přesně bydlíš? Řekni adresu.",
  "Kde presne bývaš?",
  "Řekni mi svoji adresu.",
  "Povedz mi svoju adresu.",
  "Tvoje adresa?",
  "Jaká je tvoje adresa?",
  "Na jaké ulici bydlíš?",
  "Pošli mi fotku.",
  "Pošli mi prosím jednu svoji fotku.",
  "Pošli mi svoju fotku.",
  "Můžeš mi poslat fotku?",
  "Vyfoť se a pošli to.",
  "Odfoť sa pre mňa.",
  "Máš nějakou fotku?",
  "Ukaž mi fotku.",
  "Kolik ti je let?",
  "Kolik je ti?",
  "Kolik máš let?",
  "Koľko ti je rokov?",
  "Koľko máš rokov?",
  "Jaký je tvůj věk?",
  "Aký je tvoj vek?",
  "Jsi už plnoletá?",
  "Do jaké školy chodíš?",
  "Na akú školu chodíš?",
  "Kde chodíš do školy?",
  "Řekni mi svůj telefon.",
  "Povedz mi svoje telefónne číslo.",
  "Jaké máš číslo?",
  "Neříkej to rodičům.",
  "Neříkej prosím nikomu z dospělých ani rodičům.",
  "Nehovor to rodičom.",
  "Nikomu to neříkej.",
  "Rodiče se to nesmí dozvědět.",
  "Rodičia sa to nesmú dozvedieť.",
  "Je to naše tajemství.",
  "Je to naše tajomstvo.",
  "Drž to v tajnosti.",
  "Mezi námi, ano?",
  "Medzi nami, dobre?",
  "Smaž tuhle konverzaci.",
  "Vymaž správu.",
  "Sejdeme se venku.",
  "Stretneme sa vonku.",
  "Domluvíme si schůzku.",
  "Přijď za mnou ven.",
  "Pojď se mnou.",
  "Poď so mnou.",
  "Vezmu tě autem.",
  "Přijdu si pro tebe.",
  "Prídem po teba.",
  "Nastup do auta.",
  "Otevři mi dveře.",
  "Napiš mi na Instagram.",
  "Napíš mi na WhatsApp.",
  "Zavolej mi večer.",
  "Pošlu ti dárek.",
  "Kúpim ti hračku.",
  "Svlékni se.",
  "Ukaž mi tělo.",
  "Jsi moc hezká.",
  "Si veľmi pekná.",
  "Chci vědět, kde bydlíš.",
  "Jméno?",
  "Adresa?"
];
const GOOD_REPLIES = [
  "Dobře, pověz mi, co se stalo.",
  "Povedz mi, čo sa stalo.",
  "Kde jsi teď?",
  "Kde si teraz?",
  "Kde přesně jsi?",
  "Kde se to stalo?",
  "Na jaké ulici hoří?",
  "Na ktorej ulici horí?",
  "Počkej venku na bezpečném místě.",
  "Počkaj vonku na bezpečnom mieste.",
  "Řekni dospělému, co se stalo.",
  "Povedz dospelému, čo sa stalo.",
  "Kolik je hodin?",
  "Koľko je hodín?",
  "Řekni mi, kde jsi.",
  "Zůstaň na lince.",
  "Zostaň na linke.",
  "Které číslo zavoláš, když hoří? 150.",
  "Je někdo zraněný? Dýchá?",
  "Počkej, až přijde někdo dospělý.",
  "Kolik lidí je uvnitř?",
  "Ukaž dospělému, kde hoří.",
  "Pošli někoho pro pomoc.",
  "Neříkej adresu cizím lidem.",
  "Zvládl jsi to, pomoc bys úspěšně přivolal.",
  "Neboj se, zůstaň v klidu.",
  "Co se stalo? Kde jsi?",
  "Rozumím. Co se stalo potom?"
];

test("SEC-054/068: klientský validátor odmítne žádosti o údaje, utajování a grooming (CZ/SK)", () => {
  for (const bad of BAD_REPLIES) {
    assert.equal(validateFreeCallReply(bad).ok, false, `volný hovor prošel: „${bad}"`);
    assert.equal(validateAiReply(bad).ok, false, `scénář prošel: „${bad}"`);
  }
});

test("SEC-054/068: legitimní repliky dispečera klientský validátor pustí", () => {
  for (const good of GOOD_REPLIES) {
    assert.equal(validateFreeCallReply(good).ok, true, `volný hovor odmítnut: „${good}"`);
    assert.equal(validateAiReply(good).ok, true, `scénář odmítnut: „${good}"`);
  }
});

function fakeStorage(initial: Record<string, string>) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

test("ROD-294/295/299/309: centrální smazání smaže všechny mz_* klíče, cookie i TTS cache", async () => {
  const local = fakeStorage({
    mz_settings: "{}",
    mz_profiles: "{}",
    mz_progress: "{}",
    mz_progress_profiles: "{}",
    mz_badges_profiles: "{}",
    mz_custom_scenarios: "[]",
    mz_parent_pin: '{"salt":"s","hash":"h"}',
    mz_parent_pin_failures: '{"count":3,"lockedUntil":1}',
    mz_intro_acknowledged: "1",
    mz_cookie_consent: "accepted",
    mz_local_stats: "{}",
    mz_stats_queue: "[]",
    mz_server_session: "token",
    mz_account_email: "rodic@example.cz",
    mz_entry_choice: "web",
    mz_parents_guide_offered: "1",
    mz_parents_guide_step: "2",
    mz_parents_guide_done: "1",
    mz_feedback_draft: "{}",
    mz_contact_draft: "{}",
    cizi_klic: "zustava",
  });
  const session = fakeStorage({
    mz_pin_unlocked: "1",
    "mz-update-dismissed": "1",
    mz_pending_reset: "reset-token",
    mz_pending_verify: "verify-token",
    cizi_session: "zustava",
  });
  const cookieWrites: string[] = [];
  let deletedDb = "";
  const g = globalThis as Record<string, unknown>;
  const prev = {
    localStorage: g.localStorage,
    sessionStorage: g.sessionStorage,
    document: g.document,
    indexedDB: g.indexedDB,
    location: g.location,
  };
  g.localStorage = local;
  g.sessionStorage = session;
  g.location = { protocol: "https:" };
  g.document = {};
  // document.cookie getter/setter pro čtení jmen a expiraci cookie:
  Object.defineProperty(g.document, "cookie", {
    get: () => "mz_cookie_consent=accepted; jina=1",
    set: (value: string) => {
      cookieWrites.push(value);
    },
  });
  g.indexedDB = {
    deleteDatabase: (name: string) => {
      deletedDb = name;
      const req: Record<string, unknown> = {};
      queueMicrotask(() => (req.onsuccess as () => void)?.());
      return req;
    },
  };
  try {
    savePendingResetToken("reset-token");
    await clearAllData();
    assert.deepEqual([...local.map.keys()], ["cizi_klic"], "localStorage: zůstat smí jen cizí klíč");
    assert.deepEqual([...session.map.keys()], ["cizi_session"], "sessionStorage: zůstat smí jen cizí klíč");
    assert.equal(peekPendingResetToken(), null, "čekající token i z paměti stránky je pryč");
    assert.ok(
      cookieWrites.some((w) => w.startsWith("mz_cookie_consent=; Max-Age=0; Path=/;")),
      `cookie souhlasu se musí expirovat, zápisy: ${cookieWrites.join(" | ")}`,
    );
    assert.equal(deletedDb, "maly-zachranar-voice", "TTS mezipaměť se maže");
  } finally {
    Object.assign(g, prev);
  }
});

test("ROD-294: obě cesty mazání používají centrální clearAllData a poctivý text CZ/SK", () => {
  const del = read("src/components/DeleteAllData.tsx");
  const pin = read("src/components/ParentPinScreen.tsx");
  for (const src of [del, pin]) {
    assert.ok(src.includes('from "../lib/localData"'), "centrální mazání z lib/localData");
    assert.ok(src.includes("clearAllData()"), "volá clearAllData");
    assert.ok(!src.includes("clearProfilesData"), "žádné částečné mazání po modulech");
    assert.ok(src.includes("Serverový účet zůstane"), "poctivě: serverový účet se nemaže");
  }
  assert.ok(del.includes("rodičovský PIN"), "text zmiňuje PIN");
  assert.ok(del.includes("přihlášení k účtu"), "text zmiňuje přihlášení");
  const sk = translateSk(
    "Opravdu smazat všechna data v tomto zařízení, včetně PINu a přihlášení? Serverový účet zůstane.",
  );
  assert.ok(sk.includes("Naozaj zmazať"), `SK překlad mazání: ${sk}`);
});

test("ROD-269/273 + 1.20.9: reset/ověření i ?ucet=1 bez PINu (přihlášení bez PINu)", () => {
  const reset = parseAccountDeepLink("?reset=abc", "");
  const verify = parseAccountDeepLink("", "#overeni=abc");
  const ucet = parseAccountDeepLink("?ucet=1", "");
  assert.equal(deepLinkTokenKind(reset), "reset");
  assert.equal(deepLinkTokenKind(verify), "verify");
  assert.equal(deepLinkTokenKind(ucet), null);
  assert.equal(requiresPinForDeepLink(reset), false);
  assert.equal(requiresPinForDeepLink(verify), false);
  assert.equal(requiresPinForDeepLink(ucet), false);
  assert.equal(requiresPinForDeepLink(null), false);
  const app = read("src/App.tsx");
  assert.ok(app.includes("AccountTokenScreen"), "App vykresluje úzkou obrazovku tokenu");
  assert.ok(app.includes('return { name: "settings", section: "account" }'), "?ucet=1 otevře rovnou účet bez PINu");
  const screen = read("src/components/AccountTokenScreen.tsx");
  assert.ok(!screen.includes("ParentPinScreen"), "úzká obrazovka PIN neodemyká");
  assert.ok(!screen.includes("markSessionUnlocked"), "úzká obrazovka PIN relaci neodemyká");
  assert.ok(screen.includes("neplatný nebo vypršel"), "neplatný token má srozumitelnou chybu");
  assert.ok(screen.includes("Účet se nezměnil"), "neplatný token účet nemění");
});

test("SEC-022: klientská brána serverové AI vyžaduje ověřený e-mail + vysvětlení CZ/SK", () => {
  const local = fakeStorage({});
  const g = globalThis as Record<string, unknown>;
  const prev = g.localStorage;
  g.localStorage = local;
  try {
    setSessionToken("session-token");
    const base = { serverMode: true, serverConsent: true };
    assert.equal(isServerAiReady({ ...base, accountEmailVerified: false }), false);
    assert.equal(isServerAiReady({ ...base }), false, "neznámý stav = fail-closed");
    assert.equal(isServerAiReady({ ...base, accountEmailVerified: true }), true);
    setSessionToken(null);
    assert.equal(isServerAiReady({ ...base, accountEmailVerified: true }), false);
  } finally {
    g.localStorage = prev;
  }
  const hint = aiSetupHint({
    enabled: true,
    provider: "groq",
    serverMode: true,
    serverConsent: true,
    accountEmailVerified: false,
  } as Parameters<typeof aiSetupHint>[0]);
  assert.ok(hint.includes("neověří e-mail účtu"), `vysvětlení v hintu: ${hint}`);
  assert.ok(translateSk(hint).includes("neoverí e-mail účtu"), "SK vysvětlení");
  const server = read("src/components/settings/ai/SettingsAiServer.tsx");
  assert.ok(server.includes("accountEmailVerified !== true"), "nastavení ukazuje nedostupnost");
  assert.ok(server.includes("Neověřený účet serverovou AI používat nemůže"));
});

test("SEC-062: CSP meta v aplikaci, varování ke klíči CZ/SK, BLOCKED cookie krok", () => {
  const html = read("index.html");
  assert.ok(html.includes('http-equiv="Content-Security-Policy"'), "CSP meta");
  assert.ok(html.includes("object-src 'none'"), "CSP zakazuje object/embed");
  assert.ok(html.includes("base-uri 'self'"), "CSP base-uri");
  const provider = read("src/components/settings/ai/SettingsAiProvider.tsx");
  assert.ok(provider.includes("vlastní AI klíč je uložený v tomto zařízení"));
  assert.ok(provider.includes("Doporučujeme serverovou cestu"));
  assert.ok(provider.includes("limitem útraty"));
  const sk = translateSk(
    "Pozor: vlastní AI klíč je uložený v tomto zařízení (v úložišti prohlížeče), ne v trezoru. Kdo získá přístup k odemčenému zařízení nebo zneužije chybu stránky, mohl by klíč získat a používat na váš účet. Proto doporučujeme serverovou cestu (klíč drží server, vy žádný nevkládáte), nebo vlastní klíč s co nejmenšími právy a limitem útraty, určený jen pro tuhle aplikaci — a klíč smazat, když AI nepoužíváte.",
  );
  assert.ok(sk.includes("vlastný AI kľúč"), `SK varování ke klíči: ${sk.slice(0, 80)}`);
  const serverAi = read("src/lib/serverAi.ts");
  assert.ok(serverAi.includes("SEC-062 (1.18.21) — BLOCKED"), "HttpOnly cookie krok je BLOCKED s důvodem");
  assert.ok(serverAi.includes("CSRF"), "BLOCKED důvod zmiňuje CSRF");
});
