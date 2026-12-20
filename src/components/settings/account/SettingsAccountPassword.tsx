import { useState } from "react";
import {
  NEW_PASSWORD_MIN_LENGTH,
  changeAccountPassword,
  getSessionToken,
} from "../../../lib/serverAi";
import type { AccountForm } from "./accountForm";

interface Props {
  form: AccountForm;
  onBack: () => void;
}

/**
 * Podstránka „Účet rodiče (Synthesis ID)" — Změna hesla (1.20.9,
 * kontrakt Účtu rodiče 18. 12. 2026). Za PINem rodiče: současné
 * heslo + nové heslo aspoň 12 znaků (politika Synthesis ID,
 * sjednoceno ze starých 8). Změna hesla odhlásí ostatní
 * zařízení, toto zůstává přihlášené. Zapomenuté heslo se dál
 * řeší odkazem z e-mailu bez PINu na přihlašovací stránce.
 */
export default function SettingsAccountPassword({ form, onBack }: Props) {
  const { base, accountBusy, accountMsg, withAccountBusy } = form;
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordAgain, setNewPasswordAgain] = useState("");
  const loggedIn = !!getSessionToken();

  const change = () =>
    withAccountBusy(async () => {
      if (newPassword.length < NEW_PASSWORD_MIN_LENGTH) {
        throw new Error("Nové heslo musí mít aspoň 12 znaků.");
      }
      if (newPassword !== newPasswordAgain) {
        throw new Error("Hesla se neshodují — zkuste to prosím znovu.");
      }
      const revoked = await changeAccountPassword(
        base,
        currentPassword,
        newPassword,
      );
      setCurrentPassword("");
      setNewPassword("");
      setNewPasswordAgain("");
      return revoked > 0
        ? `Heslo je změněné. Ostatní zařízení (${revoked}) byla odhlášena, toto zůstává přihlášené.`
        : "Heslo je změněné. Toto zařízení zůstává přihlášené.";
    });

  return (
    <div className="card">
      <h2>Změna hesla</h2>
      <p className="sub">
        Nové heslo k Účtu rodiče (Synthesis ID) musí mít aspoň
        12 znaků a musí se lišit od současného. Po změně se ostatní
        zařízení odhlásí a budou potřebovat nové heslo; toto
        zařízení zůstává přihlášené. Když současné heslo nevíte,
        použijte „Zapomněl/a jsem heslo“ na přihlašovací stránce —
        odkaz z e-mailu funguje i bez PINu.
      </p>
      {!loggedIn && (
        <p className="hint-text">
          Nejdřív se přihlaste na stránce Účet rodiče (Synthesis ID).
        </p>
      )}
      <label className="field">
        <span>Současné heslo</span>
        <input
          type="password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          autoComplete="current-password"
        />
      </label>
      <label className="field">
        <span>Nové heslo (min. 12 znaků)</span>
        <input
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          autoComplete="new-password"
        />
      </label>
      <label className="field">
        <span>Nové heslo znovu</span>
        <input
          type="password"
          value={newPasswordAgain}
          onChange={(e) => setNewPasswordAgain(e.target.value)}
          autoComplete="new-password"
        />
      </label>
      <div className="row">
        <button
          type="button"
          className="btn small"
          style={{ flex: 1, marginTop: 0 }}
          disabled={
            !loggedIn ||
            accountBusy ||
            !currentPassword ||
            newPassword.length < NEW_PASSWORD_MIN_LENGTH ||
            newPasswordAgain.length < NEW_PASSWORD_MIN_LENGTH
          }
          onClick={() => void change()}
        >
          Změnit heslo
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
