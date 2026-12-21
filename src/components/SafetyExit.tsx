import { useRef, useState } from "react";
import { useEscapeLayer } from "../lib/escapeMenu";
import {
  SAFETY_EXIT_ACTIVE,
  SAFETY_EXIT_NUMBERS,
  safetyExitCanCall,
  safetyExitTelHref,
  type SafetyExitNumber,
  type SafetyExitSettings,
} from "../lib/safetyExit";

interface Props {
  settings: SafetyExitSettings | undefined;
  /** Ukončí simulaci a vrátí na klidnou úvodní obrazovku. */
  onExitToHome: () => void;
}

/**
 * SAFETY_EXIT „Je to skutečné" (1.19.0) — připraveno, NEAKTIVNÍ.
 * Dokud je SAFETY_EXIT_ACTIVE false, komponenta nic nevykreslí:
 * dítě tlačítko neuvidí a nic nevytočí. Po budoucí aktivaci
 * (revize + schválení) východ simulaci zastaví, při vypnutém
 * povolení rodiče nabídne jen cestu za dospělým a čísla jako
 * informaci, při zapnutém navíc volbu čísla s potvrzením vždy.
 */
export default function SafetyExit({ settings, onExitToHome }: Props) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<SafetyExitNumber | null>(null);
  /* Escape menu (P3): Escape nejdřív zruší výběr čísla, jinak
     zavře dialog zpět na tlačítko — nikdy nevolá ani neukončuje
     trénink. Dokud je funkce neaktivní, vrstva se neregistruje. */
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEscapeLayer(SAFETY_EXIT_ACTIVE && open && selected !== null, () => setSelected(null));
  useEscapeLayer(SAFETY_EXIT_ACTIVE && open, () => setOpen(false), () => triggerRef.current);
  if (!SAFETY_EXIT_ACTIVE) return null;

  const country = settings?.country ?? "cz";
  const canCall = safetyExitCanCall(settings);
  const href = selected ? safetyExitTelHref(settings, selected) : null;

  if (!open) {
    return (
      <button ref={triggerRef} type="button" className="btn ghost" style={{ minHeight: 56 }} onClick={() => setOpen(true)}>
        Je to skutečné
      </button>
    );
  }
  return (
    <div className="card" role="dialog" aria-label="Je to skutečné">
      <h2>Trénink skončil.</h2>
      <p style={{ fontSize: 17 }}>
        Jestli se něco děje doopravdy, jdi za dospělým a řekni mu, co se děje.
      </p>
      <ul>
        {SAFETY_EXIT_NUMBERS[country].map((n) => (
          <li key={n.number} style={{ fontSize: 17 }}>
            <strong>{n.number}</strong> — {n.service}, {n.hint}
            {canCall && !n.infoOnly && (
              <button type="button" className="btn ghost" style={{ minHeight: 56, marginLeft: 8 }} onClick={() => setSelected(n)}>
                Volat {n.number}
              </button>
            )}
          </li>
        ))}
      </ul>
      {selected && href && (
        <div>
          <p style={{ fontSize: 17 }}>Opravdu chceš volat {selected.number}?</p>
          <a className="btn" style={{ minHeight: 56 }} href={href}>Ano, volat</a>
          <button type="button" className="btn ghost" style={{ minHeight: 56 }} onClick={() => setSelected(null)}>
            Ne, zpět
          </button>
        </div>
      )}
      <button type="button" className="btn" style={{ minHeight: 56 }} onClick={onExitToHome}>
        Zpět na začátek
      </button>
    </div>
  );
}
