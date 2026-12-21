/**
 * Pohyb a prefers-reduced-motion (přístupnost 16. 12. 2026).
 *
 * CSS pravidlo `@media (prefers-reduced-motion: reduce)` ve
 * styles.css vypíná animace a přechody, ale JS posun
 * `scrollIntoView({ behavior: "smooth" })` jím přepsat nejde —
 * explicitní behavior v JS má přednost před CSS scroll-behavior.
 * Smooth scroll proto musí o redukci pohybu (a klidném režimu)
 * rozhodnout tady, jinak stránka plynule klouže i uživateli,
 * který si v systému pohyb výslovně vypnul.
 */

/** Má uživatel v systému zapnutou redukci pohybu? */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Chování posunu: plynulé jen mimo klidný režim a bez systémové
 * redukce pohybu, jinak okamžité ("auto").
 */
export function resolveScrollBehavior(
  calmMode: boolean,
  reducedMotion: boolean,
): ScrollBehavior {
  return calmMode || reducedMotion ? "auto" : "smooth";
}

/**
 * Aktuální chování posunu pro volající, kteří klidný režim
 * neznají: přečte ho z třídy `calm` na <body> (nastavuje App
 * podle settings.calmMode, výchozí zapnutý).
 */
export function currentScrollBehavior(calmMode?: boolean): ScrollBehavior {
  const calm =
    calmMode ??
    (typeof document !== "undefined" &&
      document.body?.classList.contains("calm") === true);
  return resolveScrollBehavior(calm, prefersReducedMotion());
}
