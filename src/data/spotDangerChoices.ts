/**
 * Najdi nebezpečí — volby a obrázky (1.18.9, P1 z auditu).
 * Dřív byla všechna tlačítka správná a obrázek jen obecná ikona
 * prostředí, takže dítě nic nehledalo. Teď má každá scéna
 * vygenerovaný obrázek podle prostředí, 4 nebezpečná místa
 * a 4 bezpečné věci (špatné volby) — dítě musí rozlišovat.
 * Pořadí voleb je deterministicky promíchané podle scény.
 */

import type { SpotDangerScene } from "./learning185";
import { optionOrder } from "../lib/optionOrder";

export interface SpotChoice {
  label: string;
  danger: boolean;
  text: string;
}

/** Bezpečné věci podle prostředí — špatné volby s vysvětlením. */
const SAFE_BY_ENV: Record<string, SpotChoice[]> = {
  kuchyně: [
    { label: "Dřevěná vařečka na lince", danger: false, text: "Vařečka je v pořádku, ta nepálí ani neřeže. Hledej dál." },
    { label: "Miska s ovocem", danger: false, text: "Ovoce v misce je bezpečné. Hledej dál." },
    { label: "Zavřená skříňka", danger: false, text: "Zavřená skříňka nikomu neublíží. Hledej dál." },
    { label: "Utěrka na háčku", danger: false, text: "Utěrka na háčku daleko od plotny je v pořádku. Hledej dál." },
  ],
  koupelna: [
    { label: "Ručník na věšáku", danger: false, text: "Ručník je bezpečný. Hledej dál." },
    { label: "Kartáček v kelímku", danger: false, text: "Kartáček v kelímku je v pořádku. Hledej dál." },
    { label: "Zavřená lékárnička", danger: false, text: "Zavřená lékárnička je bezpečná. Hledej dál." },
    { label: "Suchá rohožka", danger: false, text: "Suchá rohožka neklouže. Hledej dál." },
  ],
  obývák: [
    { label: "Kniha na stole", danger: false, text: "Kniha je bezpečná. Hledej dál." },
    { label: "Polštář na pohovce", danger: false, text: "Polštář nikomu neublíží. Hledej dál." },
    { label: "Vypnutá lampička", danger: false, text: "Vypnutá lampička je v pořádku. Hledej dál." },
    { label: "Hračka na koberci", danger: false, text: "Hračka na koberci je bezpečná. Hledej dál." },
  ],
  pokoj: [
    { label: "Plyšák na posteli", danger: false, text: "Plyšák je bezpečný. Hledej dál." },
    { label: "Kniha na poličce", danger: false, text: "Kniha je v pořádku. Hledej dál." },
    { label: "Zavřené okno", danger: false, text: "Zavřené okno je bezpečné. Hledej dál." },
    { label: "Bačkory u postele", danger: false, text: "Bačkory nikomu neublíží. Hledej dál." },
  ],
  zahrada: [
    { label: "Květina v záhonu", danger: false, text: "Květina v záhonu je bezpečná, jen ji nejez. Hledej dál." },
    { label: "Zalévací konev", danger: false, text: "Konev je v pořádku. Hledej dál." },
    { label: "Lavička", danger: false, text: "Lavička je bezpečná. Hledej dál." },
    { label: "Míč na trávě", danger: false, text: "Míč na trávě nikomu neublíží. Hledej dál." },
  ],
  park: [
    { label: "Lavička v parku", danger: false, text: "Lavička je bezpečná. Hledej dál." },
    { label: "Strom", danger: false, text: "Strom je v pořádku, jen na něj nelez sám. Hledej dál." },
    { label: "Koš na odpadky", danger: false, text: "Koš je bezpečný. Hledej dál." },
    { label: "Cestička", danger: false, text: "Cestička je v pořádku. Hledej dál." },
  ],
  ulice: [
    { label: "Značka přechodu", danger: false, text: "Značka pomáhá, ta nebezpečná není. Hledej dál." },
    { label: "Lampa u chodníku", danger: false, text: "Lampa je bezpečná. Hledej dál." },
    { label: "Chodník", danger: false, text: "Chodník je bezpečné místo. Hledej dál." },
    { label: "Strom u cesty", danger: false, text: "Strom je v pořádku. Hledej dál." },
  ],
  les: [
    { label: "Šiška na zemi", danger: false, text: "Šiška je bezpečná. Hledej dál." },
    { label: "Pařez", danger: false, text: "Pařez nikomu neublíží. Hledej dál." },
    { label: "Cestička lesem", danger: false, text: "Cestička je v pořádku. Hledej dál." },
    { label: "Kapradí", danger: false, text: "Kapradí je bezpečné, jen ho nejez. Hledej dál." },
  ],
  škola: [
    { label: "Lavice", danger: false, text: "Lavice je bezpečná. Hledej dál." },
    { label: "Tabule", danger: false, text: "Tabule je v pořádku. Hledej dál." },
    { label: "Zábradlí", danger: false, text: "Zábradlí pomáhá, drž se ho. Hledej dál." },
    { label: "Aktovka na háčku", danger: false, text: "Aktovka je bezpečná. Hledej dál." },
  ],
  sklep: [
    { label: "Zavřená krabice", danger: false, text: "Zavřená krabice je v pořádku. Hledej dál." },
    { label: "Kolo u zdi", danger: false, text: "Kolo u zdi je bezpečné. Hledej dál." },
    { label: "Regál", danger: false, text: "Regál je v pořádku, jen na něj nelez. Hledej dál." },
    { label: "Světlo na stropě", danger: false, text: "Světlo je bezpečné. Hledej dál." },
  ],
  voda: [
    { label: "Záchranný kruh", danger: false, text: "Záchranný kruh pomáhá. Hledej dál." },
    { label: "Ručník na dece", danger: false, text: "Ručník je bezpečný. Hledej dál." },
    { label: "Slunečník", danger: false, text: "Slunečník je v pořádku. Hledej dál." },
    { label: "Břeh rybníka", danger: false, text: "Břeh je bezpečné místo, zůstaň na něm. Hledej dál." },
  ],
  nádraží: [
    { label: "Lavička na nástupišti", danger: false, text: "Lavička je bezpečná. Hledej dál." },
    { label: "Jízdní řád", danger: false, text: "Jízdní řád je v pořádku. Hledej dál." },
    { label: "Čára na nástupišti", danger: false, text: "Čára pomáhá — stůj za ní. Hledej dál." },
    { label: "Hodiny", danger: false, text: "Hodiny jsou bezpečné. Hledej dál." },
  ],
  obchod: [
    { label: "Regál se zbožím", danger: false, text: "Regál je v pořádku, jen na něj nelez. Hledej dál." },
    { label: "Nákupní košík", danger: false, text: "Košík je bezpečný. Hledej dál." },
    { label: "Pokladna", danger: false, text: "Pokladna je v pořádku. Hledej dál." },
    { label: "Dveře obchodu", danger: false, text: "Dveře jsou bezpečné. Hledej dál." },
  ],
  zima: [
    { label: "Sněhulák na břehu", danger: false, text: "Sněhulák na břehu je bezpečný. Hledej dál." },
    { label: "Sáně na sněhu", danger: false, text: "Sáně na sněhu mimo led jsou v pořádku. Hledej dál." },
    { label: "Strom se sněhem", danger: false, text: "Strom je bezpečný. Hledej dál." },
    { label: "Cesta podél rybníka", danger: false, text: "Cesta je bezpečné místo. Hledej dál." },
  ],
};

function envKey(environment: string): string {
  const e = environment.toLowerCase();
  if (e.includes("zim")) return "zima";
  if (e.includes("kuchy")) return "kuchyně";
  if (e.includes("koupel")) return "koupelna";
  if (e.includes("obýv")) return "obývák";
  if (e.includes("pokoj")) return "pokoj";
  if (e.includes("zahrad")) return "zahrada";
  if (e.includes("park") || e.includes("hřišt")) return "park";
  if (e.includes("ulic") || e.includes("přechod") || e.includes("cyklo") || e.includes("stavb")) return "ulice";
  if (e.includes("les")) return "les";
  if (e.includes("škol")) return "škola";
  if (e.includes("sklep") || e.includes("garáž")) return "sklep";
  if (e.includes("rybník") || e.includes("koupališ")) return "voda";
  if (e.includes("nádraž") || e.includes("zastávk")) return "nádraží";
  if (e.includes("obchod")) return "obchod";
  return "pokoj";
}

/** Všech 8 voleb scény (4 nebezpečí + 4 bezpečné), promíchané. */
export function spotChoices(scene: SpotDangerScene): SpotChoice[] {
  const danger: SpotChoice[] = scene.spots.map((s) => ({
    label: s.label,
    danger: true,
    text: s.text,
  }));
  const safe = SAFE_BY_ENV[envKey(scene.environment)] ?? SAFE_BY_ENV.pokoj;
  const all = [...danger, ...safe];
  return optionOrder(`spot-${scene.id}`, 0, all.length).map((i) => all[i]);
}

/**
 * Vlastní generovaný obrázek každé scény (public/images/spot-danger).
 * Obrázek ukazuje přesně 4 nebezpečná místa a bezpečné věci
 * z voleb scény (pravidlo: obrázek = otázka); Sam stojí bezpečně
 * stranou. Bez klikacích značek — volby jsou textové.
 */
export function spotImage(scene: SpotDangerScene): string {
  return `images/spot-danger/${scene.id.toLowerCase()}.webp`;
}
