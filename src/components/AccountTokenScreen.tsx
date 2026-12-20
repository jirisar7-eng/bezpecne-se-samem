import { useEffect, useRef, useState } from "react";
import SamMascot from "./SamMascot";
import {
  clearPendingResetToken,
  clearPendingVerifyToken,
  completePasswordReset,
  setKnownAccountEmail,
  setSessionToken,
  verifyEmail,
} from "../lib/serverAi";

/**
 * Úzká obrazovka akce z e-mailového odkazu (ROD-269/273, 1.18.21):
 * reset hesla (?reset=<token>) a ověření e-mailu (#overeni=<token>)
 * běží bez rodičovského PINu — rodič z e-mailu nemá narazit na PIN
 * bránu, o které odkaz nic neříká. Obrazovka umí jen akci z tokenu:
 * neodemyká PIN, neotevírá nastavení ani účet a po dokončení vede
 * zpět domů (přihlášení pak proběhne přes PIN jako obvykle).
 * ?ucet=1 bez tokenu dál jde přes PIN (App).
 *
 * Neplatný nebo expirovaný token: srozumitelná chyba, účet se
 * nemění a session v zařízení zůstává, jak byla.
 */

export type AccountTokenKind = "reset" | "verify";

interface Props {
  kind: AccountTokenKind;
  token: string;
  /** Base URL backendu z nastavení AI. */
  apiBase: string;
  /** Hotovo / zavřít — zpět domů, PIN zůstává zamčený. */
  onDone: () => void;
}

export default function AccountTokenScreen({ kind, token, apiBase, onDone }: Props) {
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordAgain, setNewPasswordAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const verifyAttemptedRef = useRef(false);

  const isInvalidTokenError = (e: unknown) =>
    e instanceof Error && /neplatný|vypršel|expir/i.test(e.message);

  const submitReset = async () => {
    if (busy) return;
    if (newPassword.length < 12) {
      setMessage("Nové heslo musí mít aspoň 12 znaků.");
      return;
    }
    if (newPassword !== newPasswordAgain) {
      setMessage("Hesla se neshodují — zkuste to prosím znovu.");
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await completePasswordReset(apiBase, token, newPassword);
      clearPendingResetToken();
      // Server po resetu ruší všechny sessiony účtu — stará session
      // v zařízení už neplatí, smažeme ji a poctivě to řekneme.
      setSessionToken(null);
      setNewPassword("");
      setNewPasswordAgain("");
      setDone(true);
      setMessage(
        "Heslo je změněné a e-mail účtu je tím ověřený. Z bezpečnostních důvodů jste byli odhlášeni — přihlaste se novým heslem v nastavení Účet rodiče (Synthesis ID) (přes rodičovský PIN).",
      );
    } catch (e) {
      if (isInvalidTokenError(e)) {
        clearPendingResetToken();
        setInvalid(true);
        setMessage(
          "Odkaz pro reset hesla je neplatný nebo vypršel (platí 1 hodinu). Heslo ani účet se nezměnily. Nový odkaz si vyžádejte v nastavení Účet rodiče (Synthesis ID) tlačítkem „Zapomněl/a jsem heslo“.",
        );
      } else {
        setMessage(
          e instanceof Error
            ? `${e.message} Heslo se nezměnilo — zkuste to prosím znovu.`
            : "Reset hesla se nezdařil. Heslo se nezměnilo.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const submitVerify = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await verifyEmail(apiBase, token);
      clearPendingVerifyToken();
      if (result.email) setKnownAccountEmail(result.email);
      // Backend po ověření ruší všechny sessiony účtu a novou
      // nevrací — stará session v zařízení už neplatí.
      setSessionToken(null);
      setDone(true);
      setMessage(
        result.message ??
          "E-mail je ověřený. Děkujeme. Z bezpečnostních důvodů jste byli odhlášeni — přihlaste se znovu v nastavení Účet rodiče (Synthesis ID) (přes rodičovský PIN).",
      );
    } catch (e) {
      if (isInvalidTokenError(e)) {
        clearPendingVerifyToken();
        setInvalid(true);
        setMessage(
          "Ověřovací odkaz je neplatný nebo vypršel (platí 24 hodin). Účet se nezměnil. Nový odkaz si nechte poslat v nastavení Účet rodiče (Synthesis ID) tlačítkem „Poslat ověřovací e-mail znovu“.",
        );
      } else {
        setMessage(
          e instanceof Error
            ? `${e.message} Účet se nezměnil — zkuste to prosím znovu.`
            : "Ověření e-mailu se nezdařilo. Účet se nezměnil.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  /* Ověření z odkazu se dokončí hned po otevření, bez dalšího kliku. */
  useEffect(() => {
    if (kind !== "verify" || verifyAttemptedRef.current) return;
    verifyAttemptedRef.current = true;
    void submitVerify();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const close = () => {
    if (kind === "reset") clearPendingResetToken();
    else clearPendingVerifyToken();
    onDone();
  };

  return (
    <div className="card">
      <div className="intro-hero">
        <SamMascot width={72} />
        <div>
          <span className="train-badge">PRO RODIČE</span>
          <h2>{kind === "reset" ? "Nastavení nového hesla" : "Ověření e-mailu"}</h2>
        </div>
      </div>
      {kind === "reset" && !done && !invalid && (
        <>
          <p className="sub">
            Přišli jste z odkazu v e-mailu. Zadejte nové heslo k účtu
            rodiče (aspoň 12 znaků), dvakrát stejně. Rodičovský PIN k tomu
            nepotřebujete a tahle obrazovka nic jiného neodemyká.
          </p>
          <label htmlFor="token-new-password">Nové heslo (min. 12 znaků)</label>
          <input
            type="password"
            id="token-new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Nové heslo"
            autoComplete="new-password"
          />
          <label htmlFor="token-new-password-again">Nové heslo znovu</label>
          <input
            type="password"
            id="token-new-password-again"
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
              disabled={busy || newPassword.length < 12 || newPasswordAgain.length < 12}
              onClick={() => void submitReset()}
            >
              Nastavit nové heslo
            </button>
          </div>
        </>
      )}
      {kind === "verify" && !done && !invalid && (
        <>
          <p className="sub">
            Přišli jste z ověřovacího odkazu v e-mailu. Ověření právě
            dokončujeme — rodičovský PIN k tomu nepotřebujete a tahle
            obrazovka nic jiného neodemyká.
          </p>
          <div className="row">
            <button
              type="button"
              className="btn small"
              style={{ flex: 1, marginTop: 0 }}
              disabled={busy}
              onClick={() => void submitVerify()}
            >
              {busy ? "Ověřuji e-mail…" : "Zkusit ověření znovu"}
            </button>
          </div>
        </>
      )}
      {message && (
        <p className="hint" role="status" style={{ marginTop: 12 }}>
          {message}
        </p>
      )}
      <button type="button" className="btn ghost" onClick={close}>
        {done || invalid ? "Zpět domů" : "← Zpět domů bez dokončení"}
      </button>
    </div>
  );
}
