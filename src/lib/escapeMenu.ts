import { useEffect, useRef } from "react";

/**
 * Escape menu (checklist P3, 16. 12. 2026): klávesa Escape zavírá
 * vždy jen NEJVYŠŠÍ otevřené menu/dialog/overlay — jedno stisknutí,
 * jedna vrstva. Vrstvy se registrují v pořadí otevření do jednoho
 * zásobníku; globální posluchač je jen jeden.
 *
 * Bezpečnostní pravidla:
 * - Escape nikdy nevypíná trénink/hovor, nemaže data ani nic
 *   nepotvrzuje — zavírací akce každé vrstvy je stejná jako její
 *   tlačítko „Zavřít/Zpět/Ne, nechat".
 * - Když žádná vrstva otevřená není, Escape nic nedělá (ani
 *   preventDefault) — v tréninku bez overlaye je neškodný.
 * - Držení klávesy (repeat) nezavírá další vrstvy; skládání IME
 *   (isComposing) ani už ošetřená událost se nepřepisují.
 * - Nativní rozbalovací seznam (<select>) si Escape řeší sám,
 *   vrstva pod ním se nezavře.
 * - Po zavření se focus vrací na vyvolávající prvek (explicitní
 *   returnFocus, jinak prvek aktivní při otevření), pokud v DOM
 *   pořád existuje.
 *
 * Záměrně se NEREGISTRUJÍ: cookie lišta (Escape nesmí rozhodnout
 * o souhlasu), intro prvního spuštění (musí se potvrdit tlačítkem,
 * stejně jako ho nepřeskakuje systémové zpět), nativní
 * window.confirm (řeší prohlížeč) a rozbalovací sekce <details>
 * (nejsou overlay).
 */

export interface EscapeKeyEvent {
  key: string;
  repeat?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
  target?: unknown;
  preventDefault?: () => void;
  stopPropagation?: () => void;
}

interface EscapeLayer {
  close: () => void;
  restoreFocus: () => void;
}

const stack: EscapeLayer[] = [];
let listening = false;

function isNativeSelect(target: unknown): boolean {
  return (
    typeof HTMLSelectElement !== "undefined" &&
    target instanceof HTMLSelectElement
  );
}

/**
 * Ošetří Escape: zavře nejvyšší vrstvu a vrátí true. Bez otevřené
 * vrstvy (nebo pro jinou klávesu/repeat/IME/select) vrátí false
 * a události se nedotkne.
 */
export function handleEscapeKey(event: EscapeKeyEvent): boolean {
  if (event.key !== "Escape") return false;
  if (event.repeat || event.isComposing || event.defaultPrevented) return false;
  if (isNativeSelect(event.target)) return false;
  const top = stack[stack.length - 1];
  if (!top) return false;
  event.preventDefault?.();
  event.stopPropagation?.();
  // Vrstvu vyjmout hned: než React stihne odregistrovat (open=false),
  // nesmí druhý rychlý Escape zavřít tutéž vrstvu znovu místo další.
  stack.pop();
  dropListenerIfEmpty();
  top.close();
  top.restoreFocus();
  return true;
}

function onKeyDown(event: KeyboardEvent): void {
  handleEscapeKey(event);
}

function ensureListener(): void {
  if (listening || typeof window === "undefined") return;
  window.addEventListener("keydown", onKeyDown, true);
  listening = true;
}

function dropListenerIfEmpty(): void {
  if (!listening || stack.length > 0 || typeof window === "undefined") return;
  window.removeEventListener("keydown", onKeyDown, true);
  listening = false;
}

/** Počet právě registrovaných vrstev (pro testy a diagnostiku). */
export function escapeLayerCount(): number {
  return stack.length;
}

/**
 * Registruje otevřenou vrstvu; vrácená funkce ji odregistruje.
 * restoreFocus se volá až po close(), aby šlo focus vrátit i na
 * prvek, který se zavřením teprve znovu vykreslí.
 */
export function registerEscapeLayer(
  close: () => void,
  restoreFocus: () => void = () => {},
): () => void {
  const layer: EscapeLayer = { close, restoreFocus };
  stack.push(layer);
  ensureListener();
  return () => {
    const i = stack.indexOf(layer);
    if (i >= 0) stack.splice(i, 1);
    dropListenerIfEmpty();
  };
}

/**
 * React hook: dokud je `open` true, Escape zavře tuhle vrstvu
 * (pokud je nejvyšší). `returnFocus` vrací prvek, na který se má
 * focus po zavření vrátit; bez něj se použije prvek aktivní
 * v okamžiku otevření.
 */
export function useEscapeLayer(
  open: boolean,
  close: () => void,
  returnFocus?: () => HTMLElement | null,
): void {
  const closeRef = useRef(close);
  closeRef.current = close;
  const returnFocusRef = useRef(returnFocus);
  returnFocusRef.current = returnFocus;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused =
      typeof document !== "undefined" &&
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : null;
    return registerEscapeLayer(
      () => closeRef.current(),
      () => {
        // Focus až po překreslení: vyvolávající tlačítko se často
        // zavřením vrstvy teprve vrátí do DOM (tahák, brzdy).
        window.setTimeout(() => {
          const target = returnFocusRef.current?.() ?? previouslyFocused;
          if (target && target.isConnected) {
            try {
              target.focus({ preventScroll: true });
            } catch {
              target.focus();
            }
          }
        }, 0);
      },
    );
  }, [open ]);
}
