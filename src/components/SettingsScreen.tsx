import { useState, type ReactNode } from "react";
import {
  IconBook, IconCalm, IconGlobe, IconKey, IconLock, IconMic, IconPalette,
  IconPin, IconRefresh, IconRobot, IconShield, IconSound,
} from "./MenuIcons";
import SettingsAi from "./settings/SettingsAi";
import SettingsAccount from "./settings/SettingsAccount";
import SettingsAddress from "./settings/SettingsAddress";
import SettingsAppearance from "./settings/SettingsAppearance";
import SettingsPrivacy from "./settings/SettingsPrivacy";
import SettingsPermissions from "./settings/SettingsPermissions";
import SettingsSound from "./settings/SettingsSound";
import SettingsTopics from "./settings/SettingsTopics";
import SettingsUpdates from "./settings/SettingsUpdates";
import SettingsVoice from "./settings/SettingsVoice";
import SettingsLanguage from "./settings/SettingsLanguage";
import type { Settings } from "../types";
import type { AgeCategory } from "../lib/ageCategory";

interface Props {
  settings: Settings;
  onSave: (settings: Settings) => void;
  onSettingsChange?: (settings: Settings) => void;
  onBack: () => void;
  onHelp: (
    section?:
      | "gemini-key"
      | "groq-key"
      | "cloudflare-key"
      | "openrouter-key"
      | "custom-endpoint"
      | "providers-table"
      | "server-ai",
  ) => void;
  onPinChange: () => void;
  initialSection?: SettingsPage;
  onTerms?: () => void;
  onCallLogs?: () => void;
  /** Veřejný vstup (vzhled/zvuk/jazyk/aktualizace): zpět neotevře celý hub za PINem. */
  publicEntry?: boolean;
  /** Rodičovská část je odemčená PINem v této relaci. */
  parentUnlocked?: boolean;
  /** Citlivá kategorie/část účtu bez odemčení: App nabídne PIN a vrátí se sem. */
  onRequirePin?: (target?: "settings" | "account") => void;
  /** Věková kategorie aktivního profilu a její změna (Vzhled). */
  ageCategory?: AgeCategory | null;
  onAgeCategory?: (category: AgeCategory) => void;
}

type SettingsPage = "ai" | "address" | "appearance" | "sound" | "privacy" | "topics" | "account" | "voice" | "language" | "updates" | "permissions";

interface Row {
  page: SettingsPage | "pin" | "calm";
  title: string;
  sub: string;
  icon: ReactNode;
}

interface Category {
  id: string;
  label: string;
  /** Citlivá kategorie: bez odemčeného PINu se neotevře. */
  sensitive?: boolean;
  rows: Row[];
}

/**
 * Jediné nastavení aplikace (duplicity 14. 12. 2026): kompaktní
 * rozcestník kategorií, každá podstránka právě jedno téma.
 * Ve Více je na něj jediná položka; účet, profily, vlastní situace,
 * nápověda, dokumenty, podpora, kontakt a Co je nového žijí ve Více
 * a tady se neopakují. Názvy kategorií drží společný základ projektů
 * se Samem (1.20.8): běžné kategorie (Zvuk, jazyk a vzhled —
 * obsah kategorie Nastavení společného základu — a Aplikace) jdou bez
 * PINu, citlivé (Výuka, Volání a AI, Dítě a rodina, Zabezpečení
 * a data) jen po odemčení PINem. Sam si nechává propracovanější
 * rozsah (Výuka, Volání a AI, Dítě a rodina navíc).
 */
const CATEGORIES: Category[] = [
  {
    id: "vyuka", label: "Výuka", sensitive: true,
    rows: [
      { page: "topics", title: "Témata výuky", sub: "Která témata se ukazují v Tréninku", icon: <IconBook size={22} /> },
    ],
  },
  {
    id: "ai", label: "Volání a AI", sensitive: true,
    rows: [
      { page: "ai", title: "AI dispečer", sub: "Živé odpovědi a volný hovor", icon: <IconRobot size={22} /> },
    ],
  },
  {
    id: "nastaveni", label: "Zvuk, jazyk a vzhled",
    rows: [
      { page: "language", title: "Jazyk", sub: "Čeština / slovenština celé aplikace", icon: <IconGlobe size={22} /> },
      { page: "sound", title: "Zvuk a hovor", sub: "Předčítání, hudba, hlasové odpovídání", icon: <IconSound size={22} /> },
      { page: "voice", title: "Hlas předčítání", sub: "Systémový nebo AI hlas, rychlost a tón", icon: <IconMic size={22} /> },
      { page: "calm", title: "Klidný režim", sub: "Bez animací a hudby — na hlas nemá vliv", icon: <IconCalm size={22} /> },
      { page: "appearance", title: "Vzhled a barvy", sub: "Motiv, barvy a velikost textu", icon: <IconPalette size={22} /> },
    ],
  },
  {
    id: "rodina", label: "Dítě a rodina", sensitive: true,
    rows: [
      { page: "address", title: "Adresa a tahák", sub: "Jméno, adresa a krizová karta", icon: <IconPin size={22} /> },
    ],
  },
  {
    id: "data", label: "Zabezpečení a data", sensitive: true,
    rows: [
      { page: "pin", title: "Rodičovský PIN", sub: "Zámek na citlivé věci pro rodiče — změnit PIN", icon: <IconLock size={22} /> },
      { page: "privacy", title: "Soukromí a data", sub: "Unikátní připojení a smazání dat", icon: <IconShield size={22} /> },
      { page: "permissions", title: "Oprávnění zařízení", sub: "Poloha, notifikace, úložiště, mikrofon a kamera", icon: <IconKey size={22} /> },
    ],
  },
  {
    id: "aplikace", label: "Aplikace",
    rows: [
      { page: "updates", title: "Aktualizace", sub: "Kontrola, stažení a instalace nové verze", icon: <IconRefresh size={22} /> },
    ],
  },
];

export default function SettingsScreen({ settings, onSave, onSettingsChange, onBack, onHelp, onPinChange, initialSection, onTerms, onCallLogs, publicEntry, parentUnlocked, onRequirePin, ageCategory, onAgeCategory }: Props) {
  const [page, setPage] = useState<SettingsPage | null>(initialSection ?? null);
  const [category, setCategory] = useState<string | null>(null);
  const backToHub = () => (publicEntry ? onBack() : setPage(null));

  if (page === "ai") return <SettingsAi settings={settings} onSave={onSave} onBack={backToHub} onHelp={onHelp} onCallLogs={onCallLogs} />;
  if (page === "account")
    return (
      <SettingsAccount
        settings={settings}
        onSave={onSave}
        onBack={backToHub}
        onHelp={(section) => onHelp(section)}
        onTerms={onTerms}
        parentUnlocked={parentUnlocked}
        onRequirePin={() => onRequirePin?.("account")}
      />
    );
  if (page === "address") return <SettingsAddress settings={settings} onSave={onSave} onBack={backToHub} />;
  if (page === "appearance") return <SettingsAppearance settings={settings} onSave={onSave} onAutoSave={onSettingsChange} onBack={backToHub} ageCategory={ageCategory} onAgeCategory={onAgeCategory} />;
  if (page === "sound") return <SettingsSound settings={settings} onSave={onSave} onBack={backToHub} />;
  if (page === "privacy") return <SettingsPrivacy settings={settings} onSave={onSave} onBack={backToHub} />;
  if (page === "permissions") return <SettingsPermissions onBack={backToHub} />;
  if (page === "topics") return <SettingsTopics settings={settings} onSave={onSave} onBack={backToHub} />;
  if (page === "voice") return <SettingsVoice settings={settings} onSave={onSave} onBack={backToHub} />;
  if (page === "updates") return <SettingsUpdates settings={settings} onSave={onSave} onBack={backToHub} />;
  if (page === "language") return <SettingsLanguage settings={settings} onSave={onSave} onBack={backToHub} />;

  const openCategory = (cat: Category) => {
    if (cat.sensitive && !parentUnlocked) {
      onRequirePin?.();
      return;
    }
    setCategory(category === cat.id ? null : cat.id);
  };

  const openRow = (row: Row) => {
    if (row.page === "pin") onPinChange();
    else if (row.page !== "calm") setPage(row.page);
  };

  return (
    <div>
      <h2>Nastavení</h2>
      <p className="sub">Vyber kategorii — nastavení není rozbalené celé najednou.</p>
      <div className="settings-categories" role="list">
        {CATEGORIES.map((cat) => {
          const locked = Boolean(cat.sensitive && !parentUnlocked);
          return (
            <button key={cat.id} type="button" className={`settings-category${category === cat.id ? " active" : ""}`}
              aria-expanded={category === cat.id}
              aria-label={locked ? `${cat.label} — za PINem` : undefined}
              onClick={() => openCategory(cat)}>
              {cat.label}
              {locked && <small className="settings-category-lock">za PINem</small>}
              <span aria-hidden="true">{" ›"}</span>
            </button>
          );
        })}
      </div>

      {CATEGORIES.filter((cat) => category === cat.id).map((cat) => (
        <div key={cat.id}>
          <h3 className="section-title">{cat.label}</h3>
          {cat.rows.map((row) =>
            row.page === "calm" ? (
              <div key={row.page} className="menu-row">
                <span className="menu-ico" aria-hidden="true">{row.icon}</span>
                <span className="menu-text">
                  {row.title}
                  <small className="menu-sub">{row.sub}</small>
                </span>
                <button
                  type="button"
                  className={`toggle${settings.calmMode ? " on" : ""}`}
                  role="switch"
                  aria-checked={settings.calmMode}
                  aria-label="Klidný režim"
                  onClick={() => onSave({ ...settings, calmMode: !(settings.calmMode ?? true) })}
                />
              </div>
            ) : (
              <button key={row.page} type="button" className="menu-row" onClick={() => openRow(row)}>
                <span className="menu-ico" aria-hidden="true">{row.icon}</span>
                <span className="menu-text">
                  {row.title}
                  <small className="menu-sub">{row.sub}</small>
                </span>
                <span className="chev" aria-hidden="true">›</span>
              </button>
            ),
          )}
        </div>
      ))}

      <button className="btn ghost" onClick={onBack}>
        ← Zpět
      </button>
    </div>
  );
}
