import { useEffect, useRef, useState } from "react";
import {
  clearPendingResetToken,
  clearPendingVerifyToken,
  completePasswordReset,
  fetchMe,
  getKnownAccountEmail,
  getSessionToken,
  loginParent,
  logoutParent,
  peekPendingResetToken,
  peekPendingVerifyToken,
  checkEmailBeforeRegister,
  registerParent,
  requestPasswordReset,
  resendVerification,
  setKnownAccountEmail,
  setSessionToken,
  verifyEmail,
} from "../../../lib/serverAi";
import {
  addPasskey,
  deletePasskey,
  exchangeGoogleCodeFromHash,
  fetchGoogleEnabled,
  isPasskeySupported,
  listPasskeys,
  loginWithPasskey,
  startGoogleLogin,
  type PasskeyInfo,
} from "../../../lib/passkey";
import type { AccountForm } from "./accountForm";
import {
  FEATURE_DISABLED_MESSAGE,
  cachedFeatureFlags,
  featureDisabledClassName,
  fetchFeatureFlags,
  mergeFeatureFlags,
} from "../../../lib/featureFlags";
import { cachedControlFeatures, fetchControlFeatures } from "../../../lib/control";
import { IconPerson, IconKey } from "../../MenuIcons";
import { isAndroidShell } from "../../../lib/androidShell";
import UsageTypesPicker from "./UsageTypesPicker";
import { savePendingUsageTypes } from "../../../lib/usageTypes";
import type { UsageType } from "../../../lib/usageTypes";
import { isValidEmailFormat, suggestEmailTypo } from "../../../lib/emailCheck";
import type { EmailMxStatus } from "../../../lib/emailCheck";

interface Props {
  form: AccountForm;
  onBack: () => void;
  initialMode?: "login" | "register";
  /** Rodičovská část odemčená PINem; bez PINu se e-mail neukazuje. */
  parentUnlocked?: boolean;
}

/**
 * Podstránka „Účet rodiče (Synthesis ID)" — Účet rodiče (1.18.6). Právě jedno
 * téma: založení a přihlášení rodičovského účtu (e-mail + heslo,
 * passkey, případně Google když je na serveru nastavený).
 * Adresa backendu se nastavuje v AI dispečer → Serverová cesta.
 *
 * Stav účtu (UCET-026): karta nahoře ve všech stavech — bez účtu,
 * účet známý v zařízení ale nepřihlášený, přihlášený, neověřený
 * e-mail, administrátor. Registrace a přihlášení jsou oddělené
 * režimy; přihlášenému se registrační/přihlašovací formulář
 * vůbec nenabízí. Registrace vyžaduje výslovný souhlas
 * s podmínkami užití s odkazem na jejich znění (UCET-027),
 * včetně založení účtu přes Google. Passkey účet nezakládá —
 * přidává se jen k přihlášenému účtu.
 */
export default function SettingsAccountLogin({ form, onBack, initialMode = "login", parentUnlocked = false }: Props) {
  const {
    base,
    accountEmail,
    setAccountEmail,
    accountPassword,
    setAccountPassword,
    accountBusy,
    accountMsg,
    withAccountBusy,
    setServerConsentState,
    setChatgptConnected,
    persistServerState,
    onTerms,
    refreshAccountState,
  } = form;
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [passkeys, setPasskeys] = useState<PasskeyInfo[]>([]);
  const [sessionPresent, setSessionPresent] = useState(!!getSessionToken());
  const [googleMsg, setGoogleMsg] = useState<string | null>(null);
  // APK obal (WebView): passkey (WebAuthn) ani návrat z Google
  // přihlášení do aplikace spolehlivě nefungují — poctivě se
  // nenabízejí a účet se zakládá/přihlašuje e-mailem. ChatGPT
  // připojení je vypnuté všude (čeká na OpenAI).
  const androidShell = isAndroidShell();
  const passkeySupported = isPasskeySupported() && !androidShell;
  // Oddělené režimy (UCET-026): registrace × přihlášení.
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  // Přepínač registrace z backendu i Controlu (1.19.1): vypnutá
  // registrace se nenabízí, přihlášení existujících účtů běží dál.
  const [registrationEnabled, setRegistrationEnabled] = useState(
    () => mergeFeatureFlags(cachedFeatureFlags(), cachedControlFeatures()).registration,
  );
  useEffect(() => {
    let alive = true;
    void Promise.all([fetchFeatureFlags(base), fetchControlFeatures()]).then(([flags, control]) => {
      if (!alive) return;
      const enabled = mergeFeatureFlags(flags, control ?? cachedControlFeatures()).registration;
      setRegistrationEnabled(enabled);
      if (!enabled) setMode("login");
    });
    return () => { alive = false; };
  }, [base]);
  // Souhlas s podmínkami při registraci (UCET-027).
  const [termsAccepted, setTermsAccepted] = useState(false);
  // Prohlášení zákonného zástupce (souhlas za dítě do 15 let ČR /
  // 16 let SR uděluje rodič; dítě účet nemá).
  const [parentGuardian, setParentGuardian] = useState(false);
  // Způsob užívání k licenci (víc voleb; doma hned, škola po schválení).
  const [usageTypes, setUsageTypes] = useState<UsageType[]>(["home"]);
  // Kontrola e-mailu při registraci (15. 12. 2026): překlep domény
  // se navrhne k opravě, doména bez MX se poctivě ohlásí. Existenci
  // schránky prokazuje až ověřovací odkaz.
  const [emailMx, setEmailMx] = useState<EmailMxStatus>("unknown");
  const [emailCheckedFor, setEmailCheckedFor] = useState("");
  const emailSuggestion =
    mode === "register" && isValidEmailFormat(accountEmail)
      ? suggestEmailTypo(accountEmail)
      : null;
  const runEmailCheck = () => {
    const email = accountEmail.trim();
    if (mode !== "register" || !isValidEmailFormat(email) || email === emailCheckedFor) return;
    setEmailCheckedFor(email);
    void checkEmailBeforeRegister(base, email).then((result) => {
      setEmailMx(result.mx);
    });
  };
  const [role, setRole] = useState<"user" | "admin">("user");
  // Reset hesla z e-mailového odkazu (1.18.16): token přišel
  // v adrese ?reset=…, App ho uklidila do sessionStorage.
  const [resetToken, setResetToken] = useState<string | null>(() => peekPendingResetToken());
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordAgain, setNewPasswordAgain] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  // Ověření e-mailu (1.18.17, P1-3): stav z registrace/přihlášení/me.
  // null = server stav neřekl (starší backend) — pak se nic netvrdí.
  const [emailVerified, setEmailVerified] = useState<boolean | null>(null);
  const [verifyToken, setVerifyToken] = useState<string | null>(() => peekPendingVerifyToken());
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const verifyAttemptedRef = useRef(false);

  // 1.18.20: po úspěšném přihlášení/registraci už neplatí staré
  // zprávy z ověření e-mailu („z bezpečnostních důvodů jsme vás
  // odhlásili — přihlaste se prosím znovu“) ani z resetu hesla
  // („teď se můžete přihlásit novým heslem“) — jinak obrazovka
  // zároveň ukazuje „Přihlášeno.“ i výzvu k přihlášení. Stav
  // zpráv se proto při každém úspěšném přihlášení vyčistí.
  const clearStaleAuthMsgs = () => {
    setVerifyMsg(null);
    setResetMsg(null);
  };

  const submitNewPassword = async () => {
    if (!resetToken || resetBusy) return;
    if (newPassword.length < 12) {
      setResetMsg("Nové heslo musí mít aspoň 12 znaků.");
      return;
    }
    if (newPassword !== newPasswordAgain) {
      setResetMsg("Hesla se neshodují — zkuste to prosím znovu.");
      return;
    }
    setResetBusy(true);
    setResetMsg(null);
    try {
      await completePasswordReset(base, resetToken, newPassword);
      clearPendingResetToken();
      setResetToken(null);
      setNewPassword("");
      setNewPasswordAgain("");
      setResetMsg("Heslo je změněné. Teď se můžete přihlásit novým heslem.");
    } catch (e) {
      setResetMsg(
        e instanceof Error
          ? `${e.message} Odkaz platí 1 hodinu — nový si můžete poslat tlačítkem „Zapomněl/a jsem heslo“ níže.`
          : "Reset hesla se nezdařil.",
      );
    } finally {
      setResetBusy(false);
    }
  };

  const refreshMe = async () => {
    const me = await fetchMe(base);
    if (me) {
      setAccountEmail(me.email);
      setRole(me.role);
      if (me.emailVerified !== null) setEmailVerified(me.emailVerified);
      setServerConsentState(me.serverConsent);
      setChatgptConnected(me.chatgptConnected);
      persistServerState({
        serverConsent: me.serverConsent,
        chatgptConnected: me.chatgptConnected,
        accountEmailVerified: me.emailVerified === true,
      });
    }
    setSessionPresent(!!getSessionToken());
    setPasskeys(await listPasskeys(base));
    // Hub si stav načte taky — ověřený admin uvidí Administraci
    // hned po návratu, bez reloadu (UCET-018).
    await refreshAccountState();
  };

  // Odkaz z e-mailu na ověření e-mailu (#overeni=…, 1.18.17):
  // App token uklidila do sessionStorage, tady se ověření dokončí
  // hned po vstupu přes PIN. Token se po úspěchu maže; při chybě
  // zůstává a jde to zkusit znovu (odkaz může být prošlý — pak
  // pomůže tlačítko na nové poslání ověření níže).
  const submitVerifyToken = async (token: string) => {
    if (verifyBusy) return;
    setVerifyBusy(true);
    setVerifyMsg(null);
    try {
      const result = await verifyEmail(base, token);
      clearPendingVerifyToken();
      setVerifyToken(null);
      setEmailVerified(true);
      if (result.email) {
        setAccountEmail(result.email);
        setKnownAccountEmail(result.email);
      }
      // Backend po ověření ruší všechny sessiony účtu a novou
      // nevrací — stará session v zařízení už neplatí (401).
      // Smažeme ji a poctivě vyzveme k novému přihlášení, místo
      // tvrzení, že je rodič dál přihlášený.
      setSessionToken(null);
      setSessionPresent(false);
      // Po ověření je nutné nové přihlášení — brána serverové
      // cesty se znovu nastaví až z přihlášení / /api/auth/me.
      persistServerState({ accountEmailVerified: false });
      setRole("user");
      setPasskeys([]);
      await refreshAccountState();
      setVerifyMsg(
        result.message ??
          "E-mail je ověřený. Děkujeme. Z bezpečnostních důvodů jsme vás odhlásili — přihlaste se prosím znovu e-mailem a heslem níže.",
      );
    } catch (e) {
      setVerifyMsg(
        e instanceof Error
          ? `${e.message} Když odkaz nefunguje, nechte si poslat nový tlačítkem „Poslat ověřovací e-mail znovu“ níže.`
          : "Ověření e-mailu se nezdařilo.",
      );
    } finally {
      setVerifyBusy(false);
    }
  };
  useEffect(() => {
    if (!verifyToken || verifyAttemptedRef.current) return;
    verifyAttemptedRef.current = true;
    void submitVerifyToken(verifyToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Při vstupu s přihlášením zjistit i stav ověření e-mailu.
  useEffect(() => {
    if (getSessionToken()) void refreshMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Návrat z Google callbacku (jednorázový kód v hash) + zjištění,
  // jestli je Google na serveru nastavený a jaké passkey účet má.
  useEffect(() => {
    void fetchGoogleEnabled(base).then((enabled) => setGoogleEnabled(enabled && !isAndroidShell()));
    void (async () => {
      const result = await exchangeGoogleCodeFromHash(base);
      if (result && "email" in result) {
        clearStaleAuthMsgs();
        await refreshMe();
        setGoogleMsg("Přihlášeno přes Google.");
      } else if (result && "error" in result) {
        setGoogleMsg(result.error);
      }
      setSessionPresent(!!getSessionToken());
      setPasskeys(await listPasskeys(base));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const knownEmail = getKnownAccountEmail();
  // E-mail rodiče se bez PINu neukazuje (kontrakt Účtu rodiče
  // 18. 12. 2026) — ani známý e-mail z tohoto zařízení.
  const statusCard = (
    <div className="check" role="status" style={{ marginBottom: 12 }}>
      {sessionPresent && !parentUnlocked ? (
        <>
          <b>Přihlášeno.</b> E-mail a správa účtu jsou za PINem
          rodiče.
        </>
      ) : sessionPresent ? (
        <>
          <b>
            Přihlášeno{accountEmail ? ` jako ${accountEmail}` : ""}
            {role === "admin" ? " (administrátor)" : ""}.
          </b>
          {emailVerified === false && (
            <> E-mail zatím není ověřený — ověřte ho odkazem z e-mailu.</>
          )}
          {emailVerified === true && <> E-mail je ověřený ✓</>}
          {emailVerified === null && (
            <> Stav ověření e-mailu se zatím nepodařilo zjistit.</>
          )}
        </>
      ) : knownEmail && parentUnlocked ? (
        <>
          <b>Nepřihlášeno.</b> Účet {knownEmail} je v tomto zařízení
          známý — přihlaste se níže.
        </>
      ) : (
        <>
          <b>Nepřihlášeno.</b> Aplikace funguje plně i bez účtu, jen
          v tomto zařízení.
        </>
      )}
    </div>
  );

  const termsCheckbox = (
    <>
      <label
        htmlFor="set-account-terms"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          minHeight: "var(--ui-btn)",
          fontSize: "var(--ui-font)",
          cursor: "pointer",
        }}
      >
        <input
          type="checkbox"
          id="set-account-terms"
          checked={termsAccepted}
          onChange={(e) => setTermsAccepted(e.target.checked)}
          style={{ width: 24, height: 24, flexShrink: 0 }}
        />
        <span>Souhlasím s podmínkami užití</span>
      </label>
      <label
        htmlFor="set-account-parent-guardian"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          minHeight: "var(--ui-btn)",
          fontSize: "var(--ui-font)",
          cursor: "pointer",
        }}
      >
        <input
          type="checkbox"
          id="set-account-parent-guardian"
          checked={parentGuardian}
          onChange={(e) => setParentGuardian(e.target.checked)}
          style={{ width: 24, height: 24, flexShrink: 0 }}
        />
        <span>Jsem dospělý rodič nebo zákonný zástupce a souhlasy za dítě uděluji já</span>
      </label>
      <p className="hint-text">
        {onTerms ? (
          <button type="button" className="footer-link" onClick={onTerms}>
            Přečíst podmínky užití →
          </button>
        ) : (
          <a href="https://zachranar.tatovacesta.cz/podminky.html" target="_blank" rel="noopener noreferrer">
            Přečíst podmínky užití →
          </a>
        )}{" "}
        Bez souhlasu účet založit nejde.
      </p>
    </>
  );

  return (
    <div className="card">
      <h2><IconPerson size={24} /> Účet rodiče (Synthesis ID) — volitelný</h2>
      {statusCard}
      <p className="sub">
        Účet zakládá jen rodič (dospělý), e-mail + heslo. Děti zůstávají
        profily pod účtem, žádný dětský login.
      </p>
      <details className="song-lyrics">
        <summary style={{ display: "list-item", padding: "10px 0" }}>Jak se chrání heslo a adresa serveru</summary>
        <p className="hint-text">
          Heslo se ukládá jen jako otisk (hash), nikdy jako text. Adresu
          serveru nastavíte v nastavení AI dispečera → Serverová cesta.
        </p>
      </details>
      {resetToken && (
        <>
          <h3>Nastavení nového hesla</h3>
          <p className="sub">
            Přišli jste z odkazu v e-mailu. Zadejte nové heslo k účtu
            rodiče (aspoň 12 znaků), dvakrát stejně.
          </p>
          <label htmlFor="set-account-new-password">Nové heslo (min. 12 znaků)</label>
          <input
            type="password"
            id="set-account-new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Nové heslo"
            autoComplete="new-password"
          />
          <label htmlFor="set-account-new-password-again">Nové heslo znovu</label>
          <input
            type="password"
            id="set-account-new-password-again"
            value={newPasswordAgain}
            onChange={(e) => setNewPasswordAgain(e.target.value)}
            placeholder="Nové heslo znovu"
            autoComplete="new-password"
          />
          <div className="row">
            <button
              type="button"
              className="btn small"
              style={{ flex: 1, marginTop: 0 }}
              disabled={resetBusy || newPassword.length < 12 || newPasswordAgain.length < 12}
              onClick={() => void submitNewPassword()}
            >
              Nastavit nové heslo
            </button>
          </div>
        </>
      )}
      {resetMsg && (
        <p className="hint" style={{ marginTop: 12 }}>
          {resetMsg}
        </p>
      )}
      {verifyToken && (
        <>
          <h3>Ověření e-mailu</h3>
          <p className="sub">
            Přišli jste z ověřovacího odkazu v e-mailu. Ověření právě
            dokončujeme…
          </p>
          <div className="row">
            <button
              type="button"
              className="btn small"
              style={{ flex: 1, marginTop: 0 }}
              disabled={verifyBusy}
              onClick={() => void submitVerifyToken(verifyToken)}
            >
              {verifyBusy ? "Ověřuji e-mail…" : "Zkusit ověření znovu"}
            </button>
          </div>
          <p className="hint-text">
            Když odkaz nefunguje (například vypršel), vyplňte níže
            e-mail účtu a nechte si poslat nový ověřovací odkaz.
          </p>
          <div className="row">
            <button
              type="button"
              className="btn ghost small"
              style={{ flex: 1, marginTop: 0 }}
              disabled={accountBusy || !accountEmail.trim()}
              onClick={() =>
                withAccountBusy(async () => resendVerification(base, accountEmail.trim(), form.settings.language))
              }
            >
              Poslat ověřovací e-mail znovu
            </button>
          </div>
        </>
      )}
      {verifyMsg && (
        <p className="hint" style={{ marginTop: 12 }}>
          {verifyMsg}
        </p>
      )}
      {emailVerified === false && sessionPresent && parentUnlocked && (
        <div className="check" role="status" style={{ marginTop: 12, marginBottom: 12 }}>
          <b>E-mail zatím není ověřený.</b> Účet je vedený jako
          neověřený, dokud nekliknete na ověřovací odkaz v e-mailu.
          Ověřovací e-mail chodí, jen když je na serveru nastavené
          odesílání e-mailů — když odkaz nepřijde, zkuste ho poslat
          znovu a aplikace vám poctivě řekne, jestli se odeslání
          povedlo.
          <div className="row">
            <button
              type="button"
              className="btn ghost small"
              style={{ flex: 1, marginTop: 8 }}
              disabled={accountBusy || !accountEmail.trim()}
              onClick={() =>
                withAccountBusy(async () => resendVerification(base, accountEmail.trim(), form.settings.language))
              }
            >
              Poslat ověřovací e-mail znovu
            </button>
          </div>
        </div>
      )}

      {!sessionPresent && (
        <>
          <div className="row" role="group" aria-label="Registrace nebo přihlášení">
            <button
              type="button"
              className={mode === "login" ? "btn small" : "btn ghost small"}
              style={{ flex: 1, marginTop: 0 }}
              aria-pressed={mode === "login"}
              onClick={() => setMode("login")}
            >
              Přihlášení
            </button>
            <button
              type="button"
              className={`${mode === "register" ? "btn small" : "btn ghost small"} ${featureDisabledClassName(registrationEnabled)}`.trim()}
              style={{ flex: 1, marginTop: 0 }}
              aria-pressed={mode === "register"}
              disabled={!registrationEnabled}
              aria-disabled={!registrationEnabled || undefined}
              aria-describedby={!registrationEnabled ? "registration-disabled-note" : undefined}
              onClick={() => setMode("register")}
            >
              Registrace
            </button>
          </div>
          {!registrationEnabled && (
            <p className="hint-text feature-disabled-note" role="status" id="registration-disabled-note">
              {FEATURE_DISABLED_MESSAGE} Přihlášení existujících účtů funguje dál a aplikace běží i bez účtu.
            </p>
          )}
          <h3>{mode === "register" ? "Založení účtu" : "Přihlášení k účtu"}</h3>
          <label htmlFor="set-account-email">E-mail</label>
          <input
            type="email"
            id="set-account-email"
            value={accountEmail}
            onChange={(e) => { setAccountEmail(e.target.value); setEmailMx("unknown"); }}
            onBlur={runEmailCheck}
            placeholder="rodic@example.cz"
            autoComplete="email"
          />
          {mode === "register" && emailSuggestion && (
            <p className="hint-text" role="status">
              Nemysleli jste {emailSuggestion}?{" "}
              <button
                type="button"
                className="btn ghost small"
                style={{ marginTop: 0 }}
                onClick={() => { setAccountEmail(emailSuggestion); setEmailMx("unknown"); setEmailCheckedFor(""); }}
              >
                Opravit na {emailSuggestion}
              </button>
            </p>
          )}
          {mode === "register" && emailMx === "no_mx" && !emailSuggestion && (
            <p className="hint-text" role="alert">
              Doména tohoto e-mailu nepřijímá poštu. Zkontrolujte prosím adresu, ověřovací odkaz by nedorazil.
            </p>
          )}
          {mode === "register" && (
            <p className="hint-text">
              Existenci schránky ověří až odkaz, který po registraci pošleme na tento e-mail.
            </p>
          )}
          <label htmlFor="set-account-password">{mode === "register" ? "Heslo (min. 12 znaků)" : "Heslo"}</label>
          <input
            type="password"
            id="set-account-password"
            value={accountPassword}
            onChange={(e) => setAccountPassword(e.target.value)}
            placeholder="Heslo"
            autoComplete={mode === "register" ? "new-password" : "current-password"}
          />
          {mode === "register" && (
            <UsageTypesPicker value={usageTypes} onChange={setUsageTypes} language={form.settings.language} />
          )}
          {mode === "register" && termsCheckbox}
          {mode === "register" ? (
            <div className="row">
              <button
                type="button"
                className={`btn small ${featureDisabledClassName(registrationEnabled)}`.trim()}
                style={{ flex: 1, marginTop: 0 }}
                disabled={
                  accountBusy ||
                  !registrationEnabled ||
                  !accountEmail.trim() ||
                  accountPassword.length < 12 ||
                  !termsAccepted ||
                  !parentGuardian ||
                  usageTypes.length === 0
                }
                aria-describedby={!registrationEnabled ? "registration-disabled-note" : undefined}
                onClick={() =>
                  withAccountBusy(async () => {
                    const registered = await registerParent(
                      base,
                      accountEmail.trim(),
                      accountPassword,
                      termsAccepted,
                      form.settings.language,
                      parentGuardian,
                      usageTypes,
                    );
                    clearStaleAuthMsgs();
                    setAccountPassword("");
                    setTermsAccepted(false);
                    setParentGuardian(false);
                    setEmailVerified(registered.emailVerified);
                    persistServerState({
                      accountEmailVerified: registered.emailVerified === true,
                    });
                    setSessionPresent(true);
                    await refreshMe();
                    if (registered.emailVerified === false) {
                      return (
                        registered.message ??
                        "Účet založený a přihlášený. Ještě ověřte e-mail: ověřovací odkaz přijde e-mailem, pokud je na serveru nastavené odesílání e-mailů. Když odkaz nepřijde, použijte tlačítko „Poslat ověřovací e-mail znovu“ výše."
                      );
                    }
                    if (registered.emailVerified === true) {
                      return "Účet založený a přihlášený. E-mail je ověřený.";
                    }
                    return "Účet založený a přihlášený.";
                  })
                }
              >
                Založit účet
              </button>
            </div>
          ) : (
            <>
              <div className="row">
                <button
                  type="button"
                  className="btn small"
                  style={{ flex: 1, marginTop: 0 }}
                  disabled={accountBusy || !accountEmail.trim() || !accountPassword}
                  onClick={() =>
                    withAccountBusy(async () => {
                      const loggedIn = await loginParent(base, accountEmail.trim(), accountPassword);
                      clearStaleAuthMsgs();
                      setAccountPassword("");
                      setEmailVerified(loggedIn.emailVerified);
                      persistServerState({
                        accountEmailVerified: loggedIn.emailVerified === true,
                      });
                      setSessionPresent(true);
                      await refreshMe();
                      if (loggedIn.emailVerified === false) {
                        return "Přihlášeno. E-mail zatím není ověřený — ověřte ho odkazem z e-mailu, nebo si ho nechte poslat znovu tlačítkem výše.";
                      }
                      return "Přihlášeno.";
                    })
                  }
                >
                  Přihlásit se
                </button>
                <button
                  type="button"
                  className="btn ghost small"
                  style={{ flex: 1, marginTop: 0 }}
                  disabled={accountBusy || !accountEmail.trim()}
                  onClick={() =>
                    withAccountBusy(async () => {
                      // Zpráva ze serveru je poctivá podle toho, jestli je
                      // na serveru nastavené odesílání e-mailů (1.18.16).
                      return requestPasswordReset(base, accountEmail.trim(), form.settings.language);
                    })
                  }
                >
                  Zapomněl/a jsem heslo
                </button>
              </div>
              <div className="row">
                <button
                  type="button"
                  className="btn ghost small"
                  style={{ flex: 1, marginTop: 0 }}
                  disabled={accountBusy || !passkeySupported}
                  onClick={() =>
                    withAccountBusy(async () => {
                      const result = await loginWithPasskey(base, accountEmail);
                      clearStaleAuthMsgs();
                      setAccountEmail(result.email);
                      setSessionPresent(true);
                      await refreshMe();
                      return "Přihlášeno passkey.";
                    })
                  }
                >
                  <IconKey size={18} /> Přihlásit passkey
                </button>
              </div>
              {!passkeySupported && (
                <p className="hint-text">{androidShell ? "V Android aplikaci (APK) passkey ani přihlášení přes Google zatím nejsou dostupné — použijte e-mail a heslo. Passkey si můžete přidat ve webové verzi." : "Toto zařízení nebo prohlížeč passkey nepodporuje — použijte e-mail a heslo."}</p>
              )}
            </>
          )}
          {googleEnabled && (
            <div className="row">
              <button
                type="button"
                className={`btn ghost small ${mode === "register" ? featureDisabledClassName(registrationEnabled) : ""}`.trim()}
                style={{ flex: 1, marginTop: 0 }}
                disabled={
                  accountBusy ||
                  (mode === "register" && (!termsAccepted || !parentGuardian || !registrationEnabled || usageTypes.length === 0))
                }
                aria-describedby={
                  mode === "register" && !registrationEnabled
                    ? "registration-disabled-note"
                    : undefined
                }
                onClick={() => {
                  if (mode === "register") savePendingUsageTypes(usageTypes);
                  startGoogleLogin(base, mode === "register" && termsAccepted);
                }}
              >
                {mode === "register" ? "Založit účet přes Google" : "Přihlásit přes Google"}
              </button>
            </div>
          )}
          {googleEnabled && mode === "login" && (
            <p className="hint-text">
              Přihlášení přes Google funguje pro účet, který už existuje.
              Nový účet přes Google založíte v Registraci po souhlasu
              s podmínkami.
            </p>
          )}
        </>
      )}

      {sessionPresent && !parentUnlocked && (
        <p className="sub">
          Správa účtu (passkey, odhlášení, zařízení, heslo i data
          účtu) je za PINem rodiče — odemkněte ji na stránce Účet
          rodiče (Synthesis ID).
        </p>
      )}
      {sessionPresent && parentUnlocked && (
        <>
          <div className="row">
            <button
              type="button"
              className="btn ghost small"
              style={{ flex: 1, marginTop: 0 }}
              disabled={accountBusy || !passkeySupported}
              onClick={() =>
                withAccountBusy(async () => {
                  await addPasskey(base);
                  setPasskeys(await listPasskeys(base));
                  return "Passkey přidaná. Příště se přihlásíte bez hesla.";
                })
              }
            >
              <IconKey size={18} /> Přidat passkey
            </button>
            <button
              type="button"
              className="btn ghost small"
              style={{ flex: 1, marginTop: 0 }}
              disabled={accountBusy}
              onClick={() =>
                withAccountBusy(async () => {
                  await logoutParent(base);
                  setSessionPresent(false);
                  setEmailVerified(null);
                  setRole("user");
                  setPasskeys([]);
                  setChatgptConnected(false);
                  persistServerState({ chatgptConnected: false, accountEmailVerified: false });
                  await refreshAccountState();
                  return "Odhlášeno.";
                })
              }
            >
              Odhlásit se
            </button>
          </div>
          {!passkeySupported && (
            <p className="hint-text">{androidShell ? "V Android aplikaci (APK) passkey ani přihlášení přes Google zatím nejsou dostupné — použijte e-mail a heslo. Passkey si můžete přidat ve webové verzi." : "Toto zařízení nebo prohlížeč passkey nepodporuje — použijte e-mail a heslo."}</p>
          )}
          {passkeys.length > 0 && (
            <p className="hint-text">
              Passkey u účtu: {passkeys.length}
              {passkeys.map((pk) => (
                <span key={pk.id}>
                  {" "}
                  <button
                    type="button"
                    className="btn ghost small"
                    disabled={accountBusy}
                    onClick={() =>
                      withAccountBusy(async () => {
                        await deletePasskey(base, pk.id);
                        setPasskeys(await listPasskeys(base));
                        return "Passkey smazaná.";
                      })
                    }
                  >
                    Smazat passkey z {pk.createdAt.slice(0, 10)}
                  </button>
                </span>
              ))}
            </p>
          )}
        </>
      )}
      {googleMsg && (
        <p className="hint" style={{ marginTop: 12 }}>
          {googleMsg}
        </p>
      )}
      {accountMsg && (
        <p className="hint" style={{ marginTop: 12 }}>
          {accountMsg}
        </p>
      )}
      <button className="btn ghost" onClick={onBack}>
        ← Zpět na Účet rodiče (Synthesis ID)
      </button>
    </div>
  );
}
