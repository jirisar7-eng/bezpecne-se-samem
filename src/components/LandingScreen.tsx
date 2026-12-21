import { assetUrl } from "../lib/assetUrl";
import { isAndroidShell } from "../lib/androidShell";
import { useState } from "react";
import { APP_VERSION_LABEL } from "../data/version";
import SamMascot from "./SamMascot";
import { LandingAbout, LandingHow, LandingParents, LandingWho } from "./LandingInfo";

/**
 * Vstupní stránka (1.13.0, redesign 1.15.5) — VEŘEJNÝ vstup pro nové
 * návštěvníky bez uložené volby: hero se Samem, volba tří cest
 * (web/PWA/APK), krátké upoutávky s odkazem na detail a soukromí
 * na jeden řádek. NENÍ to domovská obrazovka aplikace — tou je od
 * 1.18.1 HomeScreen (landing podle návrhu). Ukáže se jen při první
 * návštěvě (bez mz_entry_choice); spodní menu se tu nezobrazuje.
 */

interface Props {
  onWeb: () => void;
  onPwa: () => void;
  onApk: () => void;
  onSupport: () => void;
  /** Otevře aplikaci na Nastavení → sekce AI dispečera (1.15.1). */
  onAiSettings: () => void;
  /** Otevře podmínky užití (1.15.5). */
  onTerms: () => void;
  /** Otevře nápovědu na kategorii Soukromí (1.15.5). */
  onPrivacy: () => void;
  /** Otevře přehled pokroku pro rodiče (1.15.5). */
  onParents: () => void;
}

/** Detailní stránky landingu — každá právě jedno téma (1.15.5). */
type LandingDetail = "about" | "who" | "how" | "parents";

export default function LandingScreen({ onWeb, onPwa, onApk, onSupport, onAiSettings, onTerms, onPrivacy, onParents }: Props) {
  const [detail, setDetail] = useState<LandingDetail | null>(null);
  // Uvnitř APK nedává volba web/PWA/APK smysl — aplikace už
  // běží jako Android aplikace (QA C-20261214-03, P3).
  const inApk = isAndroidShell();
  const backToLanding = () => setDetail(null);

  if (detail === "about") return <LandingAbout onBack={backToLanding} />;
  if (detail === "who") return <LandingWho onBack={backToLanding} />;
  if (detail === "how") return <LandingHow onBack={backToLanding} />;
  if (detail === "parents") {
    return (
      <LandingParents
        onBack={backToLanding}
        onAiSettings={onAiSettings}
        onParents={onParents}
        onSupport={onSupport}
      />
    );
  }

  return (
    <div>
      <div className="hero-sam">
        <SamMascot width={84} />
        <h2>Ahoj! Já jsem Sam.</h2>
        <p>
          Naučím tě, jak zavolat pomoc.
          <br />V klidu a krok za krokem.
        </p>
        <p>
          <span className="train-badge">TRÉNINK</span>
        </p>
      </div>
      <header className="landing-hero">
        <div>
          <h1>Bezpečně se Samem</h1>
          <p className="sub">
            Trénink volání tísňových linek pro děti — klidně, bez spěchu a bez
            známek.
          </p>
          <button type="button" className="btn blue" onClick={onWeb}>
            Začít trénovat
          </button>
        </div>
      </header>
      <p className="sub">
        Bezpečně se Samem je práce studia Synthesis, součást projektu Táta má právo.
      </p>

      {inApk ? (
        <>
          <h2 className="section-title">Android aplikace (APK)</h2>
          <p className="sub">
            Právě používáš Android aplikaci Bezpečně se Samem — stejný
            trénink jako na webu, jen v aplikaci v tomto zařízení.
            Stačí začít tlačítkem Začít trénovat nahoře.
          </p>
        </>
      ) : (
        <>
      <h2 className="section-title">Jak chceš trénovat?</h2>
      <p className="sub">Vyber si jednu cestu — kdykoliv ji můžeš změnit.</p>

      <div className="landing-choices">
        <button type="button" className="choice-card" onClick={onWeb}>
          <img className="choice-img" src={assetUrl("illustrations/landing-web.svg")} alt="" />
          <span className="choice-text">
            Učit se přímo na webu
            <small className="choice-sub">Trénink hned teď v prohlížeči. Nic se neinstaluje, stačí otevřít stránku.</small>
          </span>
          <span className="chev" aria-hidden="true">›</span>
        </button>
        <button type="button" className="choice-card" onClick={onPwa}>
          <img className="choice-img" src={assetUrl("illustrations/landing-pwa.svg")} alt="" />
          <span className="choice-text">
            Nainstalovat jako aplikaci (PWA)
            <small className="choice-sub">Vlastní ikona na ploše. Funguje i offline a otevře se jako běžná aplikace.</small>
          </span>
          <span className="chev" aria-hidden="true">›</span>
        </button>
      </div>

      <p className="hint-text" style={{ fontSize: 17 }}>
        Android aplikace (APK) 1.20.7 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji. Aplikace pro iOS nebude — na iPhonu
        je webová verze nebo PWA.{" "}
        <button type="button" className="footer-link" onClick={onApk} style={{ fontSize: 17, minHeight: 56 }}>
          O Android aplikaci (APK) 1.20.7 beta
        </button>
      </p>
        </>
      )}

      <h3 className="menu-title">Zjistit víc</h3>
      <button type="button" className="menu-row" onClick={() => setDetail("about")}>
        <span className="menu-text">
          Co je Bezpečně se Samem
          <small className="menu-sub">Trénink volání pomoci — jen hra, nikdy skutečné volání</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="menu-row" onClick={() => setDetail("who")}>
        <span className="menu-text">
          Pro koho je
          <small className="menu-sub">Pro každý věk bez horní hranice, především s ohledem na PAS a ADHD</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="menu-row" onClick={() => setDetail("how")}>
        <span className="menu-text">
          Jak to funguje
          <small className="menu-sub">Situace, číslo, hovor s dispečerem, hvězdičky</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="menu-row" onClick={() => setDetail("parents")}>
        <span className="menu-text">
          Pro rodiče
          <small className="menu-sub">Nastavení, přehled pokroku a AI dispečer</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>

      <p className="landing-privacy">
        Soukromí: vše zůstává v tomto zařízení. Výjimky — AI dispečer při
        zapnutí, anonymní statistiky a podněty — jsou popsané v{" "}
        <button type="button" className="footer-link" onClick={onTerms}>
          podmínkách užití
        </button>{" "}
        a v{" "}
        <button type="button" className="footer-link" onClick={onPrivacy}>
          nápovědě
        </button>
        .
      </p>

      <p className="menu-version">Bezpečně se Samem • verze {APP_VERSION_LABEL}</p>
    </div>
  );
}
