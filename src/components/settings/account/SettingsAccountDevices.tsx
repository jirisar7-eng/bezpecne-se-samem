import { useCallback, useEffect, useState } from "react";
import {
  fetchAccountSessions,
  getSessionToken,
  logoutEverywhere,
  revokeOtherAccountSessions,
  type AccountSessionInfo,
} from "../../../lib/serverAi";
import type { AccountForm } from "./accountForm";

interface Props {
  form: AccountForm;
  onBack: () => void;
}

/** Lidský název aplikace Synthesis podle clientApp ze serveru. */
const CLIENT_APP_LABELS: Record<string, string> = {
  "bezpecne-se-samem": "Bezpečně se Samem",
  "samovy-minihry": "Samovy minihry",
  "matematika-se-samem": "Matematika se Samem",
};

function formatWhen(iso: string | null, language: string | undefined): string {
  if (!iso) return "neznámo";
  const date = new Date(iso.includes("T") ? iso : `${iso.replace(" ", "T")}Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(language === "sk" ? "sk-SK" : "cs-CZ");
}

/**
 * Podstránka „Účet rodiče (Synthesis ID)" — Přihlášená zařízení
 * (1.20.9, kontrakt Účtu rodiče 18. 12. 2026). Za PINem rodiče:
 * seznam platných přihlášení účtu napříč aplikacemi Synthesis,
 * odhlášení ostatních zařízení s heslem a odhlášení všude
 * včetně tohoto zařízení. Dokud není společný účet Synthesis ID
 * na serveru zapnutý, server seznam odmítne a stránka to řekne
 * poctivě, místo aby předstírala prázdný seznam.
 */
export default function SettingsAccountDevices({ form, onBack }: Props) {
  const { base, accountBusy, accountMsg, withAccountBusy } = form;
  const [sessions, setSessions] = useState<AccountSessionInfo[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const loggedIn = !!getSessionToken();

  const reload = useCallback(async () => {
    if (!getSessionToken()) return;
    setLoadError(null);
    try {
      setSessions(await fetchAccountSessions(base));
    } catch (e) {
      setSessions(null);
      setLoadError(
        e instanceof Error ? e.message : "Seznam zařízení se nepodařilo načíst.",
      );
    }
  }, [base]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const revokeOthers = () =>
    withAccountBusy(async () => {
      const revoked = await revokeOtherAccountSessions(base, password);
      setPassword("");
      await reload();
      return revoked > 0
        ? `Ostatní zařízení odhlášena (${revoked}). Toto zařízení zůstává přihlášené.`
        : "Žádné další zařízení nebylo přihlášené. Toto zařízení zůstává přihlášené.";
    });

  const logoutAll = () =>
    withAccountBusy(async () => {
      if (
        !window.confirm(
          "Odhlásit účet na všech zařízeních včetně tohoto? Na každém zařízení se budete muset přihlásit znovu.",
        )
      ) {
        return "Odhlášení všude zrušeno.";
      }
      const revoked = await logoutEverywhere(base, password);
      setPassword("");
      setSessions(null);
      form.persistServerState({
        chatgptConnected: false,
        accountEmailVerified: false,
      });
      await form.refreshAccountState();
      onBack();
      return revoked > 0
        ? `Odhlášeno všude (${revoked} dalších zařízení i toto).`
        : "Odhlášeno všude. Žádné další zařízení přihlášené nebylo.";
    });

  return (
    <div className="card">
      <h2>Přihlášená zařízení</h2>
      <p className="sub">
        Tady vidíte, kde všude je váš Účet rodiče (Synthesis ID)
        přihlášený — ve všech aplikacích se Samem. Když zařízení
        ztratíte nebo ho už nepoužíváte, odhlaste ho odsud. Odhlášení
        ostatních zařízení i odhlášení všude vyžaduje heslo účtu.
      </p>
      {!loggedIn && (
        <p className="hint-text">
          Nejdřív se přihlaste na stránce Účet rodiče (Synthesis ID).
        </p>
      )}
      {loggedIn && sessions === null && !loadError && (
        <p className="hint-text" role="status">Načítám seznam zařízení…</p>
      )}
      {loadError && (
        <p className="hint" role="alert">
          {loadError} Seznam zařízení běží přes společný účet
          Synthesis ID; dokud není na serveru zapnutý, ukáže se až
          po jeho zapnutí.
        </p>
      )}
      {sessions !== null && sessions.length === 0 && (
        <p className="hint-text" role="status">
          Server nehlásí žádné platné přihlášení.
        </p>
      )}
      {sessions?.map((session, index) => (
        <div key={`${session.clientApp}-${session.createdAt}-${index}`} className="check" style={{ marginBottom: 8 }}>
          <b>
            {CLIENT_APP_LABELS[session.clientApp] ?? session.clientApp}
            {session.current ? " — toto zařízení" : ""}
          </b>
          {session.deviceLabel ? <> · {session.deviceLabel}</> : null}
          <br />
          <span className="hint-text">
            Přihlášeno {formatWhen(session.createdAt, form.settings.language)}
            {session.lastSeenAt
              ? `, naposledy aktivní ${formatWhen(session.lastSeenAt, form.settings.language)}`
              : ""}
            .
          </span>
        </div>
      ))}

      <label className="field">
        <span>Heslo účtu (opětovné ověření)</span>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
        />
      </label>
      <div className="row">
        <button
          type="button"
          className="btn ghost small"
          disabled={!loggedIn || accountBusy || !password}
          onClick={() => void revokeOthers()}
        >
          Odhlásit ostatní zařízení
        </button>
        <button
          type="button"
          className="btn ghost small"
          disabled={!loggedIn || accountBusy || !password}
          onClick={() => void logoutAll()}
        >
          Odhlásit všude
        </button>
      </div>
      {accountMsg && (
        <p className="hint" style={{ marginTop: 12 }} role="status">
          {accountMsg}
        </p>
      )}
      <button className="btn ghost" onClick={onBack}>
        ← Zpět na Účet rodiče (Synthesis ID)
      </button>
    </div>
  );
}
