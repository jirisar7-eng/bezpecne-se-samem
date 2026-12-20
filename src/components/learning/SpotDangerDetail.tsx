import { assetUrl } from "../../lib/assetUrl";
import { useState } from "react";
import type { SpotDangerScene } from "../../data/learning185";
import { spotChoices, spotImage } from "../../data/spotDangerChoices";
import type { SpotChoice } from "../../data/spotDangerChoices";
import { spotPoint } from "../../data/spotDangerSpots";

interface Props {
  scene: SpotDangerScene;
  onBack: () => void;
}

/**
 * Detail scény „Najdi nebezpečí" (1.18.5; přepracováno 1.18.9,
 * klikací místa Jiří 14. 12. 2026): dítě ťuká přímo na nebezpečné
 * místo v obrázku (velké oblasti min. 56 px, souřadnice v procentech
 * obrázku — funguje na mobilu i tabletu, landscape i portrait).
 * Textové volby pod obrázkem zůstávají jako rovnocenná cesta
 * (přístupnost, čtečka); obě cesty sdílejí stejný stav nalezených
 * míst. Po nalezení se odpověď propíše do obrázku (číslo + popisek)
 * a zůstává označená. Bezpečná věc jemně vysvětlí, proč je
 * v pořádku, bez trestu. Žádné časové omezení, žádné hvězdičky.
 */
export default function SpotDangerDetail({ scene, onBack }: Props) {
  const choices = spotChoices(scene);
  const [found, setFound] = useState<string[]>([]);
  const [safeSeen, setSafeSeen] = useState<string[]>([]);
  const [open, setOpen] = useState<SpotChoice | null>(null);
  const allFound = found.length === scene.spots.length;
  const tap = (choice: SpotChoice) => {
    setOpen(choice);
    if (choice.danger) {
      if (!found.includes(choice.label)) {
        setFound([...found, choice.label]);
      }
    } else if (!safeSeen.includes(choice.label)) {
      setSafeSeen([...safeSeen, choice.label]);
    }
  };
  // Pořadí nalezení pro čísla v obrázku (1–4).
  const foundNumber = (label: string) => found.indexOf(label) + 1;

  return (
    <div>
      <h2>{scene.title}</h2>
      <div className="card" style={{ marginTop: 0 }}>
        <div className="spot-stage">
          <img
            className="spot-img"
            src={assetUrl(spotImage(scene))}
            alt={scene.illustration}
          />
          {choices.map((choice) => {
            const point = spotPoint(scene.id, choice.label);
            if (!point) return null;
            const isFound = choice.danger && found.includes(choice.label);
            const isSafeSeen = !choice.danger && safeSeen.includes(choice.label);
            return (
              <button
                key={choice.label}
                type="button"
                className={
                  "spot-hotspot" +
                  (isFound ? " found" : "") +
                  (isSafeSeen ? " safe-seen" : "")
                }
                style={{ left: `${point.x}%`, top: `${point.y}%` }}
                aria-label={choice.label}
                aria-pressed={isFound || isSafeSeen}
                onClick={() => tap(choice)}
              >
                {isFound && (
                  <>
                    <span className="spot-badge" aria-hidden="true">
                      {foundNumber(choice.label)}
                    </span>
                    <span
                      className={
                        "spot-label" + (point.x > 65 ? " spot-label-left" : "")
                      }
                      aria-hidden="true"
                    >
                      {choice.label}
                    </span>
                  </>
                )}
                {isSafeSeen && (
                  <span className="spot-badge spot-badge-safe" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <p style={{ fontSize: 17 }}>
        Najdi 4 nebezpečná místa. Ne všechno je nebezpečné.
        Ťukni na nebezpečné místo v obrázku, nebo vyber odpověď pod ním.
        Našel jsi {found.length} ze {scene.spots.length}.
      </p>
      {open && (
        <div className="card" style={{ marginTop: 0 }} aria-live="polite">
          <p style={{ margin: 0 }}>
            <b>{open.label}:</b> {open.text}
          </p>
        </div>
      )}
      <div className="path">
        {choices.map((choice) => {
          const isFound = choice.danger && found.includes(choice.label);
          return (
            <button
              key={choice.label}
              type="button"
              className="scen"
              aria-pressed={isFound}
              onClick={() => tap(choice)}
            >
              <span className="scen-text">
                <span className="scen-title">
                  {isFound ? "✓ " : ""}
                  {choice.label}
                </span>
              </span>
              <span className="chev" aria-hidden="true">›</span>
            </button>
          );
        })}
      </div>
      {allFound && (
        <div className="card">
          <p style={{ marginTop: 0 }}>
            <b>Zvládl jsi to, nebezpečí bys poznal.</b>
          </p>
          <p style={{ marginBottom: 0 }}>
            Našel jsi všechna 4 nebezpečná místa. Když něco takového
            uvidíš doopravdy, nedotýkej se toho, odejdi a zavolej dospělého.
          </p>
        </div>
      )}
      <button className="btn ghost" onClick={onBack}>
        ← Zpět na seznam
      </button>
    </div>
  );
}
