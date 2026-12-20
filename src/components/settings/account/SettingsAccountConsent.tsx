import { getSessionToken, setServerConsent } from "../../../lib/serverAi";
import { FEATURE_DISABLED_MESSAGE, featureDisabledClassName } from "../../../lib/featureFlags";
import type { AccountForm } from "./accountForm";

interface Props {
  form: AccountForm;
  onBack: () => void;
  /** Přepínač správce pro serverovou AI (1.19.3): vypnutý =
      banner, souhlas nejde nově udělit; odvolání a výmaz účtu
      zůstávají dostupné. Server hovory odmítne tak jako tak. */
  serverAiEnabled?: boolean;
}

/**
 * Podstránka „Účet rodiče (Synthesis ID)" — Souhlas se serverovým ukládáním
 * (1.18.6). Právě jedno téma: souhlas zákonného zástupce a výmaz
 * dat ze serveru.
 */
export default function SettingsAccountConsent({ form, onBack, serverAiEnabled = true }: Props) {
  const {
    base,
    serverConsent,
    setServerConsentState,
    accountMsg,
    withAccountBusy,
    persistServerState,
  } = form;
  return (
    <div className="card">
      <h2>Souhlas se serverovou cestou AI</h2>
      <p className="sub">
        Souhlas zákonného zástupce se serverovou cestou AI dispečera
        (hovor přes server). Bez souhlasu serverová cesta neběží.
        Synchronizace dat má vlastní souhlas na stránce Synchronizace
        mezi zařízeními.
      </p>
      {!serverAiEnabled && (
        <p className="feature-disabled-banner" role="status" id="server-ai-disabled-note">
          <span className="feature-disabled-note">{FEATURE_DISABLED_MESSAGE}</span>{" "}
          Souhlas nejde nově udělit, odvolání souhlasu a výmaz účtu zůstávají dostupné.
        </p>
      )}
      <div className="row" style={{ marginTop: 12 }}>
        <button
          className={`toggle${serverConsent ? " on" : ""} ${!serverConsent ? featureDisabledClassName(serverAiEnabled) : ""}`.trim()}
          role="switch"
          aria-checked={serverConsent}
          aria-label="Souhlas se serverovou cestou AI"
          aria-describedby={!serverAiEnabled ? "server-ai-disabled-note" : undefined}
          disabled={!getSessionToken() || (!serverAiEnabled && !serverConsent)}
          onClick={() =>
            withAccountBusy(async () => {
              const next = !serverConsent;
              await setServerConsent(base, next, form.settings.language);
              setServerConsentState(next);
              persistServerState({ serverConsent: next });
              return next
                ? "Souhlas udělen — serverová cesta může běžet."
                : "Souhlas odvolán — serverová cesta neběží.";
            })
          }
        />
        <span>
          Souhlasím se serverovou cestou AI dispečera (zákonný zástupce)
        </span>
      </div>
      <p className="hint-text">
        Bez souhlasu serverová cesta neběží. Souhlas lze kdykoli
        odvolat; hovory se na serveru neukládají jako historie.
      </p>
      <p className="hint-text">
        Export celého účtu a smazání celého účtu s opětovným
        ověřením identity najdete v Data účtu na stránce Účet
        rodiče (Synthesis ID).
      </p>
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
