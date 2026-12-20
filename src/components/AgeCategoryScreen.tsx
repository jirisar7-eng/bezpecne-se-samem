import SamMascot from "./SamMascot";
import {
  AGE_CATEGORIES,
  AGE_CATEGORY_CONFIGS,
  type AgeCategory,
} from "../lib/ageCategory";
import type { AppLanguage } from "../types";

/**
 * První spuštění (Jiří 15. 12. 2026): Sam se zeptá na věkovou
 * kategorii a podle volby nastaví režim učení, vzhled a tón.
 * Jedna otázka, velké cíle, žádný časový tlak. Volba jde kdykoli
 * změnit v Nastavení → Vzhled; bez účtu zůstává jen v zařízení.
 */

interface Props {
  language: AppLanguage;
  /** Aktuální kategorie při změně z nastavení; při prvním spuštění null. */
  current: AgeCategory | null;
  onChoose: (category: AgeCategory) => void;
  /** Přeskočit bez volby (jen první spuštění); chybí-li, tlačítko není. */
  onSkip?: () => void;
}

export default function AgeCategoryScreen({ language, current, onChoose, onSkip }: Props) {
  const sk = language === "sk";
  return (
    <div className="card intro-card">
      <div className="intro-hero">
        <SamMascot width={96} />
        <div>
          <h2>{sk ? "Pre koho je aplikácia?" : "Pro koho je aplikace?"}</h2>
          <p className="sub">
            {sk
              ? "Sam podľa toho nastaví režim učenia, vzhľad a tón. Voľbu môžete kedykoľvek zmeniť v Nastavení → Vzhľad."
              : "Sam podle toho nastaví režim učení, vzhled a tón. Volbu můžete kdykoli změnit v Nastavení → Vzhled."}
          </p>
        </div>
      </div>

      <div role="radiogroup" aria-label={sk ? "Veková kategória" : "Věková kategorie"}>
        {AGE_CATEGORIES.map((category) => {
          const config = AGE_CATEGORY_CONFIGS[category];
          const selected = current === category;
          return (
            <button
              key={category}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`btn${selected ? "" : " ghost"}`}
              style={{
                display: "block",
                width: "100%",
                minHeight: 64,
                marginTop: 12,
                textAlign: "left",
                padding: "14px 18px",
              }}
              onClick={() => onChoose(category)}
            >
              <span style={{ display: "flex", gap: 14, alignItems: "center" }}>
                <SamMascot width={56} variant={category} label="" />
                <span>
                  <b style={{ fontSize: 19 }}>{config.label[language]}</b>
                  <br />
                  <span style={{ fontWeight: 400 }}>{config.hint[language]}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <p className="sub" style={{ marginTop: 16 }}>
        {sk
          ? "Bez účtu zostáva voľba len v tomto zariadení. So súhlasom rodiča sa synchronizuje s profilom."
          : "Bez účtu zůstává volba jen v tomto zařízení. Se souhlasem rodiče se synchronizuje s profilem."}
      </p>

      {onSkip && (
        <button type="button" className="btn ghost" style={{ width: "100%", minHeight: 56 }} onClick={onSkip}>
          {sk ? "Zatiaľ preskočiť" : "Zatím přeskočit"}
        </button>
      )}
    </div>
  );
}
