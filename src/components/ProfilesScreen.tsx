import { assetUrl } from "../lib/assetUrl";
import { useState } from "react";
import { AVATARS } from "../types";
import { JOURNEY_DAY, JOURNEY_NIGHT, journeyPoint } from "../lib/journey";
import type { ChildProfile, ProfilesState, Progress, Scenario } from "../types";
import { IconStar } from "./MenuIcons";
import { loadLocalUsageTypes, localProfileLimit } from "../lib/usageTypes";
import { useEscapeLayer } from "../lib/escapeMenu";

interface Props {
  profiles: ProfilesState;
  onActivate: (id: string) => void;
  onEdit: (profile: ChildProfile) => void;
  onCreate: () => void;
  onDelete: (id: string) => void;
  onBack: () => void;
  /**
   * Rodičovský režim (1.18.0): true = správa profilů (upravit,
   * smazat, přidat) — jen po odemčení PINem ze „Více" / nastavení.
   * false = dětský režim (jen přepnutí, kdo hraje) — vstup ze
   * spodního menu „Profily", bez PINu, aby se dítě vždy dostalo
   * ke cvičení. Výchozí true (staré chování pro ostatní volající).
   */
  parentMode?: boolean;
  /** Pokrok aktivního profilu pro cestu pokroku (1.18.0). */
  progress?: Progress;
  /** Všechny situace (vestavěné + vlastní) pro cestu pokroku. */
  scenarios?: Scenario[];
  /** Odznaky aktivního profilu (1.19.2: přesunuto z Dalšího tréninku sem). */
  onBadges?: () => void;
}

/**
 * Správa dětských profilů (1.5.0): přepínání, přidání, úprava, smazání.
 * Potvrzení smazání je druhá obrazovka v rámci stejného místa, ne
 * vyskakovací okno. Poslední profil smazat nejde.
 */
function activeProfileName(profiles: ProfilesState): string {
  return profiles.profiles.find((p) => p.id === profiles.activeId)?.name ?? "";
}

export default function ProfilesScreen({ profiles, onActivate, onEdit, onCreate, onDelete, onBack, parentMode = true, progress = {}, scenarios = [], onBadges }: Props) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  /* Escape menu (P3): Escape potvrzení smazání jen zruší. */
  useEscapeLayer(confirmDeleteId !== null, () => setConfirmDeleteId(null));
  // Třída (až 30 profilů): rychlé hledání a přehledná mřížka.
  const [search, setSearch] = useState("");
  const profileLimit = localProfileLimit(loadLocalUsageTypes());
  const atLimit = profiles.profiles.length >= profileLimit;
  const visibleProfiles = profiles.profiles.filter((p) =>
    p.name.toLocaleLowerCase("cs").includes(search.trim().toLocaleLowerCase("cs")),
  );

  return (
    <div className="card">
      <h2>Profily dětí</h2>
      <p className="sub" style={{ fontSize: 17 }}>
        {parentMode
          ? "Každé dítě má svůj profil a pokrok. Data zůstávají v tomto zařízení, dokud rodič nezapne synchronizaci."
          : "Kdo právě hraje?"}
      </p>

      {onBadges && (
        <button type="button" className="menu-row" onClick={onBadges}>
          <span className="menu-ico" aria-hidden="true">
            <IconStar size={24} />
          </span>
          <span className="menu-text">
            Moje odznaky
            <small className="menu-sub" style={{ fontSize: 17 }}>Co už umíš, a co ještě čeká</small>
          </span>
          <span className="chev" aria-hidden="true">›</span>
        </button>
      )}

      {profiles.profiles.length > 8 && (
        <div style={{ marginBottom: 12 }}>
          <label htmlFor="profile-search">Hledat profil</label>
          <input
            id="profile-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Jméno dítěte…"
          />
          <p className="hint-text">
            {profiles.profiles.length} profilů — každý profil vidí jen svůj
            pokrok, učitel/rodič vidí přehled po odemčení.
          </p>
        </div>
      )}
      <div
        style={
          profiles.profiles.length > 8
            ? { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }
            : undefined
        }
      >
      {visibleProfiles.map((p) => {
        const isActive = p.id === profiles.activeId;
        const address = [p.street, p.houseNumber, p.city].filter(Boolean).join(" ") || "Adresa nevyplněna";
        return (
          <div key={p.id} className={`profile-row${isActive ? " active" : ""}`}>
            <img src={assetUrl(AVATARS[p.avatar].file)} alt={AVATARS[p.avatar].label} width="52" height="52" />
            <div className="profile-info">
              <div>
                <b>{p.name}</b>
                {p.age !== null ? `, ${p.age} let` : ""}
                {isActive ? " — hraje teď" : ""}
              </div>
              {parentMode && <div className="hint-text">{address}</div>}
            </div>
            <div className="profile-actions">
              {!isActive && (
                <button type="button" className="btn ghost small" onClick={() => onActivate(p.id)}>
                  Hrát jako {p.name}
                </button>
              )}
              {parentMode && (
                <button type="button" className="btn ghost small" onClick={() => onEdit(p)}>
                  Upravit
                </button>
              )}
              {parentMode && profiles.profiles.length > 1 &&
                (confirmDeleteId === p.id ? (
                  <button
                    type="button"
                    className="btn ghost small"
                    onClick={() => {
                      setConfirmDeleteId(null);
                      onDelete(p.id);
                    }}
                  >
                    Opravdu smazat?
                  </button>
                ) : (
                  <button type="button" className="btn ghost small" onClick={() => setConfirmDeleteId(p.id)}>
                    Smazat
                  </button>
                ))}
            </div>
          </div>
        );
      })}

      </div>
      {visibleProfiles.length === 0 && (
        <p className="hint-text">Žádný profil neodpovídá hledání.</p>
      )}
      {scenarios.length > 0 && (
        <div className="card journey-card" style={{ marginBottom: 16 }}>
          <b className="journey-title">Cesta pokroku — {activeProfileName(profiles)}</b>
          <div
            className="journey-map"
            role="img"
            aria-label={`Cesta pokroku: zvládnuto ${scenarios.filter((s) => (progress[s.id]?.count ?? 0) > 0).length} z ${scenarios.length} situací`}
          >
            <div className="journey-canvas">
              <img className="journey-bg journey-bg-day" src={assetUrl("images/cesta-pokroku-den.webp")} alt="" aria-hidden="true" />
              <img className="journey-bg journey-bg-night" src={assetUrl("images/cesta-pokroku-noc.webp")} alt="" aria-hidden="true" />
              {scenarios.map((s, i) => {
                const done = (progress[s.id]?.count ?? 0) > 0;
                const isNext = !done && scenarios.slice(0, i).every((x) => (progress[x.id]?.count ?? 0) > 0);
                const [x, y] = journeyPoint(JOURNEY_DAY, i, scenarios.length);
                const [xd, yd] = journeyPoint(JOURNEY_NIGHT, i, scenarios.length);
                return (
                  <span
                    key={s.id}
                    className={`journey-stop${done ? " done" : isNext ? " next" : ""}`}
                    style={{ "--x": `${x}%`, "--y": `${y}%`, "--xd": `${xd}%`, "--yd": `${yd}%`, "--s": 0.55 + (y / 100) * 0.65 } as React.CSSProperties}
                    title={s.title}
                    aria-hidden="true"
                  >
                    {done ? "★" : isNext ? "→" : ""}
                  </span>
                );
              })}
              {(() => {
                const doneCount = scenarios.filter((s) => (progress[s.id]?.count ?? 0) > 0).length;
                const idx = Math.min(doneCount, scenarios.length - 1);
                const [x, y] = journeyPoint(JOURNEY_DAY, idx, scenarios.length);
                const [xd, yd] = journeyPoint(JOURNEY_NIGHT, idx, scenarios.length);
                return (
                  <img
                    className="journey-sam"
                    src={assetUrl("images/sam-cesta.webp")}
                    alt=""
                    aria-hidden="true"
                    style={{ "--x": `${x}%`, "--y": `${y}%`, "--xd": `${xd}%`, "--yd": `${yd}%` } as React.CSSProperties}
                  />
                );
              })()}
            </div>
          </div>
          <p className="small-note journey-note" style={{ textAlign: "left", marginTop: 10 }}>
            Zvládnuto {scenarios.filter((s) => (progress[s.id]?.count ?? 0) > 0).length} z {scenarios.length} situací.
            Hvězdičky se nikdy neberou zpět.
          </p>
        </div>
      )}
      {parentMode && atLimit && (
        <p className="hint-text" role="status">
          Dosáhli jste limitu {profileLimit} dětských profilů pro vaše
          užívání (doma zdarma do 5, škola po schválení 30 na učitele).
          Existující profily zůstávají, nic se nemaže. O navýšení limitu
          zdarma požádejte ve Více → Účet rodiče (Synthesis ID) → Způsob užívání a limity profilů
          a limity profilů.
        </p>
      )}
      {parentMode && (
        <button className="btn blue" onClick={onCreate} disabled={atLimit}>
          Přidat dítě
        </button>
      )}
      {!parentMode && (
        <p className="hint-text" style={{ fontSize: 17 }}>
          Profily mění jen rodič v sekci Více.
        </p>
      )}
      <button className="btn ghost" onClick={onBack}>
        ← Zpět
      </button>
    </div>
  );
}
