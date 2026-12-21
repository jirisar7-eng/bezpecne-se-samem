/**
 * Ikony naučných modulů (1.20.0; WorldIcon odstraněn 14. 12. 2026 jako mrtvý kód) — vlastní
 * duotónové SVG v jednotném stylu Sama místo emoji/glyfů z dat.
 * Každá ikona odpovídá funkci: telefon = první věta, dům =
 * bezpečný domov, srdce = emoce a hranice, tvary = počítání,
 * slunce = roční období, hodiny = čas a denní plán.
 * Ikona je vždy doplněk k textu (aria-hidden).
 */
import { IconBook, IconHome, IconPhone } from "./MenuIcons";

function heart(size: number) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 20.5C6 16.5 3 13.2 3 9.6 3 6.6 5.2 4.5 8 4.5c1.7 0 3.2.9 4 2.3.8-1.4 2.3-2.3 4-2.3 2.8 0 5 2.1 5 5.1 0 3.6-3 6.9-9 10.9z" />
    </svg>
  );
}

function sun(size: number) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="4.5" />
      <path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" fill="none" />
    </svg>
  );
}

function clock(size: number) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" fill="none" />
    </svg>
  );
}

function shapes(size: number) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="8" cy="9" r="4.5" />
      <path d="M16.5 13.5L21 21H12z" />
      <rect x="3.5" y="15.5" width="6" height="6" rx="1.2" />
    </svg>
  );
}

/** Ikona naučného modulu podle jeho id. */
export function ModuleIcon({ id, size = 30 }: { id: string; size?: number }) {
  switch (id) {
    case "prvni-veta":
      return <IconPhone size={size} />;
    case "bezpecny-domov":
      return <IconHome size={size} />;
    case "emoce-hranice-pomoc":
      return heart(size);
    case "pocitani-a-tvary":
      return shapes(size);
    case "rocni-obdobi-a-pocasi":
      return sun(size);
    case "cas-a-denni-plan":
      return clock(size);
    default:
      return <IconBook size={size} />;
  }
}

