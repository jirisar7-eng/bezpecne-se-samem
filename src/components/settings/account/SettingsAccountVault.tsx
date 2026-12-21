import { useState } from "react";
import {
  deleteMyServerData,
  exportMyAccountData,
  getSessionToken,
  setConsent,
} from "../../../lib/serverAi";
import {
  acceptPairingOffer,
  createPairingOffer,
  createVault,
  decodePairingOffer,
  encodePairingOffer,
  forgetVaultOnDevice,
  isVaultRememberedOnDevice,
  openPairedMaster,
  rememberVaultOnDevice,
  sealMasterForPairing,
  unlockRememberedVault,
  unlockWithPassphrase,
  unlockWithRecovery,
  type PairingAcceptState,
  type PairingOfferState,
  type UnlockedVault,
} from "../../../lib/vault";
import {
  VAULT_CONSENT_VERSION,
  fetchPairingMessage,
  fetchVaultMeta,
  loadVaultSyncState,
  putPairingMessage,
  putVaultMeta,
  vaultSyncNow,
} from "../../../lib/vaultSync";
import type { AccountForm } from "./accountForm";
import { FEATURE_DISABLED_MESSAGE, featureDisabledClassName } from "../../../lib/featureFlags";
import { saveBlobDownload } from "../../../lib/androidShell";

interface Props {
  form: AccountForm;
  onBack: () => void;
  /** Přepínač vault (1.20.0): výchozí vypnutý, fail closed.
      Odvolání souhlasu, export a smazání účtu zůstávají dostupné
      i při vypnuté funkci (práva uživatele). */
  vaultEnabled?: boolean;
}

/**
 * Podstránka „Rodič a účet" — Šifrovaný trezor a GDPR práva
 * (1.20.0). Trezor přenáší API klíče, záznamy hovorů a koncepty
 * mezi zařízeními jen jako ciphertext; server obsah nikdy
 * nevidí. Samostatná fráze trezoru, recovery kód, párování
 * zařízení a volitelné zapamatování na zařízení (výchozí
 * vypnuté). Export celého účtu a smazání účtu s opětovným
 * ověřením identity.
 */
export default function SettingsAccountVault({ form, onBack, vaultEnabled = false }: Props) {
  const { base, accountBusy, accountMsg, withAccountBusy } = form;
  const [passphrase, setPassphrase] = useState("");
  const [recovery, setRecovery] = useState("");
  const [shownRecovery, setShownRecovery] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState<UnlockedVault | null>(null);
  const [remember, setRemember] = useState(false);
  const [offerText, setOfferText] = useState("");
  const [offerState, setOfferState] = useState<PairingOfferState | null>(null);
  const [acceptState, setAcceptState] = useState<PairingAcceptState | null>(null);
  const [pairingCode, setPairingCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const loggedIn = !!getSessionToken();
  const state = loadVaultSyncState();

  const create = () =>
    withAccountBusy(async () => {
      if (passphrase.length < 10) throw new Error("Fráze trezoru musí mít aspoň 10 znaků a být jiná než heslo účtu.");
      await setConsent(base, "vault_storage", true, VAULT_CONSENT_VERSION, form.settings.language);
      const created = await createVault(passphrase);
      await putVaultMeta(base, created.meta, 0);
      setUnlocked(created.vault);
      setShownRecovery(created.recoveryCode);
      const done = await vaultSyncNow(base, created.vault, { enabled: true, importLocal: true });
      return done.lastError
        ? `Trezor založený, synchronizace čeká: ${done.lastError}`
        : "Trezor založený a lokální klíče, záznamy a koncepty přenesené šifrovaně.";
    });

  const unlock = (viaRecovery: boolean) =>
    withAccountBusy(async () => {
      const { meta } = await fetchVaultMeta(base);
      if (!meta) throw new Error("Trezor na serveru zatím není založený.");
      const vault = viaRecovery
        ? await unlockWithRecovery(meta, recovery)
        : await unlockWithPassphrase(meta, passphrase);
      setUnlocked(vault);
      const done = await vaultSyncNow(base, vault, { enabled: true, importLocal: false });
      return done.lastError ? `Odemčeno, synchronizace čeká: ${done.lastError}` : "Trezor odemčený a sladěný.";
    });

  const revoke = () =>
    withAccountBusy(async () => {
      await setConsent(base, "vault_storage", false, VAULT_CONSENT_VERSION, form.settings.language);
      setUnlocked(null);
      await forgetVaultOnDevice();
      return "Souhlas odvolán a trezor ze serveru vymazaný. Klíče a záznamy v tomto zařízení zůstávají.";
    });

  const toggleRemember = (next: boolean) =>
    withAccountBusy(async () => {
      if (!unlocked) throw new Error("Nejdřív trezor odemkněte.");
      if (next) {
        const ok = await rememberVaultOnDevice(unlocked);
        if (!ok) throw new Error("Zapamatování na tomto zařízení není dostupné.");
      } else {
        await forgetVaultOnDevice();
      }
      setRemember(next);
      return next
        ? "Trezor si toto zařízení pamatuje. Kdokoli s odemčeným zařízením a PINem se ke klíčům dostane."
        : "Zapamatování na zařízení vypnuté.";
    });

  const unlockRemembered = () =>
    withAccountBusy(async () => {
      if (!(await isVaultRememberedOnDevice())) throw new Error("Trezor na tomto zařízení zapamatovaný není.");
      const vault = await unlockRememberedVault();
      if (!vault) throw new Error("Zapamatovaný trezor se nepodařilo odemknout.");
      setUnlocked(vault);
      setRemember(true);
      // Po odemčení na zařízení se trezor sám sladí (15. 12.
      // 2026); bez odemčení frází/zapamatování zůstává zamčený
      // a automatická synchronizace ho neodemyká.
      const done = await vaultSyncNow(base, vault, { enabled: true });
      return done.lastError
        ? `Trezor odemčený ze zapamatování na zařízení, synchronizace čeká: ${done.lastError}`
        : "Trezor odemčený ze zapamatování na zařízení a sladěný.";
    });

  // Párování: odemčené zařízení vytvoří nabídku (text pro QR),
  // nové zařízení ji přijme a vrátí jednorázový kód odpovědi,
  // odemčené zařízení pošle šifrovaný master a nové ho převezme.
  const makeOffer = () =>
    withAccountBusy(async () => {
      if (!unlocked) throw new Error("Nejdřív trezor na tomto zařízení odemkněte.");
      const state = await createPairingOffer();
      setOfferState(state);
      setOfferText(encodePairingOffer(state.offer));
      return "Nabídku párování předejte novému zařízení (QR nebo text). Platí 5 minut.";
    });

  const acceptOffer = () =>
    withAccountBusy(async () => {
      const offer = decodePairingOffer(offerText.trim());
      const accepted = await acceptPairingOffer(offer);
      setAcceptState(accepted);
      const id = await putPairingMessage(base, accepted.response as never);
      setPairingCode(id);
      return "Kód odpovědi předejte odemčenému zařízení. Platí 5 minut a jde použít jednou.";
    });

  const sealForNew = () =>
    withAccountBusy(async () => {
      if (!unlocked || !offerState) throw new Error("Nejdřív vytvořte nabídku na odemčeném zařízení.");
      const response = await fetchPairingMessage(base, pairingCode.trim());
      if (!response) throw new Error("Odpověď nového zařízení už není dostupná.");
      const message = await sealMasterForPairing(offerState, response as never, unlocked);
      const id = await putPairingMessage(base, message);
      setPairingCode(id);
      return "Kód pro nové zařízení je připravený. Platí 5 minut a jde použít jednou.";
    });

  const claimPairing = () =>
    withAccountBusy(async () => {
      if (!acceptState) throw new Error("Nejdřív na tomto zařízení přijměte nabídku párování.");
      const message = await fetchPairingMessage(base, pairingCode.trim());
      if (!message) throw new Error("Párovací zpráva už není dostupná (vypršela nebo byla použita).");
      const vault = await openPairedMaster(acceptState, message);
      setUnlocked(vault);
      const done = await vaultSyncNow(base, vault, { enabled: true });
      return done.lastError ? `Spárováno, synchronizace čeká: ${done.lastError}` : "Zařízení spárované a trezor sladěný.";
    });

  const exportAccount = () =>
    withAccountBusy(async () => {
      const data = await exportMyAccountData(base, password);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const saved = await saveBlobDownload(blob, "bezpecne-se-samem-export-uctu.json");
      if (!saved) throw new Error("Export se nepodařilo uložit.");
      return "Export celého účtu stažený jako JSON. Trezor je v něm jen šifrovaně.";
    });

  const deleteAccount = () =>
    withAccountBusy(async () => {
      if (!window.confirm("Opravdu smazat celý účet a všechna jeho data ze serveru? Data v zařízeních zůstanou, anonymní souhrny také.")) {
        return "Smazání zrušeno.";
      }
      try {
        await deleteMyServerData(base, password, confirmEmail);
      } catch (e) {
        // Jediný správce školy: server varuje, že organizace
        // zůstane bez správce; pokračuje se jen po potvrzení.
        if ((e as { code?: string }).code !== "organization_admin_last") throw e;
        if (!window.confirm(`${e instanceof Error ? e.message : ""} Pokračovat ve smazání účtu?`)) {
          return "Smazání zrušeno.";
        }
        await deleteMyServerData(base, password, confirmEmail, true);
      }
      setUnlocked(null);
      return "Účet a všechna data smazána ze serveru. Zůstaly jen anonymní souhrny a anonymizovaná evidence podle retence.";
    });

  return (
    <div className="card">
      <h2>Šifrovaný trezor a vaše data</h2>
      <p className="sub">
        Trezor přenáší API klíče, záznamy hovorů a rozepsané koncepty mezi
        zařízeními jen šifrovaně — server ani poskytovatel obsah nevidí.
        Fráze trezoru je jiná než heslo účtu. Bez fráze a recovery kódu
        trezor neobnoví nikdo. Session, PIN ani povolení skutečného
        volání se nikdy nesynchronizují.
      </p>
      {!vaultEnabled && (
        <p className="feature-disabled-banner" role="status" id="vault-disabled-note">
          <span className="feature-disabled-note">{FEATURE_DISABLED_MESSAGE}</span>{" "}
          {"Trezor zatím nejde zapnout. Odvolání souhlasu, export a smazání účtu zůstávají dostupné."}
        </p>
      )}
      {!loggedIn && <p className="hint-text">Nejdřív se přihlaste na stránce Účet rodiče.</p>}
      <p className="hint-text" role="status">
        {unlocked
          ? "Trezor je na tomto zařízení odemčený."
          : state.lastSyncAt
            ? `Poslední synchronizace trezoru ${new Date(state.lastSyncAt).toLocaleString("cs-CZ")}.`
            : "Trezor je zamčený."}
        {state.conflictWarnings.length > 0 &&
          ` Upozornění: ${state.conflictWarnings.length} záznamů změnilo víc zařízení, platí poslední zápis.`}
      </p>

      <label className="field">
        <span>Fráze trezoru (jiná než heslo účtu)</span>
        <input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} autoComplete="off" />
      </label>
      <div className="row">
        <button type="button" className={`btn ${featureDisabledClassName(vaultEnabled)}`.trim()} disabled={!loggedIn || accountBusy || !vaultEnabled} aria-describedby={!vaultEnabled ? "vault-disabled-note" : undefined} onClick={() => void create()}>
          Založit trezor a přenést z tohoto zařízení
        </button>
        <button type="button" className={`btn ghost ${featureDisabledClassName(vaultEnabled)}`.trim()} disabled={!loggedIn || accountBusy || !vaultEnabled} onClick={() => void unlock(false)}>
          Odemknout frází
        </button>
      </div>
      {shownRecovery && (
        <p className="hint" role="status">
          Recovery kód (uložte mimo zařízení, zobrazí se jen teď): <b>{shownRecovery}</b>
        </p>
      )}
      <label className="field">
        <span>Recovery kód</span>
        <input value={recovery} onChange={(e) => setRecovery(e.target.value)} autoComplete="off" />
      </label>
      <div className="row">
        <button type="button" className="btn ghost small" disabled={!loggedIn || accountBusy || !vaultEnabled} onClick={() => void unlock(true)}>
          Odemknout recovery kódem
        </button>
        <button type="button" className={`btn ghost small ${featureDisabledClassName(vaultEnabled)}`.trim()} disabled={accountBusy || !vaultEnabled} aria-describedby={!vaultEnabled ? "vault-disabled-note" : undefined} onClick={() => void unlockRemembered()}>
          Odemknout zapamatovaný
        </button>
      </div>
      {!vaultEnabled && (
        <p className="hint-text" role="status">
          {"Odemknout zapamatovaný trezor zatím nejde — trezor je dočasně vypnutý. Zapamatované údaje v tomto zařízení se tím nemažou; po zapnutí trezoru půjde odemknout jako dřív."}
        </p>
      )}
      <div className="row" style={{ marginTop: 12 }}>
        <button
          className={`toggle${remember ? " on" : ""}`}
          role="switch"
          aria-checked={remember}
          aria-label="Zapamatovat trezor na tomto zařízení"
          disabled={accountBusy || !unlocked}
          onClick={() => void toggleRemember(!remember)}
        />
        <span>Zapamatovat trezor na tomto zařízení (jen za PINem rodiče, výchozí vypnuté)</span>
      </div>

      <h3>Párování zařízení</h3>
      <p className="sub">Odemčené zařízení vytvoří nabídku, nové ji přijme a vrátí kód odpovědi, odemčené pošle šifrovaný trezor. QR ani kódy neobsahují frázi ani klíč v čitelné podobě.</p>
      <label className="field">
        <span>Nabídka párování (text pro QR / kopírování)</span>
        <textarea value={offerText} onChange={(e) => setOfferText(e.target.value)} rows={3} />
      </label>
      <div className="row">
        <button type="button" className="btn ghost small" disabled={accountBusy || !vaultEnabled} onClick={() => void makeOffer()}>
          Vytvořit nabídku (odemčené zařízení)
        </button>
        <button type="button" className="btn ghost small" disabled={accountBusy || !vaultEnabled} onClick={() => void acceptOffer()}>
          Přijmout nabídku (nové zařízení)
        </button>
      </div>
      <label className="field">
        <span>Jednorázový kód párování</span>
        <input value={pairingCode} onChange={(e) => setPairingCode(e.target.value)} autoComplete="off" />
      </label>
      <div className="row">
        <button type="button" className="btn ghost small" disabled={accountBusy || !offerState} onClick={() => void sealForNew()}>
          Poslat trezor novému zařízení (odemčené)
        </button>
        <button type="button" className="btn ghost small" disabled={accountBusy || !acceptState} onClick={() => void claimPairing()}>
          Převzít trezor kódem (nové zařízení)
        </button>
      </div>

      <h3>Export a smazání (GDPR)</h3>
      <p className="sub">
        Export obsahuje účet, souhlasy, synchronizovaná data, šifrovaný trezor,
        licence, žádosti, tickety a podněty vázané na váš e-mail a členství
        v organizacích — nikdy hesla ani tokeny. Po smazání účtu se tickety
        a podněty anonymizují (kontakt i text) a zůstane jen anonymizovaná
        evidence podle retence a anonymní souhrny bez jmen, adres, záznamů
        a klíčů; malé počty pod prahem 5 se nezveřejňují.
      </p>
      <label className="field">
        <span>Heslo účtu (opětovné ověření)</span>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      </label>
      <label className="field">
        <span>Pro smazání opište e-mail účtu</span>
        <input value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} autoComplete="email" />
      </label>
      <div className="row">
        <button type="button" className="btn ghost small" disabled={!loggedIn || accountBusy} onClick={() => void exportAccount()}>
          Stáhnout export celého účtu (JSON)
        </button>
        <button type="button" className="btn ghost small" disabled={!loggedIn || accountBusy} onClick={() => void revoke()}>
          Odvolat souhlas a smazat trezor ze serveru
        </button>
        <button type="button" className="btn ghost small" disabled={!loggedIn || accountBusy} onClick={() => void deleteAccount()}>
          Smazat celý účet
        </button>
      </div>
      {accountMsg && <p className="hint" style={{ marginTop: 12 }}>{accountMsg}</p>}
      <button className="btn ghost" onClick={onBack}>← Zpět na Rodič a účet</button>
    </div>
  );
}
