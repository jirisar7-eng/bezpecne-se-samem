import type { DecisionStory } from "../../data/learning185";
import { decisionStoryImage } from "../../data/decisionStoryImages";
import { assetUrl } from "../../lib/assetUrl";
import DecisionIcon from "./DecisionIcon";

interface Props {
  /** Jen efektivně viditelné příběhy (rodičovský přepínač, jinak výchozí). */
  stories: DecisionStory[];
  /** Celkový počet příběhů ve funkci (30) — pro poznámku pod seznamem. */
  total: number;
  onSelect: (story: DecisionStory) => void;
  onBack: () => void;
}

/**
 * Seznam „Rozhodovací příběhy" (větvený model 1.18.24) — jedna obrazovka, jedno téma.
 * Ukazuje jen viditelné příběhy; další témata zapne rodič v nastavení.
 */
export default function DecisionStoriesList({ stories, total, onSelect, onBack }: Props) {
  return (
    <div>
      <h2>Rozhodovací příběhy</h2>
      <p className="sub" style={{ fontSize: 17 }}>
        Rozhodni sám, co uděláš. Každá volba příběh posune dál — žádná není trest.
      </p>
      <div className="path">
        {stories.map((s) => {
          const image = decisionStoryImage(s.id);
          return (
          <button key={s.id} className="scen" onClick={() => onSelect(s)}>
            {image ? (
              <img
                className="scen-illustration photo"
                src={assetUrl(image.src)}
                alt=""
                loading="lazy"
              />
            ) : (
              <span className="scen-cat-ico" aria-hidden="true">
                <DecisionIcon icon={s.icon} id={s.id} size={40} />
              </span>
            )}
            <span className="scen-text">
              <span className="scen-title">
                <span aria-hidden="true" style={{ verticalAlign: -4, marginRight: 6 }}>
                  <DecisionIcon icon={s.icon} id={s.id} size={20} />
                </span>
                {s.title}
              </span>
              <small>
                {s.topic} · 3 kroky
              </small>
            </span>
            <span className="chev" aria-hidden="true">›</span>
          </button>
          );
        })}
      </div>
      <p className="hint-text">
        Zobrazuje se {stories.length} z {total} témat. Další témata zapne
        rodič v nastavení „Témata výuky".
      </p>
      <button className="btn ghost" onClick={onBack}>
        ← Zpět na trénink
      </button>
    </div>
  );
}
