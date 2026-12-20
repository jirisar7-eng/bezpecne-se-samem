import ParentTip from "./ParentTip";
import { SKILL_LABELS } from "../types";
import type { Progress, Scenario, SkillId } from "../types";
import { IconFamily, IconCard, IconGear } from "./MenuIcons";

interface Props {
  scenarios: Scenario[];
  progress: Progress;
  /** Jméno aktivního dítěte (1.5.0) — přehled patří jeho pokroku. */
  profileName?: string;
  onBack: () => void;
  onSettings: () => void;
  onCrisisCard: () => void;
}

const ALL_SKILLS: SkillId[] = [
  "uvedl-adresu",
  "popsal-situaci",
  "overil-dech-vedomi",
  "nezavesil-prvni",
  "rekl-jmeno-vek",
  "rekl-pristup",
  "sel-do-bezpeci",
];

/**
 * Přehled pokroku pro rodiče (specifikace 2.4): co dítě zvládá jistě
 * (dovednost ≥ 2×) a kde potřebuje další trénink. Bez známkování,
 * bez slova „špatně" — jen pro společné povídání po tréninku.
 */
export default function ParentsScreen({ scenarios, progress, profileName, onBack, onSettings, onCrisisCard }: Props) {
  const skillTotals: Record<SkillId, number> = {
    "uvedl-adresu": 0,
    "popsal-situaci": 0,
    "overil-dech-vedomi": 0,
    "nezavesil-prvni": 0,
    "rekl-jmeno-vek": 0,
    "rekl-pristup": 0,
    "sel-do-bezpeci": 0,
  };
  for (const p of Object.values(progress)) {
    for (const [skill, count] of Object.entries(p.skills ?? {})) {
      skillTotals[skill as SkillId] += count;
    }
  }
  const mastered = ALL_SKILLS.filter((s) => skillTotals[s] >= 2);
  const practicing = ALL_SKILLS.filter((s) => skillTotals[s] < 2);
  const anyProgress = Object.keys(progress).length > 0;

  return (
    <div className="card">
      <h2><IconFamily size={24} /> Pro rodiče — přehled pokroku</h2>
      {profileName && (
        <p className="sub">
          Přehled pro: <b>{profileName}</b> — každé dítě má svůj vlastní pokrok.
        </p>
      )}
      <p className="sub">
        Tohle je pro společné povídání po tréninku, ne pro známkování.
        Aplikace není náhrada nácviku s dospělým — trénujte společně.
      </p>

      <ParentTip />

      {!anyProgress && (
        <div className="hint">
          Zatím tu nic není — dítě ještě nedokončilo žádný trénink. Po prvním
          hovoru se tu ukáže, co se povedlo.
        </div>
      )}

      {mastered.length > 0 && (
        <>
          <h3>Co dítě zvládá jistě</h3>
          {mastered.map((s) => (
            <div key={s} className="check">
              ✅ {SKILL_LABELS[s]} <span className="hint-text">({skillTotals[s]}×)</span>
            </div>
          ))}
        </>
      )}

      {anyProgress && practicing.length > 0 && (
        <>
          <h3>Na čem příště jemně zapracovat</h3>
          {practicing.map((s) => (
            <div key={s} className="check">
              {SKILL_LABELS[s]}{" "}
              <span className="hint-text">
                {skillTotals[s] === 0 ? "(zatím jsme to netrénovali)" : `(zatím ${skillTotals[s]}×)`}
              </span>
            </div>
          ))}
        </>
      )}

      <h3>Jednotlivé situace</h3>
      {scenarios.map((s) => {
        const p = progress[s.id];
        const stars = p?.stars ? "★".repeat(p.stars) + "☆".repeat(3 - p.stars) : "—";
        return (
          <div key={s.id} className="check">
            {s.title}: {stars}{" "}
            <span className="hint-text">({p?.count ?? 0}× trénováno)</span>
          </div>
        );
      })}

      <button className="btn blue" onClick={onCrisisCard}>
        <IconCard size={18} /> Můj tahák
      </button>
      <button className="btn ghost" onClick={onSettings}>
        <IconGear size={18} /> Nastavení
      </button>
      <button className="btn ghost" onClick={onBack}>
        ← Zpět
      </button>
    </div>
  );
}
