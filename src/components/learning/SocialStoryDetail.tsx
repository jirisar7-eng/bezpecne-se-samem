import { useState } from "react";
import type { SocialStory } from "../../data/learning185";
import type { AppLanguage } from "../../types";
import { assetUrl } from "../../lib/assetUrl";

interface Props {
  story: SocialStory;
  /** Jazyk popisu obrázku (alt); výchozí čeština. */
  language?: AppLanguage;
  onBack: () => void;
}

/**
 * Detail sociálního příběhu (1.18.5): jeden krok = jedna obrazovka,
 * tlačítko „Další", proužek postupu, kdykoli přerušitelné tlačítkem
 * „Zpět na seznam". Žádný test ani hodnocení — na konci je jen
 * klidné ukončení příběhu. Nahoře je obrázek příběhu se Samem,
 * který vyplní rámeček (object-fit: cover).
 */
export default function SocialStoryDetail({ story, language = "cs", onBack }: Props) {
  const [stepIdx, setStepIdx] = useState(0);
  const lastStep = stepIdx === story.steps.length - 1;

  return (
    <div>
      <h2>{story.title}</h2>
      <p className="hint-text">
        Krok {stepIdx + 1} z {story.steps.length} · nikam nespěcháme
      </p>
      <div className="card" style={{ marginTop: 0, padding: 0, overflow: "hidden" }}>
        <img
          src={assetUrl(story.image)}
          alt={story.imageAlt[language]}
          style={{
            display: "block",
            width: "100%",
            aspectRatio: "3 / 2",
            objectFit: "cover",
          }}
        />
      </div>
      <div className="card">
        <p style={{ margin: 0, fontSize: "var(--font-base)" }}>
          {story.steps[stepIdx]}
        </p>
      </div>
      {lastStep && (
        <div className="card">
          <p style={{ margin: 0 }}>
            To je konec příběhu. Když se bojíš, můžeš to říct — to je
            v pořádku.
          </p>
        </div>
      )}
      {lastStep ? (
        <button className="btn" onClick={onBack}>
          ← Zpět na seznam
        </button>
      ) : (
        <>
          <button className="btn" onClick={() => setStepIdx(stepIdx + 1)}>
            Další
          </button>
          <button className="btn ghost" onClick={onBack}>
            ← Zpět na seznam
          </button>
        </>
      )}
    </div>
  );
}
