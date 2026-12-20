import { Suspense, lazy, useEffect, useRef, useState } from "react";
// Plain web nemá service worker PWA; aktualizace hlídá version.json.
function useRegisterSW(_options?: unknown) {
  return {
    needRefresh: [false] as [boolean],
    updateServiceWorker: async (_reload?: boolean) => {},
  };
}
import StepsBar from "./components/StepsBar";
const LearningModules = lazy(() => import("./components/LearningModules"));
const AddressQuiz = lazy(() => import("./components/AddressQuiz"));
const BadgesScreen = lazy(() => import("./components/BadgesScreen"));
import CallScreen from "./components/CallScreen";
const FreeCallScreen = lazy(() => import("./components/FreeCallScreen"));
const CallLogsScreen = lazy(() => import("./components/CallLogsScreen"));
const ChangelogScreen = lazy(() => import("./components/ChangelogScreen"));
import CrisisCardScreen from "./components/CrisisCardScreen";
const HelpScreen = lazy(() => import("./components/HelpScreen"));
const CustomEditor = lazy(() => import("./components/CustomEditor"));
const CustomList = lazy(() => import("./components/CustomList"));
import Dialer from "./components/Dialer";
const DownloadApkScreen = lazy(() => import("./components/DownloadApkScreen"));
import { androidVersionCode, checkApkUpdate, isAndroidShell, type ApkUpdate } from "./lib/androidShell";
const InstallPwaScreen = lazy(() => import("./components/InstallPwaScreen"));
import LandingScreen from "./components/LandingScreen";
import HomeScreen from "./components/HomeScreen";
import IntroScreen from "./components/IntroScreen";
import AgeCategoryScreen from "./components/AgeCategoryScreen";
import CookieBanner from "./components/CookieBanner";
const ParentsGuide = lazy(() => import("./components/ParentsGuide"));
import type { GuideTarget } from "./data/parentsGuideSteps";
import ParentPinScreen from "./components/ParentPinScreen";
const AccountTokenScreen = lazy(() => import("./components/AccountTokenScreen"));
import type { PinMode } from "./components/ParentPinScreen";
const SupportScreen = lazy(() => import("./components/SupportScreen"));
import BottomNav from "./components/BottomNav";
import type { NavTab } from "./components/BottomNav";
import MoreScreen from "./components/MoreScreen";
const StatsScreen = lazy(() => import("./components/StatsScreen"));
const FeedbackScreen = lazy(() => import("./components/FeedbackScreen"));
const ContactScreen = lazy(() => import("./components/ContactScreen"));
const TermsScreen = lazy(() => import("./components/TermsScreen"));
const ParentsScreen = lazy(() => import("./components/ParentsScreen"));
const ProfileEditor = lazy(() => import("./components/ProfileEditor"));
import ProfilesScreen from "./components/ProfilesScreen";
import ScenarioList from "./components/ScenarioList";
import WhichNumberScreen from "./components/WhichNumberScreen";
const SongsScreen = lazy(() => import("./components/SongsScreen"));
const ColoringScreen = lazy(() => import("./components/ColoringScreen"));
import MiniPlayer from "./components/MiniPlayer";
import LinkaBezpeciScreen from "./components/LinkaBezpeciScreen";
/*
 * Code-splitting: sekundární obrazovky (nastavení, nápověda, učení,
 * příběhy, písničky, omalovánky, rodičovská část…) se načítají líně
 * až při otevření, takže hlavní bundle nese jen domov, trénink
 * a navigaci. V PWA jsou chunky v precache service workeru a v APK
 * vložené jako assety, offline chování se proto nemění; plain web
 * je stáhne při prvním otevření obrazovky. Příběhová data 1.18.5
 * jdou s obálkami v components/learning/storyScreens.tsx.
 */
const SpotDangerListScreen = lazy(() =>
  import("./components/learning/storyScreens").then((m) => ({ default: m.SpotDangerListScreen })),
);
const SpotDangerDetailScreen = lazy(() =>
  import("./components/learning/storyScreens").then((m) => ({ default: m.SpotDangerDetailScreen })),
);
const DecisionStoriesListScreen = lazy(() =>
  import("./components/learning/storyScreens").then((m) => ({ default: m.DecisionStoriesListScreen })),
);
const DecisionStoryDetailScreen = lazy(() =>
  import("./components/learning/storyScreens").then((m) => ({ default: m.DecisionStoryDetailScreen })),
);
const SocialStoriesListScreen = lazy(() =>
  import("./components/learning/storyScreens").then((m) => ({ default: m.SocialStoriesListScreen })),
);
const SocialStoryDetailScreen = lazy(() =>
  import("./components/learning/storyScreens").then((m) => ({ default: m.SocialStoryDetailScreen })),
);
import ScoreScreen from "./components/ScoreScreen";
const SettingsScreen = lazy(() => import("./components/SettingsScreen"));
import { SCENARIOS } from "./data/scenarios";
import {
  loadCustomScenarios,
  saveCustomScenarios,
  saveSettings,
} from "./lib/storage";
import {
  activeProfile,
  upsertSettingsIntoProfiles,
  loadProfilesAndSettings,
  loadProgressByProfile,
  profileToSettings,
  saveProfiles,
  saveProgressByProfile,
} from "./lib/profiles";
import { loadEntryChoice, saveEntryChoice } from "./lib/entryChoice";
import { acknowledgeIntro, hasAcknowledgedIntro } from "./lib/intro";
import {
  ageCategoryOfProfile,
  applyAgeCategory,
  hasAskedAgeCategory,
  markAgeCategoryAsked,
  shouldAskAgeCategory,
  type AgeCategory,
} from "./lib/ageCategory";
import { markGuideDone, markGuideOffered, shouldOfferGuide } from "./lib/parentsGuide";
import { clearSessionUnlocked, isPinSet, isSessionUnlocked } from "./lib/parentPin";
import { recordTrainingCompleted, recordTrainingStarted, recordVisit } from "./lib/stats";
import {
  checkVersionJsonInfo,
  decideAutoUpdate,
  parseUpdateApplied,
  resolveUpdateAvailable,
  shouldApplyUpdateNow,
  UPDATE_APPLIED_KEY,
  UPDATE_CHECK_INTERVAL_MS,
} from "./lib/updateManager";
import { APP_VERSION } from "./data/version";
import { aiSetupHint } from "./lib/ai";
import {
  clearPendingResetToken,
  getKnownAccountEmail,
  getSessionToken,
  initSafetyEventQueueFlush,
  clearPendingVerifyToken,
  peekPendingResetToken,
  peekPendingVerifyToken,
  savePendingResetToken,
  savePendingVerifyToken,
} from "./lib/serverAi";
import {
  clearPendingAccountDeepLink,
  parseAccountDeepLink,
  parseLanguageDeepLink,
  peekPendingAccountDeepLink,
  requiresPinForDeepLink,
  resolveGuideNavigation,
  resolveInitialLanguage,
  savePendingAccountDeepLink,
  shouldOfferGuideOnLoad,
  shouldOpenIntroOnLoad,
} from "./lib/deepLink";
import { canStartFreeCall } from "./lib/freeCall";
import { FEATURE_DISABLED_MESSAGE, cachedFeatureFlags, fetchFeatureFlagsState, initialFeatureFlags, mergeFeatureFlagsWithOverride, type FeatureFlagKey } from "./lib/featureFlags";
import { activateOrHeartbeat, cachedControlFeatures, fetchControlFeatures } from "./lib/control";
import { historyEntryFor, resolvePopState } from "./lib/navigationHistory";
import { useEscapeLayer } from "./lib/escapeMenu";
import { stopVoice } from "./lib/voice";
import { markUserInteracted, syncBackgroundMusic } from "./lib/music";
import { resolveChristmasTheme } from "./lib/christmas";
import { applySlovakToDom } from "./lib/i18n";
import { applyTheme, colorSchemeById, DEFAULT_THEME } from "./lib/theme";
import { resolveThematicTheme, thematicWorldFromModuleWorld, type ThematicWorldId } from "./lib/thematicTheme";
import { LEARNING_MODULES } from "./data/learningModules";
import {
  evaluateBadges,
  grantBadge,
  loadBadgesByProfile,
  saveBadgesByProfile,
} from "./lib/badges";
import type { BadgeId } from "./lib/badges";
import {
  SYNC_APPLIED_EVENT,
  initAutoSync,
  markRecordDeleted,
  maybeEnableAdminAutoSync,
  migrateLocalIds,
} from "./lib/sync";
import type { ChildProfile, ProfilesState, Progress, Scenario, Screen, Settings, StepResult } from "./types";


/** Titulek obrazovky pro záložku prohlížeče a čtečku (WCAG 2.4.2):
 *  SPA jinak drží jeden titulek pro všechny obrazovky. */
const SCREEN_TITLES: Record<string, string> = {
  landing: "Úvod", installPwa: "Instalace aplikace", home: "Domov",
  train: "Trénink tísňových hovorů", more: "Více", changelog: "Co je nového",
  help: "Nápověda", settings: "Nastavení", whichNumber: "Kdy volat které číslo",
  songs: "Písničky", coloring: "Vybarvování", linkaBezpeci: "Linka bezpečí",
  address: "Nauč se svou adresu", custom: "Vlastní situace",
  customEditor: "Úprava vlastní situace", dial: "Číselník", call: "Tréninkový hovor",
  freeCall: "Volný hovor", callLogs: "Záznamy hovorů", score: "Výsledek tréninku",
  crisisCard: "Můj tahák", parents: "Pro rodiče", profiles: "Profily",
  badges: "Pokrok a hvězdičky", downloadApk: "Stáhnout aplikaci",
  support: "Podpora", stats: "Statistiky", feedback: "Podnět pro nás",
  contact: "Kontakt", terms: "Podmínky užití", profileEditor: "Úprava profilu",
  spotDanger: "Najdi nebezpečí", spotDangerDetail: "Najdi nebezpečí",
  decisionStories: "Rozhodovací příběhy", decisionDetail: "Rozhodovací příběh",
  socialStories: "Sociální příběhy", socialDetail: "Sociální příběh",
  learning: "Učení",
};

/** Klidný zástupný obsah při načítání líné obrazovky (bez animace). */
function ScreenLoading({ language }: { language?: string }) {
  return (
    <div className="card" role="status">
      <p className="sub" style={{ margin: 0 }}>
        {language === "sk" ? "Načítavam…" : "Načítám…"}
      </p>
    </div>
  );
}

export default function App() {
  /* Vstup (1.13.0, domov podle návrhu 1.18.0 v 1.18.1): vstupní
     stránka s volbou platforem (web/PWA/APK) se ukáže JEN při první
     návštěvě bez uložené volby. Jakmile je volba uložená, domovem je
     vždycky landing z návrhu (HomeScreen) — volba platforem se už
     nikdy neplete do domovské obrazovky. */
  const [screen, setScreenRaw] = useState<Screen>(() => {
    // QA-003/004 (1.19.2): příchod z webu (?lang=sk, ?ucet=1)
    // míří rovnou do aplikace, ne na volbu platforem.
    try {
      const link = parseAccountDeepLink(window.location.search, window.location.hash);
      if ((link && !link.resetToken && !link.verifyToken) || peekPendingAccountDeepLink()) {
        // ?ucet=1: přihlášení k Účtu rodiče je bez PINu
        // (1.20.9), účet se otevře rovnou.
        return { name: "settings", section: "account" };
      }
      if (link || parseLanguageDeepLink(window.location.search)) {
        return { name: "home" };
      }
    } catch { /* adresa nedostupná — platí uložená volba */ }
    return loadEntryChoice() === null ? { name: "landing" } : { name: "home" };
  });
  /* Systémové zpět (1.18.18, P2 z auditu 1.18.17): každá změna
     obrazovky se zapíše do historie prohlížeče (stejné URL,
     obrazovka v history.state — lib/navigationHistory), aby zpět
     z hovoru vedlo na číselník a ze seznamu domů, ne ven
     z aplikace. Záznam se zakládá až po úklidu deep link adresy
     níže, takže tokeny z ?reset=/#overeni= se do historie nikdy
     nedostanou. Obnovení z popstate jde přes setScreenRaw, aby
     se historie při zpět znovu nepřepisovala. */
  const [activeLearningModuleId, setActiveLearningModuleId] = useState<string | null>(null);
  const screenRef = useRef(screen);
  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);
  const historyReadyRef = useRef(false);
  const pushHistory = (next: Screen) => {
    if (!historyReadyRef.current) return;
    try {
      window.history.pushState(
        historyEntryFor(next),
        "",
        window.location.pathname + window.location.search + window.location.hash,
      );
    } catch {
      /* historie nedostupná — aplikace běží dál bez ní */
    }
  };
  const setScreen = (next: Screen) => {
    const changed = JSON.stringify(next) !== JSON.stringify(screenRef.current);
    screenRef.current = next;
    setScreenRaw(next);
    if (changed) pushHistory(next);
  };
  /* Přímý odkaz do Účtu rodiče (1.18.17, P1-2): ?ucet=1 z webu,
     ?reset=<token> a #overeni=<token> z e-mailu. Rozpozná se už
     v initializeru podle URL, aby intro/průvodce ani neblikly
     a Účet rodiče (přes PIN) byl první, co rodič uvidí. */
  const [accountDeepLink] = useState(() => {
    try {
      const link = parseAccountDeepLink(window.location.search, window.location.hash);
      if (link && requiresPinForDeepLink(link)) {
        // QA-004: záměr přežije refresh i přechod na novou verzi.
        savePendingAccountDeepLink();
        return link;
      }
      if (link) {
        clearPendingAccountDeepLink();
        return link;
      }
      // Obnovení stránky po úklidu adresy: čekající záměr účtu
      // znovu postaví PIN bránu (PIN ani roli to neodemyká).
      return peekPendingAccountDeepLink()
        ? { resetToken: null, verifyToken: null }
        : null;
    } catch {
      return null;
    }
  });
  /* Jazyk z adresy (QA-003, 1.19.2): ?lang=sk ze slovenského
     webu. Explicitní volba přepíše uložené nastavení a uloží
     se níže při načtení nastavení; parametr se pak uklidí. */
  const [urlLanguage] = useState(() => {
    try {
      return parseLanguageDeepLink(window.location.search);
    } catch {
      return null;
    }
  });
  /* Úvodní obrazovka (1.18.0): jen při prvním spuštění; bez potvrzení
     se dál nejde. Znovu k nalezení v nápovědě (revisit = jen ke čtení). */
  const [introOpen, setIntroOpen] = useState(() =>
    shouldOpenIntroOnLoad(hasAcknowledgedIntro(), accountDeepLink),
  );
  const [introRevisit, setIntroRevisit] = useState(false);
  /* Průvodce pro rodiče (1.18.3): nabídne se jednou po úvodní
     obrazovce při prvním spuštění (po potvrzení); kdo ho přeskočí,
     už se mu sám nenabízí — pokračovat jde z nápovědy (Začínáme). */
  const [guideOpen, setGuideOpen] = useState(false);
  /* Rodičovský PIN na „Více" (1.18.0): kam se mířilo + v jakém režimu
     se PIN zadává (setup při prvním vstupu, unlock, change ze nastavení). */
  /* Akce z e-mailového odkazu (ROD-269/273, 1.18.21): reset hesla
     a ověření e-mailu běží na úzké obrazovce BEZ PIN brány — token
     z odkazu (nebo čekající token po reloadu stránky) neodemyká
     PIN ani nastavení. PIN brána níže platí jen pro ?ucet=1. */
  const [tokenAction, setTokenAction] = useState<{
    resetToken: string | null;
    verifyToken: string | null;
  } | null>(() => {
    const resetToken = accountDeepLink?.resetToken ?? peekPendingResetToken();
    const verifyToken = accountDeepLink?.verifyToken ?? peekPendingVerifyToken();
    return resetToken || verifyToken ? { resetToken, verifyToken } : null;
  });
  const [pinScreen, setPinScreen] = useState<{ mode: PinMode; pending: Screen } | null>(() =>
    requiresPinForDeepLink(accountDeepLink)
      ? {
          mode: isPinSet() ? "unlock" : "setup",
          pending: { name: "settings", section: "account" },
        }
      : null,
  );
  /* PIN (1.18.9, P2): odemčení nepřežije reload — při startu se
     relace vždy zamkne, PIN se zadává znovu. */
  useEffect(() => {
    clearSessionUnlocked();
  }, []);
  /* Potvrzení uložení nastavení (1.18.9, P3): Uložit už neskáče
     domů, ukáže se „Uloženo" a rodič zůstane, kde byl. */
  const [savedNotice, setSavedNotice] = useState(false);
  useEffect(() => {
    if (!savedNotice) return;
    const t = window.setTimeout(() => setSavedNotice(false), 2500);
    return () => window.clearTimeout(t);
  }, [savedNotice]);
  /* PWA aktualizace (1.10.1, nález 10; logika v lib/updateManager,
     1.15.4; kontrola version.json 1.15.5): nová verze se nikdy
     nevnucuje během tréninku — banner se ukáže jen na domovské
     obrazovce. „Později" banner schová do příští návštěvy
     (sessionStorage). Nová verze se pozná ze service workeru
     (needRefresh) NEBO z dist/version.json (generuje se při buildu);
     když se zjistí během tréninku, jen se odloží do návratu domů. */
  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    /* Nová verze SW se hledá i průběžně, ne jen při načtení stránky:
       každých 15 minut a při návratu do popředí (1.18.22). Stažení
       běží na pozadí, aktivace až rozhodnutím níže. */
    onRegisteredSW(_swUrl: string, registration: ServiceWorkerRegistration | undefined) {
      if (!registration) return;
      swRegistrationRef.current = registration;
      const check = () => { void registration.update().catch(() => {}); };
      window.setInterval(check, UPDATE_CHECK_INTERVAL_MS);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") check();
      });
      window.addEventListener("online", check);
    },
  });
  const [remoteVersion, setRemoteVersion] = useState<string | null>(null);
  const versionUpdate = remoteVersion !== null;
  /* Kontrola nové verze (1.18.22): při startu, při návratu do
     popředí, po připojení k síti a průběžně každých 15 minut —
     bez zavírání karet a bez ruční kontroly. */
  useEffect(() => {
    if (typeof fetch !== "function") return;
    let alive = true;
    const check = () => {
      void checkVersionJsonInfo(fetch, APP_VERSION).then((info) => {
        if (alive && info) setRemoteVersion(info.version);
      });
    };
    check();
    const timer = window.setInterval(check, UPDATE_CHECK_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", check);
    window.addEventListener("focus", check);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", check);
      window.removeEventListener("focus", check);
    };
  }, []);
  /* QA-005: version.json hlásí novou verzi, ale SW ještě
     nečeká — stáhnout ho na pozadí (precache), ne reloadovat
     starou cache. Aktivace až s needRefresh na bezpečné
     obrazovce; při selhání stažení běží dál funkční verze. */
  useEffect(() => {
    if (remoteVersion && !needRefresh) {
      void swRegistrationRef.current?.update().catch(() => {});
    }
  }, [remoteVersion, needRefresh]);
  const updateAvailable = resolveUpdateAvailable(needRefresh, versionUpdate);
  const [updateDismissed, setUpdateDismissed] = useState(() => {
    try {
      return sessionStorage.getItem("mz-update-dismissed") === "1";
    } catch {
      return false;
    }
  });
  /* Automatický přechod zastavila pojistka (QA-005): rodič
     dostane banner a může aktualizovat ručně. */
  const [updateApplyBlocked, setUpdateApplyBlocked] = useState(false);
  /* Rozhodnutí o aktualizaci je níže, až po načtení nastavení. */
  const dismissUpdateBanner = () => {
    try {
      sessionStorage.setItem("mz-update-dismissed", "1");
    } catch {
      /* úložiště nedostupné — banner se prostě schová do příštího renderu */
    }
    setUpdateDismissed(true);
  };
  /* Profily dětí (1.5.0): při prvním spuštění se dosavadní nastavení
     převede na výchozí profil — nic se neztratí. */
  const [initialProfiles] = useState(() => {
    migrateLocalIds();
    const loaded = loadProfilesAndSettings();
    // QA-003: explicitní ?lang= má přednost před uloženým
    // jazykem a hned se uloží (drží po refreshi i offline).
    const language = resolveInitialLanguage(loaded.settings.language, urlLanguage);
    if (language !== loaded.settings.language) {
      const settings = { ...loaded.settings, language };
      try { saveSettings(settings); } catch { /* úložiště nedostupné */ }
      return { profiles: loaded.profiles, settings };
    }
    return loaded;
  });
  const [profiles, setProfiles] = useState<ProfilesState>(initialProfiles.profiles);
  const [settings, setSettings] = useState<Settings>(initialProfiles.settings);
  /* Vzdálené přepínače funkcí (1.19.0): server je autorita,
     admin funkce zapíná/vypíná všem. Start z cache (offline =
     poslední známý stav, bez cache bezpečné výchozí hodnoty),
     obnova při startu, návratu do popředí, připojení k síti a
     každých 15 minut jako automatické aktualizace. */
  const [featureFlags, setFeatureFlags] = useState(() => initialFeatureFlags(cachedFeatureFlags(), cachedControlFeatures()));
  // Klíče osobního odemčení přihlášeného admina (15. 12. 2026):
  // drží se jen v paměti (necachují se), heartbeat Controlu je
  // nesmí znovu zavřít. Obnovuje je každé načtení /api/features.
  const overrideKeysRef = useRef<FeatureFlagKey[]>([]);
  // Účinný extendedSync pro automatickou synchronizaci: getter
  // v initAutoSync čte vždy aktuální hodnotu (15. 12. 2026).
  const extendedSyncRef = useRef(false);
  useEffect(() => {
    extendedSyncRef.current = featureFlags.extendedSync;
  }, [featureFlags.extendedSync]);
  useEffect(() => {
    let alive = true;
    const apiBase = settings.ai?.apiBase ?? "";
    const refresh = () => {
      // Backend i Control (veřejné přepínače bez throttlingu):
      // funkce platí, jen když ji povolují oba (1.19.1). Klíče
      // osobního odemčení admina bere hodnotu z backendu,
      // Control je nezavře (15. 12. 2026).
      void Promise.all([fetchFeatureFlagsState(apiBase), fetchControlFeatures()]).then(
        ([{ flags, overrideKeys }, control]) => {
          if (!alive) return;
          overrideKeysRef.current = overrideKeys;
          const merged = mergeFeatureFlagsWithOverride(
            flags,
            control ?? cachedControlFeatures(),
            overrideKeys,
          );
          setFeatureFlags(merged);
          // Plná automatická synchronizace jen pro admin účet
          // s odemčeným sync + extendedSync (15. 12. 2026):
          // sama se zapne v režimu sloučení na každém zařízení,
          // kde je Jiří přihlášený; ruční vypnutí respektuje.
          void maybeEnableAdminAutoSync(apiBase, overrideKeys, merged, getKnownAccountEmail());
        },
      );
    };
    /* Synthesis Control (1.19.0): automatický bezplatný klíč
       instalace při startu a návratu online (služba na
       control.tatovacesta.cz), vedle /api/features
       a neblokující. Přepínače z Controlu mají přednost, jen když
       Control odpoví (nebo drží stav z posledního spojení mezi
       heartbeaty); když není nasazený (404/síť) nebo je vypnutý
       rodičem, chování je jako dosud. Země se sama neposílá —
       jen výslovná volba rodiče ze stránky Licence (lib/control). */
    const syncControl = () => {
      void activateOrHeartbeat().then((result) => {
        if (alive && result?.features) {
          setFeatureFlags((prev) =>
            mergeFeatureFlagsWithOverride(prev, result.features!, overrideKeysRef.current),
          );
        }
      });
    };
    refresh();
    syncControl();
    const timer = window.setInterval(refresh, UPDATE_CHECK_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") { refresh(); syncControl(); }
    };
    const onOnline = () => {
      refresh();
      syncControl();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [settings.ai?.apiBase]);
  /* Automatické aktualizace (1.18.22): výchozí zapnuté, rodič je
     může vypnout v Nastavení → Aktualizace. Přechod proběhne sám
     jen na bezpečné obrazovce; uprostřed hovoru, tréninku nebo
     omalovánky se odloží. Data v localStorage reload nemaže. */
  const updateOverlayOpen = Boolean(introOpen || introRevisit || guideOpen || pinScreen || tokenAction);
  const updateDecision = decideAutoUpdate({
    available: updateAvailable,
    autoEnabled: settings.autoUpdate ?? true,
    screenName: screen.name,
    dismissed: updateDismissed,
    // QA-005: nikdy nepřepínat pod PIN bránou/intrem/průvodcem/
    // resetem, i když je pod nimi domovská obrazovka.
    blocked: updateOverlayOpen,
    // QA-005 PWA: přechod jen s čekajícím SW (stažený precache),
    // samotné version.json reload staré cache nespouští.
    readyToApply: needRefresh,
  });
  const showUpdateBanner =
    updateDecision === "banner" ||
    (updateApplyBlocked && updateAvailable && !updateOverlayOpen && screen.name === "home");
  /* Aktualizace APK (1.20.0): jen v Android obalu. Vlastní
     versionCode z nativního bridge se porovná se serverovým
     /api/version (lokální version.json z APK se nepoužívá);
     nabídka jen s adresou /download a SHA-256 ze serverových
     metadat; nativní obal soubor ověří a instalaci potvrdí
     uživatel v systémovém instalátoru. Banner jen na domově. */
  const [apkUpdate, setApkUpdate] = useState<ApkUpdate | null>(null);
  const [apkUpdateDismissed, setApkUpdateDismissed] = useState(false);
  useEffect(() => {
    if (!isAndroidShell() || typeof fetch !== "function") return;
    const code = androidVersionCode();
    if (code === null) return;
    let alive = true;
    const check = () => {
      void checkApkUpdate(fetch, settings.ai?.apiBase ?? "", code).then((update) => {
        if (alive && update) setApkUpdate(update);
      });
    };
    check();
    const timer = window.setInterval(check, UPDATE_CHECK_INTERVAL_MS);
    window.addEventListener("online", check);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("online", check);
    };
  }, [settings.ai?.apiBase]);
  const updateApplyingRef = useRef(false);
  useEffect(() => {
    if (updateDecision !== "apply" || updateApplyingRef.current) return;
    // Pojistka proti smyčce a souběhu záložek (QA-005):
    // sdílený záznam v localStorage vázaný na cílovou verzi.
    // Když přechod na tutéž verzi právě proběhl (jiná záložka
    // nebo se nová verze nenačetla), automaticky se neopakuje
    // a rodič dostane banner pro ruční aktualizaci.
    const targetVersion = remoteVersion ?? "sw";
    try {
      const last = parseUpdateApplied(localStorage.getItem(UPDATE_APPLIED_KEY));
      if (!shouldApplyUpdateNow(last, targetVersion, Date.now())) {
        setUpdateApplyBlocked(true);
        return;
      }
      localStorage.setItem(
        UPDATE_APPLIED_KEY,
        JSON.stringify({ version: targetVersion, at: Date.now() }),
      );
    } catch { /* úložiště nedostupné — přechod i tak proběhne */ }
    updateApplyingRef.current = true;
    const t = window.setTimeout(() => {
      if (needRefresh) void updateServiceWorker(true); else window.location.reload();
    }, 800);
    return () => {
      window.clearTimeout(t);
      updateApplyingRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [updateDecision]);
  /* Pokrok per profil (1.5.0): dosavadní pokrok patří výchozímu profilu. */
  const [progressByProfile, setProgressByProfile] = useState<Record<string, Progress>>(loadProgressByProfile);
  const progress: Progress = progressByProfile[profiles.activeId] ?? {};
  const profile = activeProfile(profiles);
  /* Věková kategorie (Jiří 15. 12. 2026): při prvním spuštění se
     Sam zeptá, pro koho aplikace je, a nastaví režim, vzhled a tón.
     Stávající profily s režimem se znovu neptají. */
  const [ageCategoryOpen, setAgeCategoryOpen] = useState(() =>
    shouldAskAgeCategory(
      activeProfile(initialProfiles.profiles),
      hasAskedAgeCategory(),
      Boolean(accountDeepLink),
    ),
  );
  const chooseAgeCategory = (category: AgeCategory) => {
    const applied = applyAgeCategory(profile, settings, category);
    const nextProfiles: ProfilesState = {
      profiles: profiles.profiles.map((p) => (p.id === profile.id ? applied.profile : p)),
      activeId: profiles.activeId,
    };
    setProfiles(nextProfiles);
    saveProfiles(nextProfiles);
    setSettings(applied.settings);
    saveSettings(applied.settings);
    markAgeCategoryAsked();
    setAgeCategoryOpen(false);
  };
  const [customScenarios, setCustomScenarios] = useState<Scenario[]>(loadCustomScenarios);
  const [lastStars, setLastStars] = useState(0);
  /* Odznaky za odvahu (1.8.0): per profil, jen za trénink, ne za výkon. */
  const [badgesByProfile, setBadgesByProfile] = useState<Record<string, BadgeId[]>>(loadBadgesByProfile);
  const [newlyUnlocked, setNewlyUnlocked] = useState<BadgeId[]>([]);

  /* Přístupnost (1.15.4) a viditelné „Ukončit trénink" (1.18.18,
     P1 VIEW-036/108 z auditu 1.18.17): po změně obrazovky se fokus
     přesune na hlavní kontejner a stránka se posune na začátek —
     dřív po přechodu z číselníku na hovor zůstal scroll z číselníku
     a tlačítko Ukončit trénink bylo nad viditelnou oblastí.
     Výjimka: nápověda otevřená rovnou do sekce (návod na klíč)
     si svůj posun na sekci drží. Horní řádek hovoru/číselníku je
     navíc sticky (styles.css), takže Ukončit trénink zůstává
     vidět i při scrollu odpovědí. */
  const mainRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.title = `${SCREEN_TITLES[screen.name] ?? "Bezpečně se Samem"} — Bezpečně se Samem`;
    mainRef.current?.focus({ preventScroll: true });
    if (!(screen.name === "help" && screen.section)) {
      window.scrollTo(0, 0);
    }
  }, [screen]);

  /* Slovenština (1.18.7): překladová vrstva nad zobrazenými texty
     (lib/i18n). V češtině se nic nepřekládá. Při přepnutí zpět na
     češtinu se stránka načte znovu, aby se vrátily původní texty. */
  const prevLanguageRef = useRef(settings.language);
  useEffect(() => {
    if (prevLanguageRef.current === "sk" && settings.language !== "sk") {
      window.location.reload();
      return;
    }
    prevLanguageRef.current = settings.language;
    if (settings.language !== "sk") {
      document.documentElement.lang = "cs";
      return;
    }
    document.documentElement.lang = "sk";
    return applySlovakToDom(document.body);
  }, [settings.language, screen.name]);

  /* Klidný režim: třída na body vypne všechny animace/přechody (viz styles.css). */
  useEffect(() => {
    document.body.classList.toggle("calm", settings.calmMode ?? true);
  }, [settings.calmMode]);

  /* Vánoční vzhled: statické vločky + čepice na Samovi, bez animací.
     Výchozí zapnutý v prosinci, volba rodiče v nastavení Vzhled. */
  useEffect(() => {
    document.body.classList.toggle(
      "christmas",
      resolveChristmasTheme(settings.christmasTheme),
    );
  }, [settings.christmasTheme]);

  /* Hudba na pozadí (1.18.8): výchozí vypnutá, startuje až po první
     interakci uživatele a jen na běžných obrazovkách; při číselníku,
     hovoru a hodnocení se zastaví, při předčítání ztichne (lib/music).
     Během úvodu/průvodce/PINu nehraje. */
  const [userInteracted, setUserInteracted] = useState(false);
  useEffect(() => {
    const onInteract = () => {
      markUserInteracted();
      setUserInteracted(true);
    };
    window.addEventListener("pointerdown", onInteract);
    window.addEventListener("keydown", onInteract);
    return () => {
      window.removeEventListener("pointerdown", onInteract);
      window.removeEventListener("keydown", onInteract);
    };
  }, []);
  useEffect(() => {
    if (introOpen || introRevisit || guideOpen || pinScreen || tokenAction) {
      syncBackgroundMusic("landing", settings);
      return;
    }
    syncBackgroundMusic(screen.name, settings);
  }, [screen.name, settings, introOpen, introRevisit, guideOpen, pinScreen, tokenAction, userInteracted]);

  /* Anonymní statistiky (1.15.0, 1.18.21): každá návštěva se
     započítá anonymně při startu aplikace; unikátní otisk IP jen
     se souhlasem. Odeslání je best-effort a nikdy nehází. */
  useEffect(() => {
    void recordVisit();
  }, []);

  /* Synchronizace mezi zařízeními (1.18.22): opt-in, běží na
     pozadí jen pro přihlášeného rodiče; po sladění se stav
     aplikace znovu načte z lokálních dat. */
  useEffect(
    () => initAutoSync(settings.ai?.apiBase ?? "", () => extendedSyncRef.current),
    [settings.ai?.apiBase],
  );
  /* Trvalá fronta bezpečnostních událostí: neodeslané hlášení
     S2+ z klientské brány se odešle při startu, návratu online
     a návratu do popředí — jen s účtem, ověřeným e-mailem a
     souhlasem (ověřuje lib/serverAi při každém odeslání). */
  useEffect(
    () => initSafetyEventQueueFlush(settings.ai),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.ai?.apiBase, settings.ai?.serverConsent, settings.ai?.accountEmailVerified],
  );
  useEffect(() => {
    const reload = () => {
      const next = loadProfilesAndSettings();
      setProfiles(next.profiles);
      setSettings(next.settings);
      setProgressByProfile(loadProgressByProfile());
      setBadgesByProfile(loadBadgesByProfile());
      setCustomScenarios(loadCustomScenarios());
    };
    window.addEventListener(SYNC_APPLIED_EVENT, reload);
    return () => window.removeEventListener(SYNC_APPLIED_EVENT, reload);
  }, []);

  /* Motiv (1.6.0): data-theme + data-text-size na <html>, vlastní barvy
     jako inline proměnné. Motiv patří aktivnímu profilu a přepne se s ním.
     Při režimu „podle systému" se poslouchá změna systému. */
  useEffect(() => {
    const baseTheme = settings.theme ?? DEFAULT_THEME;
    const learningMode = profile.learningMode ?? (profile.audience === "adult" ? "adult" : "school");
    const moduleWorld = LEARNING_MODULES.find(
      (module) => module.id === (screen.name === "learning" ? activeLearningModuleId ?? screen.moduleId : null),
    )?.world;
    const world: ThematicWorldId | null =
      screen.name === "learning"
        ? thematicWorldFromModuleWorld(moduleWorld) ?? "bezpecnost-a-pomoc"
        : screen.name === "home" || screen.name === "train" || screen.name === "dial" ||
            screen.name === "call" || screen.name === "freeCall" || screen.name === "whichNumber" ||
            screen.name === "spotDanger"
          ? "bezpecnost-a-pomoc"
          : screen.name === "linkaBezpeci"
            ? "komunikace-a-porozumeni"
            : screen.name === "socialStories" || screen.name === "socialDetail"
              ? "emoce-vztahy-a-hranice"
              : screen.name === "crisisCard" || screen.name === "address"
                ? "domov-a-samostatnost"
                : screen.name === "decisionStories" || screen.name === "decisionDetail"
                  ? "venku-doprava-a-priroda"
                  : screen.name === "badges"
                    ? "poznani"
                    : screen.name === "songs" || screen.name === "coloring"
                      ? "tvoreni-pohyb-a-zdravi"
                      : null;
    const theme = resolveThematicTheme(baseTheme, world, learningMode);
    document.documentElement.dataset.learningMode = learningMode;
    if (world && baseTheme.autoThematic !== false && !baseTheme.custom) {
      document.documentElement.dataset.learningWorld = world;
    } else {
      delete document.documentElement.dataset.learningWorld;
    }
    applyTheme(document.documentElement, theme);
    if (theme.mode !== "system" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme(document.documentElement, theme);
    if (typeof mq.addEventListener === "function") mq.addEventListener("change", onChange);
    return () => {
      if (typeof mq.removeEventListener === "function") mq.removeEventListener("change", onChange);
    };
  }, [settings.theme, screen, profile.learningMode, profile.audience, activeLearningModuleId]);

  /** Aktivní krok pro StepsBar: číselník = 1, hovor = 2, hodnocení = 3.
      Jinde se StepsBar vůbec nevykresluje (2. průchod auditu, bod 2e) —
      dřív byl nahoře na každé obrazovce i s active 0 (landing, info,
      profily, PIN). Volný hovor je taky hovor (2). */
  const activeStep: 0 | 1 | 2 | 3 =
    screen.name === "dial" ? 1 : screen.name === "call" || screen.name === "freeCall" ? 2 : screen.name === "score" ? 3 : 0;

  /** Vestavěné + vlastní situace, stejně jako v Android aplikaci. */
  const allScenarios = [...SCENARIOS, ...customScenarios];

  const goHome = () => {
    stopVoice();
    setScreen({ name: "home" });
  };

  /** Volba vstupní cesty z landingu (1.13.0) — volba se zapamatuje. */
  const chooseWeb = () => {
    stopVoice();
    saveEntryChoice("web");
    setScreen({ name: "home" });
  };
  const choosePwa = () => {
    stopVoice();
    saveEntryChoice("pwa");
    setScreen({ name: "installPwa" });
  };
  const chooseApk = () => {
    stopVoice();
    saveEntryChoice("apk");
    setScreen({ name: "downloadApk" });
  };

  /**
   * Spodní navigace (1.12.0): která záložka je aktivní podle obrazovky.
   * Trénink = domov (landing z návrhu) + seznam situací + číselník +
   * hovor + hodnocení; Profily = profily,
   * editor profilu a přehled pro rodiče; Více = všechno ostatní.
   * Odznaky (badges) jsou od 1.18.4 v Tréninku — výslovná větev níže,
   * ne pod Profily ani pod Více.
   */
  const navTab: NavTab =
    screen.name === "crisisCard"
      ? "crisisCard"
      : screen.name === "badges"
        ? "training"
        : screen.name === "profiles" || screen.name === "profileEditor"
        ? "profiles"
        : screen.name === "more" ||
            screen.name === "settings" ||
                        screen.name === "custom" ||
            screen.name === "customEditor" ||
            screen.name === "downloadApk" ||
            screen.name === "support" ||
            screen.name === "stats" ||
            screen.name === "feedback" ||
            screen.name === "contact" ||
            screen.name === "parents" ||
            screen.name === "help" ||
            screen.name === "terms" ||
            screen.name === "changelog"
          ? "more"
          : "training";
  /**
   * Menu během tréninku (1.18.2, E7): spodní navigace se během
   * číselníku a hovoru neschovává úplně ani neukazuje celé — je
   * schovaná pod ikonou menu (hamburger). Otevřená navigace se
   * po odchodu z tréninku zase schová.
   */
  const [trainingNavOpen, setTrainingNavOpen] = useState(false);
  useEffect(() => {
    setTrainingNavOpen(false);
  }, [screen.name]);
  /* Escape menu (P3): Escape zavírá jen nejvyšší otevřenou vrstvu
     (lib/escapeMenu), nikdy nevypíná trénink ani nemaže data.
     Zavírací akce = stejné jako tlačítka Zavřít/Zpět/Později.
     Intro prvního spuštění (introOpen) se Escapem nepřeskakuje,
     stejně jako systémovým zpět; cookie lišta se neregistruje,
     Escape nesmí rozhodnout o souhlasu. Focus se vrací na
     vyvolávající prvek, u celoobrazovkových vrstev na obsah. */
  const trainingNavToggleRef = useRef<HTMLButtonElement>(null);
  const focusMain = () => mainRef.current as unknown as HTMLElement | null;
  useEscapeLayer(trainingNavOpen, () => setTrainingNavOpen(false), () => trainingNavToggleRef.current);
  useEscapeLayer(guideOpen, () => setGuideOpen(false), focusMain);
  useEscapeLayer(introRevisit, () => setIntroRevisit(false), focusMain);
  useEscapeLayer(Boolean(pinScreen), () => { clearPendingAccountDeepLink(); setPinScreen(null); }, focusMain);
  useEscapeLayer(Boolean(tokenAction), () => {
    clearPendingResetToken();
    clearPendingVerifyToken();
    setTokenAction(null);
  }, focusMain);
  /* Věková kategorie: Escape jen zavře, NEoznačí dotaz jako
     zodpovězený (to dělá jen tlačítko Přeskočit). */
  useEscapeLayer(ageCategoryOpen && !introOpen && !introRevisit, () => setAgeCategoryOpen(false), focusMain);
  useEscapeLayer(showUpdateBanner, dismissUpdateBanner);
  useEscapeLayer(
    Boolean(apkUpdate && !apkUpdateDismissed && screen.name === "home" && !updateOverlayOpen),
    () => setApkUpdateDismissed(true),
  );
  const inTraining =
    screen.name === "dial" || screen.name === "call" || screen.name === "freeCall";
  /* Kompaktní měřítko (1.18.19): rodičovská část a informační
     obrazovky pro rodiče dostanou .wrap-compact (velikost prvků
     podle posuvníku velikosti prvků). Dětský trénink, scénáře, číselník, hovor,
     hodnocení, výuka, písničky, vybarvování, tahák a domov třídu
     nemají — tam zůstávají velká tlačítka a text dítěte. */
  const compactScreen =
    screen.name === "more" ||
    screen.name === "settings" ||
    screen.name === "help" ||
    screen.name === "terms" ||
    screen.name === "changelog" ||
    screen.name === "parents" ||
    screen.name === "support" ||
    screen.name === "stats" ||
    screen.name === "feedback" ||
    screen.name === "contact" ||
    screen.name === "downloadApk" ||
    screen.name === "installPwa" ||
    screen.name === "custom" ||
    screen.name === "customEditor" ||
    screen.name === "profileEditor" ||
    (screen.name === "profiles" && screen.mode === "parent");
  const showTrainingNavToggle =
    !introOpen && !introRevisit && !pinScreen && inTraining;
  /* Navigace je schovaná jen během číselníku a hovoru — tam by odvedla
     pozornost od tréninku; je schovaná pod ikonou menu (hamburger,
     1.18.2 E7), ze které se dá otevřít. Stejně je schovaná během
     volného hovoru (1.15.6) — odchází se přes „Ukončit hovor". Stejně
     je schovaná na landingu a na návodu k instalaci PWA (1.13.0) —
     to je vstup, ne trénink; navTab pro ně proto nemá záložku. */
  const showNav =
    !introOpen &&
    !introRevisit &&
    !pinScreen &&
    screen.name !== "dial" &&
    screen.name !== "call" &&
    screen.name !== "freeCall" &&
    screen.name !== "score" &&
    screen.name !== "landing" &&
    screen.name !== "installPwa";
  /**
   * Vstup k citlivým věcem pro rodiče: za PINem je jen to, co je
   * potřeba chránit (účet, správa profilů, záznamy, vlastní
   * situace, AI, adresa a tahák, soukromí a data, podpora
   * s platebními údaji). Více, hub Nastavení, běžné nastavení,
   * nápověda, aktualizace vč. instalace a přehledy bez citlivých
   * údajů jdou bez PINu (pravidlo PIN bran 17.–18. 12. 2026).
   * Bez nastaveného PINu = nastavení PINu při prvním vstupu
   * k citlivé věci; s PINem = odemčení na tuhle relaci.
   */
  const goParent = (target: Screen) => {
    stopVoice();
    if (!isPinSet()) {
      setPinScreen({ mode: "setup", pending: target });
      return;
    }
    if (!isSessionUnlocked()) {
      setPinScreen({ mode: "unlock", pending: target });
      return;
    }
    setScreen(target);
  };
  /* Přímý odkaz do Účtu rodiče (1.18.13 ?ucet=1, 1.18.16
     ?reset=<token>, 1.18.17 #overeni=<token> a oprava P1-2):
     parametry i fragment se z adresy hned uklidí (tokeny do
     sessionStorage,
     přežijí PIN), ať se při obnovení neotevírají znovu a token
     nezůstane v historii. PIN obrazovka už běží z initializeru
     výše — tady se jen uklízí adresa a ukládají tokeny; kdyby
     PIN mezitím zmizel (odchod zpět), účet se nabídne znovu. */
  const accountDeepLinkDone = useRef(false);
  useEffect(() => {
    if (accountDeepLinkDone.current) return;
    accountDeepLinkDone.current = true;
    try {
      const params = new URLSearchParams(window.location.search);
      // Uklidit i neplatné ?ucet=0 / ?lang=xx a platné ?lang=sk
      // (QA-003/004), ostatní parametry (UTM) zůstávají.
      const hasDeepParams =
        params.has("ucet") || params.has("reset") || params.has("lang") ||
        window.location.hash === "#ucet" || window.location.hash.startsWith("#overeni=");
      if (!accountDeepLink && !urlLanguage && !hasDeepParams) return;
      params.delete("ucet");
      params.delete("reset");
      params.delete("lang");
      const query = params.toString();
      // replaceState bez hashe uklidí i fragment #overeni=<token>,
      // aby token nezůstal v adrese ani v historii prohlížeče.
      window.history.replaceState(null, "", window.location.pathname + (query ? `?${query}` : ""));
      if (accountDeepLink?.resetToken) savePendingResetToken(accountDeepLink.resetToken);
      if (accountDeepLink?.verifyToken) savePendingVerifyToken(accountDeepLink.verifyToken);
      if (accountDeepLink || urlLanguage) saveEntryChoice("web");
    } catch {
      /* neplatná adresa — aplikace běží dál jako obvykle */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* Historie pro systémové zpět (1.18.18): zakládá se až tady,
     po úklidu deep link adresy výše — replaceState proto nese
     už vyčištěné URL bez tokenů a stav jen počáteční obrazovku.
     Zpět přes rodičovskou obrazovku bez odemčené relace znovu
     nabídne PIN (stejná brána jako goParent), cizí záznam nechá
     aplikaci doma; přes otevřené intro/průvodce/PIN zpět nejdřív
     zavře jen tu vrstvu (první spuštění intra přeskočit nejde). */
  useEffect(() => {
    try {
      window.history.replaceState(
        historyEntryFor(screenRef.current),
        "",
        window.location.pathname + window.location.search + window.location.hash,
      );
      historyReadyRef.current = true;
    } catch {
      /* historie nedostupná — aplikace běží dál bez ní */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      stopVoice();
      if (introOpen || introRevisit || guideOpen || pinScreen || tokenAction) {
        const overlay = tokenAction
          ? "token"
          : introRevisit
            ? "intro"
            : guideOpen
              ? "guide"
              : pinScreen
                ? "pin"
                : null;
        if (overlay === "token") {
          clearPendingResetToken();
          clearPendingVerifyToken();
          setTokenAction(null);
        } else if (overlay === "intro") setIntroRevisit(false);
        else if (overlay === "guide") setGuideOpen(false);
        else if (overlay === "pin") { clearPendingAccountDeepLink(); setPinScreen(null); }
        /* introOpen (první spuštění) se zpět nepřeskakuje. */
        pushHistory(screenRef.current);
        return;
      }
      const action = resolvePopState(event.state, isSessionUnlocked());
      if (action.kind === "restore") {
        screenRef.current = action.screen;
        setScreenRaw(action.screen);
        return;
      }
      if (action.kind === "pin") {
        const home: Screen = { name: "home" };
        screenRef.current = home;
        setScreenRaw(home);
        try {
          window.history.replaceState(
            historyEntryFor(home),
            "",
            window.location.pathname + window.location.search + window.location.hash,
          );
        } catch {
          /* historie nedostupná */
        }
        setPinScreen({
          mode: isPinSet() ? "unlock" : "setup",
          pending: action.screen,
        });
        return;
      }
      const home: Screen = { name: "home" };
      screenRef.current = home;
      setScreenRaw(home);
      pushHistory(home);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introOpen, introRevisit, guideOpen, pinScreen, tokenAction]);
  /* Otevření intra/průvodce/PINu taky začíná nahoře (1.18.18). */
  useEffect(() => {
    if (introOpen || introRevisit || guideOpen || pinScreen || tokenAction) window.scrollTo(0, 0);
  }, [introOpen, introRevisit, guideOpen, pinScreen, tokenAction]);
  const handleTab = (tab: NavTab) => {
    stopVoice();
    if (tab === "training") setScreen({ name: "home" });
    else if (tab === "crisisCard") setScreen({ name: "crisisCard", returnTo: { name: "home" } });
    else if (tab === "profiles") setScreen({ name: "profiles", mode: "child" });
    else setScreen({ name: "more" });
  };

  const handleSaveSettings = (next: Settings) => {
    // Údaje dítěte patří aktivnímu profilu, globální nastavení zařízení
    // (předčítání, klidný režim, AI, STT, piktogramy) do mz_settings.
    // Uložení adresy nikdy nevytvoří druhý profil (1.18.9, P1 z auditu).
    const nextProfiles = upsertSettingsIntoProfiles(profiles, next);
    setProfiles(nextProfiles);
    saveProfiles(nextProfiles);
    setSettings(next);
    saveSettings(next);
    setSavedNotice(true);
  };

  /**
   * Změna nastavení z hovoru (1.18.2) — přepínač hlasu dispečera.
   * Stejné uložení jako handleSaveSettings, ale BEZ návratu domů:
   * hovor běží dál.
   */
  const handleSettingsChange = (next: Settings) => {
    const nextProfiles = upsertSettingsIntoProfiles(profiles, next);
    setProfiles(nextProfiles);
    saveProfiles(nextProfiles);
    setSettings(next);
    saveSettings(next);
  };

  /** Uložení profilu z editoru (nový i upravený). Nový profil se hned aktivuje. */
  const handleSaveProfile = (saved: ChildProfile) => {
    const exists = profiles.profiles.some((p) => p.id === saved.id);
    const nextProfiles: ProfilesState = {
      profiles: exists
        ? profiles.profiles.map((p) => (p.id === saved.id ? saved : p))
        : [...profiles.profiles, saved],
      activeId: saved.id,
    };
    setProfiles(nextProfiles);
    saveProfiles(nextProfiles);
    setSettings(profileToSettings(saved, settings));
    setScreen({ name: "profiles", mode: "parent" });
  };

  /** Přepnutí aktivního profilu — nastavení i pokrok se přepnou s ním. */
  const handleActivateProfile = (id: string) => {
    const next = profiles.profiles.find((p) => p.id === id);
    if (!next) return;
    const nextProfiles: ProfilesState = { ...profiles, activeId: id };
    setProfiles(nextProfiles);
    saveProfiles(nextProfiles);
    setSettings(profileToSettings(next, settings));
    goHome();
  };

  /** Smazání profilu i s jeho pokrokem. Poslední profil smazat nejde. */
  const handleDeleteProfile = (id: string) => {
    if (profiles.profiles.length <= 1) return;
    const deleted = profiles.profiles.find((p) => p.id === id);
    if (deleted) markRecordDeleted("profiles", deleted);
    const remaining = profiles.profiles.filter((p) => p.id !== id);
    const nextActive = id === profiles.activeId ? remaining[0] : profile;
    const nextProfiles: ProfilesState = { profiles: remaining, activeId: nextActive.id };
    setProfiles(nextProfiles);
    saveProfiles(nextProfiles);
    const nextProgress = { ...progressByProfile };
    delete nextProgress[id];
    setProgressByProfile(nextProgress);
    saveProgressByProfile(nextProgress);
    // S profilem se smažou i jeho odznaky.
    const nextBadges = { ...badgesByProfile };
    delete nextBadges[id];
    setBadgesByProfile(nextBadges);
    saveBadgesByProfile(nextBadges);
    setSettings(profileToSettings(nextActive, settings));
  };

  const handleSaveCustom = (scenario: Scenario) => {
    const next = customScenarios.some((s) => s.id === scenario.id)
      ? customScenarios.map((s) => (s.id === scenario.id ? scenario : s))
      : [...customScenarios, scenario];
    setCustomScenarios(next);
    saveCustomScenarios(next);
    setScreen({ name: "custom" });
  };

  const handleDeleteCustom = (scenario: Scenario) => {
    markRecordDeleted("custom_scenarios", scenario);
    const next = customScenarios.filter((s) => s.id !== scenario.id);
    setCustomScenarios(next);
    saveCustomScenarios(next);
  };

  /** Po ukončení hovoru spočítá hvězdičky a dovednosti, uloží pokrok, vyhodnotí odznaky a ukáže hodnocení. */
  const handleFinishCall = (scenario: Scenario, results: StepResult[], usedRescue: boolean, wrongNumberAttempts = 0) => {
    stopVoice();
    // Špatné číslo před správným je jedna chyba hodnocení
    // (QA C-20261214-03, FAIL-3): bez ní by odznak „Bez chyby"
    // i 3 hvězdičky lhali. Víc pokusů se netrestá víckrát.
    const badCount =
      results.filter((r) => !r.ok).length + (wrongNumberAttempts > 0 ? 1 : 0);
    const stars = badCount === 0 ? 3 : badCount === 1 ? 2 : 1;
    setLastStars(stars);
    const prev = progress[scenario.id] ?? { stars: 0, count: 0, skills: {} };
    // Dovednosti: zvládnuté v tomto hovoru se přičtou; dokončení hovoru = nezavěsil první.
    const nextSkills = { ...prev.skills };
    for (const r of results) {
      if (r.ok && r.skill) nextSkills[r.skill] = (nextSkills[r.skill] ?? 0) + 1;
    }
    nextSkills["nezavesil-prvni"] = (nextSkills["nezavesil-prvni"] ?? 0) + 1;
    // Pokrok se ukládá per profil (1.5.0) — každé dítě má svůj.
    const nextProfileProgress = {
      ...progress,
      [scenario.id]: { stars: Math.max(prev.stars, stars), count: prev.count + 1, skills: nextSkills },
    };
    const nextByProfile = { ...progressByProfile, [profile.id]: nextProfileProgress };
    setProgressByProfile(nextByProfile);
    saveProgressByProfile(nextByProfile);
    // Odznaky za odvahu (1.8.0): vyhodnotí se z pokroku PO tomto hovoru.
    const currentBadges = badgesByProfile[profile.id] ?? [];
    const newly = evaluateBadges(nextProfileProgress, currentBadges, {
      badCount,
      usedRescue,
      builtInIds: SCENARIOS.map((s) => s.id),
    });
    if (newly.length > 0) {
      const nextBadges = { ...badgesByProfile, [profile.id]: [...currentBadges, ...newly] };
      setBadgesByProfile(nextBadges);
      saveBadgesByProfile(nextBadges);
    }
    setNewlyUnlocked(newly);
    void recordTrainingCompleted(scenario.id);
    setScreen({ name: "score", scenario, results, newlyUnlocked: newly, wrongNumberAttempts });
  };

  /** Kvíz na adresu bez chyby = odznak „Zná svou adresu" (1.8.0). */
  const handleQuizPerfect = () => {
    const current = badgesByProfile[profile.id] ?? [];
    const next = grantBadge(current, "knows-address");
    if (!next) return;
    const nextBadges = { ...badgesByProfile, [profile.id]: next };
    setBadgesByProfile(nextBadges);
    saveBadgesByProfile(nextBadges);
  };

  if (tokenAction) {
    const kind = tokenAction.resetToken ? "reset" : "verify";
    const token = tokenAction.resetToken ?? tokenAction.verifyToken ?? "";
    return (
      <main className="wrap wrap-compact" ref={mainRef} tabIndex={-1}>
        <Suspense fallback={<ScreenLoading language={settings.language} />}>
        <AccountTokenScreen
          kind={kind}
          token={token}
          apiBase={settings.ai?.apiBase ?? ""}
          onDone={() => {
            // Oba tokeny v jednom odkazu: po resetu ještě ověření.
            if (kind === "reset" && tokenAction.verifyToken) {
              setTokenAction({ resetToken: null, verifyToken: tokenAction.verifyToken });
              return;
            }
            setTokenAction(null);
            setScreen({ name: "home" });
          }}
        />
        </Suspense>
      </main>
    );
  }
  if (introOpen || introRevisit) {
    return (
      <main className="wrap wrap-compact" ref={mainRef} tabIndex={-1}>
        <IntroScreen
          mode={introRevisit ? "revisit" : "firstRun"}
          onDone={() => {
            if (!introRevisit) {
              acknowledgeIntro();
              /* Průvodce (1.18.3): jen jednou, hned po úvodní
                 obrazovce při prvním spuštění. */
              if (shouldOfferGuide() && shouldOfferGuideOnLoad(accountDeepLink)) {
                markGuideOffered();
                setGuideOpen(true);
              }
            }
            setIntroOpen(false);
            setIntroRevisit(false);
          }}
        />
      </main>
    );
  }
  if (ageCategoryOpen && !introOpen && !introRevisit) {
    return (
      <main className="wrap wrap-compact" ref={mainRef} tabIndex={-1}>
        <AgeCategoryScreen
          language={settings.language ?? "cs"}
          current={ageCategoryOfProfile(profile)}
          onChoose={chooseAgeCategory}
          onSkip={() => {
            markAgeCategoryAsked();
            setAgeCategoryOpen(false);
          }}
        />
      </main>
    );
  }
  if (pinScreen) {
    return (
      <main className="wrap wrap-compact" ref={mainRef} tabIndex={-1}>
        <ParentPinScreen
          mode={pinScreen.mode}
          apiBase={settings.ai?.apiBase ?? ""}
          onSuccess={() => {
            const target = pinScreen.pending;
            clearPendingAccountDeepLink();
            setPinScreen(null);
            setScreen(target);
          }}
          onBack={() => { clearPendingAccountDeepLink(); setPinScreen(null); }}
        />
      </main>
    );
  }

  if (guideOpen) {
    return (
      <main className="wrap wrap-compact" ref={mainRef} tabIndex={-1}>
        <Suspense fallback={<ScreenLoading language={settings.language} />}>
        <ParentsGuide
          onClose={() => setGuideOpen(false)}
          onFinish={() => {
            markGuideDone();
            setGuideOpen(false);
          }}
          onGoTo={(target: GuideTarget) => {
            /* Z kroku rovnou na místo v nastavení. Běžné cíle
               (Zvuk a hovor, Vzhled a barvy) jsou bez PINu jako
               všude jinde; citlivé cíle jdou přes PINovou bránu
               (revize PIN bran 17. 12. 2026, oprava 1.20.8).
               Čekající reset/ověření z e-mailového odkazu krok
               průvodce nepřepíše (1.18.17, P1-2): vede do Účtu
               rodiče (Synthesis ID), kde se reset/ověření dokončí. */
            setGuideOpen(false);
            const destination: Screen =
              target === "profiles"
                ? { name: "profiles", mode: "parent" }
                : target === "pin"
                  ? { name: "settings" }
                  : target === "address"
                    ? { name: "settings", section: "address" }
                    : target === "ai"
                      ? { name: "settings", section: "ai" }
                      : target === "sound"
                        ? { name: "settings", section: "sound" }
                        : target === "appearance"
                          ? { name: "settings", section: "appearance" }
                          : { name: "settings", section: "privacy" };
            const hasPendingAccountToken =
              peekPendingResetToken() !== null || peekPendingVerifyToken() !== null;
            if (hasPendingAccountToken) {
              // Reset/ověření z e-mailu i přihlášení jsou bez
              // PINu (1.20.9) — rovnou do Účtu rodiče.
              setScreen(
                resolveGuideNavigation(hasPendingAccountToken, destination, {
                  name: "settings",
                  section: "account",
                }),
              );
              return;
            }
            if (target === "sound" || target === "appearance") {
              setScreen(destination);
              return;
            }
            goParent(destination);
          }}
        />
        </Suspense>
      </main>
    );
  }
  return (
    <>
    <a className="skip-link" href="#obsah-aplikace">Přeskočit na obsah</a>
    <main id="obsah-aplikace" aria-label={SCREEN_TITLES[screen.name] ?? "Obsah"} className={`wrap${inTraining || screen.name === "score" ? " wrap-training" : ""}${compactScreen ? " wrap-compact" : ""}`} ref={mainRef} tabIndex={-1}>
      <Suspense fallback={<ScreenLoading language={settings.language} />}>
      {savedNotice && (
        <div className="saved-toast" role="status">Uloženo ✓</div>
      )}
      {showUpdateBanner && (
        <div className="card update-banner" role="status">
          <p>Nová verze je připravená. Aktualizovat?</p>
          <div className="update-banner-actions">
            <button
              type="button"
              className="btn blue small"
              onClick={() => {
                if (needRefresh) void updateServiceWorker(true);
                else window.location.reload();
              }}
            >
              Aktualizovat teď
            </button>
            <button
              type="button"
              className="btn ghost small"
              onClick={dismissUpdateBanner}
            >
              Později
            </button>
          </div>
        </div>
      )}
      {apkUpdate && !apkUpdateDismissed && screen.name === "home" && !updateOverlayOpen && (
        <div className="card update-banner" role="status">
          <p>
            Je připravená nová verze Android aplikace {apkUpdate.version}.
            Aktualizaci najdete ve Více → Nastavení → Aplikace →
            Aktualizace.
          </p>
          <div className="update-banner-actions">
            <button
              type="button"
              className="btn ghost small"
              onClick={() => setApkUpdateDismissed(true)}
            >
              Později
            </button>
          </div>
        </div>
      )}
      {/* Mini přehrávač hudby (1.18.8) — jen když si člověk hudbu
          pustil; na číselníku/hovoru/hodnocení se neukazuje. */}
      <MiniPlayer screenName={screen.name} />
      {/* Cookies lišta (1.18.11) — jen dokud rodič nerozhodne;
          volba se promítne do nastavení unikátního připojení. */}
      <CookieBanner
        language={settings.language}
        onChoice={(accepted) => {
          const next = { ...settings, statsEnabled: accepted };
          setSettings(next);
          saveSettings(next);
        }}
      />
      {/* Ukazatel kroků jen v průběhu tréninku (číselník, volný
          hovor, hodnocení) — na ostatních obrazovkách nepatří (2e).
          Hovor scénáře (varianta B „Bublina", 1.18.24) má vlastní
          krok a tečky pokroku dole, StepsBar nad ním by duplikoval
          a bránil zobrazení bez posouvání na mobilu. */}
      {(screen.name === "dial" || screen.name === "freeCall" || screen.name === "score") && (
        <StepsBar active={activeStep} />
      )}
      {screen.name === "landing" && (
        <LandingScreen
          onWeb={chooseWeb}
          onPwa={choosePwa}
          onApk={chooseApk}
          onSupport={() => goParent({ name: "support" })}
          onAiSettings={() => {
            saveEntryChoice("web");
            goParent({ name: "settings", section: "ai" });
          }}
          onTerms={() => setScreen({ name: "terms" })}
          onPrivacy={() => setScreen({ name: "help", section: "privacy" })}
          onParents={() => {
            saveEntryChoice("web");
            goParent({ name: "parents" });
          }}
        />
      )}
      {screen.name === "installPwa" && (
        <InstallPwaScreen
          onBack={() => setScreen({ name: "landing" })}
          onWeb={chooseWeb}
        />
      )}
      {screen.name === "home" && (
        <HomeScreen
          profileId={profile.id}
          profileName={profile.name}
          learningMode={profile.learningMode ?? (profile.audience === "adult" ? "adult" : "school")}
          language={settings.language ?? "cs"}
          onTrain={() => setScreen({ name: "train" })}
          onCrisisCard={() => setScreen({ name: "crisisCard", returnTo: { name: "home" } })}
          onBadges={() => setScreen({ name: "badges" })}
          aiReady={canStartFreeCall(settings.ai)}
          freeCallEnabled={featureFlags.freeCall}
          aiHint={aiSetupHint(settings.ai)}
          onFreeCall={() => setScreen({ name: "freeCall" })}
          onAiSettings={() => goParent({ name: "settings", section: "ai" })}
          onSongs={() => setScreen({ name: "songs" })}
          onColoring={() => setScreen({ name: "coloring", returnTo: "home" })}
          onAccount={() => setScreen({ name: "settings", section: "account" })}
          onMore={() => setScreen({ name: "more" })}
          onAddress={() => setScreen({ name: "address" })}
          onSpotDanger={() => setScreen({ name: "spotDanger" })}
          onDecisionStories={() => setScreen({ name: "decisionStories" })}
          onSocialStories={() => setScreen({ name: "socialStories" })}
          onWhichNumber={() => setScreen({ name: "whichNumber" })}
          onLinkaBezpeci={() => setScreen({ name: "linkaBezpeci" })}
          onProfiles={() => goParent({ name: "profiles", mode: "parent" })}
          onLearning={(moduleId, activityId) => setScreen({ name: "learning", moduleId, activityId })}
        />
      )}
      {screen.name === "train" && (
        <ScenarioList
          scenarios={allScenarios}
          progress={progress}
          profile={profile}
          onSelect={(scenario) => setScreen({ name: "dial", scenario })}
          onRandom={() =>
            setScreen({
              name: "dial",
              scenario: SCENARIOS[Math.floor(Math.random() * SCENARIOS.length)],
            })
          }
        />
      )}
      {screen.name === "coloring" && (
        <ColoringScreen onBack={() => setScreen({ name: screen.returnTo ?? "train" })} />
      )}
      {screen.name === "songs" && (
        <SongsScreen
          onBack={() => setScreen({ name: screen.returnTo ?? "home" })}
          volume={settings.musicVolume}
          language={settings.language}
          onVolumeChange={(musicVolume) => handleSettingsChange({ ...settings, musicVolume })}
        />
      )}
      {screen.name === "whichNumber" && (
        <WhichNumberScreen
          settings={settings}
          scenarios={SCENARIOS}
          onSelect={(scenario) => setScreen({ name: "dial", scenario })}
          onBack={() => setScreen({ name: "train" })}
        />
      )}
      {screen.name === "linkaBezpeci" && (
        <LinkaBezpeciScreen settings={settings} onBack={() => setScreen({ name: "train" })} />
      )}
      {screen.name === "more" && (
        <MoreScreen
          accountStatus={getSessionToken() ? "Přihlášeno" : "Nepřihlášeno"}
          accountDetail={
            getSessionToken()
              ? (isSessionUnlocked() ? `${getKnownAccountEmail() ?? ""}${settings.ai?.accountEmailVerified ? " · e-mail ověřený" : ""}`.replace(/^ · /, "") : "Správa účtu za PINem rodiče")
              : "Přihlášení bez PINu, trénink funguje i bez účtu"
          }
          profileCount={profiles.profiles.length}
          languageLabel={settings.language === "sk" ? "Slovenčina" : "Čeština"}
          schemeLabel={(() => {
            const scheme = colorSchemeById(settings.theme?.colorScheme);
            if (!scheme) return settings.language === "sk" ? "Pôvodná zelená" : "Původní zelená";
            return settings.language === "sk" ? scheme.labelSk : scheme.label;
          })()}
          aiEnabled={canStartFreeCall(settings.ai)}
          onAccount={() => setScreen({ name: "settings", section: "account" })}
          onProfiles={() => goParent({ name: "profiles", mode: "parent" })}
          onParents={() => goParent({ name: "parents" })}
          onCallLogs={() => goParent({ name: "callLogs" })}
          onCustom={() => goParent({ name: "custom" })}
          onSettings={() => setScreen({ name: "settings" })}
          onHelp={() => setScreen({ name: "help" })}
          onLinkaBezpeci={() => setScreen({ name: "linkaBezpeci" })}
          onTerms={() => setScreen({ name: "terms" })}
          onChangelog={() => setScreen({ name: "changelog" })}
          onSupport={() => goParent({ name: "support" })}
          onFeedback={() => setScreen({ name: "feedback" })}
          feedbackEnabled={featureFlags.feedback}
          onStats={() => setScreen({ name: "stats" })}
          onContact={() => setScreen({ name: "contact" })}
          onLanding={() => setScreen({ name: "landing" })}
          onSongs={() => setScreen({ name: "songs", returnTo: "more" })}
          onColoring={() => setScreen({ name: "coloring", returnTo: "more" })}
          onBadges={() => setScreen({ name: "badges" })}
        />
      )}
      {screen.name === "profiles" && (
        <ProfilesScreen
          profiles={profiles}
          onActivate={handleActivateProfile}
          onEdit={(p) => setScreen({ name: "profileEditor", existing: p })}
          onCreate={() => setScreen({ name: "profileEditor", existing: null })}
          onDelete={handleDeleteProfile}
          onBack={screen.mode !== "child" ? () => setScreen({ name: "more" }) : goHome}
          parentMode={screen.mode !== "child"}
          progress={progress}
          scenarios={allScenarios}
          onBadges={() => setScreen({ name: "badges" })}
        />
      )}
      {screen.name === "profileEditor" && (
        <ProfileEditor
          existing={screen.existing}
          onSave={handleSaveProfile}
          onBack={() => setScreen({ name: "profiles", mode: "parent" })}
        />
      )}
      {screen.name === "badges" && (
        <BadgesScreen
          unlocked={badgesByProfile[profiles.activeId] ?? []}
          onBack={goHome}
        />
      )}
      {screen.name === "crisisCard" && (
        <CrisisCardScreen
          settings={profileToSettings(profile, settings)}
          onBack={() => setScreen(screen.returnTo)}
          onPractice={() => setScreen({ name: "address" })}
        />
      )}
      {screen.name === "parents" && (
        <ParentsScreen
          scenarios={allScenarios}
          progress={progress}
          profileName={profile.name}
          onBack={goHome}
          onSettings={() => setScreen({ name: "settings" })}
          onCrisisCard={() => setScreen({ name: "crisisCard", returnTo: { name: "parents" } })}
        />
      )}
      {screen.name === "downloadApk" && <DownloadApkScreen onBack={goHome} language={settings.language ?? "cs"} />}
      {screen.name === "support" && <SupportScreen onBack={goHome} />}
      {screen.name === "stats" && <StatsScreen onBack={() => setScreen({ name: "more" })} />}
      {screen.name === "callLogs" && <CallLogsScreen onBack={() => setScreen({ name: "more" })} />}
      {screen.name === "feedback" && featureFlags.feedback && <FeedbackScreen onBack={() => setScreen({ name: "more" })} />}
      {screen.name === "feedback" && !featureFlags.feedback && (
        <div className="card">
          <h2>Podněty jsou dočasně vypnuté</h2>
          <p className="sub">{FEATURE_DISABLED_MESSAGE}</p>
          <button className="btn ghost" onClick={() => setScreen({ name: "more" })}>← Zpět</button>
        </div>
      )}
      {screen.name === "contact" && <ContactScreen onBack={() => setScreen({ name: "more" })} />}
      {screen.name === "changelog" && <ChangelogScreen onBack={goHome} />}
      {screen.name === "help" && (
        <HelpScreen onBack={goHome} onChangelog={() => setScreen({ name: "changelog" })} onDownloadApk={() => setScreen({ name: "downloadApk" })} onSupport={() => goParent({ name: "support" })} initialSection={screen.section}
          onAiSettings={() => goParent({ name: "settings", section: "ai" })} onTerms={() => setScreen({ name: "terms" })} onShowIntro={() => setIntroRevisit(true)} onShowGuide={() => setGuideOpen(true)} />
      )}
      {screen.name === "terms" && <TermsScreen onBack={goHome} language={settings.language} />}
      {screen.name === "settings" && (
        <SettingsScreen
          settings={settings}
          onSave={handleSaveSettings}
          onSettingsChange={handleSettingsChange}
          onBack={() => setScreen({ name: "more" })}
          onHelp={(section) => setScreen({ name: "help", section })}
          onPinChange={() => setPinScreen({ mode: "change", pending: { name: "settings" } })}
          initialSection={screen.section}
          publicEntry={screen.section === "account" || (["appearance","sound","voice","language","updates"].includes(screen.section ?? "") && !isSessionUnlocked())}
          parentUnlocked={isSessionUnlocked()}
          ageCategory={ageCategoryOfProfile(profile)}
          onAgeCategory={chooseAgeCategory}
          onRequirePin={(target) =>
            goParent(
              target === "account"
                ? { name: "settings", section: "account" }
                : { name: "settings" },
            )
          }
          onTerms={() => setScreen({ name: "terms" })}
          onCallLogs={() => goParent({ name: "callLogs" })}
        />
      )}
      {screen.name === "spotDanger" && (
        <SpotDangerListScreen
          topics={settings.topics}
          onSelect={(sceneId) => setScreen({ name: "spotDangerDetail", sceneId })}
          onBack={() => setScreen({ name: "train" })}
        />
      )}
      {screen.name === "spotDangerDetail" && (
        <SpotDangerDetailScreen id={screen.sceneId} onBack={() => setScreen({ name: "spotDanger" })} />
      )}
      {screen.name === "decisionStories" && (
        <DecisionStoriesListScreen
          topics={settings.topics}
          onSelect={(storyId) => setScreen({ name: "decisionDetail", storyId })}
          onBack={() => setScreen({ name: "train" })}
        />
      )}
      {screen.name === "decisionDetail" && (
        <DecisionStoryDetailScreen id={screen.storyId} onBack={() => setScreen({ name: "decisionStories" })} />
      )}
      {screen.name === "socialStories" && (
        <SocialStoriesListScreen
          topics={settings.topics}
          onSelect={(storyId) => setScreen({ name: "socialDetail", storyId })}
          onBack={() => setScreen({ name: "train" })}
        />
      )}
      {screen.name === "socialDetail" && (
        <SocialStoryDetailScreen id={screen.storyId} language={settings.language} onBack={() => setScreen({ name: "socialStories" })} />
      )}
      {screen.name === "learning" && (
        <LearningModules
          profileId={profile.id}
          mode={profile.learningMode ?? (profile.audience === "adult" ? "adult" : "school")}
          language={settings.language ?? "cs"}
          initialModuleId={screen.moduleId}
          initialActivityId={screen.activityId}
          onModuleChange={setActiveLearningModuleId}
          imageSource={settings.activityImageSource ?? "generated"}
          onBack={goHome}
        />
      )}
      {screen.name === "address" && (
        <AddressQuiz settings={settings} onBack={goHome} onPerfect={handleQuizPerfect} />
      )}
      {screen.name === "custom" && (
        <CustomList
          customScenarios={customScenarios}
          onPlay={(scenario) => setScreen({ name: "dial", scenario })}
          onCreate={() => setScreen({ name: "customEditor", existing: null })}
          onEdit={(scenario) => setScreen({ name: "customEditor", existing: scenario })}
          onDelete={handleDeleteCustom}
          onBack={goHome}
        />
      )}
      {screen.name === "customEditor" && (
        <CustomEditor
          existing={screen.existing}
          onSave={handleSaveCustom}
          onBack={() => setScreen({ name: "custom" })}
        />
      )}
      {screen.name === "dial" && (
        <Dialer
          scenario={screen.scenario}
          audience={profile.audience}
          onCall={(dialedNumber, wrongNumberAttempts) => {
            void recordTrainingStarted(screen.scenario.id);
            setScreen({ name: "call", scenario: screen.scenario, dialedNumber, wrongNumberAttempts });
          }}
          onBack={goHome}
        />
      )}
      {screen.name === "call" && (
        <CallScreen
          scenario={screen.scenario}
          dialedNumber={screen.dialedNumber}
          settings={settings}
          profile={profile}
          onFinish={(results, usedRescue) => handleFinishCall(screen.scenario, results, usedRescue, screen.wrongNumberAttempts ?? 0)}
          onQuit={goHome}
          onSettingsChange={handleSettingsChange}
        />
      )}
      {screen.name === "freeCall" && featureFlags.freeCall && (profile.learningMode ?? (profile.audience === "adult" ? "adult" : "school")) !== "preschool" && (
        <FreeCallScreen settings={settings} profile={profile} onEnd={goHome} onSettingsChange={handleSettingsChange} />
      )}
      {screen.name === "freeCall" && (!featureFlags.freeCall || (profile.learningMode ?? (profile.audience === "adult" ? "adult" : "school")) === "preschool") && (
        <div className="card">
          <h2>Volný hovor je dočasně vypnutý</h2>
          <p className="sub">{(profile.learningMode ?? (profile.audience === "adult" ? "adult" : "school")) === "preschool" ? "Volný AI hovor a skutečné volání jsou v předškolním režimu vypnuté — společně s dospělým." : FEATURE_DISABLED_MESSAGE} Scénáře a trénink dál fungují.</p>
          <button className="btn" onClick={goHome}>Zpět domů</button>
        </div>
      )}
      {screen.name === "score" && (
        <ScoreScreen
          scenario={screen.scenario}
          settings={settings}
          profile={profile}
          results={screen.results}
          stars={lastStars}
          wrongNumberAttempts={screen.wrongNumberAttempts ?? 0}
          newlyUnlocked={screen.newlyUnlocked ?? newlyUnlocked}
          onRetry={() => setScreen({ name: "dial", scenario: screen.scenario })}
          onOther={() => setScreen({ name: "train" })}
        />
      )}

      {showNav && <BottomNav tab={navTab} onTab={handleTab} />}
      {showTrainingNavToggle && (
        <div className="training-nav">
          {trainingNavOpen && (
            <div className="training-nav-open">
              <BottomNav tab={navTab} onTab={handleTab} />
            </div>
          )}
          <button
            ref={trainingNavToggleRef}
            type="button"
            className="training-nav-toggle"
            aria-label={trainingNavOpen ? "Zavřít menu" : "Otevřít menu"}
            aria-expanded={trainingNavOpen}
            onClick={() => setTrainingNavOpen((v) => !v)}
          >
            {trainingNavOpen ? (
              <span aria-hidden="true" className="training-nav-close">✕</span>
            ) : (
              <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
            <span>{trainingNavOpen ? "Zavřít menu" : "Menu"}</span>
          </button>
        </div>
      )}
      </Suspense>
    </main>
    </>
  );
}
