import { useState } from "react";
import { NUMBER_SECTIONS } from "../data/whichNumber";
import { speakWithVoice } from "../lib/voice";
import type { Scenario, Settings } from "../types";

interface Props {
  settings: Settings;
  scenarios: Scenario[];
  onSelect: (scenario: Scenario) => void;
  onBack: () => void;
}

/**
 * „Kdy volat které číslo" (1.18.7) — mřížka velkých piktogramových
 * dlaždic podle linek 150/155/158/112. Ťuknutí na dlaždici situaci
 * přečte nahlas (stejné předčítání jako reproduktor u odpovědí,
 * vč. AI hlasu a slovenštiny); otevření scénáře je samostatné
 * tlačítko pod dlaždicí, aby se čtení a otevření nepletly
 * nečtoucímu dítěti. Popisky min. 17 px, dlaždice min. 56 px.
 *
 * UX audit 13. 12. 2026 (P2-8): 4 čísla × karty za sebou = 5,63
 * obrazovky a 112 až na konci. Nově záložky podle čísla, 112 je
 * první a předvybraná — dostupná hned bez scrollu. Záložky
 * min. 56 px, barvy linek stejné jako nadpisy sekcí.
 */
const TAB_ORDER = ["112", "150", "155", "158"];

export default function WhichNumberScreen({ settings, scenarios, onSelect, onBack }: Props) {
  const sections = TAB_ORDER.map((n) => NUMBER_SECTIONS.find((s) => s.number === n)).filter(
    (s): s is (typeof NUMBER_SECTIONS)[number] => Boolean(s),
  );
  const [selected, setSelected] = useState("112");
  const section = sections.find((s) => s.number === selected) ?? sections[0];
  return (
    <div className="card">
      <h2>Kdy volat které číslo</h2>
      <p className="sub" style={{ fontSize: 17, marginBottom: 10 }}>
        Ťukni na obrázek a poslechneš si, kdy se číslo volá. Jen trénink.
      </p>
      <div role="group" aria-label="Kdy volat které číslo" style={{ display: "flex", gap: 8 }}>
        {sections.map((s) => {
          const active = s.number === section.number;
          return (
            <button
              key={s.number}
              type="button"
              aria-pressed={active}
              aria-label={`${s.number} — ${s.name}`}
              onClick={() => setSelected(s.number)}
              style={{
                flex: 1,
                minHeight: 56,
                borderRadius: 14,
                border: active ? "3px solid var(--ink)" : "2px solid var(--control-border)",
                background: s.color,
                color: "#fff",
                fontFamily: "inherit",
                fontSize: 22,
                fontWeight: 800,
                cursor: "pointer",
                boxShadow: active ? "inset 0 -6px 0 rgba(0,0,0,0.35)" : "none",
              }}
            >
              {s.number}
            </button>
          );
        })}
      </div>
      <section aria-label={`${section.number} ${section.name}`}>
        <h3 className="number-section-title" style={{ background: section.color, margin: "12px 0 10px", fontSize: 20, padding: "6px 14px" }}>
          {section.number} — {section.name}
        </h3>
        <div className="tile-grid">
          {section.tiles.map((tile) => {
            const scenario = tile.scenarioId
              ? scenarios.find((s) => s.id === tile.scenarioId)
              : undefined;
            return (
              <div key={`${section.number}-${tile.label}`} className="number-tile-wrap">
                <button
                  type="button"
                  className="number-tile-btn"
                  aria-label={`Přečíst: ${tile.label}, volat ${section.number}`}
                  onClick={() =>
                    speakWithVoice(
                      `${tile.label}. Volej ${section.number}, ${section.name}.`,
                      settings,
                    )
                  }
                >
                  <img src={`/${tile.illustration}`} alt="" />
                  <span style={{ fontSize: 17 }}>{tile.label}</span>
                </button>
                {scenario && (
                  <button
                    type="button"
                    className="btn ghost tile-open"
                    onClick={() => onSelect(scenario)}
                    style={{ minHeight: 56, fontSize: 17 }}
                  >
                    Trénovat: {scenario.title}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
      <p className="hint-text" style={{ fontSize: 17 }}>
        112 funguje vždy — když si nejsi jistý/á, kterou složku volat, volej 112.
      </p>
      <button className="btn ghost" onClick={onBack} style={{ minHeight: 56, fontSize: 17 }}>
        ← Zpět
      </button>
    </div>
  );
}
