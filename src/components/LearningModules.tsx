/**
 * Naučné moduly a světy — katalog 8 světů a jejich témat,
 * seznam modulů, výklad, aktivity (max. 3 odpovědi v míchaném
 * pořadí + „Nevím" poslední), druhý pokus po chybě bez trestu,
 * portfolio dovedností a klidné doporučení další aktivity
 * s opakováním po odstupu. Integrace do App/HomeScreen dělá
 * koordinátor; komponenta ukládá pokrok jen lokálně per profil
 * (lib/learning).
 *
 * Jedna obrazovka jedno téma: světy → detail světa s tématy →
 * modul. Aktivní téma vede na modul; návrh není klikatelný
 * a je označený „Připravuje se", citlivé „Čeká na odbornou
 * revizi" — citlivý obsah se tím neaktivuje.
 *
 * Přístupnost: velké cíle (třída .btn má min. 56 px), text
 * zpětné vazby a nápovědy min. 17 px (.learning-screen .notice),
 * viditelné „✕ Ukončit", zpětná vazba v aria-live a fokus na ni
 * po odpovědi, progressbar kroku, předčítání přes speakSystem
 * (lib/tts) v jazyce aplikace. Předškolní režim: s dospělým,
 * bez AI a bez skutečného volání — v modulu žádný odkaz na
 * volání není, Linka bezpečí 116 111 je jen informace v textu.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import type { AppLanguage } from "../types";
import { LEARNING_MODULES } from "../data/learningModules";
import { TOPIC_WORLDS, topicsInWorld, type TopicWorldId } from "../data/topicCatalog";
import { ModuleIcon } from "./TopicIcons";
import {
  LEARNING_MODE_CONFIGS,
  SKILL_LEVEL_LABELS,
  clearLearningResume,
  loadLearningProgress,
  loadLearningResume,
  localized,
  orderedActivityOptions,
  portfolioSummary,
  recommendNextActivity,
  recordActivityResult,
  resolveActivityAnswer,
  saveLearningProgress,
  saveLearningResume,
  skillRecord,
  type LearningActivity,
  type LearningMode,
  type LearningModule,
  type LearningProfileProgress,
} from "../lib/learning";
import { speechLang } from "../lib/i18n";
import ActivityImage from "./learning/ActivityImage";
import ActivityVisual from "./learning/ActivityVisual";
import type { ActivityImageSource } from "../lib/activityImages";
import { speakSystem } from "../lib/tts";

export interface LearningModulesProps {
  /** Id profilu, ke kterému se ukládá pokrok (per profil). */
  profileId: string;
  /** Režim podle potřeb; žádná horní věková hranice. */
  mode: LearningMode;
  language: AppLanguage;
  /** Viditelné ukončení ze seznamu modulů. */
  onBack: () => void;
  /** Volitelné oznámení změny pokroku (např. pro sync integraci). */
  onProgress?: (progress: LearningProfileProgress) => void;
  /** Přímé otevření modulu z Domova (pokračování učení). */
  initialModuleId?: string;
  /** Přímé otevření doporučené aktivity z Domova. */
  initialActivityId?: string;
  /** Aktivní modul pro tematický vzhled podle světa. */
  onModuleChange?: (moduleId: string | null) => void;
  /** Zdroj obrázků otázek z nastavení; výchozí vlastní offline. */
  imageSource?: ActivityImageSource;
}

/** Karta modulu pro domovskou obrazovku. */
export interface LearningModuleCard {
  id: string;
  icon: string;
  title: string;
  subtitle: string;
  ageHint: string;
  /** Obsah čeká na odbornou revizi. */
  reviewPending: true;
}

/** Seznam modulů pro domovskou obrazovku (volitelně dle režimu). */
export function learningModuleCards(
  language: AppLanguage,
  mode?: LearningMode,
): LearningModuleCard[] {
  return LEARNING_MODULES.filter(
    (module) => !mode || module.modes.includes(mode),
  ).map((module) => ({
    id: module.id,
    icon: module.icon,
    title: localized(module.title, language),
    subtitle: localized(module.subtitle, language),
    ageHint: localized(module.ageHint, language),
    reviewPending: true as const,
  }));
}

export { LEARNING_MODULES };

const UI = {
  cs: {
    title: "Naučné moduly a světy",
    modulesTitle: "Naučné moduly",
    subtitle: "Klidné učení bez spěchu. Bez horní věkové hranice.",
    worldsSubtitle: "Osm světů. Aktivní téma otevře učení, ostatní se připravují.",
    back: "Zpět",
    backToWorlds: "Zpět na světy",
    quit: "✕ Ukončit",
    forParents: "Pro rodiče a dospělé",
    readAloud: "Přečíst nahlas",
    readQuestion: "Přečíst nahlas otázku a odpovědi",
    readFeedback: "Přečíst nahlas zpětnou vazbu",
    readIntro: "Přečíst nahlas úvod",
    readLesson: "Přečíst nahlas výklad",
    start: "Začít",
    startByModule: {
      "prvni-veta": "Začít učení první věty pro dispečera",
      "bezpecny-domov": "Začít učení bezpečí doma",
      "emoce-hranice-pomoc": "Začít učení pocitů a pomoci",
      "pocitani-a-tvary": "Začít učení čísel a tvarů",
      "rocni-obdobi-a-pocasi": "Začít učení přírody a počasí",
      "cas-a-denni-plan": "Začít učení mého dne a hodin",
    } as Record<string, string>,
    next: "Další",
    finish: "Dokončit",
    hint: "Nápověda",
    unknown: "Nevím",
    recommended: "Doporučená další aktivita",
    openRecommended: "Otevřít doporučenou aktivitu",
    allModules: "Všechny naučné moduly",
    portfolio: "Přehled dovedností",
    skillsIndependent: "dovedností samostatně nebo jistě",
    withAdult:
      "Předškolní režim: používat společně s dospělým. Bez AI a bez skutečného volání.",
    lesson: "Výklad",
    activity: "Aktivita",
    doneTitle: "Hotovo",
    doneText:
      "Dovednosti lze kdykoli klidně zopakovat. Opakování je nabídka, ne povinnost.",
    backToModules: "Zpět na učení",
    reviewPending: "Čeká na odbornou revizi",
    preparing: "Připravuje se",
    activeTopic: "Aktivní téma",
    topicsCount: (active: number, total: number) =>
      `${active} ${active === 1 ? "aktivní" : active >= 2 && active <= 4 ? "aktivní" : "aktivních"} z ${total} témat`,
    stepOf: (step: number, total: number) => `Krok ${step} z ${total}`,
    retryFeedback:
      "Tahle odpověď nesedí. Nevadí — zkus to ještě jednou. Nápověda je tu pro tebe, nebo můžeš zvolit „Nevím“.",
    correctAnswer: "Správná odpověď",
  },
  sk: {
    title: "Náučné moduly a svety",
    modulesTitle: "Náučné moduly",
    subtitle: "Pokojné učenie bez náhlenia. Bez hornej vekovej hranice.",
    worldsSubtitle: "Osem svetov. Aktívna téma otvorí učenie, ostatné sa pripravujú.",
    back: "Späť",
    backToWorlds: "Späť na svety",
    quit: "✕ Ukončiť",
    forParents: "Pre rodičov a dospelých",
    readAloud: "Prečítať nahlas",
    readQuestion: "Prečítať nahlas otázku a odpovede",
    readFeedback: "Prečítať nahlas spätnú väzbu",
    readIntro: "Prečítať nahlas úvod",
    readLesson: "Prečítať nahlas výklad",
    start: "Začať",
    startByModule: {
      "prvni-veta": "Začať učenie prvej vety pre dispečera",
      "bezpecny-domov": "Začať učenie bezpečia doma",
      "emoce-hranice-pomoc": "Začať učenie pocitov a pomoci",
      "pocitani-a-tvary": "Začať učenie čísel a tvarov",
      "rocni-obdobi-a-pocasi": "Začať učenie prírody a počasia",
      "cas-a-denni-plan": "Začať učenie môjho dňa a hodín",
    } as Record<string, string>,
    next: "Ďalej",
    finish: "Dokončiť",
    hint: "Nápoveda",
    unknown: "Neviem",
    recommended: "Odporúčaná ďalšia aktivita",
    openRecommended: "Otvoriť odporúčanú aktivitu",
    allModules: "Všetky náučné moduly",
    portfolio: "Prehľad zručností",
    skillsIndependent: "zručností samostatne alebo isto",
    withAdult:
      "Predškolský režim: používať spoločne s dospelým. Bez AI a bez skutočného volania.",
    lesson: "Výklad",
    activity: "Aktivita",
    doneTitle: "Hotovo",
    doneText:
      "Zručnosti možno kedykoľvek pokojne zopakovať. Opakovanie je ponuka, nie povinnosť.",
    backToModules: "Späť na učenie",
    reviewPending: "Čaká na odbornú revíziu",
    preparing: "Pripravuje sa",
    activeTopic: "Aktívna téma",
    topicsCount: (active: number, total: number) =>
      `${active} ${active === 1 ? "aktívna" : active >= 2 && active <= 4 ? "aktívne" : "aktívnych"} z ${total} tém`,
    stepOf: (step: number, total: number) => `Krok ${step} z ${total}`,
    retryFeedback:
      "Táto odpoveď nesedí. Nevadí — skús to ešte raz. Nápoveda je tu pre teba, alebo môžeš zvoliť „Neviem“.",
    correctAnswer: "Správna odpoveď",
  },
} as const;

type View =
  | { kind: "worlds" }
  | { kind: "world"; worldId: TopicWorldId }
  | { kind: "modules" }
  | { kind: "portfolio" }
  | { kind: "module"; moduleId: string; step: number };

export default function LearningModules({
  profileId,
  mode,
  language,
  onBack,
  onProgress,
  initialModuleId,
  initialActivityId,
  onModuleChange,
  imageSource = "generated",
}: LearningModulesProps) {
  const t = UI[language];
  const modeConfig = LEARNING_MODE_CONFIGS[mode];
  const [progress, setProgress] = useState<LearningProfileProgress>(() =>
    loadLearningProgress(profileId),
  );
  const [view, setView] = useState<View>(() => {
    const initial =
      initialModuleId &&
      LEARNING_MODULES.find(
        (m) => m.id === initialModuleId && m.modes.includes(mode),
      );
    if (!initial) return { kind: "worlds" };
    // Doporučená aktivita z Domova se otevírá přímo.
    if (initialActivityId) {
      const index = initial.activities.findIndex((a) => a.id === initialActivityId);
      if (index >= 0) {
        return {
          kind: "module",
          moduleId: initial.id,
          step: 1 + initial.lessons.length + index,
        };
      }
    }
    // Rozpracovaný krok se obnoví i po opuštění modulu
    // (QA C-20261214-03, FAIL-2); závěr se neobnovuje.
    const resume = loadLearningResume(profileId, initial.id);
    const total = 1 + initial.lessons.length + initial.activities.length + 1;
    const step =
      resume && resume.step < total - 1 ? resume.step : 0;
    return { kind: "module", moduleId: initial.id, step };
  });
  const [selected, setSelected] = useState<string | null>(() => {
    if (!initialModuleId || initialActivityId) return null;
    return loadLearningResume(profileId, initialModuleId)?.selected ?? null;
  });
  const [hintShown, setHintShown] = useState<boolean>(() => {
    if (!initialModuleId || initialActivityId) return false;
    return loadLearningResume(profileId, initialModuleId)?.hintShown ?? false;
  });
  /** První špatná volba: aktivita běží dál, výsledek se nezapisuje. */
  const [wrongFirst, setWrongFirst] = useState<string | null>(null);
  const nextActionRef = useRef<HTMLDivElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);

  /* Po odpovědi musí být Další/Dokončit vidět nad spodní
     navigací i na šířku, kde je karta vyšší než obrazovka
     (QA C-20261214-03, FAIL-2): sticky lišta (.module-actions)
     ji drží nad navigací a doscrollování ji ukáže celou. */
  useEffect(() => {
    if (!selected) return;
    nextActionRef.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  /* Fokus po odpovědi na zpětnou vazbu (P2-6 auditu): jinak
     fokus zakázaného tlačítka spadne na body a čtečka ztratí
     pozici. */
  useEffect(() => {
    if (!selected && !wrongFirst) return;
    feedbackRef.current?.focus({ preventScroll: true });
  }, [selected, wrongFirst]);

  useEffect(() => {
    onModuleChange?.(view.kind === "module" ? view.moduleId : null);
  }, [view, onModuleChange]);

  const modules = useMemo(
    () => LEARNING_MODULES.filter((module) => module.modes.includes(mode)),
    [mode],
  );
  const portfolio = useMemo(
    () => portfolioSummary(modules, progress),
    [modules, progress],
  );
  const recommendation = useMemo(
    () => recommendNextActivity(modules, progress),
    [modules, progress],
  );

  const readAloud = (text: string) =>
    speakSystem(text, {
      lang: speechLang(language),
      rate: modeConfig.pictureFirst ? 0.85 : 0.9,
    });

  const openModule = (moduleId: string, activityId?: string) => {
    const module = modules.find((m) => m.id === moduleId);
    if (!module) return;
    setWrongFirst(null);
    if (activityId) {
      // Doporučená aktivita se otevírá přímo, rozpracovaný
      // krok jiného průchodu se tím nemaže.
      const index = module.activities.findIndex((a) => a.id === activityId);
      const step = index >= 0 ? 1 + module.lessons.length + index : 0;
      setSelected(null);
      setHintShown(false);
      setView({ kind: "module", moduleId, step });
      return;
    }
    // Bez cíle se obnoví rozpracovaný krok vč. zvolené odpovědi,
    // aby se aktivita po návratu nepočítala podruhé.
    const resume = loadLearningResume(profileId, moduleId);
    const total = 1 + module.lessons.length + module.activities.length + 1;
    if (resume && resume.step > 0 && resume.step < total - 1) {
      setSelected(resume.selected);
      setHintShown(resume.hintShown);
      setView({ kind: "module", moduleId, step: resume.step });
      return;
    }
    setSelected(null);
    setHintShown(false);
    setView({ kind: "module", moduleId, step: 0 });
  };

  /** Uloží rozpracovaný krok; závěr modulu resume maže. */
  const persistResume = (
    module: LearningModule,
    step: number,
    nextSelected: string | null,
    nextHintShown: boolean,
  ) => {
    const total = 1 + module.lessons.length + module.activities.length + 1;
    if (step >= total - 1) {
      clearLearningResume(profileId, module.id);
    } else if (step > 0) {
      saveLearningResume(profileId, module.id, {
        step,
        selected: nextSelected,
        hintShown: nextHintShown,
      });
    }
  };

  const finishAnswer = (
    module: LearningModule,
    activity: LearningActivity,
    outcome: "correct-independent" | "correct-with-help" | "unsure" | "incorrect",
    optionId: string,
  ) => {
    setSelected(optionId);
    if (view.kind === "module") {
      persistResume(module, view.step, optionId, hintShown);
    }
    const next = recordActivityResult(progress, module.id, activity.skillId, outcome);
    setProgress(next);
    saveLearningProgress(profileId, next);
    onProgress?.(next);
  };

  const answerOption = (
    module: LearningModule,
    activity: LearningActivity,
    optionId: string,
  ) => {
    if (selected || wrongFirst === optionId) return;
    const option = activity.options.find((o) => o.id === optionId);
    if (!option) return;
    const resolution = resolveActivityAnswer({
      correct: option.correct,
      hintShown,
      secondAttempt: wrongFirst !== null,
    });
    if (resolution.allowRetry) {
      // První chyba: žádný zápis, žádný trest — zpětná vazba,
      // nápověda a druhý pokus. Správná odpověď se zatím neukazuje.
      setWrongFirst(optionId);
      setHintShown(true);
      return;
    }
    if (resolution.outcome) {
      finishAnswer(module, activity, resolution.outcome, optionId);
    }
  };

  const answerUnknown = (module: LearningModule, activity: LearningActivity) => {
    if (selected) return;
    finishAnswer(module, activity, "unsure", "unknown");
  };

  const fontSize = modeConfig.largeTargets ? 19 : 17;

  const recommendationCard = recommendation && (
    <div className="card">
      <h2>{t.recommended}</h2>
      <p>{localized(recommendation.reason, language)}</p>
      <button
        type="button"
        className="btn"
        onClick={() =>
          openModule(recommendation.moduleId, recommendation.activityId)
        }
      >
        {t.openRecommended}
      </button>
    </div>
  );

  if (view.kind === "worlds") {
    return (
      <section aria-label={t.title} className="learning-screen" style={{ fontSize }}>
        <div className="quit-row">
          <button type="button" className="btn ghost small" onClick={onBack}>
            {t.quit}
          </button>
        </div>
        <h1>{t.title}</h1>
        <p className="sub">{t.worldsSubtitle}</p>
        <p className="sub">
          {localized(modeConfig.label, language)} —{" "}
          {localized(modeConfig.ageHint, language)}
        </p>
        {modeConfig.withAdult && (
          <p className="notice" role="note">
            {t.withAdult}
          </p>
        )}
        {recommendationCard}
        {[...TOPIC_WORLDS]
          .sort((a, b) => a.order - b.order)
          .map((world) => {
            const topics = topicsInWorld(world.id);
            const active = topics.filter(
              (topic) => topic.contentStatus === "active",
            ).length;
            return (
              <button
                key={world.id}
                type="button"
                className="scen"
                onClick={() => setView({ kind: "world", worldId: world.id })}
                aria-label={`${localized(world.title, language)}. ${localized(world.description, language)}. ${t.topicsCount(active, topics.length)}`}
              >
                <span aria-hidden="true" className="world-icon">
                  {world.icon}
                </span>
                <span className="scen-text">
                  <span className="scen-title">
                    {localized(world.title, language)}
                  </span>
                  <small>{localized(world.description, language)}</small>
                  <small>{t.topicsCount(active, topics.length)}</small>
                </span>
                <span className="chev" aria-hidden="true">
                  ›
                </span>
              </button>
            );
          })}
        <button
          type="button"
          className="btn ghost"
          onClick={() => setView({ kind: "modules" })}
        >
          {t.allModules}
        </button>
        <button type="button" className="btn ghost" onClick={onBack}>
          {t.back}
        </button>
      </section>
    );
  }

  if (view.kind === "world") {
    const world = TOPIC_WORLDS.find((w) => w.id === view.worldId);
    const topics = world ? topicsInWorld(world.id) : [];
    return (
      <section
        aria-label={world ? localized(world.title, language) : t.title}
        className="learning-screen"
        style={{ fontSize }}
      >
        <div className="quit-row">
          <button
            type="button"
            className="btn ghost small"
            onClick={() => setView({ kind: "worlds" })}
          >
            {t.backToWorlds}
          </button>
        </div>
        <h1>{world ? localized(world.title, language) : t.title}</h1>
        {world && <p className="sub">{localized(world.description, language)}</p>}
        {modeConfig.withAdult && (
          <p className="notice" role="note">
            {t.withAdult}
          </p>
        )}
        {topics.map((topic) => {
          const isActive =
            topic.contentStatus === "active" &&
            topic.moduleId !== undefined &&
            modules.some((m) => m.id === topic.moduleId);
          const status = isActive
            ? `${t.activeTopic} · ${t.reviewPending}`
            : topic.requiresExpertReview || topic.reviewStatus === "pending-review"
              ? t.reviewPending
              : t.preparing;
          const body = (
            <>
              <span className="scen-text">
                <span className="scen-title">
                  {localized(topic.title, language)}
                </span>
                <small>{localized(topic.goal, language)}</small>
                <small className="topic-status">{status}</small>
              </span>
              {isActive && (
                <span className="chev" aria-hidden="true">
                  ›
                </span>
              )}
            </>
          );
          return isActive ? (
            <button
              key={topic.id}
              type="button"
              className="scen"
              onClick={() => openModule(topic.moduleId as string)}
              aria-label={`${localized(topic.title, language)}. ${status}`}
            >
              {body}
            </button>
          ) : (
            <div key={topic.id} className="scen topic-proposal" aria-label={`${localized(topic.title, language)}. ${status}`}>
              {body}
            </div>
          );
        })}
        <button
          type="button"
          className="btn ghost"
          onClick={() => setView({ kind: "worlds" })}
        >
          {t.backToWorlds}
        </button>
      </section>
    );
  }

  if (view.kind === "portfolio") {
    return (
      <section aria-label={t.portfolio} className="learning-screen" style={{ fontSize }}>
        <div className="quit-row">
          <button
            type="button"
            className="btn ghost small"
            onClick={() => setView({ kind: "modules" })}
          >
            {t.backToModules}
          </button>
        </div>
        <h1>{t.portfolio}</h1>
        <div className="card">
          {modules.map((module) => (
            <div key={module.id}>
              <h2>{localized(module.title, language)}</h2>
              <ul>
                {module.skills.map((skill) => {
                  const record = skillRecord(progress, module.id, skill.id);
                  return (
                    <li key={skill.id}>
                      {localized(skill.title, language)}:{" "}
                      {localized(SKILL_LEVEL_LABELS[record.level], language)}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="btn ghost"
          onClick={() => setView({ kind: "modules" })}
        >
          {t.backToModules}
        </button>
      </section>
    );
  }

  if (view.kind === "modules") {
    return (
      <section aria-label={t.modulesTitle} className="learning-screen" style={{ fontSize }}>
        <div className="quit-row">
          <button
            type="button"
            className="btn ghost small"
            onClick={() => setView({ kind: "worlds" })}
          >
            {t.backToWorlds}
          </button>
        </div>
        <h1>{t.modulesTitle}</h1>
        <p className="sub">{t.subtitle}</p>
        <p className="sub">
          {localized(modeConfig.label, language)} —{" "}
          {localized(modeConfig.ageHint, language)}
        </p>
        {modeConfig.withAdult && (
          <p className="notice" role="note">
            {t.withAdult}
          </p>
        )}
        {recommendationCard}
        {modules.map((module) => {
          const summary = portfolio.modules.find(
            (m) => m.moduleId === module.id,
          );
          const independent =
            (summary?.byLevel[2] ?? 0) + (summary?.byLevel[3] ?? 0);
          return (
            <button
              key={module.id}
              type="button"
              className="scen"
              onClick={() => openModule(module.id)}
              aria-label={`${localized(module.title, language)}. ${localized(module.subtitle, language)}`}
            >
              <span aria-hidden="true">
                <ModuleIcon id={module.id} size={34} />
              </span>
              <span className="scen-text">
                <span className="scen-title">
                  {localized(module.title, language)}
                </span>
                <small>{localized(module.subtitle, language)}</small>
                {(() => {
                  const resume = loadLearningResume(profileId, module.id);
                  const total =
                    1 + module.lessons.length + module.activities.length + 1;
                  return resume && resume.step > 0 && resume.step < total - 1 ? (
                    <small>
                      {language === "sk"
                        ? `Rozpracované — pokračovať krokom ${resume.step + 1} / ${total}`
                        : `Rozpracováno — pokračovat krokem ${resume.step + 1} / ${total}`}
                    </small>
                  ) : null;
                })()}
                <small>
                  {independent}/{module.skills.length} {t.skillsIndependent} ·{" "}
                  {t.reviewPending}
                </small>
              </span>
              <span className="chev" aria-hidden="true">
                ›
              </span>
            </button>
          );
        })}
        <button
          type="button"
          className="btn ghost"
          onClick={() => setView({ kind: "portfolio" })}
        >
          {t.portfolio}
        </button>
        <button
          type="button"
          className="btn ghost"
          onClick={() => setView({ kind: "worlds" })}
        >
          {t.backToWorlds}
        </button>
      </section>
    );
  }

  const module = modules.find((m) => m.id === view.moduleId);
  if (!module) {
    return (
      <section aria-label={t.title} className="learning-screen">
        <button type="button" className="btn ghost" onClick={() => setView({ kind: "modules" })}>
          {t.backToModules}
        </button>
      </section>
    );
  }

  const totalSteps = 1 + module.lessons.length + module.activities.length + 1;
  const step = Math.min(view.step, totalSteps - 1);
  const goStep = (nextStep: number) => {
    setSelected(null);
    setWrongFirst(null);
    setHintShown(false);
    persistResume(module, nextStep, null, false);
    setView({ kind: "module", moduleId: module.id, step: nextStep });
  };

  const header = (
    <div className="learning-module-head">
      <div className="learning-module-title-row">
        <h1>
          <ModuleIcon id={module.id} size={30} />{" "}
          {localized(module.title, language)}
        </h1>
        <button
          type="button"
          className="btn ghost small learning-quit"
          onClick={() => setView({ kind: "modules" })}
        >
          {t.quit}
        </button>
      </div>
      <div
        className="learning-progress"
        role="progressbar"
        aria-label={t.stepOf(step + 1, totalSteps)}
        aria-valuemin={1}
        aria-valuemax={totalSteps}
        aria-valuenow={step + 1}
      >
        <span
          className="learning-progress-bar"
          style={{ width: `${((step + 1) / totalSteps) * 100}%` }}
          aria-hidden="true"
        />
      </div>
      <p className="sub learning-step-count" aria-hidden="true">
        {step + 1} / {totalSteps}
      </p>
    </div>
  );

  if (step === 0) {
    const introText = [
      localized(module.subtitle, language),
      localized(module.goal, language),
      localized(module.ageHint, language),
      modeConfig.dignifiedTone
        ? localized(module.adultNote, language)
        : "",
      localized(module.reviewNote, language),
    ]
      .filter(Boolean)
      .join(" ");
    return (
      <section aria-label={localized(module.title, language)} className="learning-screen" style={{ fontSize }}>
        {header}
        <div className="card">
          <p className="learning-intro-lead">
            {localized(module.subtitle, language)}
          </p>
          {modeConfig.withAdult && (
            <p className="notice" role="note">
              {t.withAdult}
            </p>
          )}
          <details className="learning-parents">
            <summary>{t.forParents}</summary>
            <p>{localized(module.goal, language)}</p>
            <p>{localized(module.ageHint, language)}</p>
            {modeConfig.dignifiedTone && (
              <p>{localized(module.adultNote, language)}</p>
            )}
            <p>{localized(module.reviewNote, language)}</p>
          </details>
          <button
            type="button"
            className="call-read-btn"
            aria-label={t.readIntro}
            onClick={() => readAloud(introText)}
          >
            {t.readAloud}
          </button>
        </div>
        <div className="module-actions">
          <button type="button" className="btn" onClick={() => goStep(1)}>
            {t.startByModule[module.id] ?? t.start}
          </button>
        </div>
      </section>
    );
  }

  const lessonIndex = step - 1;
  if (lessonIndex < module.lessons.length) {
    const lesson = module.lessons[lessonIndex];
    const lessonText = [
      localized(lesson.title, language),
      ...lesson.body.map((paragraph) => localized(paragraph, language)),
    ].join(" ");
    return (
      <section aria-label={localized(lesson.title, language)} className="learning-screen" style={{ fontSize }}>
        {header}
        <div className="card">
          <p className="sub">{t.lesson}</p>
          <h2>{localized(lesson.title, language)}</h2>
          {lesson.body.map((paragraph, index) => (
            <p key={index}>{localized(paragraph, language)}</p>
          ))}
          <button
            type="button"
            className="call-read-btn"
            aria-label={t.readLesson}
            onClick={() => readAloud(lessonText)}
          >
            {t.readAloud}
          </button>
        </div>
        <div className="module-actions">
          <button type="button" className="btn" onClick={() => goStep(step + 1)}>
            {t.next}
          </button>
        </div>
      </section>
    );
  }

  const activityIndex = step - 1 - module.lessons.length;
  if (activityIndex < module.activities.length) {
    const activity = module.activities[activityIndex];
    const shownOptions = orderedActivityOptions(
      activity,
      profileId,
      modeConfig.maxAnswers,
    );
    const answeredOption = activity.options.find((o) => o.id === selected);
    const correctOption = activity.options.find((o) => o.correct);
    const showCorrect =
      selected !== null &&
      selected !== "unknown" &&
      answeredOption !== undefined &&
      !answeredOption.correct &&
      correctOption !== undefined;
    const feedback =
      selected === "unknown"
        ? localized(activity.unknownFeedback, language)
        : answeredOption
          ? localized(answeredOption.feedback, language)
          : wrongFirst
            ? t.retryFeedback
            : null;
    const activityText = [
      activity.situation ? localized(activity.situation, language) : "",
      localized(activity.prompt, language),
      ...shownOptions.map((o) => localized(o.text, language)),
      t.unknown,
    ]
      .filter(Boolean)
      .join(" ");
    return (
      <section aria-label={t.activity} className="learning-screen" style={{ fontSize }}>
        {header}
        <div className="card">
          <p className="sub">{t.activity}</p>
          {activity.visual ? (
            <ActivityVisual visual={activity.visual} language={language} />
          ) : (
            <ActivityImage activityId={activity.id} language={language} mode={mode} source={imageSource} />
          )}
          {activity.situation && (
            <p>{localized(activity.situation, language)}</p>
          )}
          <h2>{localized(activity.prompt, language)}</h2>
          <button
            type="button"
            className="call-read-btn"
            aria-label={t.readQuestion}
            onClick={() => readAloud(activityText)}
          >
            {t.readAloud}
          </button>
          <div role="group" aria-label={localized(activity.prompt, language)}>
            {shownOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                className="btn ghost"
                disabled={selected !== null || wrongFirst === option.id}
                onClick={() => answerOption(module, activity, option.id)}
              >
                {localized(option.text, language)}
              </button>
            ))}
            <button
              type="button"
              className="btn ghost"
              disabled={selected !== null}
              onClick={() => answerUnknown(module, activity)}
            >
              {t.unknown}
            </button>
          </div>
          {!selected && !hintShown && (
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setHintShown(true);
                persistResume(module, step, selected, true);
              }}
            >
              {t.hint}
            </button>
          )}
          {hintShown && !selected && (
            <p className="notice" role="note">
              {localized(activity.hint, language)}
            </p>
          )}
          {feedback && (
            <div
              aria-live="polite"
              role="status"
              tabIndex={-1}
              ref={feedbackRef}
              className="learning-feedback"
            >
              <p className="notice">
                {feedback}
                {showCorrect && correctOption && (
                  <>
                    {" "}
                    {t.correctAnswer}: {localized(correctOption.text, language)}
                  </>
                )}
              </p>
              <button
                type="button"
                className="call-read-btn"
                aria-label={t.readFeedback}
                onClick={() =>
                  readAloud(
                    showCorrect && correctOption
                      ? `${feedback} ${t.correctAnswer}: ${localized(correctOption.text, language)}`
                      : feedback,
                  )
                }
              >
                {t.readAloud}
              </button>
            </div>
          )}
        </div>
        {selected && (
          <div className="module-actions" ref={nextActionRef}>
            <button type="button" className="btn" onClick={() => goStep(step + 1)}>
              {activityIndex + 1 < module.activities.length ? t.next : t.finish}
            </button>
          </div>
        )}
      </section>
    );
  }

  return (
    <section aria-label={t.doneTitle} className="learning-screen" style={{ fontSize }}>
      {header}
      <div className="card" aria-live="polite">
        <h2>{t.doneTitle}</h2>
        <p>{t.doneText}</p>
        <ul>
          {module.skills.map((skill) => {
            const record = skillRecord(progress, module.id, skill.id);
            return (
              <li key={skill.id}>
                {localized(skill.title, language)}:{" "}
                {localized(SKILL_LEVEL_LABELS[record.level], language)}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="module-actions">
        <button
          type="button"
          className="btn"
          onClick={() => setView({ kind: "modules" })}
        >
          {t.backToModules}
        </button>
        <button type="button" className="btn ghost" onClick={onBack}>
          {t.quit}
        </button>
      </div>
    </section>
  );
}
