import { useEffect, useState } from "react";
import { IconPin, IconShield } from "../MenuIcons";
import { isAndroidShell } from "../../lib/androidShell";
import {
  locationConsent,
  notificationsConsent,
  permissionState,
  requestLocationOnce,
  requestPermission,
  setLocationConsent,
  setNotificationsConsent,
  showAppNotification,
  type PermissionState,
} from "../../lib/permissions";

/**
 * Nastavení pro rodiče — Oprávnění zařízení (1.20.0).
 * Princip minimálních oprávnění: poloha jen jednorázově na
 * vyžádání rodiče/uživatele (výchozí vypnutá, nikdy průběžné
 * sledování, souřadnice zůstávají v zařízení), notifikace jen
 * připomínky/aktualizace po souhlasu, úložiště aplikační +
 * systémový výběr souboru bez širokého čtení, mikrofon a kamera
 * v APK bez oprávnění (žádná funkce je nepoužívá).
 */
export default function SettingsPermissions({ onBack }: { onBack: () => void }) {
  const [locConsent, setLocConsent] = useState(locationConsent());
  const [notifConsent, setNotifConsent] = useState(notificationsConsent());
  const [locState, setLocState] = useState<PermissionState>(permissionState("location"));
  const [notifState, setNotifState] = useState<PermissionState>(permissionState("notifications"));
  const [coords, setCoords] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const shell = isAndroidShell();

  useEffect(() => {
    const onPermission = (event: Event) => {
      const detail = (event as CustomEvent).detail as { kind?: string; state?: string };
      if (detail?.kind === "location") setLocState(permissionState("location"));
      if (detail?.kind === "notifications") setNotifState(permissionState("notifications"));
    };
    window.addEventListener("sam-permission", onPermission);
    return () => window.removeEventListener("sam-permission", onPermission);
  }, []);

  const stateText = (state: PermissionState): string =>
    state === "granted"
      ? "Povoleno v systému"
      : state === "denied"
        ? "Nepovoleno v systému"
        : state === "not_required"
          ? "Oprávnění není potřeba"
          : state === "not_used"
            ? "Nepoužívá se"
            : "Stav zjistí prohlížeč při použití";

  const toggleLocation = async () => {
    const next = !locConsent;
    setLocConsent(next);
    setLocationConsent(next);
    setCoords("");
    if (next) {
      await requestPermission("location");
      setLocState(permissionState("location"));
    }
  };

  const toggleNotifications = async () => {
    const next = !notifConsent;
    setNotifConsent(next);
    setNotificationsConsent(next);
    if (next) {
      await requestPermission("notifications");
      setNotifState(permissionState("notifications"));
    }
  };

  const findLocation = async () => {
    if (!locConsent || busy) return;
    setBusy(true);
    setCoords("");
    const result = await requestLocationOnce();
    setBusy(false);
    setLocState(permissionState("location"));
    if (result.ok && result.lat !== undefined && result.lon !== undefined) {
      const acc = result.accuracy ? ` (přesnost asi ${Math.round(result.accuracy)} m)` : "";
      setCoords(`${result.lat.toFixed(5)}, ${result.lon.toFixed(5)}${acc}`);
    } else {
      setCoords("Polohu se nepodařilo zjistit. Zkontrolujte povolení polohy v systému.");
    }
  };

  return (
    <div className="card">
      <h2><IconShield size={24} /> Oprávnění zařízení</h2>
      <p className="sub">
        Aplikace žádá jen o oprávnění, která konkrétní funkce opravdu
        potřebuje, a vždy až po vašem zapnutí tady. Nic z toho není
        zapnuté samo od sebe.
      </p>

      <h3><IconPin size={20} /> Poloha</h3>
      <div className="row">
        <button
          className={`toggle${locConsent ? " on" : ""}`}
          role="switch"
          aria-checked={locConsent}
          aria-label="Jednorázová poloha na vyžádání"
          onClick={toggleLocation}
        />
        <span>Jednorázová poloha na vyžádání</span>
      </div>
      <p className="hint-text">
        Jen pro tahák a učení polohy: poloha se zjistí jednorázově,
        až když stisknete tlačítko níže. Aplikace polohu nikdy
        nesleduje průběžně ani na pozadí. Souřadnice zůstávají jen
        v tomto zařízení a na server se neposílají. Stav: {stateText(locState)}.
      </p>
      <p>
        <button type="button" className="btn" onClick={findLocation} disabled={busy || !locConsent}>
          {busy ? "Zjišťuji polohu…" : "Zjistit polohu teď"}
        </button>
        {!locConsent && <span className="hint-text"> Nejdřív zapněte přepínač výše.</span>}
      </p>
      {coords && <p aria-live="polite">{coords}</p>}

      <h3>Notifikace</h3>
      <div className="row">
        <button
          className={`toggle${notifConsent ? " on" : ""}`}
          role="switch"
          aria-checked={notifConsent}
          aria-label="Notifikace připomínek a aktualizací"
          onClick={toggleNotifications}
        />
        <span>Notifikace připomínek a aktualizací</span>
      </div>
      <p className="hint-text">
        Jen připomínky tréninku a oznámení o nové verzi, po vašem
        souhlasu. Žádné reklamy. Stav: {stateText(notifState)}.
      </p>
      <p>
        <button
          type="button"
          className="btn ghost"
          disabled={!notifConsent}
          onClick={() =>
            showAppNotification("Bezpečně se Samem", "Zkušební notifikace — takhle bude vypadat připomínka.")
          }
        >
          Poslat zkušební notifikaci
        </button>
        {!notifConsent && <span className="hint-text"> Nejdřív zapněte přepínač výše.</span>}
      </p>

      <h3>Úložiště a soubory</h3>
      <p className="hint-text">
        Data aplikace jsou v jejím vlastním úložišti v zařízení.
        Export si sami uložíte do Stažených, nebo si v systémovém
        dialogu vyberete místo a název souboru; import vybíráte
        systémovým výběrem souboru. Aplikace nemá oprávnění číst
        ostatní soubory v zařízení. Stav: {stateText(permissionState("storage"))}.
      </p>

      <h3>Mikrofon a kamera</h3>
      <p className="hint-text">
        {shell
          ? "V Android aplikaci (APK) žádná funkce mikrofon ani kameru nepoužívá, proto k nim aplikace nemá oprávnění. Hlasový vstup je v APK záměrně vypnutý; odpovídá se klikáním nebo psaním."
          : "Ve webové verzi se mikrofon použije jen pro hlasový vstup po zapnutí rodičem v nastavení Zvuk a hovor a po povolení v prohlížeči. Kameru aplikace nepoužívá."}
      </p>

      <h3>Instalace aktualizací</h3>
      <p className="hint-text">
        {shell
          ? "Aktualizace APK se stahuje jen z vlastního serveru, ověří se její otisk a instalaci vždy potvrzujete v systémovém instalátoru. Povolení instalace z tohoto zdroje si systém vyžádá jen při aktualizaci."
          : "Webová verze se aktualizuje sama přes prohlížeč; instalace APK je popsaná na stránce stažení."}
      </p>

      <p>
        <button type="button" className="btn ghost" onClick={onBack}>
          Zpět na nastavení
        </button>
      </p>
    </div>
  );
}
