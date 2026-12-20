import { useEffect, useState } from "react";
import type { Settings } from "../../types";
import { APP_VERSION, APP_VERSION_LABEL } from "../../data/version";
import { checkVersionJson } from "../../lib/updateManager";
import {
  androidVersionCode,
  cancelApkUpdate,
  checkApkUpdate,
  downloadAndInstallApkUpdate,
  installPreparedApkUpdate,
  isAndroidShell,
  type ApkUpdate,
} from "../../lib/androidShell";
import { IconGear } from "../MenuIcons";

interface Props {
  settings: Settings;
  onSave: (settings: Settings) => void;
  onBack: () => void;
}

/**
 * Nastavení — Aktualizace (Synthesis Updater 1.20.8).
 * Právě jedno téma v kategorii Aplikace, bez PINu: kontrola,
 * stažení i instalace aktualizace jdou bez PINu (rozhodnutí
 * Jiřího 18. 12. 2026); ověření SHA-256 a systémová instalace
 * s Play Protect platí dál. Web/PWA: automatické aktualizace jako
 * dosud. APK: společný kontrakt metadat (waveId, Co je nového
 * CZ/SK, velikost), stahování s procenty, ověření SHA-256
 * v nativním obalu a teprve po ťuknutí rodiče systémový
 * instalátor s Play Protect. Žádná vynucená aktualizace.
 */
type UpdaterState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "current" }
  | { kind: "new"; update: ApkUpdate }
  | { kind: "downloading"; update: ApkUpdate; percent: number; done: number; total: number }
  | { kind: "verifying"; update: ApkUpdate }
  | { kind: "ready"; update: ApkUpdate }
  | { kind: "sha-error" }
  | { kind: "error" };

const mb = (bytes: number) => Math.max(1, Math.round(bytes / 1048576));

export default function SettingsUpdates({ settings, onSave, onBack }: Props) {
  const [autoUpdate, setAutoUpdate] = useState(settings.autoUpdate ?? true);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [updater, setUpdater] = useState<UpdaterState>({ kind: "idle" });
  const inApk = isAndroidShell();
  const language = settings.language ?? "cs";

  // Události nativního obalu: průběh stahování, ověřování, hotovo.
  useEffect(() => {
    const onEvent = (event: Event) => {
      const detail = (event as CustomEvent).detail as {
        state?: string;
        percent?: number;
        done?: number;
        total?: number;
      } | undefined;
      if (!detail?.state) return;
      setUpdater((prev) => {
        const update = "update" in prev ? prev.update : null;
        switch (detail.state) {
          case "downloading":
            return update
              ? {
                  kind: "downloading",
                  update,
                  percent: detail.percent ?? 0,
                  done: detail.done ?? 0,
                  total: detail.total ?? update.sizeBytes ?? 0,
                }
              : prev;
          case "verifying":
            return update ? { kind: "verifying", update } : prev;
          case "ready":
            return update ? { kind: "ready", update } : prev;
          case "sha-mismatch":
            return { kind: "sha-error" };
          case "cancelled":
            return update ? { kind: "new", update } : { kind: "idle" };
          case "error":
            return { kind: "error" };
          default:
            return prev;
        }
      });
    };
    window.addEventListener("sam-updater", onEvent);
    return () => window.removeEventListener("sam-updater", onEvent);
  }, []);

  const manualCheck = async () => {
    setChecking(true);
    setResult(null);
    try {
      // Service worker (PWA): vynutit kontrolu nové verze hned.
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) await reg.update();
      }
      const newer = await checkVersionJson(fetch, APP_VERSION);
      if (newer) {
        setResult("Nová verze je připravená. Aktualizuji…");
        window.setTimeout(() => window.location.reload(), 600);
      } else {
        setResult(`Máte nejnovější verzi ${APP_VERSION_LABEL}.`);
      }
    } catch {
      setResult("Kontrola se nepodařila — zkuste to prosím znovu, až budete online.");
    } finally {
      setChecking(false);
    }
  };

  const checkApk = async () => {
    const code = androidVersionCode();
    if (code === null) {
      setUpdater({ kind: "error" });
      return;
    }
    setUpdater({ kind: "checking" });
    const update = await checkApkUpdate(fetch, settings.ai?.apiBase ?? "", code);
    setUpdater(update ? { kind: "new", update } : { kind: "current" });
  };

  const startDownload = (update: ApkUpdate) => {
    setUpdater({
      kind: "downloading",
      update,
      percent: 0,
      done: 0,
      total: update.sizeBytes ?? 0,
    });
    if (!downloadAndInstallApkUpdate(update, language)) {
      setUpdater({ kind: "error" });
    }
  };

  return (
    <div className="card">
      <h2><IconGear size={24} /> Aktualizace</h2>
      <p className="sub">
        Současná verze: Bezpečně se Samem {APP_VERSION_LABEL}.
      </p>
      {inApk ? (
        <div aria-live="polite">
          {(updater.kind === "idle" || updater.kind === "current") && (
            <>
              <p className="hint-text">
                {updater.kind === "current"
                  ? `Máte nejnovější verzi ${APP_VERSION_LABEL}.`
                  : "Aktualizaci Android aplikace můžete zkontrolovat, stáhnout a nainstalovat tady bez PINu. Kontrola se ptá jen na číslo verze — žádné údaje o dítěti se neposílají."}
              </p>
              <button type="button" className="btn ghost" onClick={() => void checkApk()}>
                Zkontrolovat aktualizace
              </button>
            </>
          )}
          {updater.kind === "checking" && (
            <p className="hint-text" role="status">Kontroluju, jestli je nová verze…</p>
          )}
          {updater.kind === "new" && (
            <>
              <p className="hint-text">
                Je připravená verze {updater.update.version}
                {updater.update.sizeBytes
                  ? ` (ke stažení ${mb(updater.update.sizeBytes)} MB)`
                  : ""}
                .
              </p>
              {updater.update.waveId && (
                <p className="hint-text">
                  Součást společné vlny {updater.update.waveId}.
                </p>
              )}
              {updater.update.releaseNotes[language].length > 0 && (
                <>
                  <p className="hint-text"><strong>Co je nového</strong></p>
                  <ul>
                    {updater.update.releaseNotes[language].map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </>
              )}
              {updater.update.minSupportedVersionCode !== null &&
                (androidVersionCode() ?? 0) < updater.update.minSupportedVersionCode && (
                  <p className="hint-text">
                    Tato verze už není podporovaná. Doporučujeme aktualizovat,
                    ale aplikace dál funguje a nic vás nenutí.
                  </p>
                )}
              <div className="row">
                <button
                  type="button"
                  className="btn"
                  onClick={() => startDownload(updater.update)}
                >
                  Stáhnout aktualizaci
                </button>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setUpdater({ kind: "idle" })}
                >
                  Později
                </button>
              </div>
            </>
          )}
          {updater.kind === "downloading" && (
            <>
              <p className="hint-text" role="status">
                Stahuju aktualizaci… {updater.percent} %
                {updater.total > 0
                  ? ` (${mb(updater.done)} z ${mb(updater.total)} MB)`
                  : ""}
              </p>
              <div
                role="progressbar"
                aria-valuenow={updater.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                style={{
                  height: 14,
                  borderRadius: 7,
                  background: "var(--surface-muted, #e6efe9)",
                  overflow: "hidden",
                  margin: "10px 0",
                }}
              >
                <div
                  style={{
                    height: 14,
                    width: `${updater.percent}%`,
                    background: "var(--accent, #2e7d5b)",
                    borderRadius: 7,
                  }}
                />
              </div>
              <button type="button" className="btn ghost" onClick={() => cancelApkUpdate()}>
                Zrušit stahování
              </button>
            </>
          )}
          {updater.kind === "verifying" && (
            <p className="hint-text" role="status">
              Kontroluju, že soubor je v pořádku…
            </p>
          )}
          {updater.kind === "ready" && (
            <>
              <p className="hint-text">
                Aktualizace je stažená a ověřená. Teď se otevře instalace
                Androidu a Google Play Protect soubor zkontroluje — to je
                normální, aplikace není z Google Play.
              </p>
              <div className="row">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (!installPreparedApkUpdate()) setUpdater({ kind: "error" });
                  }}
                >
                  Nainstalovat
                </button>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setUpdater({ kind: "idle" })}
                >
                  Později
                </button>
              </div>
            </>
          )}
          {updater.kind === "sha-error" && (
            <>
              <p className="hint-text" role="status">
                Stažený soubor nesedí s ověřením, smazala jsem ho. Instalaci
                jsem nenabídla. Zkuste to prosím znovu.
              </p>
              <button type="button" className="btn ghost" onClick={() => void checkApk()}>
                Zkusit znovu
              </button>
            </>
          )}
          {updater.kind === "error" && (
            <>
              <p className="hint-text" role="status">
                Aktualizaci se teď nepodařilo zkontrolovat. Aplikace dál
                funguje jako dosud.
              </p>
              <button type="button" className="btn ghost" onClick={() => void checkApk()}>
                Zkusit znovu
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="row">
            <button
              className={`toggle${autoUpdate ? " on" : ""}`}
              role="switch"
              aria-checked={autoUpdate}
              aria-label="Automatické aktualizace"
              onClick={() => setAutoUpdate((v) => !v)}
            />
            <span>Automatické aktualizace</span>
          </div>
          <details className="song-lyrics">
            <summary style={{ display: "list-item", padding: "14px 0" }}>Jak automatické aktualizace fungují</summary>
            <p className="hint-text" style={{ marginTop: 4 }}>
              Když vyjde nová verze, aplikace si ji sama stáhne na pozadí
            a přejde na ni bez zavírání a bez ručního obnovování.
            Nikdy uprostřed hovoru, tréninku ani omalovánky — tam se
            aktualizace odloží, až bude bezpečno. Profily, pokrok
            i nastavení dítěte zůstanou zachované a stažené písničky
            se nemažou. Když automatické aktualizace vypnete, nová verze
              se nabídne tlačítkem na domovské obrazovce.
            </p>
          </details>
          <button type="button" className="btn ghost" onClick={manualCheck} disabled={checking}>
            {checking ? "Kontroluji…" : "Zkontrolovat aktualizace"}
          </button>
          {result && (
            <p className="hint-text" role="status" style={{ marginTop: 8 }}>{result}</p>
          )}
        </>
      )}
      <div
        style={{
          position: "sticky",
          bottom: "calc(var(--bottom-nav-clearance, 78px) + 8px)",
          zIndex: 20,
          display: "flex",
          gap: 8,
          marginTop: 16,
          padding: "8px 0",
          background: "var(--surface)",
        }}
      >
        <button className="btn ghost" style={{ flex: 1, marginTop: 0 }} onClick={onBack}>
          ← Zpět
        </button>
        <button className="btn" style={{ flex: 2, marginTop: 0 }} onClick={() => onSave({ ...settings, autoUpdate })}>
          Uložit
        </button>
      </div>
    </div>
  );
}
