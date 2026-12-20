/**
 * Informace o aplikaci pro Android (APK) — 1.20.0 beta.
 * Nová APK je tenký obal nad stejnou aplikací jako web/PWA
 * (jedna platforma). Stará APK 1.18.7 měla kritické vady a je
 * stažená — nepoužívat. Tlačítko ke stažení se ukáže, jen když
 * server (/api/version) vrátí https adresu APK; bez ní se nic
 * neslibuje. V nainstalované APK se místo stažení ukáže verze
 * a aktualizace nabídne aplikace sama, až server ohlásí novější.
 */

import { useEffect, useState } from "react";
import { APP_VERSION } from "../data/version";
import {
  androidVersionCode,
  checkApkUpdate,
  downloadAndInstallApkUpdate,
  isAndroidShell,
  openExternalHttps,
  type ApkUpdate,
} from "../lib/androidShell";
import { IconMobile } from "./MenuIcons";

interface Props {
  onBack: () => void;
  language?: string;
}

export default function DownloadApkScreen({ onBack, language = "cs" }: Props) {
  const inApk = isAndroidShell();
  const installedCode = androidVersionCode();
  const [download, setDownload] = useState<ApkUpdate | null>(null);
  const [update, setUpdate] = useState<ApkUpdate | null>(null);

  useEffect(() => {
    if (typeof fetch !== "function") return;
    let alive = true;
    if (inApk) {
      // V APK: nabídnout aktualizaci, jen když server hlásí vyšší
      // versionCode s adresou /download a SHA-256 souboru.
      if (installedCode !== null) {
        void checkApkUpdate(fetch, "", installedCode).then((found) => {
          if (alive) setUpdate(found);
        });
      }
    } else {
      // currentVersionCode 0 = nabídnout aktuální APK ze serveru,
      // ale jen s platnou adresou stažení a otiskem souboru.
      void checkApkUpdate(fetch, "", 0).then((found) => {
        if (alive) setDownload(found);
      });
    }
    return () => {
      alive = false;
    };
  }, [inApk, installedCode]);

  return (
    <div className="card help">
      <h2><IconMobile size={24} /> Aplikace pro Android (APK) 1.20.8 beta</h2>
      <p className="sub">
        Android aplikace (APK) 1.20.8 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA, jen zabalená pro Android.
      </p>
      <p>
        Verze aplikace: {APP_VERSION}. Webová verze, PWA i APK mají stejný obsah a funkce; liší se jen rozložení podle zařízení. Aplikace nemá horní věkovou hranici.
      </p>
      {inApk ? (
        <>
          <p>
            Právě používáte Android aplikaci (APK){installedCode ? `, verze kódu ${installedCode}` : ""}. Až bude na serveru novější verze, aplikace ji nabídne sama na domovské obrazovce; instalaci vždy potvrdíte vy v systémovém instalátoru.
          </p>
          {update ? (
            <p>
              <button
                type="button"
                className="btn blue"
                onClick={() => {
                  if (!downloadAndInstallApkUpdate(update, language)) {
                    openExternalHttps(update.apkUrl);
                  }
                }}
              >
                Stáhnout aktualizaci {update.version}
              </button>
            </p>
          ) : null}
        </>
      ) : download ? (
        <p>
          <button
            type="button"
            className="btn blue"
            onClick={() => openExternalHttps(download.apkUrl)}
          >
            Stáhnout APK {download.version} (beta)
          </button>
        </p>
      ) : (
        <p>
          Odkaz ke stažení APK se tu ukáže, až ho server zveřejní. Do té doby používejte webovou verzi nebo PWA — fungují stejně.
        </p>
      )}

      <h3>Stará APK 1.18.7 je stažená</h3>
      <p>
        Stará APK 1.18.7 má známé vážné vady, proto je stažená a nepoužívejte ji: ve slovenštině se mohla zaseknout, AI dispečer v ní mohl spadnout a mohla držet zastaralý uložený AI model.
      </p>
      <p>
        Pokud máte APK 1.18.7 z dřívějška nainstalovanou, odinstalujte ji a používejte novou APK 1.20.8 beta, webovou verzi nebo PWA.
      </p>

      <h3>Co v APK zatím nefunguje</h3>
      <ul>
        <li>Hlasový vstup je v APK záměrně vypnutý — aplikace nemá oprávnění k mikrofonu; odpovídá se klikáním nebo psaním.</li>
        <li>Passkey a přihlášení přes Google v APK zatím nejsou dostupné — účet rodiče funguje e-mailem a heslem.</li>
        <li>Volný hovor s AI dispečerem zůstává dočasně vypnutý všude, dokud neproběhne odborná revize a živý retest.</li>
      </ul>

      <button className="btn ghost" onClick={onBack}>
        ← Zpět
      </button>
    </div>
  );
}
