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
  resendVerification,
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
import SettingsAccountDevices from "./account/SettingsAccountDevices";
import SettingsAccountPassword from "./account/SettingsAccountPassword";
import SettingsAccountData from "./account/SettingsAccountData";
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
  /** Rodičovská část je odemčená PINem v této relaci (1.20.9). */
  parentUnlocked?: boolean;
  /** Chráněná část účtu bez odemčení: App nabídne PIN a vrátí se sem. */
  onRequirePin?: () => void;
  /** Otevře nápovědu (sekce serverové cesty AI). */
  onHelp: (section?: "server-ai") => void;
  /** Otevře podmínky užití (odkaz u souhlasu při registraci). */
  onTerms?: () => void;
}

type AccountSubpage =
  | "login"
  | "consent"
  | "sync"
  | "devices"
  | "password"
  | "data"
  | "vault"
  | "chatgpt"
  | "license"
  | "usage"
  | "admin";

/** Podstránky dostupné bez PINu: přihlášení a licence ke čtení. */
const PUBLIC_SUBPAGES: AccountSubpage[] = ["login", "license"];

/**
 * Účet rodiče (Synthesis ID) — hub (1.20.9, kontrakt Účtu rodiče
 * 18. 12. 2026; Sam je výchozí vzor s propracovanějším rozsahem).
 * Přihlášení je bez PINu: bez PINu je vidět jen stav
 * Přihlášeno/Nepřihlášeno bez e-mailu, přihlašovací formulář,
 * popis obnovy PINu a licence ke čtení. Za PINem jsou souhlasy,
 * synchronizace, přihlášená zařízení, změna hesla, data účtu
 * (export a smazání celého účtu, přesunuto z trezoru), trezor,
 * ChatGPT účet, způsob užívání, administrace a odhlášení.
 * Reset hesla a ověření e-mailu z odkazu jdou vždy bez PINu.
 *
 * Účet zakládá jen rodič (dospělý). Děti zůstávají profily pod
 * účtem, žádný dětský login. Aplikace funguje plně i bez účtu, jen
 * lokálně. Stav účtu se znovu načítá při návratu z podstránky
 * i po přihlášení/registraci, takže ověřený admin vidí
 * Administraci hned, bez reloadu stránky. Načítání, offline
 * a vypršená session mají vlastní text a nesplývají
 * s nepřihlášením.
 */
export default function SettingsAccount({ settings, onSave, onBack, onHelp, onTerms, parentUnlocked = false, onRequirePin }: Props) {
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
  // Stav načtení účtu: načítání / offline / vypršená session se
  // nesmí tvářit jako nepřihlášení (kontrakt Účtu rodiče).
  const [accountLoadState, setAccountLoadState] = useState<
    "loading" | "ready" | "offline" | "expired"
  >(() => (getSessionToken() ? "loading" : "ready"));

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
      setAccountLoadState((prev) => (prev === "expired" ? prev : "ready"));
      return;
    }
    const me = await fetchMe(base);
    // fetchMe při neplatné session token smaže — pak už
    // přihlášení netvrdíme a řekneme, že session vypršela.
    const stillPresent = !!getSessionToken();
    setSessionPresent(stillPresent);
    if (me) {
      setAccountLoadState("ready");
      // E-mail rodiče se bez PINu neukazuje ani nedrží ve
      // formuláři; po odemčení PINem se stav načte znovu.
      if (parentUnlocked) setAccountEmail(me.email);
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
    } else if (!stillPresent) {
      setAccountLoadState("expired");
      setRole("user");
      setEmailVerified(null);
      setVolunteerBadge(null);
    } else {
      // Token v zařízení je, server neodpověděl: offline stav,
      // ne nepřihlášení.
      setAccountLoadState("offline");
    }
    const status = await fetchChatgptStatus(base);
    setChatgptConnected(status.connected);
    setChatgptEmail(status.email ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, parentUnlocked]);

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

  /** Chráněná podstránka bez PINu se neotevře — nejdřív PIN. */
  const openSubpage = (page: AccountSubpage) => {
    if (!parentUnlocked && !PUBLIC_SUBPAGES.includes(page)) {
      onRequirePin?.();
      return;
    }
    setSubpage(page);
  };

  if (subpage === "login")
    return (
      <SettingsAccountLogin
        form={form}
        onBack={backToHub}
        initialMode={loginMode}
        parentUnlocked={parentUnlocked}
      />
    );
  if (subpage && !parentUnlocked && !PUBLIC_SUBPAGES.includes(subpage)) {
    // Pojistka: chráněná část se bez PINu neukáže, ani kdyby se
    // stav podstránky přenesl přes zamčení relace.
    return (
      <div className="card">
        <h2><IconPerson size={24} /> Účet rodiče (Synthesis ID)</h2>
        <p className="sub">
          Tahle část účtu je za PINem rodiče. Přihlášení, reset
          hesla, ověření e-mailu a licence fungují i bez PINu.
        </p>
        <button type="button" className="btn" onClick={() => onRequirePin?.()}>
          Odemknout PINem
        </button>
        <button className="btn ghost" onClick={backToHub}>
          ← Zpět
        </button>
      </div>
    );
  }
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
  if (subpage === "devices") return <SettingsAccountDevices form={form} onBack={backToHub} />;
  if (subpage === "password") return <SettingsAccountPassword form={form} onBack={backToHub} />;
  if (subpage === "data") return <SettingsAccountData form={form} onBack={backToHub} />;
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

  const openLogin = (mode: "login" | "register") => {
    setLoginMode(mode);
    setSubpage("login");
  };
  const pinSuffix = parentUnlocked ? "" : " · za PINem";
  return (
    <div className="card">
      <h2><IconPerson size={24} /> Účet rodiče (Synthesis ID)</h2>
      <div className="check" role="status" style={{ marginBottom: 12 }}>
        {accountLoadState === "loading" ? (
          <b>Načítám stav účtu…</b>
        ) : accountLoadState === "expired" ? (
          <>
            <b>Přihlášení vypršelo.</b> Přihlaste se prosím znovu —
            přihlášení funguje i bez PINu.
          </>
        ) : accountLoadState === "offline" ? (
          <>
            <b>Stav účtu se nepodařilo zjistit.</b> Server teď
            neodpovídá, přihlášení v tomto zařízení zůstává.
            Trénink funguje i bez účtu.
          </>
        ) : sessionPresent && !parentUnlocked ? (
          <>
            <b>Přihlášeno.</b> E-mail a správa účtu jsou za PINem
            rodiče.
          </>
        ) : sessionPresent ? (
          <>
            <b>
              Přihlášeno{accountEmail ? ` jako ${accountEmail}` : ""}
              {role === "admin" ? " (administrátor)" : ""}
              .
            </b>
            {emailVerified === false && <> E-mail zatím není ověřený.</>}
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
            {emailVerified === false && accountEmail && (
              <div className="row">
                <button
                  type="button"
                  className="btn ghost small"
                  style={{ marginTop: 8 }}
                  disabled={accountBusy}
                  onClick={() =>
                    withAccountBusy(async () =>
                      resendVerification(base, accountEmail, settings.language),
                    )
                  }
                >
                  Poslat ověřovací e-mail znovu
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <b>Nepřihlášeno.</b> Aplikace funguje plně i bez účtu,
            jen v tomto zařízení.
          </>
        )}
      </div>

      {!sessionPresent ? (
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
      ) : !parentUnlocked ? (
        <div className="row">
          <button
            type="button"
            className="btn"
            style={{ flex: 1, marginTop: 0 }}
            onClick={() => onRequirePin?.()}
          >
            Odemknout správu účtu PINem
          </button>
        </div>
      ) : null}
      {!sessionPresent && !featureFlags.registration && (
        <p className="sub feature-disabled-note" role="status" id="registration-disabled-note">
          Registrace zatím není otevřená. Přihlášení existujících účtů funguje dál a aplikace běží i bez účtu.
        </p>
      )}
      {accountMsg && <p className="sub" role="status">{accountMsg}</p>}

      <p className="sub" style={{ marginTop: 12 }}>
        Zapomenutý PIN obnovíte přihlášením k Účtu rodiče na
        obrazovce PINu (Zapomenutý PIN) — server ověří e-mail
        a heslo a pak si nastavíte nový PIN. PIN se nikdy
        neposílá na server ani nesynchronizuje mezi zařízeními.
      </p>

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
          uvnitř je odvolání souhlasu (práva uživatele nesmí
          zmizet). Chráněné řádky bez PINu nejdřív nabídnou PIN. */}
      <button
        type="button"
        className={`menu-row ${featureDisabledClassName(featureFlags.serverAi)}`.trim()}
        style={{ marginTop: 12 }}
        onClick={() => openSubpage("consent")}
      >
        <span className="menu-text">
          Souhlas se serverovou cestou AI
          <small className={`menu-sub${!featureFlags.serverAi ? " feature-disabled-note" : ""}`}>
            {featureFlags.serverAi
              ? `Souhlas zákonného zástupce a výmaz účtu ze serveru${pinSuffix}`
              : `${FEATURE_DISABLED_MESSAGE} Souhlas a výmaz účtu zůstávají dostupné.${pinSuffix}`}
          </small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button
        type="button"
        className={`menu-row ${featureDisabledClassName(featureFlags.sync)}`.trim()}
        onClick={() => openSubpage("sync")}
      >
        <span className="menu-text">
          Synchronizace mezi zařízeními
          <small className={`menu-sub${!featureFlags.sync ? " feature-disabled-note" : ""}`}>
            {featureFlags.sync
              ? `Profily, pokrok a nastavení na všech zařízeních — jen se souhlasem${pinSuffix}`
              : `${FEATURE_DISABLED_MESSAGE} Export dat a odvolání souhlasu zůstávají dostupné.${pinSuffix}`}
          </small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      {sessionPresent && (
        <>
          <button type="button" className="menu-row" onClick={() => openSubpage("devices")}>
            <span className="menu-text">
              Přihlášená zařízení
              <small className="menu-sub">
                {`Kde všude je účet přihlášený, odhlásit ostatní zařízení i odhlásit všude${pinSuffix}`}
              </small>
            </span>
            <span className="chev" aria-hidden="true">›</span>
          </button>
          <button type="button" className="menu-row" onClick={() => openSubpage("password")}>
            <span className="menu-text">
              Změna hesla
              <small className="menu-sub">
                {`Nové heslo aspoň 12 znaků, ostatní zařízení se odhlásí${pinSuffix}`}
              </small>
            </span>
            <span className="chev" aria-hidden="true">›</span>
          </button>
          <button type="button" className="menu-row" onClick={() => openSubpage("data")}>
            <span className="menu-text">
              Data účtu: export a smazání
              <small className="menu-sub">
                {`Stáhnout export celého účtu (JSON) nebo smazat celý účet${pinSuffix}`}
              </small>
            </span>
            <span className="chev" aria-hidden="true">›</span>
          </button>
        </>
      )}
      <button
        type="button"
        className={`menu-row ${featureDisabledClassName(featureFlags.vault)}`.trim()}
        onClick={() => openSubpage("vault")}
      >
        <span className="menu-text">
          Šifrovaný trezor
          <small className={`menu-sub${!featureFlags.vault ? " feature-disabled-note" : ""}`}>
            {featureFlags.vault
              ? `API klíče a záznamy šifrovaně mezi zařízeními${pinSuffix}`
              : `${FEATURE_DISABLED_MESSAGE} Odvolání souhlasu zůstává dostupné.${pinSuffix}`}
          </small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="menu-row" onClick={() => openSubpage("chatgpt")}>
        <span className="menu-text">
          ChatGPT účet
          <small className="menu-sub">{`Připojení zatím není dostupné — vysvětlení uvnitř${pinSuffix}`}</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>

      <button type="button" className="menu-row" onClick={() => openSubpage("license")}>
        <span className="menu-text">
          Licence
          <small className="menu-sub">Bezplatná licence pro školy a partnery — základní funkce jsou zdarma i bez ní</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="menu-row" onClick={() => openSubpage("usage")}>
        <span className="menu-text">
          Způsob užívání a limity profilů
          <small className="menu-sub">
            {`Doma hned do 5 profilů, škola po schválení 30 na učitele — vše zdarma, o víc lze požádat${pinSuffix}`}
          </small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>

      {parentUnlocked && role === "admin" && sessionPresent && (
        <button type="button" className="menu-row" onClick={() => openSubpage("admin")}>
          <span className="menu-ico" aria-hidden="true"><IconShield size={20} /></span>
          <span className="menu-text">
            Administrace
            <small className="menu-sub">Přepínače funkcí, licence, podněty, tickety, statistiky a role účtů — jen pro administrátory</small>
          </span>
          <span className="chev" aria-hidden="true">›</span>
        </button>
      )}

      {parentUnlocked && sessionPresent && (
        <button
          type="button"
          className="btn ghost"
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
              return "Odhlášeno. Toto zařízení je odhlášené, ostatní zařízení zůstávají přihlášená.";
            })
          }
        >
          Odhlásit se
        </button>
      )}

      <button className="btn ghost" onClick={onBack}>
        ← Zpět
      </button>
    </div>
  );
}
