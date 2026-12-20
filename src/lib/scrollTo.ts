import { currentScrollBehavior } from "./motion";

/**
 * Posun na prvek s daným id (1.15.1).
 *
 * Používá se pro přímý vstup do sekce: z menu Více a z landingu do
 * sekce AI dispečera v nastavení (`ai-dispecer`) a z boxu v nápovědě
 * do návodu na Gemini klíč (`gemini-key-guide`). Když prvek neexistuje,
 * nestane se nic. V jsdom je scrollIntoView stub (no-op), v reálném
 * prohlížeči stránku posune na sekci.
 *
 * Posun je plynulý jen mimo klidný režim a bez systémové redukce
 * pohybu (src/lib/motion.ts) — dřív byl smooth vždycky, takže
 * prefers-reduced-motion ani klidný režim tady neplatily
 * (přístupnost 16. 12. 2026).
 */
export function scrollToId(id: string): void {
  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: currentScrollBehavior(), block: "start" });
}
