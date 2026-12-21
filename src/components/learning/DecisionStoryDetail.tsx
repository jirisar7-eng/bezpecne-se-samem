import { useState } from "react";
import type { DecisionOption, DecisionStory } from "../../data/learning185";
import { LEARNING_PRAISE } from "../../data/learning185";
import { decisionStoryImage } from "../../data/decisionStoryImages";
import { assetUrl } from "../../lib/assetUrl";
import DecisionIcon from "./DecisionIcon";

/** Písmena voleb (A–C) — stejně jako odpovědi v hovoru. */
const LETTERS = ["A", "B", "C", "D"];

interface Props {
  story: DecisionStory;
  onBack: () => void;
}

/**
 * Detail rozhodovacího příběhu — větvený model (1.18.24).
 * Tři hlavní kroky; bezpečná volba vede dál, riziková volba na
 * odbočku s následkem a jemným návratem. Žádná volba není prohra.
 * Na konci výuková karta. Bez časového omezení, bez hvězdiček.
 * Obrazovka je kompaktní: hlavička s ikonou jednou, pokrok,
 * situace, otázka a volby bez posouvání na mobilu.
 */
export default function DecisionStoryDetail({ story, onBack }: Props) {
  const [nodeId, setNodeId] = useState(story.start);
  const [chosen, setChosen] = useState<DecisionOption | null>(null);
  const [finished, setFinished] = useState(false);
  const node = story.nodes[nodeId];

  const restart = () => {
    setNodeId(story.start);
    setChosen(null);
    setFinished(false);
  };

  const next = () => {
    if (!chosen) return;
    if (chosen.next === "end") {
      setFinished(true);
    } else {
      setNodeId(chosen.next);
    }
    setChosen(null);
  };

  const header = (stage: number) => (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginBottom: 8,
        }}
      >
        <span
          aria-hidden="true"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 56,
            height: 56,
            borderRadius: "50%",
            background: "var(--surface-soft)",
            color: "var(--accent, var(--ink))",
            flexShrink: 0,
          }}
        >
          <DecisionIcon icon={story.icon} id={story.id} size={34} />
        </span>
        <span style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0 }}>{story.title}</h2>
          <small style={{ fontSize: 17, color: "var(--muted)" }}>
            {story.topic}
          </small>
        </span>
      </div>
      <div
        role="img"
        aria-label={`Krok ${stage} ze 3`}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 10,
        }}
      >
        {[1, 2, 3].map((s) => (
          <span
            key={s}
            aria-hidden="true"
            style={{
              width: s === stage ? 34 : 14,
              height: 14,
              borderRadius: 999,
              background:
                s <= stage ? "var(--accent, var(--ink))" : "var(--border)",
              transition: "width 0.15s",
            }}
          />
        ))}
        <span className="hint-text" style={{ margin: 0 }}>
          Krok {stage} ze 3 · nikam nespěcháme
        </span>
      </div>
    </div>
  );

  if (finished) {
    return (
      <div>
        {header(3)}
        <div className="card" style={{ marginTop: 0 }}>
          <p style={{ marginTop: 0 }}>
            <b>{LEARNING_PRAISE}</b>
          </p>
          <p style={{ marginBottom: 0 }}>
            Prošel jsi celý příběh. Když se něco takového stane doopravdy,
            zavolej dospělého, nebo 112 a zůstaň na lince.
          </p>
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0, fontSize: "var(--font-base)" }}>
            Pamatuj si
          </h3>
          <ul style={{ margin: 0, paddingLeft: 22 }}>
            {story.card.map((point) => (
              <li key={point} style={{ marginBottom: 6 }}>
                {point}
              </li>
            ))}
          </ul>
        </div>
        <button className="btn" onClick={restart}>
          Projít příběh znovu
        </button>
        <button className="btn ghost" onClick={onBack}>
          ← Zpět na seznam
        </button>
      </div>
    );
  }

  const introText =
    nodeId === story.start && !chosen ? story.situation : node.text;

  const image = decisionStoryImage(story.id);
  const showImage = nodeId === story.start && !chosen && image;

  return (
    <div>
      {header(node.stage)}
      {showImage && (
        <div className="card" style={{ marginTop: 0, marginBottom: 12 }}>
          <div className="spot-stage">
            <img
              className="spot-img"
              src={assetUrl(image.src)}
              alt={image.alt}
            />
          </div>
        </div>
      )}
      {introText && (
        <div className="card" style={{ marginTop: 0, marginBottom: 12 }}>
          <p style={{ margin: 0 }}>{introText}</p>
        </div>
      )}
      {chosen === null ? (
        <div>
          <h3 style={{ fontSize: "var(--font-base)", margin: "0 0 10px" }}>
            {node.question}
          </h3>
          <div className="path">
            {node.options.map((opt, i) => (
              <button
                key={opt.label}
                type="button"
                className="scen"
                onClick={() => setChosen(opt)}
              >
                <span className="scen-text">
                  <span className="scen-title">
                    {LETTERS[i]}) {opt.label}
                  </span>
                </span>
                <span className="chev" aria-hidden="true">
                  ›
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div>
          <div className="card" style={{ marginTop: 0 }}>
            <p style={{ marginTop: 0 }}>
              <b>{chosen.label}</b>
            </p>
            <p style={{ marginBottom: 0 }}>{chosen.result}</p>
          </div>
          <button className="btn" onClick={next}>
            {chosen.next === "end" ? "Výuková karta" : "Pokračovat"}
          </button>
        </div>
      )}
      <button className="btn ghost" onClick={onBack}>
        ← Zpět na seznam
      </button>
    </div>
  );
}
