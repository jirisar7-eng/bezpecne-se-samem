import { useRef, useState } from "react";
import { homeGreeting } from "../lib/addressing";
import { HIDDEN_SCENARIO_COUNT, TOP_SCENARIO_IDS } from "../data/scenarios";
import type { ChildProfile, Progress, Scenario } from "../types";
import CategoryIcon, { CATEGORY_LABELS, categoryKey } from "./CategoryIcon";
import ScenarioIcon from "./ScenarioIcon";
import { DiceIcon, WarningIcon } from "./UiIcons";

/**
 * Seznam situací — obrazovka pod kartou „Trénovat volání" z domova
 * (1.18.1, dřív domovská obrazovka): jen pozdrav maskota,
 * upozornění, výběr situace, náhodná situace a kompaktní řádek
 * s tísňovými čísly. Všechno ostatní je ve spodním menu
 * (Můj tahák, Profily, Více).
 *
 * Design 1.15.2: karta má barevný proužek podle kategorie, velkou
 * ilustraci situace (nebo velkou ikonu kategorie u vlastní situace
 * bez obrázku), chip s kategorií a malé číslo vedle názvu — šedý
 * kroužek s číslem je pryč. Žádné emoji jako ikony:
 * kostka u náhodné situace a trojúhelník v upozornění jsou SVG.
 */
interface Props {
  scenarios: Scenario[];
  progress: Progress;
  /** Aktivní dětský profil — jen pro pozdrav a oslovení (1.5.0/1.7.0). */
  profile: ChildProfile;
  onSelect: (scenario: Scenario) => void;
  onRandom: () => void;
}

export default function ScenarioList({ scenarios, progress, profile, onSelect, onRandom }: Props) {
  const adult = profile.audience === "adult";
  /* 1.18.7: nahoře 5 nejčastějších, zbytek (18 vestavěných) za
     tlačítkem „Více témat scénářů (18)", seskupený podle 4 kategorií.
     Stav rozbalení se neukládá — pokaždé sbalený start. Vlastní
     situace rodiče jsou v rozbalené části za vestavěnými své
     kategorie, nikdy mezi horních 5 a nepočítají se do čísla 18.
     Číslo na kartě je pevné pořadové číslo scénáře (seq 1–23). */
  const [expanded, setExpanded] = useState(false);
  /* 1.19.2 (Jiří 13. 12. 2026): záložka dalšího tréninku je
     zrušená — sekce je vlastní částí Domova
     (MoreTrainingSection), tady zůstávají jen Situace. */
  const toggleRef = useRef<HTMLButtonElement>(null);
  const builtIn = scenarios.filter((s) => !s.custom);
  const custom = scenarios.filter((s) => s.custom);
  const topScenarios = TOP_SCENARIO_IDS.map((id) => builtIn.find((s) => s.id === id)).filter(
    (s): s is Scenario => Boolean(s),
  );
  const hiddenBuiltIn = builtIn.filter((s) => !(TOP_SCENARIO_IDS as readonly string[]).includes(s.id));
  const hiddenScenarios = [...hiddenBuiltIn, ...custom];
  const CATEGORY_ORDER = ["pozar", "zdravi", "bezpecnost", "jine"] as const;
  const renderCard = (s: Scenario) => {
    const p = progress[s.id];
    const stars = p?.stars ? "★".repeat(p.stars) + "☆".repeat(3 - p.stars) : "";
    const cat = categoryKey(s.category);
    return (
      <button key={s.id} className={`scen cat-${cat}`} onClick={() => onSelect(s)}>
        {s.illustration ? (
          <img className={`scen-illustration${s.illustration.endsWith(".webp") ? " photo" : ""}`} src={`/${s.illustration}`} alt="" loading="lazy" />
        ) : (
          <span className="scen-cat-ico" aria-hidden="true">
            <ScenarioIcon id={s.id} size={56} />
          </span>
        )}
        <span className="scen-text">
          <span className="scen-title">
            {s.seq !== undefined && <span className="scen-num">{s.seq}.</span>}
            {s.title}
          </span>
          <small>{s.description}</small>
          <span className="scen-cat">
            <CategoryIcon category={cat} size={16} />
            {CATEGORY_LABELS[cat]}
          </span>
        </span>
        {stars && <span className="stars">{stars}</span>}
        <span className="chev">›</span>
      </button>
    );
  };
  return (
    <>
      <header className="home-head" style={{ margin: "4px 0 8px" }}>
        {!adult && <img className="mascot" src={"/images/sam-cely.webp"} alt="Sam, pejsek záchranář" width="120" height="72" style={{ width: 96, height: 58 }} />}
        <h1 style={{ fontSize: 22, margin: 0 }}>{homeGreeting(profile.audience)}</h1>
      </header>
      <div className="notice" style={{ fontSize: 17, marginBottom: 10 }}>
        <WarningIcon size={20} /> Jen trénink — doopravdy se nikam nedovoláš.
        V nouzi volej <b>112</b>.
      </div>
      <h2 className="section-title">Vyber, co se stalo:</h2>
      <div className="path">
        {topScenarios.map((s) => renderCard(s))}
      </div>
      <button
        type="button"
        className="btn ghost"
        ref={toggleRef}
        aria-expanded={expanded}
        onClick={() => {
          setExpanded((v) => !v);
          // Po sbalení zůstat u tlačítka (žádný skok scrollu).
          toggleRef.current?.scrollIntoView({ block: "nearest" });
        }}
      >
        {expanded ? "Méně témat" : `Více témat scénářů (${HIDDEN_SCENARIO_COUNT})`}
      </button>
      {expanded &&
        CATEGORY_ORDER.map((cat) => {
          const inCategory = hiddenScenarios.filter((s) => categoryKey(s.category) === cat);
          if (inCategory.length === 0) return null;
          return (
            <section key={cat} aria-label={CATEGORY_LABELS[cat]}>
              <h3 className="section-title">
                <CategoryIcon category={cat} size={20} /> {CATEGORY_LABELS[cat]}
              </h3>
              <div className="path">{inCategory.map((s) => renderCard(s))}</div>
            </section>
          );
        })}
      <button className="btn blue" onClick={onRandom}>
        <DiceIcon size={24} /> Náhodná situace
      </button>
      <div className="numbers">
        <span><b>112</b> — tísňová linka</span>
        <span><b>155</b> — záchranka</span>
        <span><b>150</b> — hasiči</span>
        <span><b>158</b> — policie</span>
      </div>
    </>
  );
}
