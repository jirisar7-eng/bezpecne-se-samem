import { useEffect, useState } from "react";
import {
  ENTITLEMENT_LABELS,
  effectiveEntitlements,
  fetchLicensePublicKey,
  licenseHolderName,
  licenseStatus,
  loadStoredLicenseToken,
  parseLicenseToken,
  storeLicenseToken,
  storedLicensePayload,
  verifyLicenseOnline,
  verifyLicenseTokenOffline,
  type Entitlement,
  type LicensePayload,
  type LicenseServerStatus,
} from "../../../lib/license";
import {
  activateOrHeartbeat,
  deleteControlInstallation,
  isControlOptOut,
  loadControlLicense,
  setControlCountry,
  setControlOptOut,
  type ControlCountry,
  type ControlLicenseMeta,
} from "../../../lib/control";

interface Props {
  base: string;
  onBack: () => void;
}

const STATUS_LABELS: Record<LicenseServerStatus, string> = {
  valid: "platná",
  grace: "po platnosti — běží ochranná lhůta 30 dní, požádejte prosím o prodloužení",
  expired: "vypršela — platí základní edice COMMUNITY, data i pokrok zůstávají",
  revoked: "zneplatněná serverem — platí základní edice COMMUNITY",
  invalid: "server ji neuznal jako platnou",
};

/**
 * Podstránka „Účet rodiče (Synthesis ID)" — Licence (1.19.0). Právě jedno téma:
 * aktuální edice a vložení bezplatné licence pro školu/partnera.
 * Bez licence platí COMMUNITY zdarma se všemi základními
 * funkcemi; licence nic neodemyká za peníze a základní funkce
 * nikdy neblokuje.
 */
export default function SettingsAccountLicense({ base, onBack }: Props) {
  const [payload, setPayload] = useState<LicensePayload | null>(() => storedLicensePayload());
  const [serverStatus, setServerStatus] = useState<LicenseServerStatus | null>(null);
  const [offlineOk, setOfflineOk] = useState<boolean | null>(null);
  const [input, setInput] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Automatický bezplatný klíč instalace (Synthesis Control, 1.19.0).
  const [controlMeta, setControlMeta] = useState<ControlLicenseMeta | null>(() =>
    loadControlLicense(),
  );
  const [controlOptOut, setControlOptOutState] = useState<boolean>(() => isControlOptOut());
  const [controlBusy, setControlBusy] = useState(false);
  const [controlMsg, setControlMsg] = useState<string | null>(null);

  // Uloženou licenci při otevření ověřit: offline podpis i online
  // stav (server zná zneplatnění). Bez spojení platí místní stav.
  useEffect(() => {
    const token = loadStoredLicenseToken();
    if (!token) return;
    let cancelled = false;
    void (async () => {
      const jwk = await fetchLicensePublicKey(base);
      const offline = await verifyLicenseTokenOffline(token, jwk);
      if (!cancelled) setOfflineOk(offline);
      try {
        const result = await verifyLicenseOnline(base, token);
        if (cancelled) return;
        setServerStatus(result.status);
        if (result.status === "revoked" || result.status === "invalid") {
          // Zneplatněná licence nesmí dál platit ani místně.
          storeLicenseToken(null);
        }
      } catch {
        /* bez spojení rozhoduje místní platnost a podpis */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [base]);

  // Klíč instalace se při otevření stránky tiše sladí se serverem
  // (aktivace při prvním spojení, jinak heartbeat podle throttlingu
  // v lib/control). Bez spojení se nic neděje a nic neblokuje.
  useEffect(() => {
    if (isControlOptOut()) return;
    let cancelled = false;
    void activateOrHeartbeat().then(() => {
      if (!cancelled) setControlMeta(loadControlLicense());
    });
    return () => {
      cancelled = true;
    };
  }, [base]);

  const chooseCountry = async (value: string) => {
    if (controlBusy) return;
    const country: ControlCountry | null = value === "CZ" || value === "SK" ? value : null;
    setControlMeta(setControlCountry(country));
    setControlBusy(true);
    setControlMsg(null);
    try {
      const result = await activateOrHeartbeat(undefined, { force: true });
      setControlMeta(loadControlLicense());
      setControlMsg(
        country === null
          ? "Země je nastavená jako neuvedená a dál se neposílá."
          : result
            ? "Země je uložená a odeslaná na server."
            : "Země je uložená v tomto zařízení a odešle se při příštím spojení se serverem.",
      );
    } finally {
      setControlBusy(false);
    }
  };

  const disableControl = async () => {
    if (controlBusy) return;
    setControlBusy(true);
    setControlMsg(null);
    try {
      // Nejdřív výmaz na serveru (potřebuje uložený klíč), pak
      // opt-out a lokální výmaz; pořadí drží lib/control.
      const serverDeleted = await deleteControlInstallation();
      setControlOptOut(true);
      setControlOptOutState(true);
      setControlMeta(null);
      setControlMsg(
        serverDeleted
          ? "Klíč instalace je vypnutý a smazaný v tomto zařízení i na serveru. Aplikace dál funguje zdarma bez něj."
          : "Klíč instalace je vypnutý a smazaný v tomto zařízení. Server se nepodařilo kontaktovat, záznam na serveru proto může zůstat. Aplikace dál funguje zdarma bez něj.",
      );
    } finally {
      setControlBusy(false);
    }
  };

  const enableControl = async () => {
    if (controlBusy) return;
    setControlBusy(true);
    setControlMsg(null);
    try {
      setControlOptOut(false);
      setControlOptOutState(false);
      const result = await activateOrHeartbeat(undefined, { force: true });
      setControlMeta(loadControlLicense());
      setControlMsg(
        result
          ? "Klíč instalace je znovu zapnutý."
          : "Klíč instalace je znovu zapnutý a vytvoří se při příštím spojení se serverem.",
      );
    } finally {
      setControlBusy(false);
    }
  };

  const submit = async () => {
    if (busy) return;
    const token = input.trim();
    const parsed = parseLicenseToken(token);
    if (!parsed) {
      setMsg("Token nemá platný tvar licence pro Bezpečně se Samem.");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const result = await verifyLicenseOnline(base, token);
      setServerStatus(result.status);
      if (result.status === "valid" || result.status === "grace") {
        storeLicenseToken(token);
        setPayload(parsed.payload);
        setInput("");
        setMsg(
          result.status === "valid"
            ? "Licence je platná a uložená v tomto zařízení."
            : "Licence je po platnosti, ale běží ochranná lhůta — uložena, požádejte prosím o prodloužení.",
        );
        const jwk = await fetchLicensePublicKey(base);
        setOfflineOk(await verifyLicenseTokenOffline(token, jwk));
      } else if (result.status === "expired") {
        setMsg("Licence vypršela, neuložili jsme ji. Základní funkce zůstávají zdarma.");
      } else if (result.status === "revoked") {
        setMsg("Licence byla zneplatněná, neuložili jsme ji.");
      } else {
        setMsg("Server licenci neuznal jako platnou, neuložili jsme ji.");
      }
    } catch {
      // Bez spojení: rozhodne offline ověření podpisu, je-li možné.
      const jwk = await fetchLicensePublicKey(base);
      const offline = await verifyLicenseTokenOffline(token, jwk);
      setOfflineOk(offline);
      if (offline === true && licenseStatus(parsed.payload) !== "expired") {
        storeLicenseToken(token);
        setPayload(parsed.payload);
        setInput("");
        setMsg(
          "Server není dostupný. Podpis licence sedí, uložili jsme ji; platnost se ověří při příštím spojení.",
        );
      } else if (offline === false) {
        setMsg("Podpis licence nesedí, neuložili jsme ji.");
      } else {
        setMsg(
          "Server není dostupný a podpis se v tomto prohlížeči nepodařilo ověřit offline. Licenci jsme neuložili, zkuste to prosím s připojením.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    storeLicenseToken(null);
    setPayload(null);
    setServerStatus(null);
    setOfflineOk(null);
    setMsg("Licence odebrána. Platí základní edice COMMUNITY zdarma.");
  };

  const status: LicenseServerStatus | null = payload
    ? (serverStatus ?? licenseStatus(payload))
    : null;
  const extraEntitlements = payload
    ? effectiveEntitlements(payload).filter((e) => e !== "sam.training.core")
    : [];
  const holder = payload ? licenseHolderName(payload) : "";

  return (
    <div className="card">
      <h2>Licence</h2>
      <div className="check" role="status" style={{ marginBottom: 12 }}>
        <b>Aktuální edice:</b>{" "}
        {payload?.edition === "GRANTED_PARTNER"
          ? "GRANTED_PARTNER — licence pro školu nebo partnera, zdarma"
          : "COMMUNITY — zdarma, bez registrace"}
        {payload && holder && (
          <>
            <br />
            Držitel licence: {holder}
          </>
        )}
        {payload && (
          <>
            <br />
            Platnost do:{" "}
            {payload.expires_at
              ? new Date(payload.expires_at).toLocaleDateString("cs-CZ")
              : "bez omezení platnosti"}
            <br />
            Stav licence: {status ? STATUS_LABELS[status] : ""}
            {offlineOk === true && (
              <>
                <br />
                Podpis licence ověřen offline.
              </>
            )}
          </>
        )}
        {extraEntitlements.length > 0 && (
          <>
            <br />
            Funkce navíc:{" "}
            {extraEntitlements
              .map((e: Entitlement) => ENTITLEMENT_LABELS[e])
              .join(", ")}
          </>
        )}
      </div>

      <h3>Automatický bezplatný klíč této instalace</h3>
      {controlOptOut ? (
        <>
          <p className="sub">
            Klíč instalace je vypnutý. Aplikace nic neposílá a všechny základní
            funkce fungují zdarma i bez něj.
          </p>
          <button
            type="button"
            className="btn"
            disabled={controlBusy}
            onClick={() => void enableControl()}
          >
            Znovu zapnout klíč instalace
          </button>
        </>
      ) : (
        <>
          <div className="check" role="status" style={{ marginBottom: 12 }}>
            {controlMeta?.licenseId ? (
              <>
                <b>Edice:</b> {controlMeta.edition ?? "COMMUNITY"} — zdarma
                <br />
                Číslo klíče: <span data-no-translate>{controlMeta.licenseId}</span>
                <br />
                Stav klíče:{" "}
                {controlMeta.status === "revoked"
                  ? "zneplatněný serverem — platí základní edice COMMUNITY"
                  : "aktivní"}
                <br />
                Poslední spojení se serverem:{" "}
                {controlMeta.lastSyncAt
                  ? new Date(controlMeta.lastSyncAt).toLocaleString("cs-CZ")
                  : "zatím žádné"}
              </>
            ) : (
              <>
                Klíč se vytvoří automaticky a zdarma při prvním spojení se
                serverem. Bez spojení aplikace funguje dál jako dosud.
              </>
            )}
          </div>
          <p className="sub">
            Klíč patří jen této instalaci aplikace. Server dostane pouze
            náhodné pseudonymní číslo instalace, název produktu, verzi
            aplikace a platformu — žádné údaje dítěte, žádnou polohu a žádný účet. Slouží
            k tomu, aby administrátor mohl zapínat a vypínat funkce a
            počítat aktivní instalace. Základní funkce klíč nikdy neblokuje.
          </p>
          <label htmlFor="set-control-country">Země (nepovinné)</label>
          <select
            id="set-control-country"
            value={controlMeta?.countryChosen ? (controlMeta.country ?? "") : ""}
            disabled={controlBusy}
            onChange={(e) => void chooseCountry(e.target.value)}
          >
            <option value="">Neuvedeno</option>
            <option value="CZ">Česko</option>
            <option value="SK">Slovensko</option>
          </select>
          <p className="sub">
            Země se posílá jen tehdy, když ji tady výslovně zvolíte. Bez volby
            se neposílá žádná země.
          </p>
          <button
            type="button"
            className="btn ghost"
            disabled={controlBusy}
            onClick={() => void disableControl()}
          >
            Vypnout a smazat klíč
          </button>
        </>
      )}
      {controlMsg && (
        <p className="sub" role="status">
          {controlMsg}
        </p>
      )}

      <p className="sub">
        Bez licence máte všechny základní funkce zdarma. Licence je jen pro
        školy, školky, kroužky a partnery, kteří dostanou funkce navíc
        (například tiskové balíčky; školní správu tříd a žáků licence
        zatím jen připravuje a zapne se, až bude hotová a globálně
        povolená). Všechny
        edice jsou zdarma. Znění licencí čeká na právní revizi.
      </p>
      <p className="sub">
        Globální přepínače funkcí administrátora jsou nadřazené licenci: ani
        platná licence nezapne funkci, kterou administrátor vypnul. Skutečné
        volání z aplikace navíc vždy vyžaduje povolení rodiče a zatím vůbec
        není aktivní.
      </p>

      <label htmlFor="set-license-token">Licenční token od školy nebo partnera</label>
      <textarea
        id="set-license-token"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder="Vložte sem licenční token"
        rows={4}
        autoComplete="off"
        data-no-translate
      />
      <button
        type="button"
        className="btn"
        disabled={busy || !input.trim()}
        onClick={() => void submit()}
      >
        Ověřit a uložit licenci
      </button>
      {payload && (
        <button type="button" className="btn ghost" disabled={busy} onClick={remove}>
          Odebrat licenci z tohoto zařízení
        </button>
      )}
      {msg && (
        <p className="sub" role="status">
          {msg}
        </p>
      )}

      <button className="btn ghost" onClick={onBack}>
        ← Zpět na Účet rodiče (Synthesis ID)
      </button>
    </div>
  );
}
