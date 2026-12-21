import { useCallback, useEffect, useState } from "react";
import {
  fetchChatgptStatus,
  fetchMe,
  type VolunteerBadge,
  getApiBase,
  getKnownAccountEmail,
  getSessionToken,
  logoutParent,
  peekPendingResetToken,
  peekPendingVerifyToken,
} from "../../lib/serverAi";
import type { Settings } from "../../types";
import type { AccountForm } from "./account/accountForm";
import SettingsAccountLogin from "./account/SettingsAccountLogin";
import SettingsAccountConsent from "./account/SettingsAccountConsent";
import SettingsAccountSync from "./account/SettingsAccountSync";
import SettingsAccountVault from "./account/SettingsAccountVault";
import SettingsAccountChatgpt from "./account/SettingsAccountChatgpt";
import SettingsAccountAdmin from "./account/SettingsAccountAdmin";
import SettingsAccountLicense from "./account/SettingsAccountLicense";
import SettingsAccountUsage from "./account/SettingsAccountUsage";
import { IconPerson, IconShield } from "../MenuIcons";
import {
  FEATURE_DISABLED_MESSAGE,
  cachedFeatureFlags,
  featureDisabledClassName,
  fetchFeatureFlagsState,
  mergeFeatureFlags,
  mergeFeatureFlagsWithOverride,
  type FeatureFlagKey,
} from "../../lib/featureFlags";
import { cachedControlFeatures, fetchControlFeatures } from "../../lib/control";
import { maybeEnableAdminAutoSync } from "../../lib/sync";

interface Props {
  settings: Settings;
  onSave: (settings: Settings) => void;
  onBack: () => void;
  /** Otevře nápovědu (sekce serverové cesty AI). */
  onHelp: (section?: "server-ai") => void;
  /** Otevře podmínky užití (odkaz u souhlasu při registraci). */
  onTerms?: () => void;
}

type AccountSubpage = "login" | "consent" | "sync" | "vault" | "chatgpt" | "license" | "usage" | "admin";

/**
 * Nastavení pro rodiče — Rodič a účet (1.18.6, dřív sekce
 * v nastavení AI dispečera; 1.18.6 rozděleno do podstránek).
 * Hub + tři podstránky, každá právě jedno téma:
 * - Účet rodiče (založení a přihlášení, e-mail + heslo)
 * - Souhlas se serverovým ukládáním (souhlas + výmaz ze serveru)
 * - ChatGPT účet (připojení pro serverovou cestu AI)
 *
 * Účet zakládá jen rodič (dospělý). Děti zůstávají profily pod
 * účtem, žádný dětský login. Aplikace funguje plně i bez účtu, jen
 * lokálně. Souhlas a připojení ChatGPT se ukládají hned přes
 * serverové volání. Adresa backendu se nastavuje v AI dispečer →
 * Serverová cesta (dřív tu byla duplicitně i tady).
 *
 * Stav účtu (UCET-026) je vidět nahoře v hubu i na podstránce
 * Účet rodiče ve všech stavech. Stav se znovu načítá při návratu
 * z podstránky i po přihlášení/registraci (UCET-018), takže
 * ověřený admin vidí Administraci hned, bez reloadu stránky.
 */
export default function SettingsAccount({ settings, onSave, onBack, onHelp, onTerms }: Props) {
  const ai = settings.ai;
  // Odkaz z e-mailu na reset hesla (1.18.16) i na ověření
  // e-mailu (1.18.17) otevře rovnou Účet rodiče, ne rozcestník.
  const [loginMode, setLoginMode] = useState<"login" | "register">("login");
  const [subpage, setSubpage] = useState<AccountSubpage | null>(() =>
    peekPendingResetToken() || peekPendingVerifyToken() ? "login" : null,
  );
  const [serverConsent, setServerConsentState] = useState(ai?.serverConsent ?? false);
  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountMsg, setAccountMsg] = useState<string | null>(null);
  const [chatgptConnected, setChatgptConnected] = useState(ai?.chatgptConnected ?? false);
  const [chatgptEmail, setChatgptEmail] = useState<string | null>(null);
  const [role, setRole] = useState<"user" | "admin">("user");
  const [volunteerBadge, setVolunteerBadge] = useState<VolunteerBadge | null>(null);
  const [emailVerified, setEmailVerified] = useState<boolean | null>(null);
  const [sessionPresent, setSessionPresent] = useState(!!getSessionToken());

  const base = getApiBase(ai?.apiBase);

  /**
   * Znovu načte stav účtu ze serveru (UCET-018/026). Volá se při
   * otevření hubu, při návratu z podstránky a po každém
   * přihlášení/registraci/odhlášení — role se tak nikdy nedrží
   * zastaralá z prvního načtení stránky.
   */
  const refreshAccountState = useCallback(async () => {
    if (!getSessionToken()) {
      setSessionPresent(false);
      setRole("user");
      setVolunteerBadge(null);
      setEmailVerified(null);
      return;
    }
    const me = await fetchMe(base);
    // fetchMe při neplatné session token smaže — pak už
    // přihlášení netvrdíme.
    setSessionPresent(!!getSessionToken());
    if (me) {
      setAccountEmail(me.email);
      setRole(me.role);
      setVolunteerBadge(me.volunteerBadge);
      setEmailVerified(me.emailVerified);
      setServerConsentState(me.serverConsent);
      setChatgptConnected(me.chatgptConnected);
      // SEC-022: uložit stav ověření pro bránu serverové cesty;
      // neznámý stav (null) = neověřeno (fail-closed).
      if (settings.ai?.accountEmailVerified !== (me.emailVerified === true)) {
        onSave({
          ...settings,
          ai: { ...settings.ai, accountEmailVerified: me.emailVerified === true },
        });
      }
    } else if (!getSessionToken()) {
      setRole("user");
      setEmailVerified(null);
    }
    const status = await fetchChatgptStatus(base);
    setChatgptConnected(status.connected);
    setChatgptEmail(status.email ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  useEffect(() => {
    void refreshAccountState();
  }, [refreshAccountState]);

  // QA-001: hub nenabízí vypnuté funkce (registrace/sync/serverová
  // AI). Účinný stav z backend resolveru AND Control; citlivé
  // funkce jsou bez čerstvého ověření zavřené (fail-closed).
  // Klíče osobního odemčení admina bere hodnotu z backendu,
  // Control je nezavře (15. 12. 2026).
  const [featureFlags, setFeatureFlags] = useState<Record<FeatureFlagKey, boolean>>(
    () => mergeFeatureFlags(cachedFeatureFlags(), cachedControlFeatures()),
  );
  const [overrideKeys, setOverrideKeys] = useState<FeatureFlagKey[]>([]);
  useEffect(() => {
    let alive = true;
    void Promise.all([fetchFeatureFlagsState(base), fetchControlFeatures()]).then(
      ([{ flags, overrideKeys: keys }, control]) => {
        if (alive) {
          const merged = mergeFeatureFlagsWithOverride(
            flags,
            control ?? cachedControlFeatures(),
            keys,
          );
          setFeatureFlags(merged);
          setOverrideKeys(keys);
          // Po přihlášení admin účtu s odemčeným sync +
          // extendedSync se plná automatická synchronizace
          // sama zapne (15. 12. 2026, režim sloučení).
          void maybeEnableAdminAutoSync(base, keys, merged, getKnownAccountEmail());
        }
      },
    );
    return () => { alive = false; };
    // sessionPresent: po přihlášení znovu načíst vč. override.
  }, [base, sessionPresent]);

  const withAccountBusy = async (fn: () => Promise<string>) => {
    if (accountBusy) return;
    setAccountBusy(true);
    setAccountMsg(null);
    try {
      const msg = await fn();
      setAccountMsg(msg);
    } catch (e) {
      setAccountMsg(e instanceof Error ? e.message : "Něco se nepovedlo.");
    } finally {
      setAccountBusy(false);
    }
  };

  /** Souhlas a stav ChatGPT se po úspěšném serverovém volání uloží i lokálně. */
  const persistServerState = (next: {
    serverConsent?: boolean;
    chatgptConnected?: boolean;
    accountEmailVerified?: boolean;
  }) => {
    onSave({
      ...settings,
      ai: {
        ...ai,
        serverConsent: next.serverConsent ?? serverConsent,
        chatgptConnected: next.chatgptConnected ?? chatgptConnected,
        // SEC-022: ověření e-mailu pro bránu serverové cesty AI.
        accountEmailVerified:
          next.accountEmailVerified ?? ai?.accountEmailVerified ?? false,
      },
    });
  };

  const form: AccountForm = {
    settings,
    base,
    serverConsent,
    setServerConsentState,
    accountEmail,
    setAccountEmail,
    accountPassword,
    setAccountPassword,
    accountBusy,
    accountMsg,
    chatgptConnected,
    setChatgptConnected,
    chatgptEmail,
    setChatgptEmail,
    withAccountBusy,
    persistServerState,
    onHelp,
    onTerms,
    refreshAccountState,
  };
  const backToHub = () => {
    setSubpage(null);
    void refreshAccountState();
  };

  if (subpage === "login") return <SettingsAccountLogin form={form} onBack={backToHub} initialMode={loginMode} />;
  if (subpage === "consent")
    return <SettingsAccountConsent form={form} onBack={backToHub} serverAiEnabled={featureFlags.serverAi} />;
  if (subpage === "sync")
    return (
      <SettingsAccountSync
        form={form}
        onBack={backToHub}
        syncEnabled={featureFlags.sync}
        extendedSyncEnabled={featureFlags.extendedSync}
        adminOverrideSync={overrideKeys.includes("sync") && overrideKeys.includes("extendedSync")}
      />
    );
  if (subpage === "vault")
    return <SettingsAccountVault form={form} onBack={backToHub} vaultEnabled={featureFlags.vault} />;
  if (subpage === "chatgpt") return <SettingsAccountChatgpt form={form} onBack={backToHub} />;
  if (subpage === "license") return <SettingsAccountLicense base={base} onBack={backToHub} />;
  if (subpage === "usage")
    return (
      <>
        <SettingsAccountUsage base={base} language={settings.language} />
        <button className="btn ghost" onClick={backToHub}>← Zpět</button>
      </>
    );
  if (subpage === "admin" && role === "admin")
    return <SettingsAccountAdmin base={base} onBack={backToHub} />;

  const knownEmail = getKnownAccountEmail();
  const openLogin = (mode: "login" | "register") => {
    setLoginMode(mode);
    setSubpage("login");
  };
  return (
    <div className="card">
      <h2><IconPerson size={24} /> Rodič a účet</h2>
      <div className="check" role="status" style={{ marginBottom: 12 }}>
        {sessionPresent ? (
          <>
            <b>
              Přihlášeno{accountEmail ? ` jako ${accountEmail}` : ""}
              {role === "admin" ? " (administrátor)" : ""}
            </b>
            {emailVerified === false && (
              <> E-mail zatím není ověřený — ověřte ho odkazem z e-mailu na stránce Účet rodiče.</>
            )}
            {emailVerified === true && <> E-mail je ověřený ✓</>}
            {volunteerBadge && (
              <>
                {" "}
                <span
                  className="volunteer-role-badge"
                  style={{
                    display: "inline-block",
                    padding: "2px 10px",
                    borderRadius: 999,
                    fontWeight: 700,
                    background: "var(--surface-2, rgba(29,122,85,.14))",
                    border: "1px solid var(--border, rgba(0,0,0,.18))",
                  }}
                >
                  {volunteerBadge.labelCs}
                </span>{" "}
                Dobrovolnická práce běží v Controlu podle vašich oprávnění.
              </>
            )}
          </>
        ) : knownEmail ? (
          <>
            <b>Nejste přihlášeni.</b> Účet {knownEmail} je v tomto zařízení známý.
          </>
        ) : (
          <>
            <b>Nejste přihlášeni.</b> Účet je volitelný, aplikace funguje plně i bez něj.
          </>
        )}
      </div>

      {sessionPresent ? (
        <div className="row">
          <button type="button" className="btn" style={{ flex: 1, marginTop: 0 }} onClick={() => openLogin("login")}>
            Účet rodiče
          </button>
          <button
            type="button"
            className="btn ghost"
            style={{ flex: 1, marginTop: 0 }}
            disabled={accountBusy}
            onClick={() =>
              withAccountBusy(async () => {
                await logoutParent(base);
                setSessionPresent(false);
                setRole("user");
                setEmailVerified(null);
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
      ) : (
        <div className="row">
          <button type="button" className="btn" style={{ flex: 1, marginTop: 0 }} onClick={() => openLogin("login")}>
            Přihlásit se
          </button>
          <button
            type="button"
            className={`btn ghost ${featureDisabledClassName(featureFlags.registration)}`.trim()}
            style={{ flex: 1, marginTop: 0 }}
            disabled={!featureFlags.registration}
            aria-disabled={!featureFlags.registration || undefined}
            aria-describedby={!featureFlags.registration ? "registration-disabled-note" : undefined}
            onClick={() => openLogin("register")}
          >
            Založit účet
          </button>
        </div>
      )}
      {!sessionPresent && !featureFlags.registration && (
        <p className="sub feature-disabled-note" role="status" id="registration-disabled-note">
          {FEATURE_DISABLED_MESSAGE} Přihlášení existujících účtů funguje dál a aplikace běží i bez účtu.
        </p>
      )}
      {accountMsg && <p className="sub" role="status">{accountMsg}</p>}

      <details className="song-lyrics" style={{ marginTop: 12 }}>
        <summary>Co účet umí a co zatím ne</summary>
        <p className="sub">
          Účet slouží k přihlášení, k serverové cestě AI dispečera a
          volitelně k synchronizaci mezi zařízeními. Bez zapnuté
          synchronizace zůstávají profily, pokrok i nastavení jen
          v tomto zařízení. Děti jsou profily pod účtem rodiče, žádný
          dětský login.
        </p>
      </details>

      {/* Vypnutá funkce zešedne, ale řádek zůstává klikací:
          uvnitř je odvolání souhlasu a výmaz účtu (práva
          uživatele nesmí zmizet, 1.19.3). */}
      <button
        type="button"
        className={`menu-row ${featureDisabledClassName(featureFlags.serverAi)}`.trim()}
        style={{ marginTop: 12 }}
        onClick={() => setSubpage("consent")}
      >
        <span className="menu-text">
          Souhlas se serverovou cestou AI
          <small className={`menu-sub${!featureFlags.serverAi ? " feature-disabled-note" : ""}`}>
            {featureFlags.serverAi
              ? "Souhlas zákonného zástupce a výmaz účtu ze serveru"
              : `${FEATURE_DISABLED_MESSAGE} Souhlas a výmaz účtu zůstávají dostupné.`}
          </small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button
        type="button"
        className={`menu-row ${featureDisabledClassName(featureFlags.sync)}`.trim()}
        onClick={() => setSubpage("sync")}
      >
        <span className="menu-text">
          Synchronizace mezi zařízeními
          <small className={`menu-sub${!featureFlags.sync ? " feature-disabled-note" : ""}`}>
            {featureFlags.sync
              ? "Profily, pokrok a nastavení na všech zařízeních — jen se souhlasem"
              : `${FEATURE_DISABLED_MESSAGE} Export dat a odvolání souhlasu zůstávají dostupné.`}
          </small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button
        type="button"
        className={`menu-row ${featureDisabledClassName(featureFlags.vault)}`.trim()}
        onClick={() => setSubpage("vault")}
      >
        <span className="menu-text">
          Šifrovaný trezor a vaše data
          <small className={`menu-sub${!featureFlags.vault ? " feature-disabled-note" : ""}`}>
            {featureFlags.vault
              ? "API klíče a záznamy šifrovaně mezi zařízeními, export a smazání účtu"
              : `${FEATURE_DISABLED_MESSAGE} Export a smazání účtu zůstávají dostupné.`}
          </small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="menu-row" onClick={() => setSubpage("chatgpt")}>
        <span className="menu-text">
          ChatGPT účet
          <small className="menu-sub">Připojení zatím není dostupné — vysvětlení uvnitř</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>

      <button type="button" className="menu-row" onClick={() => setSubpage("license")}>
        <span className="menu-text">
          Licence
          <small className="menu-sub">Bezplatná licence pro školy a partnery — základní funkce jsou zdarma i bez ní</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="menu-row" onClick={() => setSubpage("usage")}>
        <span className="menu-text">
          Způsob užívání a limity profilů
          <small className="menu-sub">Doma hned do 5 profilů, škola po schválení 30 na učitele — vše zdarma, o víc lze požádat</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>

      {role === "admin" && sessionPresent && (
        <button type="button" className="menu-row" onClick={() => setSubpage("admin")}>
          <span className="menu-ico" aria-hidden="true"><IconShield size={20} /></span>
          <span className="menu-text">
            Administrace
            <small className="menu-sub">Přepínače funkcí, licence, podněty, tickety, statistiky a role účtů — jen pro administrátory</small>
          </span>
          <span className="chev" aria-hidden="true">›</span>
        </button>
      )}

      <button className="btn ghost" onClick={onBack}>
        ← Zpět
      </button>
    </div>
  );
}
