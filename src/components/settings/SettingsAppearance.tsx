import { useState } from "react";
import { DEFAULT_THEME } from "../../lib/theme";
import type { ThemeSettings } from "../../lib/theme";
import ThemeSettingsPanel from "../ThemeSettings";
import type { Settings } from "../../types";
import { resolveChristmasTheme } from "../../lib/christmas";
import {
  AGE_CATEGORIES,
  AGE_CATEGORY_CONFIGS,
  type AgeCategory,
} from "../../lib/ageCategory";

interface Props {
  settings: Settings;
  onSave: (settings: Settings) => void;
  /** Okamžité uložení bez potvrzovacího toastu (1.18.20): každá
   *  změna vzhledu se hned uloží do zařízení, aby po obnovení
   *  stránky zůstala. Chybí-li, použije se onSave. */
  onAutoSave?: (settings: Settings) => void;
  onBack: () => void;
  /** Věková kategorie aktivního profilu; změna nastaví režim, vzhled a tón. */
  ageCategory?: AgeCategory | null;
  onAgeCategory?: (category: AgeCategory) => void;
}

/**
 * Nastavení pro rodiče — Vzhled (1.15.5, dřív sekce v jednom
 * dlouhém nastavení). Právě jedno téma: motiv, vlastní barvy
 * a velikost textu. Od 1.18.20 se každá změna hned ukáže
 * i uloží do zařízení (nález Jiřího: přepínač světlý/tmavý
 * „nefungoval" — náhled bez Uložit se při návratu/obnovení
 * ztratil). Tlačítko Uložit zůstává jako výslovné potvrzení.
 */
export default function SettingsAppearance({ settings, onSave, onAutoSave, onBack, ageCategory, onAgeCategory }: Props) {
  const [theme, setTheme] = useState<ThemeSettings>(settings.theme ?? DEFAULT_THEME);
  const [christmas, setChristmas] = useState(resolveChristmasTheme(settings.christmasTheme));
  const [imageSource, setImageSource] = useState(settings.activityImageSource ?? "generated");
  const sk = settings.language === "sk";
  const autoSave = onAutoSave ?? onSave;

  const changeTheme = (next: ThemeSettings) => {
    setTheme(next);
    autoSave({ ...settings, theme: next, christmasTheme: christmas, activityImageSource: imageSource });
  };

  return (
    <div className="card">
      {/* Nadpis i poznámka o uložení jsou v ThemeSettingsPanel (UX 1.18.23). */}
      {onAgeCategory && (
        <fieldset className="card" style={{ marginBottom: 20 }}>
          <legend>{sk ? "Veková kategória" : "Věková kategorie"}</legend>
          <p className="hint-text">
            {sk
              ? "Nastaví režim učenia, vzhľad a tón aktívneho profilu. Predškolský režim je len s dospelým, bez AI a bez skutočného volania."
              : "Nastaví režim učení, vzhled a tón aktivního profilu. Předškolní režim je jen s dospělým, bez AI a bez skutečného volání."}
          </p>
          {AGE_CATEGORIES.map((category) => {
            const config = AGE_CATEGORY_CONFIGS[category];
            return (
              <label key={category} className="row" style={{ alignItems: "flex-start", padding: "10px 0" }}>
                <input
                  type="radio"
                  name="age-category"
                  value={category}
                  checked={ageCategory === category}
                  onChange={() => {
                    onAgeCategory(category);
                    setTheme(theme.custom ? { ...config.theme, custom: theme.custom, colorScheme: null } : config.theme);
                  }}
                />
                <span>
                  <b>{config.label[settings.language ?? "cs"]}</b>
                  <br />
                  <small>{config.hint[settings.language ?? "cs"]}</small>
                </span>
              </label>
            );
          })}
        </fieldset>
      )}
      <ThemeSettingsPanel value={theme} onChange={changeTheme} language={settings.language} />
      <div className="row" style={{ marginTop: 20 }}>
        <button
          className={`toggle${christmas ? " on" : ""}`}
          role="switch"
          aria-checked={christmas}
          aria-label="Vánoční vzhled"
          onClick={() => {
            const next = !christmas;
            setChristmas(next);
            document.body.classList.toggle("christmas", next);
            autoSave({ ...settings, theme, christmasTheme: next, activityImageSource: imageSource });
          }}
        />
        <span>Vánoční vzhled</span>
      </div>

      <fieldset className="card" style={{ marginTop: 20 }}>
        <legend>{sk ? "Obrázky pri otázkach" : "Obrázky u otázek"}</legend>
        <p className="hint-text">{sk ? "Platí pre náučné moduly. Obrázok je doplnok textu, nie náhrada otázky." : "Platí pro naučné moduly. Obrázek je doplněk textu, ne náhrada otázky."}</p>
        {([
          ["generated", sk ? "Generované obrázky (offline)" : "Generované obrázky (offline)", sk ? "Vlastné obrázky uložené v aplikácii. Fungujú bez internetu." : "Vlastní obrázky uložené v aplikaci. Fungují bez internetu."],
          ["arasaac", sk ? "Oficiálne piktogramy ARASAAC (API)" : "Oficiální piktogramy ARASAAC (API)", sk ? "Načítajú sa cez oficiálne API a ukladajú do cache zariadenia. Posiela sa len všeobecné slovo aktivity, žiadne meno, profil ani odpoveď. Autor Sergio Palao, pôvod ARASAAC, vlastník Gobierno de Aragón, licencia CC BY-NC-SA (nekomerčné použitie)." : "Načítají se přes oficiální API a ukládají do cache zařízení. Posílá se jen obecné slovo aktivity, žádné jméno, profil ani odpověď. Autor Sergio Palao, původ ARASAAC, vlastník Gobierno de Aragón, licence CC BY-NC-SA (nekomerční použití)."],
          ["none", sk ? "Bez obrázkov" : "Bez obrázků", sk ? "Zobrazí sa len text otázky a odpovedí." : "Zobrazí se jen text otázky a odpovědí."],
        ] as const).map(([value, label, note]) => (
          <label key={value} className="row" style={{ alignItems: "flex-start", padding: "10px 0" }}>
            <input type="radio" name="activity-image-source" value={value} checked={imageSource === value} onChange={() => { setImageSource(value); autoSave({ ...settings, theme, christmasTheme: christmas, activityImageSource: value }); }} />
            <span><b>{label}</b><br /><small>{note}</small></span>
          </label>
        ))}
      </fieldset>
      <details className="song-lyrics">
        <summary style={{ display: "list-item", padding: "14px 0" }}>Co vánoční vzhled dělá</summary>
        <p className="hint-text" style={{ marginTop: 4 }}>
          Jemné statické vločky a čepice na Samovi — nic nebliká ani se
          nehýbe. V prosinci je zapnutý sám, tady ho můžete vypnout.
        </p>
      </details>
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
        <button className="btn" style={{ flex: 2, marginTop: 0 }} onClick={() => onSave({ ...settings, theme, christmasTheme: christmas, activityImageSource: imageSource })}>
          Uložit
        </button>
      </div>
    </div>
  );
}
