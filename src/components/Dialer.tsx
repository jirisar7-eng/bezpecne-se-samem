import { useEffect, useRef, useState } from "react";
import ScenarioIcon from "./ScenarioIcon";
import SafetyTeachingCard from "./SafetyTeachingCard";
import { dialedWrongNumber } from "../lib/addressing";
import { numberName } from "../lib/storage";
import { playDialBeep } from "../lib/beep";
import type { Audience, Scenario } from "../types";

interface Props {
  scenario: Scenario;
  /** Typ profilu (1.7.0) — oslovení ve zprávě o špatném čísle. */
  audience?: Audience;
  /** wrongNumberAttempts = kolikrát předtím vytočil jiné číslo
   * (počítá se do hodnocení, QA C-20261214-03 FAIL-3). */
  onCall: (dialedNumber: string, wrongNumberAttempts: number) => void;
  onBack: () => void;
}

/**
 * Číselník scénáře. UX audit 13. 12. 2026 (P1-1): číselník začínal
 * pod ohybem a Zavolat bylo na 1,46 obrazovky. Nově se na mobilu
 * 390×844 vejde bez scrollu celé: označení „Jen trénink" a
 * Ukončit trénink nahoře, situace, jeden řádek výukové karty
 * (zbytek pod tlačítkem v SafetyTeachingCard), displej, klávesy
 * a Zavolat. Dětské prvky min. 56 px, text min. 17 px; proto
 * inline styly (styles.css se v tomhle balíku nesahá).
 */
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "112"];
const EMERGENCY_NUMBERS = ["112", "150", "155", "158"];

export default function Dialer({ scenario, audience, onCall, onBack }: Props) {
  const [dialed, setDialed] = useState("");
  const [wrongNumberAttempts, setWrongNumberAttempts] = useState(0);
  const [hint, setHint] = useState<{ bad: boolean; text: string } | null>(null);
  const callRef = useRef<HTMLButtonElement>(null);

  /* Po špatném čísle se oprava ukáže pod displejem a posune
     číselník dolů — doscrollovat jen tolik, aby Zavolat nebylo
     pod spodním Menu a dítě mohlo hned vytočit znovu. */
  useEffect(() => {
    if (!hint || !callRef.current) return;
    const rect = callRef.current.getBoundingClientRect();
    const limit = window.innerHeight - 64;
    if (rect.bottom > limit) window.scrollBy(0, rect.bottom - limit + 8);
  }, [hint]);

  const press = (key: string) => {
    if (key === "⌫") setDialed((d) => d.slice(0, -1));
    else if (key === "112") setDialed("112");
    else if (dialed.length < 3) setDialed((d) => d + key);
  };

  const call = () => {
    const okNumbers = ["112", scenario.number];
    if (okNumbers.includes(dialed)) {
      // Pípnutí po vytočení (1.18.1) — hraje vždy, je to součást
      // simulace hovoru, ne předčítání; klidný režim ho nevypíná.
      playDialBeep();
      onCall(dialed, wrongNumberAttempts);
      return;
    }
    setWrongNumberAttempts((n) => n + 1);
    if (EMERGENCY_NUMBERS.includes(dialed)) {
      setHint({
        bad: true,
        text: dialedWrongNumber(audience, dialed, scenario.number, numberName(scenario.number)),
      });
    } else {
      setHint({
        bad: true,
        text: `Tohle číslo na tísňovou linku nepatří. Zkus ${scenario.number} nebo 112 — to funguje vždycky.`,
      });
    }
    setDialed("");
  };

  return (
    <div className="card" style={{ padding: "12px 16px 16px" }}>
      <div
        className="quit-row"
        style={{
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          marginBottom: 4,
        }}
      >
        <span className="train-badge" style={{ fontSize: 17, padding: "8px 14px" }}>
          Jen trénink
        </span>
        <button className="quit" onClick={onBack} style={{ minHeight: 56, fontSize: 17 }}>
          ✕ Ukončit trénink
        </button>
      </div>
      <h2 style={{ margin: "2px 0 4px", fontSize: 22, lineHeight: 1.25 }}>
        {scenario.illustration ? (
          <img
            className={`scen-illustration small${scenario.illustration.endsWith(".webp") ? " photo" : ""}`}
            src={`/${scenario.illustration}`}
            alt={scenario.title}
            style={{ width: 58, height: 40 }}
          />
        ) : (
          <ScenarioIcon id={scenario.id} size={40} />
        )}{" "}
        {scenario.title}
      </h2>
      <p className="sub" style={{ margin: "0 0 8px", fontSize: 17, lineHeight: 1.35 }}>
        {scenario.description} Vytoč číslo, na které zavoláš.
      </p>

      {/* Výuková karta (1.18.8) místo dřívější bezpečnostní brány:
          jen jeden řádek pro situaci, zbytek pod tlačítkem
          „Kdy jít do bezpečí" (P1-1 auditu 13. 12. 2026). */}
      <SafetyTeachingCard scenario={scenario} />

      <div
        className="phone-display"
        style={{ padding: "6px 12px", marginBottom: 8, minHeight: 58, fontSize: 30 }}
      >
        {dialed ? dialed.split("").join(" ") : "_ _ _"}
      </div>
      {hint && (
        <div className={`hint${hint.bad ? " bad" : ""}`} style={{ marginBottom: 10, fontSize: 17 }}>
          {/* Hint je prostý text (P2-01): nikdy jako HTML,
              název linky se normalizuje z čísla, ne z uložených dat. */}
          <span>{hint.text}</span>
        </div>
      )}
      <div className="pad" style={{ gap: 8 }}>
        {KEYS.map((k) => (
          <button
            key={k}
            className="key"
            onClick={() => press(k)}
            style={{ height: 56, minHeight: 56, padding: 0, fontSize: 24 }}
          >
            {k}
          </button>
        ))}
      </div>
      <button
        ref={callRef}
        className="btn red"
        disabled={dialed.length < 3}
        onClick={call}
        style={{ minHeight: 58, marginTop: 10, padding: "12px 16px", fontSize: 20 }}
      >
        Zavolat
      </button>
      <p className="hint-text" style={{ marginTop: 12, fontSize: 17 }}>
        Po vytočení se ozve dispečer. Nezavěšuj, dokud ti to neřekne.
      </p>
    </div>
  );
}
