import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  clearPendingAccountDeepLink,
  parseAccountDeepLink,
  parseLanguageDeepLink,
  peekPendingAccountDeepLink,
  requiresPinForDeepLink,
  resolveInitialLanguage,
  savePendingAccountDeepLink,
} from "../src/lib/deepLink";
import {
  checkVersionJsonInfo,
  decideAutoUpdate,
  parseUpdateApplied,
  shouldApplyUpdateNow,
  UPDATE_APPLY_COOLDOWN_MS,
} from "../src/lib/updateManager";
import { translateSk } from "../src/lib/i18n";
import { CHANGELOG } from "../src/data/changelog";

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");
const prez = existsSync(join(root, "prezentace"))
  ? join(root, "prezentace")
  : join(root, "..", "maly-zachranar-prezentace");

function installSession() {
  const m = new Map<string, string>();
  const g = globalThis as Record<string, unknown>;
  const orig = g.sessionStorage;
  g.sessionStorage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
  return () => void (g.sessionStorage = orig);
}

/* QA-003 SK jazyk */
test("QA-003 ?lang=sk/cs explicitní, neplatný ignorovaný, uložené nastavení jinak platí", () => {
  assert.equal(parseLanguageDeepLink("?lang=sk"), "sk");
  assert.equal(parseLanguageDeepLink("?ucet=1&lang=sk"), "sk");
  assert.equal(parseLanguageDeepLink("?lang=sk-SK"), "sk");
  assert.equal(parseLanguageDeepLink("?lang=CS"), "cs");
  assert.equal(parseLanguageDeepLink("?lang=xx"), null);
  assert.equal(parseLanguageDeepLink("?lang="), null);
  assert.equal(parseLanguageDeepLink(""), null);
  // Explicitní volba z webu přepíše uloženou, bez parametru platí uložená.
  assert.equal(resolveInitialLanguage("cs", "sk"), "sk");
  assert.equal(resolveInitialLanguage("sk", "cs"), "cs");
  assert.equal(resolveInitialLanguage("sk", null), "sk");
  assert.equal(resolveInitialLanguage(undefined, null), "cs");
});

test("QA-003 SK web odkazuje /app/?lang=sk, účet ?ucet=1&lang=sk, žádný holý /app/", () => {
  if (!existsSync(prez)) return;
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith(".html") ? [join(dir, e.name)] : [],
    );
  for (const file of walk(join(prez, "sk"))) {
    const html = readFileSync(file, "utf8");
    assert.ok(!html.includes('href="/app/"'), `${file}: holý /app/ bez jazyka`);
    assert.ok(!html.includes('href="/app/?ucet=1"'), `${file}: účet bez jazyka`);
    for (const m of html.matchAll(/href="\/app\/[^"]*"/g)) {
      assert.ok(m[0].includes("lang=sk"), `${file}: ${m[0]} bez lang=sk`);
    }
  }
  const skIndex = readFileSync(join(prez, "sk", "index.html"), "utf8");
  assert.ok(skIndex.includes('href="/app/?lang=sk"'));
  assert.ok(skIndex.includes('href="/app/?ucet=1&lang=sk"'));
  const czIndex = readFileSync(join(prez, "index.html"), "utf8");
  assert.ok(czIndex.includes('href="/app/?lang=cs"'));
  assert.ok(czIndex.includes('href="/app/?ucet=1&lang=cs"'));
});

test("QA-003 App: jazyk z adresy se uloží, parametr uklidí, čistý profil míří domů", () => {
  const app = read("src/App.tsx");
  assert.ok(app.includes("parseLanguageDeepLink(window.location.search)"));
  assert.ok(app.includes("resolveInitialLanguage(loaded.settings.language, urlLanguage)"));
  assert.ok(app.includes('params.delete("lang")'), "lang se neuklízí z adresy");
  assert.ok(app.includes('document.documentElement.lang = "cs"'), "návrat na češtinu nenastaví lang");
});

test("QA-003 inventář: nové texty 1.19.2 a banner aktualizace jsou slovensky bez českých hybridů", () => {
  for (const line of CHANGELOG[0].changes.slice(0, 3)) {
    const sk = translateSk(line);
    assert.ok(!/[řěůŘĚŮ]/.test(sk), `český hybrid v SK: ${sk}`);
    assert.notEqual(sk, line);
  }
  assert.equal(
    translateSk("Nová verze je připravená. Aktualizovat?"),
    "Nová verzia je pripravená. Aktualizovať?",
  );
  assert.equal(translateSk("Aktualizovat teď"), "Aktualizovať teraz");
  // Čistý SK profil: intro nesmí být hybrid.
  assert.ok(translateSk("Tohle je zkušební verze, ne hotový produkt. Přečtěte si prosím, co aplikace umí — a co zatím neumí.").startsWith("Toto je skúšobná verzia"));
});

/* QA-004 deep link */
test("QA-004 platný jen ?ucet=1, neplatný parametr účet neotevře", () => {
  assert.deepEqual(parseAccountDeepLink("?ucet=1", ""), { resetToken: null, verifyToken: null });
  assert.deepEqual(parseAccountDeepLink("?ucet=1&lang=sk", ""), { resetToken: null, verifyToken: null });
  for (const bad of ["?ucet=0", "?ucet=", "?ucet=ano", "?ucet=2", "?ucet"]) {
    assert.equal(parseAccountDeepLink(bad, ""), null, bad);
  }
  assert.equal(requiresPinForDeepLink(parseAccountDeepLink("?ucet=1&lang=sk", "")), false); // 1.20.9 přihlášení bez PINu
  // Token z e-mailu dál bez PINu, i s jazykem.
  assert.equal(requiresPinForDeepLink(parseAccountDeepLink("?reset=t&lang=sk", "")), false);
});

test("QA-004 čekající záměr účtu přežije refresh, zrušení ho smaže", () => {
  const restore = installSession();
  try {
    assert.equal(peekPendingAccountDeepLink(), false);
    savePendingAccountDeepLink();
    assert.equal(peekPendingAccountDeepLink(), true);
    clearPendingAccountDeepLink();
    assert.equal(peekPendingAccountDeepLink(), false);
  } finally {
    restore();
  }
  const app = read("src/App.tsx");
  assert.ok(app.includes("savePendingAccountDeepLink()"), "záměr se neukládá");
  assert.ok(app.includes("peekPendingAccountDeepLink()"), "záměr se po refreshi neobnovuje");
  // Úspěch i Zpět záměr ruší — další návštěva PIN znovu nevnucuje.
  assert.ok(app.split("clearPendingAccountDeepLink()").length - 1 >= 3);
  assert.ok(app.includes('pending: { name: "settings", section: "account" }'));
});

/* QA-005 PWA cache / bezpečný přechod */
test("QA-005 přechod nikdy pod PIN/intrem/průvodcem/resetem ani v hovoru", () => {
  const base = { available: true, autoEnabled: true, screenName: "home", dismissed: false };
  assert.equal(decideAutoUpdate(base), "apply");
  assert.equal(decideAutoUpdate({ ...base, blocked: true }), "wait");
  assert.equal(decideAutoUpdate({ ...base, blocked: true, autoEnabled: false }), "none");
  for (const s of ["call", "freeCall", "dial", "score", "settings", "coloring"]) {
    assert.equal(decideAutoUpdate({ ...base, screenName: s }), "wait", s);
  }
});

test("QA-005 nepřipravená verze (jen version.json, SW nestáhnutý) se neaplikuje", () => {
  const base = { available: true, autoEnabled: true, screenName: "home", dismissed: false };
  assert.equal(decideAutoUpdate({ ...base, readyToApply: false }), "wait");
  assert.equal(decideAutoUpdate({ ...base, readyToApply: true }), "apply");
  const app = read("src/App.tsx");
  assert.ok(app.includes("blocked: updateOverlayOpen"), "App neblokuje přechod pod vrstvou");
  if (app.includes('from "virtual:pwa-register/react"')) {
    assert.ok(app.includes("readyToApply: needRefresh"), "PWA aplikuje bez čekajícího SW");
    assert.ok(app.includes("swRegistrationRef.current?.update()"), "PWA nestahuje SW na pozadí");
    const vite = read("vite.config.ts");
    assert.ok(vite.includes('registerType: "prompt"'), "SW se nesmí aktivovat sám");
    assert.ok(vite.includes("cleanupOutdatedCaches: true"));
    assert.ok(vite.includes('navigateFallback: "/app/index.html"'));
  }
});

test("QA-005 pojistka: tutéž verzi neopakovat, novější projde, po cooldownu znovu", () => {
  const now = 1_000_000_000;
  assert.equal(shouldApplyUpdateNow(null, "1.19.2", now), true);
  assert.equal(shouldApplyUpdateNow({ version: "1.19.2", at: now }, "1.19.2", now + 1000), false);
  assert.equal(shouldApplyUpdateNow({ version: "1.19.3", at: now }, "1.20.0", now + 1000), true);
  assert.equal(
    shouldApplyUpdateNow({ version: "1.19.2", at: now }, "1.19.2", now + UPDATE_APPLY_COOLDOWN_MS),
    true,
  );
  assert.deepEqual(parseUpdateApplied('{"version":"1.19.2","at":5}'), { version: "1.19.2", at: 5 });
  assert.equal(parseUpdateApplied("1"), null);
  assert.equal(parseUpdateApplied(null), null);
  const app = read("src/App.tsx");
  assert.ok(app.includes("localStorage.getItem(UPDATE_APPLIED_KEY)"), "pojistka není sdílená mezi záložkami");
  assert.ok(app.includes("setUpdateApplyBlocked(true)"), "po pojistce chybí ruční banner");
});

test("QA-005 version.json: novější ano, stejná/neplatná/offline ne — funkční verze běží dál", async () => {
  const mk = (json: unknown, ok = true) =>
    (async () => ({ ok, json: async () => json })) as unknown as typeof fetch;
  assert.deepEqual(
    await checkVersionJsonInfo(mk({ version: "1.20.0", build: "x" }), "1.19.3"),
    { version: "1.20.0", build: "x" },
  );
  assert.equal(await checkVersionJsonInfo(mk({ version: "1.19.2", build: "x" }), "1.19.2"), null);
  assert.equal(await checkVersionJsonInfo(mk({ version: "1.19.1", build: "x" }), "1.19.2"), null);
  assert.equal(await checkVersionJsonInfo(mk({}), "1.19.2"), null);
  assert.equal(await checkVersionJsonInfo(mk(null, false), "1.19.2"), null);
  const offline = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
  assert.equal(await checkVersionJsonInfo(offline, "1.19.2"), null);
});

test("QA-005 prezentační web: pojistka vázaná na verzi, ne jednorázová", () => {
  if (!existsSync(prez)) return;
  const js = readFileSync(join(prez, "script.js"), "utf8");
  assert.ok(js.includes("targetVersion = info.version"));
  assert.ok(js.includes("last.version === targetVersion"));
  assert.ok(js.includes('localStorage.getItem("mz-web-update-applied")'));
  assert.ok(!js.includes('sessionStorage.getItem("mz-web-update-applied")'));
});
