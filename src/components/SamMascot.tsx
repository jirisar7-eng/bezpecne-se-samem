import { useEffect, useState } from "react";
import { assetUrl } from "../lib/assetUrl";
import type { AgeCategory } from "../lib/ageCategory";

/**
 * Sam — maskot programu Bezpečně se Samem.
 *
 * Sjednocení 14. 12. 2026 (inventura SVG §3/§10 P1): dřív inline
 * SVG hnědý pes s červeným obojkem, všude jinde zlaté štěně
 * v modré vestě. Teď komponenta ukazuje tentýž WebP obrázek
 * (images/sam-hlava.webp, výřez ze sam-cely.webp) na Domově,
 * Landingu, Intru, PINu, Účtu i Písničkách. Vánoční čepice
 * zůstává jako překryv v christmas režimu (.sam-hat v CSS).
 */

interface Props {
  /** Šířka v px (čtvercový obrázek). */
  width?: number;
  /** Popisek pro čtečku obrazovky; prázdný = dekorativní. */
  label?: string;
  /**
   * Varianta Sama podle věkové kategorie (Jiří 15. 12. 2026):
   * předškolní jemnější, školní stávající, dospělý/senior
   * důstojnější. Bez propu se bere z data-learning-mode na
   * <html> (nastavuje App podle aktivního profilu). Obrázky
   * aktivit a otázek se nemění — shoda obrázek↔otázka zůstává.
   */
  variant?: AgeCategory | null;
}

const SAM_VARIANT_FILES: Record<AgeCategory, string> = {
  preschool: "images/sam-predskolni.webp",
  school: "images/sam-skolni.webp",
  adult: "images/sam-dospely.webp",
  senior: "images/sam-senior.webp",
};

function variantFromDocument(): AgeCategory {
  try {
    const mode = document.documentElement.dataset.learningMode;
    if (mode === "preschool" || mode === "adult" || mode === "senior") return mode;
  } catch { /* dokument nedostupný */ }
  return "school";
}

export default function SamMascot({ width = 120, label = "Sam, maskot programu Bezpečně se Samem", variant }: Props) {
  const [documentVariant, setDocumentVariant] = useState<AgeCategory>(variantFromDocument);
  useEffect(() => {
    if (variant) return;
    setDocumentVariant(variantFromDocument());
    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(() => setDocumentVariant(variantFromDocument()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-learning-mode"] });
    return () => observer.disconnect();
  }, [variant]);
  const file = SAM_VARIANT_FILES[variant ?? documentVariant];
  return (
    <span style={{ position: "relative", display: "inline-block", width, height: width, flexShrink: 0 }}>
      <img
        src={assetUrl(file)}
        alt={label}
        width={width}
        height={width}
        style={{ width, height: width, objectFit: "cover", borderRadius: "22%", display: "block" }}
      />
      <svg
        className="sam-hat"
        viewBox="0 0 200 190"
        aria-hidden="true"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
      >
        <path d="M46 58 C50 30 74 13 103 13 C125 13 141 25 151 41 C159 29 175 31 177 44 C178 55 167 61 156 56 C124 41 76 43 52 63 Z" fill="#C23B4E" />
        <rect x="39" y="47" width="122" height="21" rx="10.5" fill="#FFFFFF" stroke="#d8e6df" strokeWidth="2" transform="rotate(-4 100 57)" />
        <circle cx="175" cy="49" r="12" fill="#FFFFFF" stroke="#d8e6df" strokeWidth="2" />
      </svg>
    </span>
  );
}
