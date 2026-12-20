import { AVATARS, AVATAR_IDS } from "../types";
import type { AvatarId } from "../types";

interface Props {
  value: AvatarId;
  onChange: (avatar: AvatarId) => void;
}

/** Výběr avatara ze 6 hotových SVG (1.5.0). */
export default function AvatarPicker({ value, onChange }: Props) {
  return (
    <div className="avatar-picker" role="group" aria-label="Vyber avatara">
      {AVATAR_IDS.map((id) => (
        <button
          key={id}
          type="button"
          className={`avatar-pick${value === id ? " selected" : ""}`}
          aria-pressed={value === id}
          onClick={() => onChange(id)}
        >
          <img src={`/${AVATARS[id].file}`} alt={AVATARS[id].label} width="56" height="56" />
          <span>{AVATARS[id].label}</span>
        </button>
      ))}
    </div>
  );
}
