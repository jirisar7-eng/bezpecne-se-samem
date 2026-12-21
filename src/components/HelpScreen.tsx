import { useEffect, useState } from "react";
import { APP_VERSION_LABEL } from "../data/version";
import { IconFamily, IconLock, IconMobile, IconRobot, IconRocket, IconTarget } from "./MenuIcons";
import { scrollToId } from "../lib/scrollTo";
import HelpStart from "./help/HelpStart";
import HelpTraining from "./help/HelpTraining";
import HelpParents from "./help/HelpParents";
import HelpAi from "./help/HelpAi";
import HelpPrivacy from "./help/HelpPrivacy";
import HelpApp from "./help/HelpApp";

interface Props {
  onBack: () => void;
  onChangelog: () => void;
  onDownloadApk: () => void;
  onSupport: () => void;
  /** Otevře Nastavení rovnou na sekci AI dispečera (1.15.1). */
  onAiSettings: () => void;
  /** Podmínky užití (1.15.4) — obrazovka jen ke čtení. */
  onTerms: () => void;
  /** Znovu ukáže úvodní obrazovku při prvním spuštění (1.18.0). */
  onShowIntro: () => void;
  /** Otevře průvodce pro rodiče (1.18.3) — od uloženého kroku. */
  onShowGuide: () => void;
  /**
   * Přímý vstup do kategorie (1.15.1, 1.15.5, rozšířeno 1.17.0):
   * "gemini-key" otevře kategorii AI dispečer rovnou na návodu na
   * klíč; "privacy" otevře kategorii Soukromí.
   */
  initialSection?:
    | "gemini-key"
    | "groq-key"
    | "cloudflare-key"
    | "openrouter-key"
    | "custom-endpoint"
    | "providers-table"
    | "server-ai"
    | "privacy";
}

/** Kategorie nápovědy — každá vlastní krátká stránka (1.15.5). */
type HelpPage = "start" | "training" | "parents" | "ai" | "privacy" | "app";

/**
 * Rozcestník „Nápověda" (1.15.5): dřív jedna dlouhá stránka se
 * vším, teď šest kategorií. Podmínky užití zůstávají samostatnou
 * obrazovkou s odkazem odsud.
 */
export default function HelpScreen({ onBack, onChangelog, onDownloadApk, onSupport, onAiSettings, onTerms, onShowIntro, onShowGuide, initialSection }: Props) {
  const [page, setPage] = useState<HelpPage | null>(() => {
    if (
      initialSection === "gemini-key" ||
      initialSection === "groq-key" ||
      initialSection === "cloudflare-key" ||
      initialSection === "openrouter-key" ||
      initialSection === "custom-endpoint" ||
      initialSection === "providers-table" ||
      initialSection === "server-ai"
    )
      return "ai";
    if (initialSection === "privacy") return "privacy";
    return null;
  });
  /* Přímý vstup do návodu na klíč (1.15.1, 1.16.0, rozšířeno 1.17.0):
     z Nastavení se nápověda otevře rovnou na návodu pro daného poskytovatele. */
  useEffect(() => {
    if (initialSection === "gemini-key") scrollToId("gemini-key-guide");
    if (initialSection === "groq-key") scrollToId("groq-key-guide");
    if (initialSection === "cloudflare-key") scrollToId("cloudflare-key-guide");
    if (initialSection === "openrouter-key") scrollToId("openrouter-key-guide");
    if (initialSection === "custom-endpoint") scrollToId("custom-endpoint-guide");
    if (initialSection === "providers-table") scrollToId("providers-table");
    if (initialSection === "server-ai") scrollToId("server-ai-guide");
  }, [initialSection]);
  const backToHub = () => setPage(null);

  if (page === "start") {
    return (
      <div>
        <HelpStart onShowIntro={onShowIntro} onShowGuide={onShowGuide} />
        <button className="btn ghost" onClick={backToHub}>
          ← Zpět na nápovědu
        </button>
      </div>
    );
  }
  if (page === "training") {
    return (
      <div>
        <HelpTraining hasCustomScenarios />
        <button className="btn ghost" onClick={backToHub}>
          ← Zpět na nápovědu
        </button>
      </div>
    );
  }
  if (page === "parents") {
    return (
      <div>
        <HelpParents />
        <button className="btn ghost" onClick={backToHub}>
          ← Zpět na nápovědu
        </button>
      </div>
    );
  }
  if (page === "ai") {
    return (
      <div>
        <HelpAi onAiSettings={onAiSettings} />
        <button className="btn ghost" onClick={backToHub}>
          ← Zpět na nápovědu
        </button>
      </div>
    );
  }
  if (page === "privacy") {
    return (
      <div>
        <HelpPrivacy />
        <button className="btn ghost" onClick={backToHub}>
          ← Zpět na nápovědu
        </button>
      </div>
    );
  }
  if (page === "app") {
    return (
      <div>
        <HelpApp onChangelog={onChangelog} onDownloadApk={onDownloadApk} onSupport={onSupport} onTerms={onTerms} />
        <button className="btn ghost" onClick={backToHub}>
          ← Zpět na nápovědu
        </button>
      </div>
    );
  }

  return (
    <div className="card help">
      <h2>Nápověda</h2>
      <p className="sub">Jak Bezpečně se Samem funguje — pro děti i rodiče. Vyber kategorii.</p>

      <button type="button" className="menu-row" onClick={() => setPage("start")}>
        <span className="menu-ico" aria-hidden="true"><IconRocket size={22} /></span>
        <span className="menu-text">
          Začínáme
          <small className="menu-sub">Co je Bezpečně se Samem, jak hrát, tísňová čísla</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="menu-row" onClick={() => setPage("training")}>
        <span className="menu-ico" aria-hidden="true"><IconTarget size={22} /></span>
        <span className="menu-text">
          Trénink
          <small className="menu-sub">Situace, tahák, odznaky, záchranná brzda</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="menu-row" onClick={() => setPage("parents")}>
        <span className="menu-ico" aria-hidden="true"><IconFamily size={22} /></span>
        <span className="menu-text">
          Pro rodiče
          <small className="menu-sub">Přehled pokroku, nastavení, profily</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="menu-row" onClick={() => setPage("ai")}>
        <span className="menu-ico" aria-hidden="true"><IconRobot size={22} /></span>
        <span className="menu-text">
          AI dispečer
          <small className="menu-sub">Živé odpovědi zdarma (Groq a Cloudflare)</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="menu-row" onClick={() => setPage("privacy")}>
        <span className="menu-ico" aria-hidden="true"><IconLock size={22} /></span>
        <span className="menu-text">
          Soukromí
          <small className="menu-sub">Co zůstává v zařízení a co se odesílá</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="menu-row" onClick={() => setPage("app")}>
        <span className="menu-ico" aria-hidden="true"><IconMobile size={22} /></span>
        <span className="menu-text">
          Aplikace
          <small className="menu-sub">O aplikaci, APK, podpora a verze</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>

      <p className="help-version">
        Bezpečně se Samem • verze {APP_VERSION_LABEL}
      </p>
      <p className="help-version">
        Práce studia Synthesis, součást projektu Táta má právo.
      </p>
      <button className="btn ghost" onClick={onBack}>
        ← Zpět
      </button>
    </div>
  );
}
