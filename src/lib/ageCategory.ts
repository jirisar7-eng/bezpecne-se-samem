/**
 * Věková kategorie při prvním spuštění (Jiří 15. 12. 2026):
 * Sam se při prvním zapnutí zeptá, pro koho aplikace je, a podle
 * volby nastaví režim učení, vzhled a tón.
 *
 * - Kategorie není věkový zámek ani údaj o datu narození; je to
 *   jen výchozí nastavení, kdykoli změnitelné v Nastavení → Vzhled
 *   a v editoru profilu. Horní věková hranice neexistuje.
 * - Volba se ukládá do aktivního profilu (`ageCategory` +
 *   `learningMode` + motiv), tedy bez účtu jen lokálně v zařízení
 *   a se souhlasem rodiče se synchronizuje stejně jako ostatní
 *   údaje profilu. Samostatný lokální příznak níže jen říká, že
 *   otázka už byla položená, aby se neopakovala při každém startu.
 * - Předškolní kategorie zachovává všechny pojistky: jen
 *   s dospělým, bez volné AI a bez skutečného volání
 *   (vynucuje lib/learning canUseFreeCall/canUseRealCall a brána
 *   v App.tsx). Volba kategorie žádnou pojistku neoslabuje.
 */

import type { AppLanguage, Audience, ChildProfile, Settings } from "../types";
import { DEFAULT_THEME, type ThemeSettings } from "./theme";
import type { LearningMode } from "./learning";

export type AgeCategory = "preschool" | "school" | "adult" | "senior";

export const AGE_CATEGORIES: readonly AgeCategory[] = [
  "preschool",
  "school",
  "adult",
  "senior",
];

export const AGE_CATEGORY_ASKED_KEY = "mz_age_category_asked";

export interface AgeCategoryConfig {
  category: AgeCategory;
  /** Režim učení, který kategorie nastaví. */
  learningMode: LearningMode;
  /** Typ profilu pro oslovení a tón; null = ponechat stávající. */
  audience: Audience | null;
  /** Vzhled, který kategorie nastaví (přepíše motiv profilu). */
  theme: ThemeSettings;
  label: Record<AppLanguage, string>;
  hint: Record<AppLanguage, string>;
}

export const AGE_CATEGORY_CONFIGS: Record<AgeCategory, AgeCategoryConfig> = {
  preschool: {
    category: "preschool",
    learningMode: "preschool",
    audience: null,
    theme: {
      ...DEFAULT_THEME,
      mode: "light",
      colorScheme: "mint",
      uiScale: 115,
      textSize: "large",
    },
    label: { cs: "Předškolní, s dospělým", sk: "Predškolský, s dospelým" },
    hint: {
      cs: "Obrázkový režim a velké ovládání, společně s dospělým. Bez AI a bez skutečného volání.",
      sk: "Obrázkový režim a veľké ovládanie, spoločne s dospelým. Bez AI a bez skutočného volania.",
    },
  },
  school: {
    category: "school",
    learningMode: "school",
    audience: null,
    theme: { ...DEFAULT_THEME, mode: "light", colorScheme: null, uiScale: 100, textSize: "normal" },
    label: { cs: "Školní", sk: "Školský" },
    hint: {
      cs: "Krátké aktivity pro samostatné učení, klidný dětský vzhled se Samem.",
      sk: "Krátke aktivity na samostatné učenie, pokojný detský vzhľad so Samom.",
    },
  },
  adult: {
    category: "adult",
    learningMode: "adult",
    audience: "adult",
    theme: { ...DEFAULT_THEME, mode: "system", colorScheme: "deep-green", uiScale: 100, textSize: "normal" },
    label: { cs: "Dospělý", sk: "Dospelý" },
    hint: {
      cs: "Věcný tón bez zdětinštění a bez hvězdiček, vzhled podle systému.",
      sk: "Vecný tón bez zdetinštenia a bez hviezdičiek, vzhľad podľa systému.",
    },
  },
  senior: {
    category: "senior",
    learningMode: "senior",
    audience: "adult",
    theme: { ...DEFAULT_THEME, mode: "light", colorScheme: "cream", uiScale: 115, textSize: "large" },
    label: { cs: "Senior", sk: "Senior" },
    hint: {
      cs: "Velký text a ovládání, důstojný věcný tón, světlý klidný vzhled.",
      sk: "Veľký text a ovládanie, dôstojný vecný tón, svetlý pokojný vzhľad.",
    },
  },
};

export function isAgeCategory(value: unknown): value is AgeCategory {
  return (
    value === "preschool" ||
    value === "school" ||
    value === "adult" ||
    value === "senior"
  );
}

/** Kategorie odvozená z režimu učení profilu, když kategorie chybí. */
export function ageCategoryOfProfile(
  profile: Pick<ChildProfile, "ageCategory" | "learningMode">,
): AgeCategory | null {
  if (isAgeCategory(profile.ageCategory)) return profile.ageCategory;
  return isAgeCategory(profile.learningMode) ? profile.learningMode : null;
}

/**
 * Má se při tomto spuštění zeptat na věkovou kategorii?
 * Jen jednou: dokud není uložený příznak a profil kategorii
 * ani režim nemá. Stávající uživatelé s nastaveným režimem
 * se znovu neptají; deep link do účtu otázku přeskočí stejně
 * jako úvodní obrazovku.
 */
export function shouldAskAgeCategory(
  profile: Pick<ChildProfile, "ageCategory" | "learningMode">,
  asked: boolean,
  hasAccountDeepLink: boolean,
): boolean {
  if (asked || hasAccountDeepLink) return false;
  return ageCategoryOfProfile(profile) === null;
}

export function hasAskedAgeCategory(): boolean {
  try {
    if (typeof globalThis.localStorage === "undefined") return false;
    return globalThis.localStorage.getItem(AGE_CATEGORY_ASKED_KEY) === "1";
  } catch {
    return false;
  }
}

export function markAgeCategoryAsked(): void {
  try {
    if (typeof globalThis.localStorage === "undefined") return;
    globalThis.localStorage.setItem(AGE_CATEGORY_ASKED_KEY, "1");
  } catch {
    /* úložiště nedostupné — otázka se ukáže znovu příště */
  }
}

/**
 * Použije kategorii na profil i nastavení: režim učení, tón
 * (typ profilu) a vzhled. Ostatní údaje profilu se nemění.
 * Vlastní barvy rodiče kategorie nepřepisuje.
 */
export function applyAgeCategory(
  profile: ChildProfile,
  settings: Settings,
  category: AgeCategory,
): { profile: ChildProfile; settings: Settings } {
  const config = AGE_CATEGORY_CONFIGS[category];
  const currentTheme = settings.theme ?? DEFAULT_THEME;
  const theme: ThemeSettings = currentTheme.custom
    ? { ...config.theme, custom: currentTheme.custom, colorScheme: null }
    : { ...config.theme };
  return {
    profile: {
      ...profile,
      ageCategory: category,
      learningMode: config.learningMode,
      audience: config.audience ?? profile.audience,
      theme,
    },
    settings: { ...settings, theme },
  };
}
