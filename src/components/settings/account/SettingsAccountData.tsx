import { useState } from "react";
import {
  deleteMyServerData,
  exportMyAccountData,
  getSessionToken,
} from "../../../lib/serverAi";
import { saveBlobDownload } from "../../../lib/androidShell";
import type { AccountForm } from "./accountForm";

interface Props {
  form: AccountForm;
  onBack: () => void;
}

/**
 * Podstránka „Účet rodiče (Synthesis ID)" — Data účtu (1.20.9,
 * kontrakt Účtu rodiče 18. 12. 2026). Export celého účtu
 * a smazání celého účtu se přesunuly ze Šifrovaného trezoru sem,
 * do účtu, stejně jako v ostatních aplikacích se Samem; trezor
 * si nechává svůj souhlas a šifrování. Za PINem rodiče, po
 * opětovném ověření heslem a u smazání i opsáním e-mailu.
 * Dostupné i při vypnutých funkcích — práva uživatele nesmí
 * zmizet s přepínačem.
 */
export default function SettingsAccountData({ form, onBack }: Props) {
  const { base, accountBusy, accountMsg, withAccountBusy } = form;
  const [password, setPassword] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const loggedIn = !!getSessionToken();

  const exportAccount = () =>
    withAccountBusy(async () => {
      const data = await exportMyAccountData(base, password);
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const saved = await saveBlobDownload(
        blob,
        "bezpecne-se-samem-export-uctu.json",
      );
      if (!saved) throw new Error("Export se nepodařilo uložit.");
      return "Export celého účtu stažený jako JSON. Trezor je v něm jen šifrovaně.";
    });

  const deleteAccount = () =>
    withAccountBusy(async () => {
      if (
        !window.confirm(
          "Opravdu smazat celý účet a všechna jeho data ze serveru? Data v zařízeních zůstanou, anonymní souhrny také.",
        )
      ) {
        return "Smazání zrušeno.";
      }
      try {
        await deleteMyServerData(base, password, confirmEmail);
      } catch (e) {
        // Jediný správce školy: server varuje, že organizace
        // zůstane bez správce; pokračuje se jen po potvrzení.
        if ((e as { code?: string }).code !== "organization_admin_last") throw e;
        if (
          !window.confirm(
            `${e instanceof Error ? e.message : ""} Pokračovat ve smazání účtu?`,
          )
        ) {
          return "Smazání zrušeno.";
        }
        await deleteMyServerData(base, password, confirmEmail, true);
      }
      setPassword("");
      setConfirmEmail("");
      form.persistServerState({
        chatgptConnected: false,
        accountEmailVerified: false,
      });
      await form.refreshAccountState();
      onBack();
      return "Účet a všechna data smazána ze serveru. Zůstaly jen anonymní souhrny a anonymizovaná evidence podle retence.";
    });

  return (
    <div className="card">
      <h2>Data účtu: export a smazání</h2>
      <p className="sub">
        Export obsahuje účet, souhlasy, synchronizovaná data,
        šifrovaný trezor, licence, žádosti, tickety a podněty
        vázané na váš e-mail a členství v organizacích — nikdy
        hesla ani tokeny. Po smazání účtu se tickety a podněty
        anonymizují (kontakt i text) a zůstane jen anonymizovaná
        evidence podle retence a anonymní souhrny bez jmen, adres,
        záznamů a klíčů; malé počty pod prahem 5 se nezveřejňují.
      </p>
      <p className="sub">
        Smazání celého účtu smaže účet ve všech aplikacích se
        Samem najednou. Data uložená jen v tomto zařízení tím
        nezmizí.
      </p>
      {!loggedIn && (
        <p className="hint-text">
          Nejdřív se přihlaste na stránce Účet rodiče (Synthesis ID).
        </p>
      )}
      <label className="field">
        <span>Heslo účtu (opětovné ověření)</span>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
        />
      </label>
      <label className="field">
        <span>Pro smazání opište e-mail účtu</span>
        <input
          value={confirmEmail}
          onChange={(e) => setConfirmEmail(e.target.value)}
          autoComplete="email"
        />
      </label>
      <div className="row">
        <button
          type="button"
          className="btn ghost small"
          disabled={!loggedIn || accountBusy || !password}
          onClick={() => void exportAccount()}
        >
          Stáhnout export celého účtu (JSON)
        </button>
        <button
          type="button"
          className="btn ghost small"
          disabled={!loggedIn || accountBusy || !password || !confirmEmail.trim()}
          onClick={() => void deleteAccount()}
        >
          Smazat celý účet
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
