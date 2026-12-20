import { APP_VERSION_LABEL } from "../../data/version";
import { IconMobile } from "../MenuIcons";

interface Props {
  onChangelog: () => void;
  onDownloadApk: () => void;
  onSupport: () => void;
  /** Podmínky užití (1.15.4) — obrazovka jen ke čtení. */
  onTerms: () => void;
}

/**
 * Nápověda — Aplikace (1.15.5, dřív část jedné dlouhé nápovědy).
 * APK pro Android (1.20.0 beta), podpora
 * vývoje, o aplikaci a verze.
 */
export default function HelpApp({ onChangelog, onDownloadApk, onSupport, onTerms }: Props) {
  return (
    <div className="card help">
      <h2><IconMobile size={24} /> Aplikace</h2>
      <p className="sub">Stažení, podpora, o aplikaci a verze.</p>

      <h3>Aplikace pro Android (APK)</h3>
      <p>
        Android aplikace (APK) 1.20.8 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji.
      </p>
      <p>
        <button type="button" className="footer-link" onClick={onDownloadApk}>
          O Android aplikaci (APK) 1.20.8 beta
        </button>
      </p>

      <h3>Automatické aktualizace</h3>
      <p>
        Aplikace i prezentační web se samy aktualizují na novou verzi —
        tiše, bez zavírání karet a nikdy uprostřed hovoru, omalovánky
        ani rozepsaného formuláře. Data dítěte a nastavení při
        aktualizaci zůstávají v zařízení. V nastavení Aktualizace jde
        automatické aktualizace vypnout a verzi zkontrolovat ručně.
      </p>

      <h3>Podpora vývoje</h3>
      <p>
        Bezpečně se Samem je zdarma a bez reklam. Když vám pomáhá, můžete
        podpořit jeho další vývoj — nebo vznik dalších aplikací pro děti.
        Podpora je dobrovolná, aplikace zůstane zdarma pro všechny.
      </p>
      <p>
        <button type="button" className="footer-link" onClick={onSupport}>
          Podpořit vývoj
        </button>
      </p>

      <h3>O aplikaci</h3>
      <p>
        Bezpečně se Samem je práce studia Synthesis, součást projektu Táta má právo. Web a PWA mají stejný obsah a funkce — liší se jen
        rozložení podle zařízení: telefon, tablet nebo počítač, na výšku
        nebo na šířku. Android aplikace (APK) 1.20.8 beta je stejná
        aplikace zabalená pro Android, viz výše.
      </p>
      <p>
        Vývoj probíhá s pomocí umělé inteligence — Muse (Sofie), ChatGPT a Google Gemini. AI pomáhá s programováním, texty a testováním;
        Jiří každou verzi sám kontroluje, zkouší a rozhoduje, co se vydá.
      </p>
      <p>
        Aplikace pro iOS nebude — na iPhonu a iPadu se používá webová verze v Safari (případně přes „Sdílet → Přidat na plochu" jako
        zástupce na ploše).
      </p>

      <p className="help-version">
        Bezpečně se Samem • verze {APP_VERSION_LABEL} •{" "}
        <button type="button" className="footer-link" onClick={onChangelog}>
          Co je nového
        </button>{" "}
        •{" "}
        <button type="button" className="footer-link" onClick={onTerms}>
          Dokumenty a smlouvy
        </button>
      </p>
      <p className="help-version">
        Práce studia Synthesis, součást projektu Táta má právo.
      </p>
    </div>
  );
}
