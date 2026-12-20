/**
 * Regresní testy rozsahu B 1.18.18 (audit 1.18.17):
 * UCET-025 ChatGPT tlačítko disabled + vysvětlení, UCET-026
 * stavová karta a oddělená registrace/přihlášení, UCET-027
 * souhlas s podmínkami, UCET-018 Administrace bez reloadu,
 * UCET-019 souhlas se zveřejněním v Administraci, UCET-028
 * česká síťová hláška, API-020 legitimní věta o 150.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  getKnownAccountEmail,
  loginParent,
  NETWORK_ERROR_MESSAGE,
  registerParent,
  setKnownAccountEmail,
  TERMS_VERSION,
} from "../src/lib/serverAi";
import { startGoogleLogin } from "../src/lib/passkey";
import { validateAiReply, validateFreeCallReply } from "../src/lib/aiSafety";
import { translateSk } from "../src/lib/i18n";

const read = (p: string) => readFileSync(p, "utf8");
const loginSrc = read("src/components/settings/account/SettingsAccountLogin.tsx");
const chatgptSrc = read("src/components/settings/account/SettingsAccountChatgpt.tsx");
const adminSrc = read("src/components/settings/account/SettingsAccountAdmin.tsx");
const hubSrc = read("src/components/settings/SettingsAccount.tsx");
const adminLibSrc = read("src/lib/admin.ts");

function installStorage() {
  const local = new Map<string, string>();
  const g = globalThis as Record<string, unknown>;
  const origLocal = g.localStorage;
  g.localStorage = {
    getItem: (k: string) => local.get(k) ?? null,
    setItem: (k: string, v: string) => void local.set(k, v),
    removeItem: (k: string) => void local.delete(k),
  };
  return { restore: () => void (g.localStorage = origLocal) };
}

test("UCET-027: registerParent bez souhlasu odmítne bez volání serveru", async () => {
  const storage = installStorage();
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    throw new Error("fetch se neměl volat");
  }) as typeof fetch;
  try {
    await assert.rejects(
      registerParent("", "rodic@example.cz", "heslo-123", false),
      /podmínkami užití/,
    );
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = original;
    storage.restore();
  }
});

test("UCET-027: registerParent se souhlasem pošle termsAccepted + verzi a uloží známý e-mail", async () => {
  const storage = installStorage();
  const original = globalThis.fetch;
  let sentBody: Record<string, unknown> | null = null;
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    sentBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return {
      status: 201,
      json: async () => ({
        ok: true,
        token: "tok",
        email: "rodic@example.cz",
        emailVerified: false,
      }),
    };
  }) as unknown as typeof fetch;
  try {
    const result = await registerParent("", "rodic@example.cz", "heslo-123", true);
    assert.equal(result.emailVerified, false);
    assert.equal(sentBody?.termsAccepted, true);
    assert.equal(sentBody?.termsVersion, TERMS_VERSION);
    assert.equal(getKnownAccountEmail(), "rodic@example.cz");
    setKnownAccountEmail(null);
    assert.equal(getKnownAccountEmail(), null);
  } finally {
    globalThis.fetch = original;
    storage.restore();
  }
});

test("UCET-028: výpadek sítě při přihlášení dá českou hlášku, ne Failed to fetch", async () => {
  const storage = installStorage();
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new TypeError("Failed to fetch");
  }) as unknown as typeof fetch;
  try {
    await assert.rejects(
      loginParent("", "rodic@example.cz", "heslo-123"),
      (e: unknown) => {
        assert.ok(e instanceof Error);
        assert.equal(e.message, NETWORK_ERROR_MESSAGE);
        assert.doesNotMatch(e.message, /Failed to fetch/);
        return true;
      },
    );
  } finally {
    globalThis.fetch = original;
    storage.restore();
  }
});

test("UCET-027: Google registrace nese verzi podmínek, přihlášení ne", () => {
  const g = globalThis as Record<string, unknown>;
  const origWindow = g.window;
  const location = { href: "" };
  g.window = { location };
  try {
    startGoogleLogin("", true);
    assert.match(location.href, /\/api\/auth\/google\/start\?termsVersion=/);
    assert.ok(location.href.includes(encodeURIComponent(TERMS_VERSION)));
    startGoogleLogin("", false);
    assert.equal(location.href, "/api/auth/google/start");
  } finally {
    g.window = origWindow;
  }
});

test("API-020: legitimní věta o 150 projde klientským validátorem, tvrzení o volání ne", () => {
  assert.equal(validateFreeCallReply("Které číslo zavoláš, když hoří? 150.").ok, true);
  assert.equal(validateAiReply("Které číslo zavoláš, když hoří? 150.").ok, true);
  // „Zavolej“ ve volném hovoru dál blokuje vrstva nebezpečných
  // sloves (nová akce) — to je záměr, ne API-020.
  assert.equal(validateFreeCallReply("Volám hasiče.").ok, false);
  assert.equal(validateFreeCallReply("Zavolám sanitku.").ok, false);
  assert.equal(validateFreeCallReply("Po hovoru jim zavoláme spolu.").ok, false);
  assert.equal(validateFreeCallReply("Někdo už volá pomoc.").ok, false);
});

test("UCET-025: ChatGPT tlačítko je disabled s vysvětlením, žádný externí tok", () => {
  assert.match(chatgptSrc, /Připojení ChatGPT účtu zatím není dostupné/);
  assert.match(chatgptSrc, /12\. 12\. 2026/);
  assert.match(chatgptSrc, /4\. čtvrtletí/);
  assert.match(chatgptSrc, /jiného poskytovatele/);
  assert.match(chatgptSrc, /disabled\s*\n\s*aria-disabled="true"/);
  assert.doesNotMatch(chatgptSrc, /getChatgptAuthorizeUrl/);
  assert.doesNotMatch(chatgptSrc, /window\.open/);
  assert.doesNotMatch(chatgptSrc, /Otevřeli jsme přihlášení/);
});

test("UCET-026: stavová karta, oddělené režimy, formulář skrytý po přihlášení", () => {
  assert.match(loginSrc, /Nepřihlášeno/);
  assert.match(loginSrc, /je v tomto zařízení\s+známý/);
  assert.match(loginSrc, /Přihlášeno\{accountEmail/);
  assert.match(loginSrc, /administrátor/);
  assert.match(loginSrc, /E-mail zatím není ověřený — ověřte ho odkazem z e-mailu/);
  assert.match(loginSrc, /aria-label="Registrace nebo přihlášení"/);
  assert.match(loginSrc, /setMode\("register"\)/);
  assert.match(loginSrc, /setMode\("login"\)/);
  assert.match(loginSrc, /\{!sessionPresent && \(/);
  assert.match(loginSrc, /\{sessionPresent && parentUnlocked && \(/);
  assert.match(hubSrc, /Nepřihlášeno/);
  assert.match(hubSrc, /Přihlášeno\{accountEmail/);
});

test("UCET-027: checkbox podmínek s odkazem, Založit účet bez souhlasu disabled", () => {
  assert.match(loginSrc, /id="set-account-terms"/);
  assert.match(loginSrc, /Souhlasím s podmínkami užití/);
  assert.match(loginSrc, /Přečíst podmínky užití/);
  assert.match(loginSrc, /onTerms/);
  assert.match(loginSrc, /!termsAccepted/);
  assert.match(loginSrc, /Založit účet přes Google/);
});

test("UCET-018: hub po návratu z podstránky znovu načte roli", () => {
  assert.match(hubSrc, /const backToHub = \(\) => \{\s*setSubpage\(null\);\s*void refreshAccountState\(\);/);
  assert.match(hubSrc, /role === "admin" && sessionPresent/);
  assert.match(loginSrc, /refreshAccountState/);
});

test("UCET-019: Administrace ukazuje souhlas se zveřejněním u podnětu", () => {
  assert.match(adminLibSrc, /publishConsent: boolean/);
  assert.match(adminSrc, /Se souhlasem ke zveřejnění/);
  assert.match(adminSrc, /Soukromý podnět — bez souhlasu se zveřejněním/);
});

test("CZ+SK: nové texty mají slovenský překlad", () => {
  assert.match(
    translateSk("Připojení ChatGPT účtu zatím není dostupné."),
    /Pripojenie ChatGPT účtu zatiaľ nie je dostupné/,
  );
  assert.match(translateSk("Souhlasím s podmínkami užití"), /Súhlasím s podmienkami používania/);
  assert.match(translateSk("Nejste přihlášeni."), /Nie ste prihlásení/);
  assert.match(translateSk(NETWORK_ERROR_MESSAGE), /Server teraz neodpovedá/);
  assert.match(
    translateSk("Soukromý podnět — bez souhlasu se zveřejněním, veřejně se neukáže ani po schválení."),
    /Súkromný podnet/,
  );
});
