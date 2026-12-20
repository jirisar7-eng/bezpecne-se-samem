import type { SocialStory } from "../../data/learning185";
import { assetUrl } from "../../lib/assetUrl";

interface Props {
  /** Jen efektivně viditelné příběhy (rodičovský přepínač, jinak výchozí). */
  stories: SocialStory[];
  /** Celkový počet příběhů ve funkci (30) — pro poznámku pod seznamem. */
  total: number;
  onSelect: (story: SocialStory) => void;
  onBack: () => void;
}

/**
 * Seznam „Sociální příběhy" (1.18.5) — jedna obrazovka, jedno téma.
 * Ukazuje jen viditelné příběhy; další témata zapne rodič v nastavení.
 * Každý příběh má vlastní obrázek se Samem (public/images/social-stories);
 * náhled je dekorativní, název příběhu nese text tlačítka.
 */
export default function SocialStoriesList({ stories, total, onSelect, onBack }: Props) {
  return (
    <div>
      <h2>Sociální příběhy</h2>
      <p className="sub" style={{ fontSize: 17 }}>
        Klidné příběhy krok za krokem. Žádný test.
      </p>
      <div className="path">
        {stories.map((s) => (
          <button key={s.id} className="scen" onClick={() => onSelect(s)}>
            <img
              className="scen-illustration photo"
              src={assetUrl(s.image)}
              alt=""
              loading="lazy"
            />
            <span className="scen-text">
              <span className="scen-title">{s.title}</span>
              <small>
                {s.topic} · {s.steps.length} kroků
              </small>
            </span>
            <span className="chev" aria-hidden="true">›</span>
          </button>
        ))}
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
