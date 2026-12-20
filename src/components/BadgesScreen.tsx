import { BADGES } from "../lib/badges";
import type { BadgeId } from "../lib/badges";
import { IconLock, IconStar } from "./MenuIcons";

interface Props {
  /** Odemčené odznaky aktivního profilu. */
  unlocked: BadgeId[];
  onBack: () => void;
}

/**
 * Obrazovka „Moje odznaky" (1.8.0) — všechny odznaky na jednom místě.
 * Odemčené jsou barevné, zamčené šedé s návodem, jak je získat.
 * Žádné odpočty, žádné „selhal jsi" — jen co už se povedlo a co zkusit příště.
 */
export default function BadgesScreen({ unlocked, onBack }: Props) {
  return (
    <div className="card">
      <h2><IconStar size={24} /> Moje odznaky</h2>
      <p className="sub" style={{ fontSize: 17 }}>
        Odznaky jsou za odvahu trénovat, ne za výkon. Máš jich{" "}
        {unlocked.length} ze {BADGES.length}.
      </p>
      {BADGES.map((badge) => {
        const has = unlocked.includes(badge.id);
        return (
          <div key={badge.id} className={`badge-item${has ? "" : " badge-locked"}`}>
            <img
              src={`/${badge.icon}`}
              alt={has ? badge.title : `${badge.title} — zatím zamčeno`}
              width="56"
              height="56"
            />
            <span className="badge-text">
              <b>{has ? badge.title : <><IconLock size={16} /> {badge.title}</>}</b>
              <small>{has ? badge.description : badge.howTo}</small>
            </span>
          </div>
        );
      })}
      <button className="btn ghost" onClick={onBack}>
        ← Zpět
      </button>
    </div>
  );
}
