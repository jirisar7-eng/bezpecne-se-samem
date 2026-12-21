import { useState } from "react";
import { assetUrl } from "../lib/assetUrl";
import type { Scenario } from "../types";
import CategoryIcon, { categoryKey } from "./CategoryIcon";
import { useEscapeLayer } from "../lib/escapeMenu";

interface Props {
  customScenarios: Scenario[];
  onPlay: (scenario: Scenario) => void;
  onCreate: () => void;
  onEdit: (scenario: Scenario) => void;
  onDelete: (scenario: Scenario) => void;
  onBack: () => void;
}

/**
 * Rodičovská sekce: vlastní situace (port z Android aplikace).
 * Ukládá se jen do tohoto zařízení, nic se nikam neposílá.
 */
export default function CustomList({ customScenarios, onPlay, onCreate, onEdit, onDelete, onBack }: Props) {
  /* Smazání vlastní situace jen s potvrzením (1.18.9, P3). */
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  /* Escape menu (P3): Escape potvrzení smazání jen zruší. */
  useEscapeLayer(confirmDeleteId !== null, () => setConfirmDeleteId(null));
  return (
    <div className="card">
      <h2>Vlastní situace</h2>
      <p className="sub">
        Tady můžeš jako rodič vytvořit vlastní tréninkovou situaci. Ukládá se jen
        do tohoto zařízení.
      </p>
      {/* UX 1.18.23: vytvoření bylo až pod seznamem. */}
      <button className="btn" onClick={onCreate} style={{ marginBottom: 12 }}>
        ＋ Vytvořit novou situaci
      </button>
      {customScenarios.length === 0 && (
        <div className="hint">
          Zatím tu žádná vlastní situace není. Vytvoř první — třeba situaci, která
          se týká přímo vašeho dítěte.
        </div>
      )}
      {customScenarios.map((s) => (
        <div key={s.id} className="card" style={{ background: "var(--surface-soft)", marginBottom: 10 }}>
          <button className={`scen cat-${categoryKey(s.category)}`} style={{ marginBottom: 4 }} onClick={() => onPlay(s)} aria-label={`Hrát situaci: ${s.title}`}>
            {s.illustration ? (
              <img className={`scen-illustration${s.illustration.endsWith(".webp") ? " photo" : ""}`} src={assetUrl(s.illustration)} alt="" loading="lazy" />
            ) : (
              <span className="scen-cat-ico" aria-hidden="true">
                <CategoryIcon category={s.category} size={40} />
              </span>
            )}
            <span>
              {s.title}
              <small>{s.description}</small>
            </span>
          </button>
          <p style={{ fontSize: "var(--ui-font)", marginBottom: 8 }}>
            Číslo: {s.number} ({s.numberName}) • {s.steps.length} otázky
          </p>
          <div className="row" style={{ marginTop: 0 }}>
            <button className="btn ghost small" style={{ flex: 1 }} onClick={() => onEdit(s)}>
              Upravit
            </button>
            {confirmDeleteId === s.id ? (
              <>
                <button className="btn ghost small" style={{ flex: 1 }} onClick={() => { setConfirmDeleteId(null); onDelete(s); }}>
                  Opravdu smazat
                </button>
                <button className="btn ghost small" style={{ flex: 1 }} onClick={() => setConfirmDeleteId(null)}>
                  Nechat
                </button>
              </>
            ) : (
              <button className="btn ghost small" style={{ flex: 1 }} onClick={() => setConfirmDeleteId(s.id)}>
                Smazat
              </button>
            )}
          </div>
        </div>
      ))}
      <button className="btn ghost" onClick={onBack}>
        ← Zpět
      </button>
    </div>
  );
}
