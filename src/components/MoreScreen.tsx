import { useState, type ReactNode } from "react";
import { APP_VERSION_LABEL } from "../data/version";
import { FEATURE_DISABLED_MESSAGE, featureDisabledClassName } from "../lib/featureFlags";
import {
  IconBranch, IconChart, IconChat, IconDoc, IconFamily, IconGear, IconHealth,
  IconHelp, IconHome, IconMail, IconMusic, IconPalette, IconPerson, IconPhone,
  IconRocket, IconSpeak, IconStar, IconTarget,
} from "./MenuIcons";

/**
 * Sekce „Více": rozcestník, ne druhé nastavení (duplicity 14. 12. 2026).
 * Nastavení žije jen v kompaktním rozcestníku kategorií
 * (SettingsScreen) — tady je na něj jediná položka. Citlivé věci
 * pro rodiče jsou za PINem (brána v App.tsx), běžné bez PINu.
 * Každá položka má vlastní ikonu a vede právě na jedno místo.
 */
interface Props {
  accountStatus: string;
  accountDetail: string;
  profileCount: number;
  languageLabel: string;
  schemeLabel: string;
  aiEnabled: boolean;
  onAccount: () => void;
  onProfiles: () => void;
  onParents: () => void;
  onCallLogs: () => void;
  onCustom: () => void;
  /** Jediný vstup do nastavení (rozcestník kategorií). */
  onSettings: () => void;
  onHelp: () => void;
  onLinkaBezpeci: () => void;
  onTerms: () => void;
  onChangelog: () => void;
  onSupport: () => void;
  onFeedback: () => void;
  feedbackEnabled: boolean;
  onStats: () => void;
  onContact: () => void;
  onLanding: () => void;
  onSongs: () => void;
  onColoring: () => void;
  onBadges: () => void;
}

interface Row {
  id: string;
  title: string;
  value?: string;
  sub?: string;
  disabled?: boolean;
  keywords: string;
  icon: ReactNode;
  onClick: () => void;
}

function fold(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export default function MoreScreen(props: Props) {
  const [query, setQuery] = useState("");
  const groups: { title: string; rows: Row[] }[] = [
    {
      title: "Zábava",
      rows: [
        { id: "songs", title: "Písničky se Samem", keywords: "pisnicky hudba sam", icon: <IconMusic size={20} />, onClick: props.onSongs },
        { id: "coloring", title: "Vybarvování se Samem", keywords: "vybarvovani omalovanky tisk", icon: <IconPalette size={20} />, onClick: props.onColoring },
      ],
    },
    {
      title: "Moje věci",
      rows: [
        { id: "badges", title: "Pokrok a hvězdičky", keywords: "pokrok hvezdicky odznaky moje veci", icon: <IconStar size={20} />, onClick: props.onBadges },
        {
          id: "settings", title: "Nastavení",
          sub: `${props.schemeLabel} · ${props.languageLabel} · AI ${props.aiEnabled ? "zapnuto" : "vypnuto"}`,
          keywords: "nastaveni vzhled barvy motiv tmavy svetly oled velikost prvku textu zvuk hovor predcitani hlas hudba klidny rezim jazyk cestina slovencina ai dispecer klic gemini groq model volny hovor adresa tahak krizova karta pin rodicovsky zamek soukromi data smazat opravneni poloha gps notifikace mikrofon kamera aktualizace nova verze temata vyuky",
          icon: <IconGear size={20} />, onClick: props.onSettings,
        },
      ],
    },
    {
      title: "Pro rodiče",
      rows: [
        { id: "account", title: "Účet rodiče (Synthesis ID)", sub: `${props.accountStatus}${props.accountDetail ? ` · ${props.accountDetail}` : ""}`, keywords: "ucet rodice synthesis id prihlaseni registrace synchronizace souhlas", icon: <IconPerson size={20} />, onClick: props.onAccount },
        { id: "callLogs", title: "Záznamy hovorů", sub: "Otázky a odpovědi z tohoto zařízení", keywords: "zaznamy hovoru log otazky odpovedi dispecer chyba export", icon: <IconChat size={20} />, onClick: props.onCallLogs },
        { id: "profiles", title: "Profily dětí", value: `${props.profileCount} ${props.profileCount === 1 ? "profil" : "profily"}`, keywords: "profil dite deti pridat upravit smazat avatar jmeno vek", icon: <IconFamily size={20} />, onClick: props.onProfiles },
        { id: "parents", title: "Přehled pokroku", keywords: "pokrok dovednosti rodice prehled", icon: <IconTarget size={20} />, onClick: props.onParents },
        { id: "custom", title: "Vlastní situace", keywords: "vlastni situace vytvorit upravit smazat scenar", icon: <IconBranch size={20} />, onClick: props.onCustom },
      ],
    },
    {
      title: "Pomoc a informace",
      rows: [
        { id: "help", title: "Nápověda", keywords: "napoveda jak funguje cisla soukromi navod", icon: <IconHelp size={20} />, onClick: props.onHelp },
        { id: "linka", title: "Linka bezpečí", value: "116 111", keywords: "linka bezpeci 116 111 pomoc krize", icon: <IconPhone size={20} />, onClick: props.onLinkaBezpeci },
        { id: "support", title: "Podpora", keywords: "podpora pomoc tipy rodice prispevek", icon: <IconHealth size={20} />, onClick: props.onSupport },
        { id: "terms", title: "Dokumenty a smlouvy", keywords: "podminky soukromi gdpr data pravidla smlouvy dokumenty dobrovolnici kodex dohoda", icon: <IconDoc size={20} />, onClick: props.onTerms },
        { id: "about", title: "Co je nového", value: APP_VERSION_LABEL, keywords: "o aplikaci verze co je noveho changelog zmeny", icon: <IconRocket size={20} />, onClick: props.onChangelog },
        { id: "landing", title: "Úvodní stránka", keywords: "uvod zacatek instalace stahnout", icon: <IconHome size={20} />, onClick: props.onLanding },
      ],
    },
    {
      title: "Komunita",
      rows: [
        {
          id: "feedback", title: "Podnět pro nás",
          sub: props.feedbackEnabled ? undefined : FEATURE_DISABLED_MESSAGE,
          disabled: !props.feedbackEnabled,
          keywords: "podnet napad zlepsit pripominka udrzba vypnute",
          icon: <IconSpeak size={20} />, onClick: props.onFeedback,
        },
        { id: "stats", title: "Statistiky", keywords: "statistiky kolik trenink anonymne", icon: <IconChart size={20} />, onClick: props.onStats },
        { id: "contact", title: "Kontakt", keywords: "kontakt chyba dotaz email napsat", icon: <IconMail size={20} />, onClick: props.onContact },
      ],
    },
  ];

  const q = fold(query.trim());
  const visible = groups
    .map((g) => ({
      ...g,
      rows: q
        ? g.rows.filter((r) => fold(`${r.title} ${r.value ?? ""} ${r.keywords}`).includes(q))
        : g.rows,
    }))
    .filter((g) => g.rows.length > 0);

  return (
    <div className="more-screen">
      <div className="more-head">
        <h2>Více</h2>
        <p className="sub">Zábava, moje věci, nápověda a nastavení. Citlivé věci pro rodiče jsou za PINem.</p>
      </div>

      <div className="more-search" role="search">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Hledat ve Více a nastavení"
          aria-label="Hledat ve Více a nastavení"
        />
        {query && (
          <button type="button" aria-label="Zrušit hledání" onClick={() => setQuery("")}>
            ✕
          </button>
        )}
      </div>

      <div className="more-groups">
      {visible.map((group) => (
        <section key={group.title} className="more-group-wrap" aria-label={group.title}>
          <h3 className="menu-title">{group.title}</h3>
          <div className="more-group">
          {group.rows.map((row) => (
            <button
              key={row.id}
              type="button"
              className={`menu-row ${featureDisabledClassName(!row.disabled)}`.trim()}
              disabled={row.disabled}
              aria-disabled={row.disabled || undefined}
              aria-describedby={row.disabled ? `more-row-${row.id}-disabled` : undefined}
              onClick={row.onClick}
            >
              <span className="menu-ico" aria-hidden="true">{row.icon}</span>
              <span className="menu-text">
                {row.title}
                {row.sub && (
                  <small className={row.disabled ? "menu-sub feature-disabled-note" : "menu-sub"} id={`more-row-${row.id}-disabled`}>
                    {row.sub}
                  </small>
                )}
              </span>
              {row.value && <span className="more-value">{row.value}</span>}
              {!row.disabled && <span className="chev" aria-hidden="true">›</span>}
            </button>
          ))}
          </div>
        </section>
      ))}
      </div>

      {visible.length === 0 && (
        <p className="more-empty" role="status">
          Nic jsme nenašli. Zkuste jiné slovo, třeba „barvy“, „PIN“ nebo „adresa“.
        </p>
      )}

      <p className="menu-version">Práce studia Synthesis, součást projektu Táta má právo.</p>
    </div>
  );
}
