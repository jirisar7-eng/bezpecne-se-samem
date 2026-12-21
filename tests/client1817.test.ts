/**
 * Testy klientské části 1.18.17 — nálezy auditu 1.18.16:
 * P1-2 deep link ?ucet=1/?reset=/#overeni= přes intro a průvodce,
 * P1-5 soukromý podnět bez souhlasu se zveřejněním,
 * P1-3 klient ověření e-mailu (kontrakt: POST /api/auth/verify-email
 * {token}, POST /api/auth/resend-verification {email},
 * register/login/me vrací emailVerified).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  parseAccountDeepLink,
  resolveGuideNavigation,
  shouldOfferGuideOnLoad,
  shouldOpenIntroOnLoad,
} from "../src/lib/deepLink";
import {
  clearPendingVerifyToken,
  fetchMe,
  loginParent,
  peekPendingVerifyToken,
  registerParent,
  resendVerification,
  savePendingVerifyToken,
  setSessionToken,
  verifyEmail,
} from "../src/lib/serverAi";
import { submitFeedback, validateFeedback } from "../src/lib/feedback";

const read = (p: string) => readFileSync(p, "utf8");

function installStorage() {
  const local = new Map<string, string>();
  const session = new Map<string, string>();
  const g = globalThis as Record<string, unknown>;
  const origLocal = g.localStorage;
  const origSession = g.sessionStorage;
  const mk = (m: Map<string, string>) => ({
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  });
  g.localStorage = mk(local);
  g.sessionStorage = mk(session);
  return {
    local,
    session,
    restore() {
      g.localStorage = origLocal;
      g.sessionStorage = origSession;
    },
  };
}

function mockFetch(handler: (url: string, body: unknown) => { status: number; json: unknown }) {
  const calls: Array<{ url: string; body: unknown }> = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url: String(url), body });
    const r = handler(String(url), body);
    return new Response(JSON.stringify(r.json), { status: r.status });
  }) as typeof fetch;
  return { calls, restore: () => void (globalThis.fetch = original) };
}

/* ---------- P1-2 deep link ---------- */

test("P1-2 první návštěva + ?ucet=1: intro ani průvodce se neukáže", () => {
  const link = parseAccountDeepLink("?ucet=1", "");
  assert.deepEqual(link, { resetToken: null, verifyToken: null });
  // Nepotvrzené intro (první návštěva) + deep link = bez intra.
  assert.equal(shouldOpenIntroOnLoad(false, link), false);
  assert.equal(shouldOfferGuideOnLoad(link), false);
  // Bez deep linku první návštěva intro ukáže jako obvykle.
  assert.equal(shouldOpenIntroOnLoad(false, null), true);
  assert.equal(shouldOfferGuideOnLoad(null), true);
  // Potvrzené intro se neukazuje nikdy.
  assert.equal(shouldOpenIntroOnLoad(true, null), false);
});

test("P1-2 první návštěva + ?reset= a #overeni=: intro potlačené, tokeny rozpoznané", () => {
  const reset = parseAccountDeepLink("?reset=token-z-emailu", "");
  assert.deepEqual(reset, { resetToken: "token-z-emailu", verifyToken: null });
  assert.equal(shouldOpenIntroOnLoad(false, reset), false);
  // Backend posílá ověřovací odkaz fragmentem #overeni=<token>.
  const verify = parseAccountDeepLink("", "#overeni=overovaci-token");
  assert.deepEqual(verify, { resetToken: null, verifyToken: "overovaci-token" });
  assert.equal(shouldOpenIntroOnLoad(false, verify), false);
  assert.deepEqual(parseAccountDeepLink("", "#ucet"), { resetToken: null, verifyToken: null });
  assert.equal(parseAccountDeepLink("", ""), null);
  assert.equal(parseAccountDeepLink("?utm_source=web", ""), null);
  assert.equal(parseAccountDeepLink("?reset=", ""), null);
  assert.equal(parseAccountDeepLink("", "#overeni="), null);
  // Token v query (?verify=) se záměrně nepodporuje — nesmí jít
  // na server ani do logů; backend takový odkaz nikdy neposílá.
  assert.equal(parseAccountDeepLink("?verify=overovaci-token", ""), null);
});

test("P1-2 průvodce nepřepíše pending účet/reset/ověření", () => {
  const account = { name: "settings", section: "account" } as const;
  const address = { name: "settings", section: "address" } as const;
  assert.equal(resolveGuideNavigation(true, address, account), account);
  assert.equal(resolveGuideNavigation(false, address, account), address);
});

test("P1-2 App: deep link v initializeru, PIN rovnou, tokeny uklizené z adresy", () => {
  const app = read("src/App.tsx");
  assert.ok(app.includes("parseAccountDeepLink(window.location.search, window.location.hash)"));
  assert.ok(app.includes("shouldOpenIntroOnLoad(hasAcknowledgedIntro(), accountDeepLink)"));
  assert.ok(app.includes('pending: { name: "settings", section: "account" }'), "PIN míří na Účet rodiče");
  for (const param of ["ucet", "reset"]) {
    assert.ok(app.includes(`params.delete("${param}")`), `App neuklízí ${param} z adresy`);
  }
  // Fragment #overeni= uklidí replaceState bez hashe.
  assert.ok(app.includes("replaceState bez hashe uklidí i fragment #overeni="), "App neuklízí fragment");
  assert.ok(!app.includes('params.delete("verify")'), "App pořád čeká ?verify=");
  assert.ok(app.includes("savePendingResetToken(accountDeepLink.resetToken)"));
  assert.ok(app.includes("savePendingVerifyToken(accountDeepLink.verifyToken)"));
  // Potlačení intra je jen pro tuhle návštěvu: deep link potvrzení nezapisuje.
  const effect = app.slice(app.indexOf("accountDeepLinkDone"), app.indexOf("const handleTab"));
  assert.ok(!effect.includes("acknowledgeIntro"), "deep link nesmí potvrdit intro");
  // PIN se vykresluje před průvodcem a krok průvodce hlídá pending tokeny.
  assert.ok(app.indexOf("if (pinScreen)") < app.indexOf("if (guideOpen)"), "PIN před průvodcem");
  assert.ok(app.includes("peekPendingResetToken() !== null || peekPendingVerifyToken() !== null"));
  assert.ok(app.includes("resolveGuideNavigation(hasPendingAccountToken, destination"));
});

/* ---------- P1-3 ověření e-mailu ---------- */

test("P1-3 verifyEmail pošle token na /api/auth/verify-email", async () => {
  const { calls, restore } = mockFetch(() => ({
    status: 200,
    json: { ok: true, email: "rodic@example.cz", emailVerified: true, role: "user" },
  }));
  try {
    const result = await verifyEmail("", "overovaci-token");
    assert.equal(result.emailVerified, true);
    assert.equal(result.email, "rodic@example.cz");
    assert.equal(result.role, "user");
  } finally {
    restore();
  }
  assert.deepEqual(calls, [{ url: "/api/auth/verify-email", body: { token: "overovaci-token" } }]);
});

test("P1-3 verifyEmail: neplatný odkaz vyhodí chybu ze serveru", async () => {
  const { restore } = mockFetch(() => ({
    status: 400,
    json: { ok: false, error: "Neplatný nebo vypršelý odkaz." },
  }));
  try {
    await assert.rejects(verifyEmail("", "spatny"), /Neplatný nebo vypršelý odkaz/);
  } finally {
    restore();
  }
});

test("P1-3 resendVerification: zpráva serveru projde, bez ní poctivý text o SMTP", async () => {
  const first = mockFetch(() => ({
    status: 200,
    json: { ok: true, message: "Odesílání e-mailů není na serveru nastavené, odkaz zatím nepřijde." },
  }));
  try {
    assert.match(
      await resendVerification("", "rodic@example.cz"),
      /není na serveru nastavené/,
    );
    assert.deepEqual(first.calls[0], {
      url: "/api/auth/resend-verification",
      body: { email: "rodic@example.cz", language: "cs" },
    });
  } finally {
    first.restore();
  }
  const second = mockFetch(() => ({ status: 200, json: { ok: true } }));
  try {
    const msg = await resendVerification("", "rodic@example.cz");
    assert.match(msg, /jen když je na serveru nastavené odesílání e-mailů/);
    assert.ok(!msg.includes("poslali jsme"), "klient nesmí tvrdit odeslání sám od sebe");
  } finally {
    second.restore();
  }
});

test("P1-3 register/login/me vrací emailVerified (i null u staršího backendu)", async () => {
  const storage = installStorage();
  const { restore } = mockFetch((url) => {
    if (url.endsWith("/register")) {
      return {
        status: 201,
        json: {
          ok: true,
          token: "t1",
          email: "rodic@example.cz",
          emailVerified: false,
          verificationEmailQueued: true,
          message: "Účet je založený. Na váš e-mail jsme poslali ověřovací odkaz.",
        },
      };
    }
    if (url.endsWith("/login")) {
      return { status: 200, json: { ok: true, token: "t2", email: "rodic@example.cz", emailVerified: true } };
    }
    return {
      status: 200,
      json: { ok: true, email: "rodic@example.cz", role: "user", emailVerified: false, serverConsent: false, chatgptConnected: false },
    };
  });
  try {
    const registered = await registerParent("", "rodic@example.cz", "heslo-123", true);
    assert.equal(registered.emailVerified, false);
    assert.equal(registered.verificationEmailQueued, true);
    assert.match(registered.message ?? "", /ověřovací odkaz/);
    assert.equal((await loginParent("", "rodic@example.cz", "heslo-123")).emailVerified, true);
    setSessionToken("t2");
    assert.equal((await fetchMe(""))?.emailVerified, false);
  } finally {
    restore();
    storage.restore();
  }
  const old = mockFetch(() => ({ status: 201, json: { ok: true, token: "t", email: "a@b.cz" } }));
  const storage2 = installStorage();
  try {
    assert.equal((await registerParent("", "a@b.cz", "heslo-123", true)).emailVerified, null);
  } finally {
    old.restore();
    storage2.restore();
  }
});

test("P1-3 pending verify token přežije PIN a po ověření se maže", () => {
  const storage = installStorage();
  try {
    savePendingVerifyToken("token-456");
    assert.equal(peekPendingVerifyToken(), "token-456");
    assert.equal(storage.session.get("mz_pending_verify"), "token-456");
    clearPendingVerifyToken();
    assert.equal(peekPendingVerifyToken(), null);
    assert.equal(storage.session.has("mz_pending_verify"), false);
  } finally {
    storage.restore();
    clearPendingVerifyToken();
  }
});

test("P1-3 UI Účtu rodiče: neověřený stav, znovu poslat, odkaz #overeni=, SK fráze", () => {
  const account = read("src/components/settings/SettingsAccount.tsx");
  assert.ok(account.includes("peekPendingVerifyToken()"), "ověření otevře rovnou Účet rodiče");
  const login = read("src/components/settings/account/SettingsAccountLogin.tsx");
  assert.ok(login.includes("E-mail zatím není ověřený."), "chybí stav neověřeného účtu");
  assert.ok(login.includes("Poslat ověřovací e-mail znovu"), "chybí tlačítko znovu poslat");
  assert.ok(login.includes("resendVerification(base, accountEmail.trim(), form.settings.language)"));
  assert.ok(login.includes("verifyEmail(base, token)"), "odkaz z e-mailu se nedokončuje");
  assert.ok(login.includes("clearPendingVerifyToken()"), "token se po ověření nemaže");
  assert.ok(login.includes("nastavené\n          odesílání e-mailů") || login.includes("nastavené odesílání e-mailů"), "chybí poctivá podmínka SMTP");
  assert.ok(login.includes("Ještě ověřte e-mail"), "po registraci chybí výzva k ověření");
  const i18n = read("src/lib/i18n.ts");
  for (const sk of [
    '"E-mail zatím není ověřený.": "E-mail zatiaľ nie je overený."',
    '"Poslat ověřovací e-mail znovu": "Poslať overovací e-mail znova"',
    '"Ověření e-mailu": "Overenie e-mailu"',
  ]) {
    assert.ok(i18n.includes(sk), `chybí SK fráze ${sk}`);
  }
});

/* ---------- P1-5 soukromý podnět ---------- */

test("P1-5 soukromý podnět bez souhlasu se odešle s publishConsent=false", async () => {
  const text = "Přidejte prosím situaci, kdy se dítě ztratí v obchodě.";
  assert.equal(validateFeedback(text, "", false).ok, true);
  const bodies: Array<Record<string, unknown>> = [];
  const fetchImpl = (async (_url: string, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({ ok: true, id: 7 }), { status: 201 });
  }) as typeof fetch;
  assert.deepEqual(await submitFeedback({ text, contact: "", publishConsent: false }, fetchImpl), {
    ok: true,
    id: 7,
  });
  assert.equal(bodies[0].publishConsent, false);
  assert.deepEqual(await submitFeedback({ text, contact: "", publishConsent: true }, fetchImpl), {
    ok: true,
    id: 7,
  });
  assert.equal(bodies[1].publishConsent, true);
});

test("P1-5 FeedbackScreen: poctivé texty CZ+SK pro soukromý i souhlasný podnět", () => {
  const screen = read("src/components/FeedbackScreen.tsx");
  assert.ok(screen.includes("Souhlasím se zveřejněním podnětu (nepovinné)"));
  assert.ok(screen.includes("Bez souhlasu podnět zůstane soukromý"));
  assert.ok(screen.includes("přijali jako soukromý — bez souhlasu se zveřejněním se veřejně neukáže"));
  assert.ok(screen.includes("přijali se souhlasem se zveřejněním — veřejně se může ukázat až po schválení"));
  const lib = read("src/lib/feedback.ts");
  assert.ok(!lib.includes("checkbox je\n * povinný"), "zastaralý komentář o povinném souhlasu");
  const i18n = read("src/lib/i18n.ts");
  assert.ok(i18n.includes("Podnet sme prijali ako súkromný"), "chybí SK soukromý podnět");
  assert.ok(i18n.includes("Podnet sme prijali so súhlasom so zverejnením"), "chybí SK souhlasný podnět");
});

test("P1-3 po ověření: UI smaže starou session a vyzve k novému přihlášení", () => {
  const login = read("src/components/settings/account/SettingsAccountLogin.tsx");
  assert.ok(login.includes("setSessionToken(null)"), "stará session se po ověření nemaže");
  assert.ok(login.includes("setSessionPresent(false)"), "UI po ověření pořád tvrdí přihlášení");
  assert.ok(
    login.includes("přihlaste se prosím znovu e-mailem a heslem"),
    "chybí výzva k novému přihlášení po ověření",
  );
  assert.ok(!login.includes('"E-mail je ověřený. Děkujeme."'), "zůstala hláška bez nového přihlášení");
  const i18n = read("src/lib/i18n.ts");
  assert.ok(i18n.includes("prihláste sa prosím znova e-mailom a heslom"), "chybí SK výzva k přihlášení");
});

test("P1-3 fetchMe: 401 staré session token z zařízení smaže", async () => {
  const storage = installStorage();
  const { restore } = mockFetch(() => ({ status: 401, json: { ok: false, error: "Neplatná session." } }));
  try {
    setSessionToken("stara-session");
    assert.equal(await fetchMe(""), null);
    assert.equal(storage.local.has("mz_server_session"), false, "token po 401 zůstal v zařízení");
  } finally {
    restore();
    storage.restore();
  }
});

test("APK 1.20.0 beta: klient nenabízí starou APK 1.18.7, stažení jen přes server", () => {
  for (const file of [
    "src/components/DownloadApkScreen.tsx",
    "src/components/LandingScreen.tsx",
    "src/components/help/HelpApp.tsx",
    "src/components/help/HelpStart.tsx",
  ]) {
    const src = read(file);
    assert.ok(!src.includes("1.18.7.apk"), `${file}: odkaz na starou APK`);
    assert.ok(!src.includes("bezpecne-se-samem-1.20.0.apk"), `${file}: tvrdý odkaz na soubor APK místo serverového apkUrl`);
    assert.ok(!src.includes("ke stažení níže"), `${file}: nabídka stažení APK`);
  }
  const landing = read("src/components/LandingScreen.tsx");
  assert.ok(landing.includes("O Android aplikaci (APK) 1.20.7 beta"), "landing: chybí informace o APK");
  const versionJson = JSON.parse(read("version.json")) as { version: string; apkUrl?: string };
  assert.equal(versionJson.version, "1.20.10");
  assert.equal(versionJson.apkUrl, undefined);
});
