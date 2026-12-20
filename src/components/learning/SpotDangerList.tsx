import type { SpotDangerScene } from "../../data/learning185";
import { spotImage } from "../../data/spotDangerChoices";
import { assetUrl } from "../../lib/assetUrl";

interface Props {
  /** Jen efektivně viditelné scény (rodičovský přepínač, jinak výchozí). */
  scenes: SpotDangerScene[];
  /** Celkový počet scén ve funkci (30) — pro poznámku pod seznamem. */
  total: number;
  onSelect: (scene: SpotDangerScene) => void;
  onBack: () => void;
}

/**
 * Seznam „Najdi nebezpečí" (1.18.5) — jedna obrazovka, jedno téma.
 * Ukazuje jen viditelné scény; další témata zapne rodič v nastavení.
 */
export default function SpotDangerList({ scenes, total, onSelect, onBack }: Props) {
  return (
    <div>
      <h2>Najdi nebezpečí</h2>
      <p className="sub" style={{ fontSize: 17 }}>
        Najdi na obrázku nebezpečná místa.
      </p>
      <div className="path">
        {scenes.map((s) => (
          <button key={s.id} className="scen" onClick={() => onSelect(s)}>
            <img
              className="scen-illustration photo"
              src={assetUrl(spotImage(s))}
              alt=""
              loading="lazy"
            />
            <span className="scen-text">
              <span className="scen-title">{s.title}</span>
              <small>{s.environment}</small>
            </span>
            <span className="chev" aria-hidden="true">›</span>
          </button>
        ))}
      </div>
      <p className="hint-text">
        Zobrazuje se {scenes.length} z {total} témat. Další témata zapne
        rodič v nastavení „Témata výuky".
      </p>
      <button className="btn ghost" onClick={onBack}>
        ← Zpět na trénink
      </button>
    </div>
  );
}
