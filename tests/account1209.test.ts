import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { translateSk } from "../src/lib/i18n";
import { APP_VERSION, APP_VERSION_LABEL } from "../src/data/version";
import {
  NEW_PASSWORD_MIN_LENGTH,
  changeAccountPassword,
  fetchAccountSessions,
  logoutEverywhere,
  revokeOtherAccountSessions,
  setSessionToken,
} from "../src/lib/serverAi";

/**
 * Účet rodiče 1.20.9 podle kontraktu 18. 12. 2026: přihlášení
 * bez PINu (e-mail bez PINu neukazovat), přihlášená zařízení,
 * odhlásit ostatní i všude, změna hesla min. 12 znaků, export
 * a smazání celého účtu v Data účtu místo trezoru, SK celé věty
 * a vykání na PIN obrazovce.
 */

const read = (p: string) => readFileSync(p, "utf8");

test("1.20.9 verze všude", () => {
  assert.equal(APP_VERSION, "1.20.10");
  assert.equal(APP_VERSION_LABEL, "1.20.10 beta");
  assert.equal(JSON.parse(read("package.json")).version, "1.20.10");
  const versionJson = JSON.parse(read("version.json"));
  assert.equal(versionJson.version, "1.20.10");
  assert.equal(versionJson.versionCode, 12014);
});

test("1.20.9 přihlášení bez PINu, e-mail bez PINu skrytý, správa za PINem", () => {
  const app = read("src/App.tsx");
  assert.ok(
    app.includes('onAccount={() => setScreen({ name: "settings", section: "account" })}'),
    "vstup do účtu bez PIN brány",
  );
  assert.ok(!app.includes('goParent({ name: "settings", section: "account" })') || app.includes('target === "account"'),
    "účet se neotevírá přes goParent");
  const hub = read("src/components/settings/SettingsAccount.tsx");
  assert.match(hub, /sessionPresent && !parentUnlocked/);
  assert.match(hub, /E-mail a správa účtu jsou za PINem/);
  assert.match(hub, /Nepřihlášeno/);
  assert.match(hub, /Načítám stav účtu/);
  assert.match(hub, /Přihlášení vypršelo/);
  assert.match(hub, /Stav účtu se nepodařilo zjistit/);
  assert.match(hub, /PUBLIC_SUBPAGES.*login.*license/s);
  assert.match(hub, /Zapomenutý PIN obnovíte přihlášením k Účtu rodiče/);
  assert.match(hub, /Registrace zatím není otevřená/);
  // Odhlášení jen za PINem a na konci hubu.
  assert.match(hub, /parentUnlocked && sessionPresent && \(\s*<button[\s\S]*?Odhlásit se/);
  const login = read("src/components/settings/account/SettingsAccountLogin.tsx");
  assert.match(login, /sessionPresent && !parentUnlocked/);
  assert.match(login, /knownEmail && parentUnlocked/);
  assert.match(login, /sessionPresent && parentUnlocked && \(/);
});

test("1.20.9 zařízení, odhlásit všude, heslo min. 12, data účtu místo trezoru", () => {
  const hub = read("src/components/settings/SettingsAccount.tsx");
  for (const row of ["Přihlášená zařízení", "Změna hesla", "Data účtu: export a smazání"]) {
    assert.ok(hub.includes(row), `hub: chybí řádek ${row}`);
  }
  const devices = read("src/components/settings/account/SettingsAccountDevices.tsx");
  assert.match(devices, /Odhlásit ostatní zařízení/);
  assert.match(devices, /Odhlásit všude/);
  assert.match(devices, /toto zařízení/);
  const password = read("src/components/settings/account/SettingsAccountPassword.tsx");
  assert.match(password, /aspoň\s+12 znaků/);
  assert.match(password, /ostatní\s+zařízení odhlásí|ostatní zařízení se odhlásí|Ostatní zařízení/);
  const data = read("src/components/settings/account/SettingsAccountData.tsx");
  assert.match(data, /Stáhnout export celého účtu \(JSON\)/);
  assert.match(data, /Smazat celý účet/);
  assert.match(data, /organization_admin_last/);
  const vault = read("src/components/settings/account/SettingsAccountVault.tsx");
  assert.doesNotMatch(vault, /Smazat celý účet/);
  assert.doesNotMatch(vault, /exportMyAccountData|deleteMyServerData/);
  assert.match(vault, /Odvolat souhlas a smazat trezor ze serveru/);
  // Nová hesla min. 12 při registraci i resetu, přihlášení se
  // starším kratším heslem dál jde.
  const login = read("src/components/settings/account/SettingsAccountLogin.tsx");
  assert.match(login, /accountPassword\.length < 12/);
  assert.match(login, /newPassword\.length < 12/);
  assert.doesNotMatch(login, /length < 8/);
  const token = read("src/components/AccountTokenScreen.tsx");
  assert.match(token, /newPassword\.length < 12/);
  assert.equal(NEW_PASSWORD_MIN_LENGTH, 12);
});

test("1.20.9 PIN obrazovka vyká, účet vyká", () => {
  const pin = read("src/components/ParentPinScreen.tsx");
  for (const tykani of ["Zadej rodičovský PIN", "Nastav rodičovský PIN", "Zkus to znovu", "Zapamatuj si", "Když máš účet", "Chvilku počkej —"]) {
    assert.ok(!pin.includes(tykani), `PIN obrazovka tyká: ${tykani}`);
  }
  assert.match(pin, /Zadejte rodičovský PIN/);
  assert.match(pin, /čerstvé přihlášení heslem/);
});

test("1.20.9 SK texty účtu jako celé věty", () => {
  assert.equal(
    translateSk("Přihlášeno. E-mail a správa účtu jsou za PINem rodiče."),
    "Prihlásené. E-mail a správa účtu sú za PIN-om rodiča.",
  );
  assert.equal(
    translateSk("Nepřihlášeno. Aplikace funguje plně i bez účtu, jen v tomto zařízení."),
    "Neprihlásené. Aplikácia funguje plne aj bez účtu, len v tomto zariadení.",
  );
  assert.equal(translateSk("Přihlášená zařízení"), "Prihlásené zariadenia");
  assert.equal(translateSk("Odhlásit všude"), "Odhlásiť všade");
  assert.equal(translateSk("Data účtu: export a smazání"), "Údaje účtu: export a zmazanie");
  assert.equal(translateSk("Zadejte rodičovský PIN"), "Zadajte rodičovský PIN");
  assert.ok(
    translateSk(
      "Nově v účtu: seznam přihlášených zařízení napříč aplikacemi se Samem, odhlásit ostatní zařízení, odhlásit všude včetně tohoto zařízení a změna hesla (nové heslo aspoň 12 znaků, ostatní zařízení se odhlásí). Seznam zařízení a změna hesla běží přes společný účet Synthesis ID a dokud není na serveru zapnutý, aplikace to poctivě řekne",
    ).includes("Zoznam zariadení a zmena hesla bežia"),
  );
});

test("1.20.9 klient volá v1 endpointy zařízení a hesla ve správném pořadí", async () => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  setSessionToken("test-token");
  const calls: Array<{ url: string; method: string; body: unknown }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url: String(url), method: init?.method ?? "GET", body });
    const payload = String(url).endsWith("/api/v1/id/sessions")
      ? { ok: true, sessions: [{ clientApp: "bezpecne-se-samem", deviceId: null, deviceLabel: null, createdAt: "2026-12-18 07:00:00", expiresAt: "2027-01-18 07:00:00", lastSeenAt: null, current: true }] }
      : String(url).endsWith("/revoke-others")
        ? { ok: true, revoked: 2 }
        : String(url).endsWith("/change-password")
          ? { ok: true, revokedSessions: 2 }
          : { ok: true };
    return { status: 200, json: async () => payload } as Response;
  }) as typeof fetch;
  try {
    const sessions = await fetchAccountSessions("https://example.test");
    assert.equal(sessions.length, 1);
    assert.equal(sessions[0].current, true);
    assert.equal(await revokeOtherAccountSessions("https://example.test", "heslo-123456"), 2);
    assert.equal(
      await changeAccountPassword("https://example.test", "stare-heslo-1", "nove-heslo-123"),
      2,
    );
    // Krátké nové heslo odmítne klient bez volání serveru.
    const before = calls.length;
    await assert.rejects(
      changeAccountPassword("https://example.test", "stare-heslo-1", "kratke"),
      /aspoň 12 znaků/,
    );
    assert.equal(calls.length, before);
    // Odhlásit všude: revoke-others, potom logout tohoto zařízení.
    calls.length = 0;
    assert.equal(await logoutEverywhere("https://example.test", "heslo-123456"), 2);
    assert.deepEqual(
      calls.map((c) => c.url.replace("https://example.test", "")),
      ["/api/v1/id/sessions/revoke-others", "/api/auth/logout"],
    );
    assert.equal(store.get("mz_server_session"), undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
