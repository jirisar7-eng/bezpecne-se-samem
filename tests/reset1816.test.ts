/**
 * Testy resetu hesla e-mailem (1.18.16) — klient.
 * Funkčně: completePasswordReset volá POST /api/auth/reset
 * a pending token z odkazu ?reset=… se drží v sessionStorage.
 * Staticky: App odkaz zpracuje a uklidí z adresy, Účet rodiče
 * ukáže formulář nového hesla (2×, min. 12 znaků) a texty
 * o resetu jsou poctivé (e-mail jen při nastaveném odesílání).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  clearPendingResetToken,
  completePasswordReset,
  peekPendingResetToken,
  savePendingResetToken,
} from "../src/lib/serverAi";

const read = (p: string) => readFileSync(p, "utf8");

test("1.18.16 reset: completePasswordReset pošle token a nové heslo na /api/auth/reset", async () => {
  const calls: Array<{ url: string; body: unknown }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;
  try {
    await completePasswordReset("", "token-z-emailu", "nove-heslo-2");
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/auth/reset");
  assert.deepEqual(calls[0].body, { token: "token-z-emailu", newPassword: "nove-heslo-2" });
});

test("1.18.16 reset: neplatný odkaz vyhodí chybu ze serveru", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ ok: false, error: "Neplatný nebo vypršelý odkaz." }), {
      status: 400,
    })) as typeof fetch;
  try {
    await assert.rejects(
      completePasswordReset("", "spatny-token", "nove-heslo-2"),
      /Neplatný nebo vypršelý odkaz/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("1.18.16 reset: pending token přežije cestu přes PIN a po dokončení se maže", () => {
  const store = new Map<string, string>();
  const original = (globalThis as { sessionStorage?: unknown }).sessionStorage;
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  try {
    savePendingResetToken("token-123");
    assert.equal(peekPendingResetToken(), "token-123");
    assert.equal(store.get("mz_pending_reset"), "token-123");
    clearPendingResetToken();
    assert.equal(peekPendingResetToken(), null);
    assert.equal(store.has("mz_pending_reset"), false);
  } finally {
    (globalThis as { sessionStorage?: unknown }).sessionStorage = original;
    clearPendingResetToken();
  }
});

test("1.18.16 reset: App zpracuje ?reset= a token uklidí z adresy", () => {
  const app = read("src/App.tsx");
  const deepLink = read("src/lib/deepLink.ts");
  assert.ok(deepLink.includes('params.get("reset")'), "deepLink nečte parametr reset");
  assert.ok(app.includes("parseAccountDeepLink"), "App nepoužívá parseAccountDeepLink");
  assert.ok(app.includes('params.delete("reset")'), "App neuklízí token z adresy");
  assert.ok(app.includes("savePendingResetToken"), "App token neukládá pro Účet rodiče");
  assert.ok(app.includes('section: "account"'), "App neotevírá Účet rodiče");
  const account = read("src/components/settings/SettingsAccount.tsx");
  assert.ok(account.includes("peekPendingResetToken"), "Účet rodiče neotevře rovnou přihlášení");
});

test("1.18.16 reset: formulář nového hesla 2×, min. 12 znaků, hláška po úspěchu", () => {
  const login = read("src/components/settings/account/SettingsAccountLogin.tsx");
  assert.ok(login.includes("Nastavení nového hesla"), "chybí nadpis formuláře");
  assert.ok(login.includes('id="set-account-new-password"'), "chybí pole nového hesla");
  assert.ok(login.includes('id="set-account-new-password-again"'), "chybí pole nového hesla znovu");
  assert.ok(login.includes("completePasswordReset"), "formulář nevolá completePasswordReset");
  assert.ok(login.includes("newPassword.length < 12"), "chybí kontrola min. 12 znaků");
  assert.ok(login.includes("Hesla se neshodují"), "chybí kontrola shody hesel");
  assert.ok(
    login.includes("Heslo je změněné. Teď se můžete přihlásit novým heslem."),
    "chybí hláška po úspěchu",
  );
  assert.ok(!login.includes("zatím neběží"), "zastaralý text o resetu v přihlášení");
});

test("1.18.16 reset: texty nápovědy, podmínek a intra jsou poctivé", () => {
  for (const path of [
    "src/components/help/HelpAi.tsx",
    "prezentace/podminky.html",
    "src/components/IntroScreen.tsx",
    "src/lib/serverAi.ts",
  ]) {
    const src = read(path);
    assert.ok(!src.includes("zatím neběží"), `${path}: zastaralý text o resetu`);
    assert.ok(
      src.includes("nastavené odesílání e-mailů") || src.includes("nastavené\n        odesílání"),
      `${path}: chybí podmínka nastaveného odesílání`,
    );
  }
  const i18n = read("src/lib/i18n.ts");
  assert.ok(i18n.includes('"Nastavit nové heslo": "Nastaviť nové heslo"'), "chybí slovenský překlad");
});
