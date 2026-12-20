import { useState } from "react";
import { LINKA_BEZPECI_INFO, LINKA_STEPS } from "../data/linkaBezpeci";
import { speakWithVoice } from "../lib/voice";
import { IconSound } from "./MenuIcons";
import type { Settings } from "../types";

interface Props {
  settings: Settings;
  onBack: () => void;
}

/**
 * „Jak mluvit s Linkou bezpečí" (1.18.7) — simulovaný rozhovor
 * s konzultantem (116 111). Mimo tísňový číselník: číslo se tu
 * nevolá, jen se trénuje, jak rozhovor probíhá. Dole informace
 * pro dospělé o Rodičovské lince.
 */
export default function LinkaBezpeciScreen({ settings, onBack }: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const [reply, setReply] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const step = LINKA_STEPS[stepIndex];
  // 1.18.21: ve slovenštině je 116 111 Linka detskej istoty;
  // Rodičovská linka je česká služba a tak se i označuje.
  const isSk = settings.language === "sk";

  const answer = (index: number) => {
    const text = step.options[index].reply;
    setReply(text);
    if (settings.tts) speakWithVoice(text, settings);
    if (stepIndex + 1 >= LINKA_STEPS.length) {
      setDone(true);
    } else {
      setStepIndex(stepIndex + 1);
    }
  };

  return (
    <div className="card">
      <div className="call-top">
        <span className="train-badge" style={{ fontSize: 17, padding: "8px 14px" }}>Jen trénink</span>
        <button className="quit" onClick={onBack} style={{ minHeight: 56, whiteSpace: "nowrap" }}>
          ✕ Ukončit trénink
        </button>
      </div>
      <h2>{isSk ? "Ako hovoriť s Linkou detskej istoty" : "Jak mluvit s Linkou bezpečí"}</h2>
      {/* UX 1.18.23: odpovědi začínaly na 1,00 obrazovky pod
          ilustrací a dlouhým úvodem. Ilustrace menší, úvod jeden
          řádek s bezpečnostní větou, zbytek pod rozbalením. */}
      <img
        className="scen-illustration"
        src={"/illustrations/linka-bezpeci.svg"}
        alt={isSk ? "Telefón so srdcom — Linka detskej istoty" : "Telefon se srdcem — Linka bezpečí"}
        style={{ width: 96, height: 72 }}
      />
      <p className="sub" style={{ fontSize: 17, marginBottom: 8 }}>
        {isSk
          ? `Linka detskej istoty ${LINKA_BEZPECI_INFO.number} — zadarmo, nonstop, anonymná. Keď si v nebezpečenstve práve teraz, volaj 158.`
          : `Linka bezpečí ${LINKA_BEZPECI_INFO.number} — zdarma, nonstop, anonymní. Když jsi v nebezpečí právě teď, volej 158.`}
      </p>
      <div className="bubble disp" aria-live="polite" style={{ marginBottom: 8 }}>
        <div className="who">{isSk ? "Konzultant Linky detskej istoty" : "Konzultant Linky bezpečí"} · {LINKA_BEZPECI_INFO.number}</div>
        <span>{reply ?? step.consultant}</span>
        <button
          className="read-btn"
          onClick={() => speakWithVoice(reply ?? step.consultant, settings)}
        >
          <IconSound size={18} /> Přečíst
        </button>
      </div>
      {!done && (
        <>
          {reply && <p className="q-title" style={{ marginBottom: 8 }}>{step.consultant}</p>}
          <div className="answers">
            {step.options.map((o, i) => (
              <span key={i} className="opt-row">
                <button className="opt" onClick={() => answer(i)}>
                  {o.text}
                </button>
                <button
                  type="button"
                  className="opt-speaker"
                  aria-label={`Přečíst odpověď: ${o.text}`}
                  onClick={() => speakWithVoice(o.text, settings)}
                >
                  <IconSound size={26} />
                </button>
              </span>
            ))}
          </div>
        </>
      )}
      {done && (
        <p className="hint-text">
          {isSk
            ? `Tréning je hotový. Naozaj môžeš na Linku detskej istoty ${LINKA_BEZPECI_INFO.number} volať kedykoľvek, zadarmo a anonymne.`
            : `Trénink je hotový. Doopravdy můžeš na Linku bezpečí ${LINKA_BEZPECI_INFO.number} volat kdykoliv, zdarma a anonymně.`}
        </p>
      )}
      <details className="song-lyrics" style={{ marginBottom: 12 }}>
        <summary>{isSk ? "Viac o Linke detskej istoty" : "Více o Lince bezpečí"}</summary>
      <p className="sub" style={{ fontSize: 17 }}>
        {isSk ? (
          <>
            Linka detskej istoty {LINKA_BEZPECI_INFO.number}: pre deti a
            študentov do 26 rokov, zadarmo, nonstop, anonymná. Nemusíš
            hovoriť svoje meno. Nie je to tiesňové číslo — keď ti niekto
            ubližuje práve teraz a si v nebezpečenstve, volaj 158.
          </>
        ) : (
          <>
            Linka bezpečí {LINKA_BEZPECI_INFO.number}: pro {LINKA_BEZPECI_INFO.forWhom},
            {" "}{LINKA_BEZPECI_INFO.price}, {LINKA_BEZPECI_INFO.hours}, anonymní.
            Nemusíš říkat svoje jméno. Není to tísňové číslo — když ti někdo
            ubližuje právě teď a jsi v nebezpečí, volej 158.
          </>
        )}
      </p>
      </details>
      <details className="song-lyrics" style={{ marginTop: 16 }}>
        <summary>
          {isSk
            ? `Pre dospelých: česká ${LINKA_BEZPECI_INFO.parentLine.name}`
            : `Pro dospělé: ${LINKA_BEZPECI_INFO.parentLine.name}`}
        </summary>
        <p>
          {isSk ? (
            <>
              {LINKA_BEZPECI_INFO.parentLine.name} {LINKA_BEZPECI_INFO.parentLine.number} je
              česká linka pre rodičov a ďalších dospelých, ktorí sa starajú
              o deti a potrebujú poradiť (linkabezpeci.cz). Na Slovensku na
              čísle 116 111 pôsobí Linka detskej istoty.
            </>
          ) : (
            <>
              {LINKA_BEZPECI_INFO.parentLine.name} {LINKA_BEZPECI_INFO.parentLine.number} —
              pro rodiče a další dospělé, kteří se starají o děti a potřebují
              poradit. Provozuje ji stejná organizace jako Linku bezpečí
              (linkabezpeci.cz).
            </>
          )}
        </p>
      </details>
      <button className="btn ghost" onClick={onBack}>
        ← Zpět
      </button>
    </div>
  );
}
