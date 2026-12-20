import { useEffect, useState } from "react";
import { sttSupported } from "../../lib/stt";
import { isAndroidShell } from "../../lib/androidShell";
import { watchCzechVoiceAvailability } from "../../lib/tts";
import VolumeSlider from "../VolumeSlider";
import { setMusicVolume } from "../../lib/music";
import type { Settings } from "../../types";
import { IconSound, IconMic, IconMusic } from "../MenuIcons";

interface Props {
  settings: Settings;
  onSave: (settings: Settings) => void;
  onBack: () => void;
}

/**
 * Nastavení pro rodiče — Zvuk a hovor (1.15.5, dřív sekce v jednom
 * dlouhém nastavení). Právě jedno téma: záchranná brzda, předčítání,
 * hlasové odpovídání a piktogramy. Klidný režim je jen
 * v kategorii Zvuk, jazyk a vzhled (QA FAIL 4 — ne duplicitně).
 */
export default function SettingsSound({ settings, onSave, onBack }: Props) {
  const [rescueButton, setRescueButton] = useState(settings.rescueButton ?? true);
  const [tts, setTts] = useState(settings.tts);
  const [sttEnabled, setSttEnabled] = useState(settings.sttEnabled ?? false);
  const [pictograms, setPictograms] = useState(settings.pictograms ?? true);
  /** Hudba na pozadí (1.18.8) — výchozí vypnutá. */
  const [musicEnabled, setMusicEnabled] = useState(settings.musicEnabled ?? false);
  const [musicTrack, setMusicTrack] = useState<"dream" | "march" | "calm" | "anthem">(settings.musicTrack ?? "dream");
  const [musicVolume, setMusicVolumeState] = useState(settings.musicVolume ?? 0.25);
  /** Dostupnost českého hlasu pro předčítání (1.18.1): null = zatím
      se neví (hlasy se načítají), true/false = je známo. */
  const [czechVoiceAvailable, setCzechVoiceAvailable] = useState<boolean | null>(null);

  useEffect(
    () => watchCzechVoiceAvailability(setCzechVoiceAvailable),
    [],
  );

  const save = () => {
    onSave({ ...settings, rescueButton, tts, sttEnabled, pictograms, musicEnabled, musicTrack, musicVolume });
  };

  return (
    <div className="card">
      <h2><IconSound size={24} /> Zvuk a hovor</h2>
      <p className="sub">
        Jak dispečer mluví, jak dítě odpovídá a co mu v hovoru pomůže.
      </p>
      <div className="row">
        <button
          className={`toggle${rescueButton ? " on" : ""}`}
          role="switch"
          aria-checked={rescueButton}
          aria-label="Záchranná brzda v hovoru"
          onClick={() => setRescueButton((v) => !v)}
        />
        <span>Záchranné brzdy „Nevím, co říct" a „Bojím se" v hovoru</span>
      </div>
      <p className="hint-text" style={{ marginTop: 4 }}>
        Když dítě zamrzne nebo se bojí, nabídne klidnou kartu
        s jednoduchou větou. Není to chyba, hvězdičku neubírá.
      </p>
      <div className="row">
        <button
          className={`toggle${tts ? " on" : ""}`}
          role="switch"
          aria-checked={tts}
          aria-label="Předčítání"
          onClick={() => setTts((v) => !v)}
        />
        <span><IconSound size={18} /> Předčítat otázky dispečera nahlas</span>
      </div>
      <p className="hint-text" style={{ marginTop: 4 }}>
        Výchozí zapnuto: dispečer mluví sám, vypnout jde i v hovoru.
      </p>
      {czechVoiceAvailable === false && (
        <>
          <p className="hint-text" style={{ marginTop: 4 }} role="status">
            {"V tomto zařízení není český hlas pro předčítání k dispozici, takže dispečer mluvit nebude — text zůstane vidět a trénink funguje dál."}
          </p>
          <p className="hint-text" style={{ marginTop: 4 }}>
            {"Jak hlas zapnout: nainstalujte český hlas v nastavení zařízení (Android: Nastavení → Systém → Jazyky a zadávání → Převod textu na řeč, tam stáhnout český hlas; iPhone/iPad: Nastavení → Zpřístupnění → Mluvený obsah → Hlasy) a pak se sem vraťte. Nebo v Nastavení → Hlas předčítání zapněte AI hlas (Gemini), který hlas zařízení nepotřebuje — potřebuje ale Gemini klíč z Nastavení → AI dispečer."}
          </p>
        </>
      )}
      <div className="row">
        <button
          className={`toggle${sttEnabled ? " on" : ""}`}
          role="switch"
          aria-checked={sttEnabled}
          aria-label="Hlasové odpovídání"
          onClick={() => setSttEnabled((v) => !v)}
          disabled={!sttSupported()}
        />
        <span><IconMic size={18} /> Hlasové odpovídání (mluvení místo klikání)</span>
      </div>
      <p className="hint-text" style={{ marginTop: 4 }}>
        {sttSupported()
          ? "Dítě může odpověď říct nahlas; přepis se ukáže k potvrzení, nahrávka se neukládá."
          : isAndroidShell()
            ? "V Android aplikaci (APK) je hlasový vstup záměrně vypnutý — aplikace nemá oprávnění k mikrofonu. Dítě odpovídá klikáním nebo psaním; hlasový vstup funguje ve webové verzi v Chrome a Edge po zapnutí rodičem."
            : "V tomto prohlížeči není hlasový vstup k dispozici (funguje v Chrome a Edge). Dítě odpovídá klikáním."}
      </p>
      <div className="row">
        <button
          className={`toggle${pictograms ? " on" : ""}`}
          role="switch"
          aria-checked={pictograms}
          aria-label="Piktogramy u odpovědí"
          onClick={() => setPictograms((v) => !v)}
        />
        <span>Piktogramy u odpovědí</span>
      </div>
      <p className="hint-text" style={{ marginTop: 4 }}>
        U odpovědí ano / ne / nevím obrázek vedle textu.
      </p>
      <div className="row">
        <button
          className={`toggle${musicEnabled ? " on" : ""}`}
          role="switch"
          aria-checked={musicEnabled}
          aria-label="Hudba na pozadí"
          onClick={() => setMusicEnabled((v) => !v)}
        />
        <span><IconMusic size={18} /> Hudba na pozadí</span>
      </div>
      <p className="hint-text" style={{ marginTop: 4 }}>
        Písničky tiše na pozadí; při hovoru a předčítání ztichnou.
        Klidný režim (Nastavení → Zvuk, jazyk a vzhled) hudbu vypíná.
      </p>
      {musicEnabled && (
        <div className="row" role="group" aria-label="Skladba na pozadí">
          {(
            [
              ["dream", "Klidné místo ke snění (bez zpěvu)"],
              ["march", "Pochod záchranářů (bez zpěvu)"],
              ["calm", "Klidová — Jsme tu s tebou"],
              ["anthem", "Hymna — Neboj, víš co dělat"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={`btn small${musicTrack === value ? " blue" : " ghost"}`}
              aria-pressed={musicTrack === value}
              onClick={() => setMusicTrack(value)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <VolumeSlider
        value={musicVolume}
        onChange={(v) => {
          setMusicVolumeState(v);
          setMusicVolume(v);
        }}
      />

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
