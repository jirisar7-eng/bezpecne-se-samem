import { useEffect, useRef, useState } from "react";
import CrisisCardSettings from "../CrisisCardSettings";
import {
  addressSuggestConsent,
  fetchAddressSuggestions,
  setAddressSuggestConsent,
} from "../../lib/addressSuggest";
import type { AddressSuggestion } from "../../lib/addressSuggest";
import type { CrisisCardForm } from "../CrisisCardSettings";
import type { Settings } from "../../types";
import { IconHome } from "../MenuIcons";

interface Props {
  settings: Settings;
  onSave: (settings: Settings) => void;
  onBack: () => void;
}

/**
 * Nastavení pro rodiče — Adresa a tahák (1.15.5, dřív začátek
 * jednoho dlouhého nastavení). Právě jedno téma: jméno, věk
 * a adresa dítěte a údaje krizové karty „Tahák".
 */
export default function SettingsAddress({ settings, onSave, onBack }: Props) {
  const [name, setName] = useState(settings.childName);
  const [age, setAge] = useState(settings.childAge !== null && settings.childAge !== undefined ? String(settings.childAge) : "");
  const [street, setStreet] = useState(settings.street);
  const [houseNumber, setHouseNumber] = useState(settings.houseNumber);
  const [city, setCity] = useState(settings.city);
  // Našeptávač adresy (15. 12. 2026): jen s výslovným souhlasem
  // rodiče; bez něj se rozepsaný text nikam neposílá a adresa se
  // píše ručně. Vybraný návrh jen vyplní pole, nic se neukládá navíc.
  const [suggestOn, setSuggestOn] = useState(() => addressSuggestConsent());
  const [suggestQuery, setSuggestQuery] = useState("");
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const suggestSeq = useRef(0);
  useEffect(() => {
    if (!suggestOn || suggestQuery.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    const seq = ++suggestSeq.current;
    const timer = setTimeout(() => {
      void fetchAddressSuggestions(
        suggestQuery,
        settings.language === "sk" ? "sk" : "cz",
      ).then((list) => {
        if (suggestSeq.current === seq) setSuggestions(list);
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [suggestOn, suggestQuery, settings.language]);
  const pickSuggestion = (s: AddressSuggestion) => {
    if (s.street) setStreet(s.street);
    if (s.houseNumber) setHouseNumber(s.houseNumber);
    if (s.city) setCity(s.city);
    setSuggestions([]);
    setSuggestQuery("");
  };
  const [card, setCard] = useState<CrisisCardForm>({
    placeNote: settings.placeNote ?? "",
    accessState: settings.access?.state ?? "neuvedeno",
    accessNote: settings.access?.note ?? "",
    adultsAtHome: settings.adultsAtHome ?? "",
    closeContact: settings.closeContact ?? "",
    healthNotes: settings.healthNotes ?? "",
    healthNotesAllowed: settings.healthNotesAllowed ?? false,
  });

  const save = () => {
    const parsedAge = age.trim() === "" ? null : Number.parseInt(age.trim(), 10);
    onSave({
      ...settings,
      childName: name.trim(),
      childAge: Number.isFinite(parsedAge) && parsedAge !== null && parsedAge > 0 && parsedAge < 100 ? parsedAge : null,
      street: street.trim(),
      houseNumber: houseNumber.trim(),
      city: city.trim(),
      placeNote: card.placeNote.trim(),
      access: { state: card.accessState, note: card.accessNote.trim() },
      adultsAtHome: card.adultsAtHome.trim(),
      closeContact: card.closeContact.trim(),
      // Když je opt-in vypnutý, text poznámek se smaže (ne jen skryje).
      healthNotes: card.healthNotesAllowed ? card.healthNotes.trim() : "",
      healthNotesAllowed: card.healthNotesAllowed,
    });
  };

  return (
    <div className="card">
      <h2><IconHome size={24} /> Adresa a tahák</h2>
      <p className="sub">
        Upravuješ údaje aktivního profilu
        {settings.childName ? ` „${settings.childName}“` : ""} — uložení
        nevytvoří nový profil.
      </p>
      <details className="song-lyrics">
        <summary style={{ display: "list-item", padding: "14px 0" }}>K čemu adresa slouží</summary>
        <p className="hint-text">
          Adresa se použije v tréninku místo ukázkové. Všechno zůstává jen
          v tomto zařízení.
        </p>
      </details>
      <label htmlFor="set-name">Jméno dítěte</label>
      <input
        type="text"
        id="set-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="např. Jiřík"
      />
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", minHeight: 56 }}>
        <input
          type="checkbox"
          checked={suggestOn}
          onChange={(e) => {
            setSuggestOn(e.target.checked);
            setAddressSuggestConsent(e.target.checked);
            if (!e.target.checked) { setSuggestions([]); setSuggestQuery(""); }
          }}
          style={{ width: 28, height: 28, flexShrink: 0 }}
        />
        <span>
          Zapnout našeptávač adresy
          <span className="hint-text" style={{ display: "block" }}>
            Jen po zapnutí se rozepsaný text adresy posílá přes náš server
            službě Geoapify, která vrátí návrhy. Bez zapnutí se nic neposílá
            a adresu napíšete ručně jako dosud.
          </span>
        </span>
      </label>
      {suggestOn && (
        <>
          <label htmlFor="set-address-suggest">Hledat adresu</label>
          <input
            type="text"
            id="set-address-suggest"
            value={suggestQuery}
            onChange={(e) => setSuggestQuery(e.target.value)}
            placeholder="např. Slunečná 12 Pardubice"
            autoComplete="off"
          />
          {suggestions.length > 0 && (
            <div role="listbox" aria-label="Návrhy adres">
              {suggestions.map((s, i) => (
                <button
                  key={`${s.label}-${i}`}
                  type="button"
                  className="btn ghost"
                  style={{ display: "block", width: "100%", textAlign: "left", marginTop: 6, minHeight: 56 }}
                  onClick={() => pickSuggestion(s)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
          <p className="hint-text">
            Návrhy: Powered by Geoapify · © OpenStreetMap contributors.
            Vybranou adresu vždy zkontrolujte, číslo domu nemusí sedět.
          </p>
        </>
      )}
      <div style={{ display: "flex", gap: 12 }}>
        <div style={{ flex: 2 }}>
          <label htmlFor="set-street">Ulice</label>
          <input
            type="text"
            id="set-street"
            value={street}
            onChange={(e) => setStreet(e.target.value)}
            placeholder="např. Slunečná"
          />
        </div>
        <div style={{ flex: 1 }}>
          <label htmlFor="set-num">Číslo domu</label>
          <input
            type="text"
            id="set-num"
            value={houseNumber}
            onChange={(e) => setHouseNumber(e.target.value)}
            placeholder="např. 12"
          />
        </div>
      </div>
      <div style={{ display: "flex", gap: 12 }}>
        <div style={{ flex: 2 }}>
          <label htmlFor="set-city">Město</label>
          <input
            type="text"
            id="set-city"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="např. Pardubice"
          />
        </div>
        <div style={{ flex: 1 }}>
          <label htmlFor="set-age">Věk (nepovinné)</label>
          <input
            type="number"
            id="set-age"
            inputMode="numeric"
            min="1"
            max="18"
            value={age}
            onChange={(e) => setAge(e.target.value)}
            placeholder="např. 8"
          />
        </div>
      </div>

      <CrisisCardSettings value={card} onChange={(patch) => setCard((prev) => ({ ...prev, ...patch }))} />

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
        <button className="btn" style={{ flex: 2, marginTop: 0 }} onClick={save}>
          Uložit
        </button>
      </div>
    </div>
  );
}
