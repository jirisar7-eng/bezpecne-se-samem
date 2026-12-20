import type { ReactNode } from "react";

/**
 * Drobné duotónové SVG ikony pro rozcestníky a tahák (1.19.1: jednotný styl, jemná výplň) — vlastní SVG
 * místo emoji (trvalé pravidlo: žádné emoji jako ikony).
 * Barva se dědí z `currentColor`, velikost přes prop `size`.
 * Každá ikona je jednoduchý plný/obrysový tvar, klidný styl jako
 * ostatní ilustrace. Používají je rozcestník nastavení, rozcestník
 * nápovědy, krizová karta a brzdy v hovoru.
 */

interface Props {
  size?: number;
}

function base(size: number, children: ReactNode, filled = false) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      fillOpacity={filled ? 1 : 0.22}
      stroke={filled ? "none" : "currentColor"}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function IconPhone({ size = 22 }: Props) {
  return base(
    size,
    <path d="M5 4h4l1.5 4.5L8 10.5a12 12 0 0 0 5.5 5.5l2-2.5L20 15v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />,
  );
}

export function IconCard({ size = 22 }: Props) {
  return base(
    size,
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M3 10h18" />
    </>,
  );
}

export function IconStar({ size = 22 }: Props) {
  return base(
    size,
    <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" />,
  );
}

export function IconRocket({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M12 2.5c2.8 2 4.5 5.2 4.5 9L12 16 7.5 11.5c0-3.8 1.7-7 4.5-9z" />
      <circle cx="12" cy="8.5" r="1.8" />
      <path d="M7.5 11.5 4.5 15l3 .5M16.5 11.5 19.5 15l-3 .5" />
      <path d="M10 17.5c.5 1.8 1.2 3 2 4 .8-1 1.5-2.2 2-4" />
    </>,
  );
}

export function IconTarget({ size = 22 }: Props) {
  return base(
    size,
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </>,
  );
}

export function IconFamily({ size = 22 }: Props) {
  return base(
    size,
    <>
      <circle cx="8" cy="8" r="3" />
      <path d="M2.5 19c.5-3 2.8-4.5 5.5-4.5S13 16 13.5 19" />
      <circle cx="17" cy="9" r="2.4" />
      <path d="M16 14.6c2.6.3 4.5 1.8 5 4.4" />
    </>,
    true,
  );
}

export function IconRobot({ size = 22 }: Props) {
  return base(
    size,
    <>
      <rect x="4" y="8" width="16" height="11" rx="2.5" />
      <path d="M12 8V4.5" />
      <circle cx="12" cy="3.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="9" cy="13" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15" cy="13" r="1.2" fill="currentColor" stroke="none" />
      <path d="M9 16.5h6" />
    </>,
  );
}

export function IconLock({ size = 22 }: Props) {
  return base(
    size,
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
      <circle cx="12" cy="15.5" r="1.3" fill="currentColor" stroke="none" />
    </>,
  );
}

export function IconMobile({ size = 22 }: Props) {
  return base(
    size,
    <>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M11 18.5h2" />
    </>,
  );
}

export function IconGear({ size = 22 }: Props) {
  return base(
    size,
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </>,
  );
}

export function IconHome({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M4 11l8-7 8 7" />
      <path d="M6 9.5V20h12V9.5" />
    </>,
  );
}

export function IconPalette({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M12 3.5a9 9 0 1 0 0 17c1.4 0 2-.9 2-1.8 0-1.2-1.2-1.4-1.2-2.6 0-1.3 1-2.1 2.4-2.1H17a4.5 4.5 0 0 0 4.5-4.5c0-3.3-4.2-6-9.5-6z" />
      <circle cx="7.5" cy="11" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="11" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="8.5" r="1.2" fill="currentColor" stroke="none" />
    </>,
  );
}

export function IconSound({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" />
      <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
    </>,
  );
}

/** Ztlumený reproduktor (1.18.2) — přepínač hlasu dispečera v hovoru. */
export function IconSoundOff({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" />
      <path d="M15.5 9.5l5 5M20.5 9.5l-5 5" />
    </>,
  );
}

export function IconPin({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M12 21s-6.5-5.4-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21z" />
      <circle cx="12" cy="10.5" r="2.3" />
    </>,
  );
}

export function IconPerson({ size = 22 }: Props) {
  return base(
    size,
    <>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
    </>,
  );
}

export function IconKey({ size = 22 }: Props) {
  return base(
    size,
    <>
      <circle cx="8" cy="14" r="4.5" />
      <path d="M11.5 10.5L20 2M16 6l2.5 2.5M13.5 8.5L16 11" />
    </>,
  );
}

export function IconHealth({ size = 22 }: Props) {
  return base(
    size,
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M12 8v8M8 12h8" />
    </>,
  );
}

export function IconPrint({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M7 8V3.5h10V8" />
      <rect x="3.5" y="8" width="17" height="8" rx="2" />
      <path d="M7 13.5h10v7H7z" />
    </>,
  );
}

export function IconSpeak({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M4 5h16v11H9l-5 4z" />
      <path d="M8 9.5h8M8 12.5h5" />
    </>,
  );
}

export function IconHelp({ size = 22 }: Props) {
  return base(
    size,
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2-2.5 3.4" />
      <circle cx="12" cy="17" r="1.1" fill="currentColor" stroke="none" />
    </>,
  );
}

export function IconBook({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H20v17.5H7.5A2.5 2.5 0 0 0 5 22z" />
      <path d="M5 19.5V4.5M20 19.5H7.5" />
    </>,
  );
}

export function IconShield({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6z" />
      <path d="M8.5 12l2.5 2.5 4.5-5" />
    </>,
  );
}

export function IconCalm({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M12 4.5c1.9 2.3 1.9 5.2 0 7.5-1.9-2.3-1.9-5.2 0-7.5z" />
      <path d="M4.5 8.5c2.9.2 5.2 1.9 6.2 4.7-2.9-.2-5.2-1.9-6.2-4.7z" />
      <path d="M19.5 8.5c-2.9.2-5.2 1.9-6.2 4.7 2.9-.2 5.2-1.9 6.2-4.7z" />
      <path d="M3.5 15.5c2.4 2.8 5.2 4 8.5 4s6.1-1.2 8.5-4" />
    </>,
  );
}

export function IconLeaf({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M5 19C5 9 11 4 20 4c0 9-5 15-14 15" />
      <path d="M5 19c3-5 7-8 11-9" />
    </>,
  );
}

/** Mikrofon (1.18.8) — velké tlačítko mluvení ve volném hovoru. */
export function IconMic({ size = 22 }: Props) {
  return base(
    size,
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </>,
  );
}

/** Nota (1.18.8) — písničky se Samem. */
export function IconMusic({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="17" cy="16" r="3" />
    </>,
  );
}

/** Lupa (1.19.2) — Najdi nebezpečí v Dalším tréninku. */
export function IconSearch({ size = 22 }: Props) {
  return base(
    size,
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21" />
    </>,
  );
}

/** Rozcestí (1.19.2) — Rozhodovací příběhy v Dalším tréninku. */
export function IconBranch({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M12 21V9" />
      <path d="M12 3.5h6l2.2 2.5L18 8.5h-6z" />
      <path d="M12 10H6L3.8 12.5 6 15h6z" />
      <path d="M8 21h8" />
    </>,
  );
}

export function IconBulb({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M12 3a6 6 0 0 1 3.5 10.9c-.7.5-1 1.2-1 2.1h-5c0-.9-.3-1.6-1-2.1A6 6 0 0 1 12 3z" />
      <path d="M9.5 19h5M10.5 21.5h3" />
    </>,
  );
}

export function IconCheckCircle({ size = 22 }: Props) {
  return base(
    size,
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l2.7 2.7L16.5 9" />
    </>,
  );
}


export function IconChat({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H12l-4.5 4v-4H6.5A2.5 2.5 0 0 1 4 13.5z" />
      <path d="M8 8h8M8 11.5h5" />
    </>,
  );
}

export function IconGlobe({ size = 22 }: Props) {
  return base(
    size,
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z" />
    </>,
  );
}

export function IconChart({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M4 20V10M10 20V4M16 20v-8M21 20H3" />
    </>,
  );
}

export function IconMail({ size = 22 }: Props) {
  return base(
    size,
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="M4 7.5l8 6 8-6" />
    </>,
  );
}

export function IconRefresh({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M20 12a8 8 0 1 1-2.3-5.7" />
      <path d="M20.5 3.5v4h-4" />
    </>,
  );
}

export function IconDoc({ size = 22 }: Props) {
  return base(
    size,
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4M9 12h6M9 16h6" />
    </>,
  );
}
