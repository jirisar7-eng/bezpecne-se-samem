/**
 * Synchronizace dat mezi zařízeními (1.18.22) — klient.
 *
 * Lokální data jsou primární: aplikace funguje plně offline a bez
 * účtu. Synchronizace je opt-in pro přihlášeného rodiče s vlastním
 * souhlasem sync_storage (odděleným od server_ai). Synchronizují se
 * profily vč. krizové karty, pokrok, odznaky, vlastní situace a
 * nastavení bez citlivých klíčů. Nikdy AI klíče, rodičovský PIN,
 * session ani aktivní profil (volba zařízení).
 *
 * Dokumentový model: pět dokumentů (profiles / progress / badges /
 * custom_scenarios / settings), každý s verzí na serveru. Konflikt
 * 409 se řeší slučováním na klientu: pokrok a odznaky bez ztráty
 * (max / sjednocení), profily a situace po záznamech podle
 * updatedAt s tombstony, nastavení poslední zápis. Uživatel konflikt
 * nikdy neřeší ručně; jen při prvním zapnutí volí sloučit / server /
 * zařízení (výchozí sloučit).
 *
 * Rozšíření 1.20.0 (plná synchronizace): dokumenty coloring
 * (rozdělané omalovánky, slučování po stránkách podle updatedAt)
 * a ui_state (intro/průvodce/volba vstupu, poslední zápis) běží
 * JEN když je zapnutý přepínač extendedSync (lib/featureFlags,
 * citlivý, výchozí vypnutý, fail closed). Bez něj se nové dokumenty
 * nestahují, nenahrávají ani neaplikují — starý režim beze změny.
 * Cookie souhlas ani safetyExit povolení se nesynchronizují nikdy.
 * API klíče, logy a koncepty patří do E2E trezoru (lib/vault.ts,
 * lib/vaultSync.ts), ne sem.
 *
 * ID záznamů: SYN-SAM-<TYP>-<uuid> (lib/ids). Staré id (p1,
 * custom_<čas>) se při migraci přemapují a odkazy v pokroku,
 * odznacích a aktivním profilu se přepíšou. ID se nerecyklují.
 */

import { isSynthesisId, newSynthesisId } from "./ids";
import {
  BADGE_IDS,
  loadBadgesByProfile,
  saveBadgesByProfile,
  type BadgeId,
} from "./badges";
import {
  loadCustomScenarios,
  numberName,
  saveCustomScenarios,
  saveSettings,
  DEFAULT_SETTINGS,
} from "./storage";
import {
  loadProfilesAndSettings,
  loadProgressByProfile,
  profileToSettings,
  saveProfiles,
  saveProgressByProfile,
} from "./profiles";
import { getSessionToken } from "./serverAi";
import {
  decideAdminAutoSync,
  type FeatureFlagKey,
} from "./featureFlags";
import {
  fromSyncProgress,
  loadLearningProgressByProfile,
  mergeLearningProgressByProfile,
  saveLearningProgressByProfile,
  toSyncProgress,
} from "./learning";
import {
  validateBadgesByProfile,
  validateProfile,
  validateProgress,
  validateSettings,
} from "./storageValidator";
import { validateScenario } from "./scenarioValidator";
import { INTRO_ACK_KEY } from "./intro";
import { GUIDE_DONE_KEY, GUIDE_OFFERED_KEY, GUIDE_STEP_KEY } from "./parentsGuide";
import { ENTRY_CHOICE_KEY } from "./entryChoice";
import type { ChildProfile, Progress, Scenario, Settings } from "../types";

export const SYNC_STATE_KEY = "mz_sync_state";
export const SYNC_DIRTY_EVENT = "mz-sync-dirty";
export const SYNC_APPLIED_EVENT = "mz-sync-applied";
export const SYNC_CONSENT_VERSION = "sync-souhlas-1.18.22";

export type SyncDocKey =
  | "profiles"
  | "progress"
  | "badges"
  | "custom_scenarios"
  | "settings";

export const SYNC_DOC_KEYS: SyncDocKey[] = [
  "profiles",
  "progress",
  "badges",
  "custom_scenarios",
  "settings",
];

/** Rozšířené dokumenty 1.20.0 — jen za přepínačem extendedSync. */
export type ExtendedSyncDocKey = "coloring" | "ui_state";
export type AnySyncDocKey = SyncDocKey | ExtendedSyncDocKey;
export const EXTENDED_SYNC_DOC_KEYS: ExtendedSyncDocKey[] = ["coloring", "ui_state"];
export const ALL_SYNC_DOC_KEYS: AnySyncDocKey[] = [
  ...SYNC_DOC_KEYS,
  ...EXTENDED_SYNC_DOC_KEYS,
];

/** Jedna výplň omalovánky (bod + barva), tvar z ColoringScreen. */
export interface ColoringFillOp {
  x: number;
  y: number;
  c: string;
}

/** Rozdělaná stránka omalovánky; deletedAt = tombstone smazané stránky. */
export interface ColoringPageRecord {
  ops: ColoringFillOp[];
  updatedAt: string;
  deletedAt?: string;
}

export interface ColoringDocument {
  pages: Record<string, ColoringPageRecord>;
}

/**
 * Stav průvodců a volby vstupu. Cookie souhlas sem nepatří (volba
 * zařízení) a safetyExit povolení také ne (každé zařízení zvlášť).
 */
export interface UiStateDocument {
  introAcknowledged: string | null;
  guideStep: number;
  guideDone: boolean;
  guideOffered: boolean;
  entryChoice: string | null;
  updatedAt: string;
}

export const COLORING_OPS_KEY = "mz_coloring_ops";
export const COLORING_MAX_OPS_PER_PAGE = 400;

export type SyncRecord<T> = T & { updatedAt?: string; deletedAt?: string };

export interface SyncDocuments {
  profiles: { records: SyncRecord<ChildProfile>[] };
  progress: { byProfile: Record<string, Progress> };
  badges: { byProfile: Record<string, BadgeId[]> };
  custom_scenarios: { records: SyncRecord<Scenario>[] };
  settings: Record<string, unknown>;
  /** Jen když je zapnutý extendedSync; jinak chybí úplně. */
  coloring?: ColoringDocument;
  ui_state?: UiStateDocument;
}

export interface SyncState {
  deviceId: string;
  enabled: boolean;
  accountEmail: string | null;
  versions: Partial<Record<SyncDocKey, number>>;
  dirty: SyncDocKey[];
  lastSyncAt: string | null;
  lastError: string | null;
  tombstones: {
    profiles: SyncRecord<ChildProfile>[];
    custom_scenarios: SyncRecord<Scenario>[];
  };
  settingsUpdatedAt: string | null;
  /** Rozšířené dokumenty 1.20.0 (extendedSync). */
  extendedVersions: Partial<Record<ExtendedSyncDocKey, number>>;
  extendedDirty: ExtendedSyncDocKey[];
  uiStateUpdatedAt: string | null;
  /**
   * Razítka stránek omalovánek: lokální mz_coloring_ops nemá čas
   * úpravy, takže sync vrstva drží otisk ops + čas poslední změny
   * a tombstony smazaných stránek.
   */
  coloringStamps: Record<string, { hash: string; updatedAt: string }>;
  coloringTombstones: Record<string, string>;
  /**
   * Účet, pro který uživatel synchronizaci na tomto zařízení
   * ručně vypnul (odvolání souhlasu). Plná automatická
   * synchronizace admin účtu (15. 12. 2026) ji pak sama znovu
   * nezapne, dokud ji uživatel v nastavení nezapne ručně.
   */
  manuallyDisabledFor: string | null;
}

function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Shape-first guardy a limity (P2-02): dokumenty ze serveru i
 * lokální sync stav mohou být libovolně poškozené. Každá funkce
 * níže ověří tvar, drží stropy a izoluje poškozené záznamy —
 * jeden vadný záznam nesmí shodit synchronizaci ostatních.
 */
const MAX_SYNC_RECORDS = 512;
const MAX_SYNC_PROFILES = 128;
const MAX_SYNC_ID = 200;
const MAX_SYNC_COUNT = 10_000_000;

type RecordLike = Record<string, unknown>;

function isRecord(value: unknown): value is RecordLike {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function get(obj: RecordLike, key: string): unknown {
  try {
    return obj[key];
  } catch {
    return undefined;
  }
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_SYNC_ID;
}

/** Pole záznamů s platným id, do stropu; ostatní se přeskočí. */
function recordList<T extends { id: string }>(value: unknown): T[] {
  if (!Array.isArray(value)) return [];
  const out: T[] = [];
  for (const record of value.slice(0, MAX_SYNC_RECORDS)) {
    try {
      if (isRecord(record) && isId(get(record, "id"))) out.push(record as T);
    } catch {
      // Poškozený záznam se přeskočí.
    }
  }
  return out;
}

/** Objekt mapy (byProfile apod.) jako bezpečné položky do stropu. */
function mapEntries(value: unknown, max = MAX_SYNC_PROFILES): [string, unknown][] {
  if (!isRecord(value)) return [];
  const out: [string, unknown][] = [];
  try {
    for (const key of Object.keys(value)) {
      if (out.length >= max) break;
      if (!isId(key)) continue;
      try {
        out.push([key, value[key]]);
      } catch {
        // Poškozená položka se přeskočí.
      }
    }
  } catch {
    return out;
  }
  return out;
}

function safeCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(MAX_SYNC_COUNT, Math.max(0, Math.floor(value)))
    : 0;
}

export function loadSyncState(): SyncState {
  const fallback: SyncState = {
    deviceId: newSynthesisId("DEVICE"),
    enabled: false,
    accountEmail: null,
    versions: {},
    dirty: [],
    lastSyncAt: null,
    lastError: null,
    tombstones: { profiles: [], custom_scenarios: [] },
    settingsUpdatedAt: null,
    extendedVersions: {},
    extendedDirty: [],
    uiStateUpdatedAt: null,
    coloringStamps: {},
    coloringTombstones: {},
    manuallyDisabledFor: null,
  };
  try {
    const raw = localStorage.getItem(SYNC_STATE_KEY);
    if (!raw) {
      localStorage.setItem(SYNC_STATE_KEY, JSON.stringify(fallback));
      return fallback;
    }
    const parsedRaw = JSON.parse(raw) as unknown;
    if (!isRecord(parsedRaw)) return fallback;
    const parsed = parsedRaw as Partial<SyncState>;
    const versions: Partial<Record<SyncDocKey, number>> = {};
    for (const [key, value] of mapEntries(parsed.versions, SYNC_DOC_KEYS.length)) {
      if (
        (SYNC_DOC_KEYS as string[]).includes(key) &&
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= 0
      ) {
        versions[key as SyncDocKey] = Math.floor(value);
      }
    }
    const tombstonesRaw = isRecord(parsed.tombstones) ? parsed.tombstones : {};
    const extendedVersions: Partial<Record<ExtendedSyncDocKey, number>> = {};
    for (const [key, value] of mapEntries(parsed.extendedVersions, EXTENDED_SYNC_DOC_KEYS.length)) {
      if (
        (EXTENDED_SYNC_DOC_KEYS as string[]).includes(key) &&
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= 0
      ) {
        extendedVersions[key as ExtendedSyncDocKey] = Math.floor(value);
      }
    }
    const coloringStamps: SyncState["coloringStamps"] = {};
    for (const [pageId, value] of mapEntries(parsed.coloringStamps, MAX_SYNC_RECORDS)) {
      if (
        isRecord(value) &&
        typeof value.hash === "string" &&
        typeof value.updatedAt === "string"
      ) {
        coloringStamps[pageId] = {
          hash: value.hash.slice(0, 64),
          updatedAt: value.updatedAt.slice(0, 64),
        };
      }
    }
    const coloringTombstones: Record<string, string> = {};
    for (const [pageId, value] of mapEntries(parsed.coloringTombstones, MAX_SYNC_RECORDS)) {
      if (typeof value === "string") coloringTombstones[pageId] = value.slice(0, 64);
    }
    return {
      deviceId: isSynthesisId(parsed.deviceId, "DEVICE")
        ? parsed.deviceId
        : fallback.deviceId,
      enabled: parsed.enabled === true,
      accountEmail:
        typeof parsed.accountEmail === "string"
          ? parsed.accountEmail.slice(0, 320)
          : null,
      versions,
      dirty: Array.isArray(parsed.dirty)
        ? parsed.dirty.filter(
            (d): d is SyncDocKey =>
              typeof d === "string" && (SYNC_DOC_KEYS as string[]).includes(d),
          )
        : [],
      lastSyncAt:
        typeof parsed.lastSyncAt === "string" ? parsed.lastSyncAt.slice(0, 64) : null,
      lastError:
        typeof parsed.lastError === "string" ? parsed.lastError.slice(0, 500) : null,
      tombstones: {
        profiles: recordList(get(tombstonesRaw, "profiles")),
        custom_scenarios: recordList(get(tombstonesRaw, "custom_scenarios")),
      },
      settingsUpdatedAt:
        typeof parsed.settingsUpdatedAt === "string"
          ? parsed.settingsUpdatedAt.slice(0, 64)
          : null,
      extendedVersions,
      extendedDirty: Array.isArray(parsed.extendedDirty)
        ? parsed.extendedDirty.filter(
            (d): d is ExtendedSyncDocKey =>
              typeof d === "string" && (EXTENDED_SYNC_DOC_KEYS as string[]).includes(d),
          )
        : [],
      uiStateUpdatedAt:
        typeof parsed.uiStateUpdatedAt === "string"
          ? parsed.uiStateUpdatedAt.slice(0, 64)
          : null,
      coloringStamps,
      coloringTombstones,
      manuallyDisabledFor:
        typeof parsed.manuallyDisabledFor === "string"
          ? parsed.manuallyDisabledFor.slice(0, 320)
          : null,
    };
  } catch {
    return fallback;
  }
}

export function saveSyncState(state: SyncState): void {
  try {
    localStorage.setItem(SYNC_STATE_KEY, JSON.stringify(state));
  } catch {
    // Úložiště nedostupné — synchronizace se příště zkusí znovu.
  }
}

/** Označí dokument jako změněný (offline fronta) a probudí engine. */
export function markSyncDirty(doc: AnySyncDocKey): void {
  try {
    const state = loadSyncState();
    if ((EXTENDED_SYNC_DOC_KEYS as string[]).includes(doc)) {
      const key = doc as ExtendedSyncDocKey;
      if (!state.extendedDirty.includes(key)) {
        state.extendedDirty = [...state.extendedDirty, key];
        if (key === "ui_state") state.uiStateUpdatedAt = nowIso();
        saveSyncState(state);
      }
    } else {
      // Razítko LWW nastavení při lokální úpravě (fáze 3), i když
      // dokument už ve frontě je.
      if (doc === "settings") state.settingsUpdatedAt = nowIso();
      if (!state.dirty.includes(doc as SyncDocKey)) {
        state.dirty = [...state.dirty, doc as SyncDocKey];
      }
      saveSyncState(state);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(SYNC_DIRTY_EVENT, { detail: doc }));
    }
  } catch {
    // Bez úložiště není co řadit do fronty.
  }
}

/** Tombstone smazaného záznamu — stejné ID, nikdy se nerecykluje. */
export function markRecordDeleted(
  doc: "profiles" | "custom_scenarios",
  record: ChildProfile | Scenario,
): void {
  if (!isRecord(record) || !isId(record.id)) return;
  const state = loadSyncState();
  const tombstone = { ...record, updatedAt: nowIso(), deletedAt: nowIso() };
  const list = state.tombstones[doc].filter((r) => r.id !== record.id);
  (state.tombstones[doc] as unknown[]).length = 0;
  (state.tombstones[doc] as unknown[]).push(...list, tombstone);
  saveSyncState(state);
  markSyncDirty(doc);
}

/**
 * Migrace starých ID na SYN-SAM-… bez ztráty odkazů: profily
 * (aktivní, pokrok, odznaky) i vlastní situace (pokrok). Mapa se
 * použije jednou a uloží se výsledek; opakované volání nic nemění.
 */
export function migrateLocalIds(): { profiles: number; scenarios: number } {
  let migratedProfiles = 0;
  let migratedScenarios = 0;
  try {
    const { profiles } = loadProfilesAndSettings();
    const idMap = new Map<string, string>();
    const nextProfiles = profiles.profiles.map((p) => {
      if (isSynthesisId(p.id, "PROFILE")) return p;
      const next = newSynthesisId("PROFILE");
      idMap.set(p.id, next);
      migratedProfiles += 1;
      return { ...p, id: next, updatedAt: p.updatedAt ?? nowIso() };
    });
    if (migratedProfiles > 0) {
      saveProfiles({
        profiles: nextProfiles,
        activeId: idMap.get(profiles.activeId) ?? profiles.activeId,
      });
      const remap = <T,>(map: Record<string, T>): Record<string, T> => {
        const out: Record<string, T> = {};
        for (const [id, value] of Object.entries(map)) out[idMap.get(id) ?? id] = value;
        return out;
      };
      // Surové čtení: validace by pokrok vlastní situace se starým
      // id zahodila dřív, než ho stihneme přemapovat.
      const rawProgressParsed = JSON.parse(
        localStorage.getItem("mz_progress_profiles") ?? "{}",
      ) as unknown;
      const rawProgress = (
        isRecord(rawProgressParsed) ? rawProgressParsed : {}
      ) as Record<string, Progress>;
      saveProgressByProfile(remap(rawProgress));
      const rawBadgesParsed = JSON.parse(
        localStorage.getItem("mz_badges_profiles") ?? "{}",
      ) as unknown;
      const rawBadges = (
        isRecord(rawBadgesParsed) ? rawBadgesParsed : {}
      ) as Record<string, BadgeId[]>;
      saveBadgesByProfile(remap(rawBadges));
    }
    const custom = loadCustomScenarios();
    const scenarioMap = new Map<string, string>();
    const nextCustom = custom.map((s) => {
      if (isSynthesisId(s.id, "SCENARIO")) return s;
      const next = newSynthesisId("SCENARIO");
      scenarioMap.set(s.id, next);
      migratedScenarios += 1;
      return { ...s, id: next, updatedAt: s.updatedAt ?? nowIso() };
    });
    if (migratedScenarios > 0) {
      saveCustomScenarios(nextCustom);
      const progressParsed = JSON.parse(
        localStorage.getItem("mz_progress_profiles") ?? "{}",
      ) as unknown;
      const progress = (
        isRecord(progressParsed) ? progressParsed : {}
      ) as Record<string, Progress>;
      for (const [profileId, byScenario] of mapEntries(progress)) {
        if (!isRecord(byScenario)) continue;
        const out: Progress = {};
        for (const [id, value] of mapEntries(byScenario, MAX_SYNC_RECORDS)) {
          out[scenarioMap.get(id) ?? id] = value as Progress[string];
        }
        progress[profileId] = out;
      }
      saveProgressByProfile(progress);
  // Pokrok modulů zpět do lokálního úložiště učení (max, bez ztráty).
  const learningByProfile: Record<string, ReturnType<typeof fromSyncProgress>> = {};
  for (const [pid, byScenario] of Object.entries(progress)) {
    const learning = fromSyncProgress(byScenario);
    if (Object.keys(learning).length > 0) learningByProfile[pid] = learning;
  }
  if (Object.keys(learningByProfile).length > 0) {
    saveLearningProgressByProfile(
      mergeLearningProgressByProfile(loadLearningProgressByProfile(), learningByProfile),
    );
  }
    }
  } catch {
    // Migrace je best-effort; stará data zůstávají použitelná lokálně.
  }
  return { profiles: migratedProfiles, scenarios: migratedScenarios };
}

/** Nastavení bez citlivých klíčů a bez údajů profilu (ty patří profilům). */
export function sanitizeSettingsForSync(settings: Settings): Record<string, unknown> {
  const safeSettings = (isRecord(settings) ? settings : DEFAULT_SETTINGS) as Settings;
  settings = safeSettings;
  const ai = (isRecord(settings.ai) ? settings.ai : DEFAULT_SETTINGS.ai) as Settings["ai"];
  return {
    language: settings.language ?? "cs",
    voice: settings.voice,
    tts: settings.tts,
    calmMode: settings.calmMode,
    rescueButton: settings.rescueButton,
    sttEnabled: settings.sttEnabled,
    pictograms: settings.pictograms,
    statsEnabled: settings.statsEnabled,
    topics: settings.topics ?? {},
    musicEnabled: settings.musicEnabled ?? false,
    musicTrack: settings.musicTrack ?? "dream",
    musicVolume: settings.musicVolume ?? 0.25,
    autoUpdate: settings.autoUpdate ?? true,
    christmasTheme: settings.christmasTheme,
    ai: {
      provider: ai.provider,
      enabled: ai.enabled,
      model: ai.model,
      groqModel: ai.groqModel,
      openRouterModel: ai.openRouterModel,
      cloudflareModel: ai.cloudflareModel,
      zaiModel: ai.zaiModel,
      sambanovaModel: ai.sambanovaModel,
      nvidiaModel: ai.nvidiaModel,
      cohereModel: ai.cohereModel,
      ovhModel: ai.ovhModel,
      customModel: ai.customModel,
      trainingAckProviders: ai.trainingAckProviders ?? [],
      serverMode: ai.serverMode ?? false,
      serverProvider: ai.serverProvider ?? "groq",
      apiBase: ai.apiBase ?? "",
    },
  };
}


/* ------------------------------------------------------------------ */
/* Rozšířené dokumenty 1.20.0: coloring + ui_state (extendedSync)      */
/* ------------------------------------------------------------------ */

function opsHash(ops: ColoringFillOp[]): string {
  // Nekryptografický otisk pro detekci změny stránky (djb2).
  const text = JSON.stringify(ops);
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  return `${text.length}:${hash.toString(16)}`;
}

function sanitizeOps(value: unknown): ColoringFillOp[] {
  if (!Array.isArray(value)) return [];
  const out: ColoringFillOp[] = [];
  for (const op of value.slice(-COLORING_MAX_OPS_PER_PAGE)) {
    if (
      isRecord(op) &&
      typeof op.x === "number" && Number.isFinite(op.x) &&
      typeof op.y === "number" && Number.isFinite(op.y) &&
      typeof op.c === "string" && op.c.length <= 32
    ) {
      out.push({ x: op.x, y: op.y, c: op.c });
    }
  }
  return out;
}

function loadLocalColoringOps(): Record<string, ColoringFillOp[]> {
  try {
    const raw = localStorage.getItem(COLORING_OPS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    const out: Record<string, ColoringFillOp[]> = {};
    for (const [pageId, ops] of mapEntries(parsed, MAX_SYNC_RECORDS)) {
      const clean = sanitizeOps(ops);
      if (clean.length > 0) out[pageId] = clean;
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Dokument omalovánek z lokálních dat. Stránka bez razítka nebo
 * se změněným otiskem dostane čas teď; smazaná stránka (byla
 * v razítkách, už není v ops) se stane tombstonem.
 */
export function buildColoringDocument(now = nowIso()): ColoringDocument {
  const state = loadSyncState();
  const local = loadLocalColoringOps();
  const pages: Record<string, ColoringPageRecord> = {};
  let stampsChanged = false;
  for (const [pageId, ops] of Object.entries(local)) {
    const hash = opsHash(ops);
    const stamp = state.coloringStamps[pageId];
    const updatedAt = stamp && stamp.hash === hash ? stamp.updatedAt : now;
    if (!stamp || stamp.hash !== hash) {
      state.coloringStamps[pageId] = { hash, updatedAt };
      stampsChanged = true;
    }
    if (state.coloringTombstones[pageId]) {
      delete state.coloringTombstones[pageId];
      stampsChanged = true;
    }
    pages[pageId] = { ops, updatedAt };
  }
  for (const pageId of Object.keys(state.coloringStamps)) {
    if (!local[pageId] && !state.coloringTombstones[pageId]) {
      state.coloringTombstones[pageId] = now;
      stampsChanged = true;
    }
  }
  for (const [pageId, deletedAt] of Object.entries(state.coloringTombstones)) {
    if (!pages[pageId]) pages[pageId] = { ops: [], updatedAt: deletedAt, deletedAt };
  }
  if (stampsChanged) saveSyncState(state);
  return { pages };
}

/** Slučování omalovánek po stránkách: novější updatedAt vyhrává, tombstone maže. */
export function mergeColoring(
  local: ColoringDocument,
  remote: ColoringDocument,
): ColoringDocument {
  const pages: Record<string, ColoringPageRecord> = {};
  const collect = (doc: ColoringDocument) => {
    for (const [pageId, value] of mapEntries(get(doc as unknown as RecordLike, "pages"), MAX_SYNC_RECORDS)) {
      if (!isRecord(value)) continue;
      const updatedAt = typeof value.updatedAt === "string" ? value.updatedAt.slice(0, 64) : "";
      const deletedAt = typeof value.deletedAt === "string" ? value.deletedAt.slice(0, 64) : undefined;
      const record: ColoringPageRecord = {
        ops: deletedAt ? [] : sanitizeOps(value.ops),
        updatedAt,
        ...(deletedAt ? { deletedAt } : {}),
      };
      const prev = pages[pageId];
      if (!prev || recordTime(record) >= recordTime(prev)) pages[pageId] = record;
    }
  };
  collect(remote);
  collect(local);
  return { pages };
}

/** Zapíše sloučené omalovánky do lokálních dat vč. razítek a tombstonů. */
export function applyColoringDocument(doc: ColoringDocument): void {
  const state = loadSyncState();
  const local: Record<string, ColoringFillOp[]> = {};
  state.coloringStamps = {};
  state.coloringTombstones = {};
  for (const [pageId, value] of mapEntries(get(doc as unknown as RecordLike, "pages"), MAX_SYNC_RECORDS)) {
    if (!isRecord(value)) continue;
    const updatedAt = typeof value.updatedAt === "string" ? value.updatedAt.slice(0, 64) : nowIso();
    if (typeof value.deletedAt === "string" && value.deletedAt) {
      state.coloringTombstones[pageId] = value.deletedAt.slice(0, 64);
      continue;
    }
    const ops = sanitizeOps(value.ops);
    if (ops.length === 0) continue;
    local[pageId] = ops;
    state.coloringStamps[pageId] = { hash: opsHash(ops), updatedAt };
  }
  try {
    localStorage.setItem(COLORING_OPS_KEY, JSON.stringify(local));
  } catch {
    /* plné úložiště omalovánky nesmí shodit synchronizaci */
  }
  saveSyncState(state);
}

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Dokument ui_state z lokálních klíčů intro/průvodce/volby vstupu. */
export function buildUiStateDocument(now = nowIso()): UiStateDocument {
  const state = loadSyncState();
  const stepRaw = Number.parseInt(readLocal(GUIDE_STEP_KEY) ?? "", 10);
  const entry = readLocal(ENTRY_CHOICE_KEY);
  return {
    introAcknowledged: readLocal(INTRO_ACK_KEY),
    guideStep: Number.isFinite(stepRaw) ? Math.min(6, Math.max(0, stepRaw)) : 0,
    guideDone: readLocal(GUIDE_DONE_KEY) === "1",
    guideOffered: readLocal(GUIDE_OFFERED_KEY) === "1",
    entryChoice: entry === "web" || entry === "pwa" || entry === "apk" ? entry : null,
    updatedAt: state.uiStateUpdatedAt ?? now,
  };
}

function sanitizeUiState(value: unknown): UiStateDocument | null {
  if (!isRecord(value)) return null;
  const entry = value.entryChoice;
  return {
    introAcknowledged:
      typeof value.introAcknowledged === "string" ? value.introAcknowledged.slice(0, 64) : null,
    guideStep:
      typeof value.guideStep === "number" && Number.isFinite(value.guideStep)
        ? Math.min(6, Math.max(0, Math.floor(value.guideStep)))
        : 0,
    guideDone: value.guideDone === true,
    guideOffered: value.guideOffered === true,
    entryChoice: entry === "web" || entry === "pwa" || entry === "apk" ? entry : null,
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt.slice(0, 64) : "",
  };
}

/** Slučování ui_state: poslední zápis podle updatedAt. */
export function mergeUiState(
  local: UiStateDocument,
  remote: UiStateDocument,
): UiStateDocument {
  const cleanLocal = sanitizeUiState(local) ?? local;
  const cleanRemote = sanitizeUiState(remote);
  if (!cleanRemote) return cleanLocal;
  return recordTime(cleanRemote) > recordTime(cleanLocal) ? cleanRemote : cleanLocal;
}

/** Zapíše ui_state do lokálních klíčů (cookie souhlas ani safetyExit se nedotýká). */
export function applyUiStateDocument(doc: UiStateDocument): void {
  const clean = sanitizeUiState(doc);
  if (!clean) return;
  try {
    const write = (key: string, value: string | null) => {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    };
    write(INTRO_ACK_KEY, clean.introAcknowledged);
    write(GUIDE_STEP_KEY, clean.guideDone ? null : String(clean.guideStep));
    write(GUIDE_DONE_KEY, clean.guideDone ? "1" : null);
    write(GUIDE_OFFERED_KEY, clean.guideOffered ? "1" : null);
    write(ENTRY_CHOICE_KEY, clean.entryChoice);
  } catch {
    /* úložiště nedostupné */
  }
  const state = loadSyncState();
  state.uiStateUpdatedAt = clean.updatedAt || state.uiStateUpdatedAt;
  saveSyncState(state);
}

/**
 * Dokumenty z lokálních dat (vč. tombstonů) připravené k odeslání.
 * Rozšířené dokumenty (coloring/ui_state) se přidají jen s
 * extendedSync=true (přepínač extendedSync zapnutý); výchozí
 * starý režim je beze změny.
 */
export function buildLocalDocuments(
  options: { extendedSync?: boolean } = {},
): SyncDocuments {
  const state = loadSyncState();
  const { profiles, settings } = loadProfilesAndSettings();
  const profileRecords = new Map<string, SyncRecord<ChildProfile>>();
  for (const t of state.tombstones.profiles) profileRecords.set(t.id, t);
  for (const p of profiles.profiles) {
    profileRecords.set(p.id, { ...p, updatedAt: p.updatedAt ?? nowIso() });
  }
  const scenarioRecords = new Map<string, SyncRecord<Scenario>>();
  for (const t of state.tombstones.custom_scenarios) scenarioRecords.set(t.id, t);
  for (const s of loadCustomScenarios()) {
    scenarioRecords.set(s.id, { ...s, updatedAt: s.updatedAt ?? nowIso() });
  }
  const progressByProfile = loadProgressByProfile();
  // Pokrok naučných modulů (1.20.0) jede v progress dokumentu
  // pod klíči learning:<modul>:<dovednost>, slučování max.
  for (const [pid, learning] of Object.entries(loadLearningProgressByProfile())) {
    progressByProfile[pid] = { ...(progressByProfile[pid] ?? {}), ...toSyncProgress(learning) };
  }
  return {
    profiles: { records: [...profileRecords.values()] },
    progress: { byProfile: progressByProfile },
    badges: { byProfile: loadBadgesByProfile() },
    custom_scenarios: { records: [...scenarioRecords.values()] },
    settings: {
      ...sanitizeSettingsForSync(settings),
      updatedAt: state.settingsUpdatedAt ?? nowIso(),
    },
    ...(options.extendedSync
      ? { coloring: buildColoringDocument(), ui_state: buildUiStateDocument() }
      : {}),
  };
}

function recordTime(r: { updatedAt?: string; deletedAt?: string }): number {
  const stamp =
    typeof r.deletedAt === "string"
      ? r.deletedAt
      : typeof r.updatedAt === "string"
        ? r.updatedAt
        : "";
  const t = Date.parse(stamp.slice(0, 64));
  return Number.isNaN(t) ? 0 : t;
}

/** Slučování po záznamech: novější updatedAt vyhrává, tombstone maže. */
export function mergeRecords<T extends { id: string; updatedAt?: string; deletedAt?: string }>(
  local: T[],
  remote: T[],
): T[] {
  const byId = new Map<string, T>();
  for (const r of [...recordList<T>(remote), ...recordList<T>(local)]) {
    try {
      const prev = byId.get(r.id);
      if (!prev || recordTime(r) >= recordTime(prev)) byId.set(r.id, r);
    } catch {
      // Poškozený záznam se přeskočí, ostatní se sloučí.
    }
  }
  return [...byId.values()];
}

/** Pokrok bez ztráty: hvězdy, počty i dovednosti = max. */
export function mergeProgress(
  local: Record<string, Progress>,
  remote: Record<string, Progress>,
): Record<string, Progress> {
  const localMap = new Map(mapEntries(local));
  const remoteMap = new Map(mapEntries(remote));
  const out: Record<string, Progress> = {};
  for (const profileId of new Set([...remoteMap.keys(), ...localMap.keys()])) {
    const localByScenario = new Map(
      mapEntries(localMap.get(profileId), MAX_SYNC_RECORDS),
    );
    const remoteByScenario = new Map(
      mapEntries(remoteMap.get(profileId), MAX_SYNC_RECORDS),
    );
    const merged: Progress = {};
    for (const id of new Set([
      ...remoteByScenario.keys(),
      ...localByScenario.keys(),
    ])) {
      try {
        const a = localByScenario.get(id);
        const b = remoteByScenario.get(id);
        const aRec = isRecord(a) ? a : {};
        const bRec = isRecord(b) ? b : {};
        const aSkills = new Map(mapEntries(get(aRec, "skills"), 64));
        const bSkills = new Map(mapEntries(get(bRec, "skills"), 64));
        const skills: Record<string, number> = {};
        for (const skill of new Set([...aSkills.keys(), ...bSkills.keys()])) {
          skills[skill] = Math.max(
            safeCount(aSkills.get(skill)),
            safeCount(bSkills.get(skill)),
          );
        }
        merged[id] = {
          stars: Math.min(
            3,
            Math.max(safeCount(get(aRec, "stars")), safeCount(get(bRec, "stars"))),
          ),
          count: Math.max(
            safeCount(get(aRec, "count")),
            safeCount(get(bRec, "count")),
          ),
          skills: skills as Progress[string]["skills"],
        };
      } catch {
        // Poškozený záznam pokroku se přeskočí.
      }
    }
    out[profileId] = merged;
  }
  return out;
}

/** Odznaky bez ztráty: sjednocení množin. */
export function mergeBadges(
  local: Record<string, BadgeId[]>,
  remote: Record<string, BadgeId[]>,
): Record<string, BadgeId[]> {
  const localMap = new Map(mapEntries(local));
  const remoteMap = new Map(mapEntries(remote));
  const badgeList = (value: unknown): BadgeId[] =>
    Array.isArray(value)
      ? (value
          .slice(0, MAX_SYNC_RECORDS)
          .filter(
            (b): b is BadgeId =>
              typeof b === "string" && (BADGE_IDS as string[]).includes(b),
          ) as BadgeId[])
      : [];
  const out: Record<string, BadgeId[]> = {};
  for (const id of new Set([...remoteMap.keys(), ...localMap.keys()])) {
    out[id] = [
      ...new Set([...badgeList(remoteMap.get(id)), ...badgeList(localMap.get(id))]),
    ];
  }
  return out;
}

/** Bezpečné vytažení části dokumentu (tvaru ze serveru se nevěří). */
function docPart(docs: unknown, key: AnySyncDocKey): RecordLike {
  if (!isRecord(docs)) return {};
  const part = get(docs, key);
  return isRecord(part) ? part : {};
}

function settingsTime(settings: RecordLike): number {
  const stamp = get(settings, "updatedAt");
  const t = typeof stamp === "string" ? Date.parse(stamp.slice(0, 64)) : NaN;
  return Number.isNaN(t) ? 0 : t;
}

/** Sloučení dvou sad dokumentů (lokální + serverové). */
export function mergeDocuments(
  local: SyncDocuments,
  remote: Partial<SyncDocuments>,
): SyncDocuments {
  const localSettings = docPart(local, "settings");
  const remoteSettings = docPart(remote, "settings");
  const useRemoteSettings =
    Object.keys(remoteSettings).length > 0 &&
    settingsTime(remoteSettings) > settingsTime(localSettings);
  // Rozšířené dokumenty se slučují, jen když je aspoň jedna strana
  // nese (tj. extendedSync byl zapnutý); jinak v výsledku chybí.
  const localColoring = (local as SyncDocuments | null)?.coloring;
  const remoteColoring = (remote as Partial<SyncDocuments> | null)?.coloring;
  const localUiState = (local as SyncDocuments | null)?.ui_state;
  const remoteUiState = (remote as Partial<SyncDocuments> | null)?.ui_state;
  return {
    profiles: {
      records: mergeRecords(
        recordList(get(docPart(local, "profiles"), "records")),
        recordList(get(docPart(remote, "profiles"), "records")),
      ),
    },
    progress: {
      byProfile: mergeProgress(
        (get(docPart(local, "progress"), "byProfile") ?? {}) as Record<
          string,
          Progress
        >,
        (get(docPart(remote, "progress"), "byProfile") ?? {}) as Record<
          string,
          Progress
        >,
      ),
    },
    badges: {
      byProfile: mergeBadges(
        (get(docPart(local, "badges"), "byProfile") ?? {}) as Record<
          string,
          BadgeId[]
        >,
        (get(docPart(remote, "badges"), "byProfile") ?? {}) as Record<
          string,
          BadgeId[]
        >,
      ),
    },
    custom_scenarios: {
      records: mergeRecords(
        recordList(get(docPart(local, "custom_scenarios"), "records")),
        recordList(get(docPart(remote, "custom_scenarios"), "records")),
      ),
    },
    settings: useRemoteSettings ? remoteSettings : localSettings,
    ...(localColoring || remoteColoring
      ? {
          coloring: mergeColoring(
            localColoring ?? { pages: {} },
            remoteColoring ?? { pages: {} },
          ),
        }
      : {}),
    ...(localUiState || remoteUiState
      ? {
          ui_state:
            localUiState && remoteUiState
              ? mergeUiState(localUiState, remoteUiState)
              : (localUiState ?? remoteUiState),
        }
      : {}),
  };
}

/**
 * Zapíše dokumenty do lokálních dat. Aktivní profil, AI klíče a
 * ostatní citlivé lokální nastavení zůstávají z tohoto zařízení.
 * Tombstony se uloží do sync stavu, živé záznamy do dat aplikace.
 */
export function applyDocuments(docs: SyncDocuments): void {
  const state = loadSyncState();
  const { profiles: current, settings: currentSettings } = loadProfilesAndSettings();
  // Shape-first + izolace per záznam (P2-02): dokumenty mohou být
  // poškozené, jeden vadný záznam nesmí shodit zbytek.
  const profileRecords = recordList<SyncRecord<ChildProfile>>(
    get(docPart(docs, "profiles"), "records"),
  );
  const liveProfiles: ChildProfile[] = [];
  for (const record of profileRecords) {
    if (record.deletedAt) continue;
    try {
      liveProfiles.push(validateProfile(record));
    } catch {
      // Poškozený profil se přeskočí.
    }
  }
  const profiles = liveProfiles.length > 0 ? liveProfiles : current.profiles;
  const activeId = profiles.some((p) => p.id === current.activeId)
    ? current.activeId
    : profiles[0].id;
  saveProfiles({ profiles, activeId });
  state.tombstones.profiles = profileRecords.filter((r) => r.deletedAt);

  const scenarioRecords = recordList<SyncRecord<Scenario>>(
    get(docPart(docs, "custom_scenarios"), "records"),
  );
  const liveScenarios: Scenario[] = [];
  for (const record of scenarioRecords) {
    if (record.deletedAt) continue;
    try {
      if (validateScenario(record).length === 0) {
        // numberName se normalizuje z čísla (P2-01).
        liveScenarios.push({
          ...record,
          custom: true,
          numberName: numberName(record.number),
        });
      }
    } catch {
      // Poškozená situace se přeskočí.
    }
  }
  saveCustomScenarios(liveScenarios);
  state.tombstones.custom_scenarios = scenarioRecords.filter((r) => r.deletedAt);

  const progress: Record<string, Progress> = {};
  for (const [pid, byScenario] of mapEntries(
    get(docPart(docs, "progress"), "byProfile"),
  )) {
    try {
      progress[pid] = validateProgress(byScenario, [
        ...liveScenarios.map((s) => s.id),
        // Vestavěná id validace zná sama; tady navíc povolíme id,
        // která přišla z vlastního účtu rodiče, po oříznutí na
        // rozumný tvar validateProgress.
        ...(isRecord(byScenario)
          ? Object.keys(byScenario).slice(0, MAX_SYNC_RECORDS)
          : []),
      ]);
    } catch {
      // Poškozený pokrok jednoho profilu nesmí shodit ostatní.
    }
  }
  saveProgressByProfile(progress);
  // Pokrok modulů zpět do lokálního úložiště učení (max, bez ztráty).
  const learningByProfile: Record<string, ReturnType<typeof fromSyncProgress>> = {};
  for (const [pid, byScenario] of Object.entries(progress)) {
    const learning = fromSyncProgress(byScenario);
    if (Object.keys(learning).length > 0) learningByProfile[pid] = learning;
  }
  if (Object.keys(learningByProfile).length > 0) {
    saveLearningProgressByProfile(
      mergeLearningProgressByProfile(loadLearningProgressByProfile(), learningByProfile),
    );
  }
  saveBadgesByProfile(
    validateBadgesByProfile(get(docPart(docs, "badges"), "byProfile"), BADGE_IDS),
  );
  const docsSettings = docPart(docs, "settings");

  // Nastavení: synchronizované hodnoty + lokální citlivé klíče a
  // údaje aktivního profilu z tohoto zařízení.
  const mergedSettings = validateSettings(
    {
      ...currentSettings,
      ...docsSettings,
      ai: {
        ...currentSettings.ai,
        ...(isRecord(get(docsSettings, "ai"))
          ? (get(docsSettings, "ai") as Record<string, unknown>)
          : {}),
        // Citlivé klíče vždy jen z tohoto zařízení.
        apiKey: currentSettings.ai.apiKey,
        groqApiKey: currentSettings.ai.groqApiKey,
        openRouterApiKey: currentSettings.ai.openRouterApiKey,
        cloudflareAccountId: currentSettings.ai.cloudflareAccountId,
        cloudflareApiKey: currentSettings.ai.cloudflareApiKey,
        zaiApiKey: currentSettings.ai.zaiApiKey,
        sambanovaApiKey: currentSettings.ai.sambanovaApiKey,
        nvidiaApiKey: currentSettings.ai.nvidiaApiKey,
        cohereApiKey: currentSettings.ai.cohereApiKey,
        ovhApiKey: currentSettings.ai.ovhApiKey,
        customBaseUrl: currentSettings.ai.customBaseUrl,
        customApiKey: currentSettings.ai.customApiKey,
        serverConsent: currentSettings.ai.serverConsent,
        chatgptConnected: currentSettings.ai.chatgptConnected,
        accountEmailVerified: currentSettings.ai.accountEmailVerified,
      },
    },
    DEFAULT_SETTINGS,
  );
  const active = profiles.find((p) => p.id === activeId) ?? profiles[0];
  saveSettings(profileToSettings(active, mergedSettings));
  if (typeof docsSettings.updatedAt === "string") {
    state.settingsUpdatedAt = docsSettings.updatedAt.slice(0, 64);
  }
  saveSyncState(state);
  // Rozšířené dokumenty jen když jsou v sadě (extendedSync zapnutý).
  if (docs?.coloring) applyColoringDocument(docs.coloring);
  if (docs?.ui_state) applyUiStateDocument(docs.ui_state);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SYNC_APPLIED_EVENT));
  }
}

interface SyncApiResult<T> {
  status: number;
  data: T;
}

async function syncFetch<T>(
  apiBase: string,
  path: string,
  init: RequestInit = {},
): Promise<SyncApiResult<T>> {
  const token = getSessionToken();
  const res = await fetch(`${apiBase}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({ ok: false }))) as T;
  return { status: res.status, data };
}

export interface SyncManifestEntry {
  docKey: AnySyncDocKey;
  docId: string;
  version: number;
  updatedAt: string;
  updatedBy: string | null;
}

export async function fetchSyncManifest(
  apiBase: string,
): Promise<SyncManifestEntry[]> {
  const { status, data } = await syncFetch<{
    ok: boolean;
    documents?: SyncManifestEntry[];
    error?: string;
  }>(apiBase, "/api/sync");
  if (status !== 200 || !data.ok) {
    throw new Error(data.error ?? "Synchronizaci se nepodařilo načíst.");
  }
  // Tvaru odpovědi se nevěří: projdou jen známé dokumenty
  // s celočíselnou verzí.
  if (!Array.isArray(data.documents)) return [];
  return data.documents.filter(
    (entry): entry is SyncManifestEntry =>
      isRecord(entry) &&
      (ALL_SYNC_DOC_KEYS as string[]).includes(entry.docKey as string) &&
      typeof entry.version === "number" &&
      Number.isInteger(entry.version) &&
      entry.version >= 0,
  );
}

export type InitialSyncMode = "merge" | "server" | "device";

/**
 * Jedna synchronizace: stáhne novější dokumenty, sloučí a nahraje
 * lokální změny. Offline selhání nechá dokumenty ve frontě (dirty)
 * a nikdy neblokuje trénink. Vrací stav pro UI rodiče.
 */
export interface SyncNowOptions {
  /**
   * Přepínač extendedSync (lib/featureFlags). Výchozí false =
   * fail closed: coloring/ui_state se nestahují ani nenahrávají.
   */
  extendedSync?: boolean;
}

export async function syncNow(
  apiBase: string,
  mode: InitialSyncMode = "merge",
  options: SyncNowOptions = {},
): Promise<SyncState> {
  const extendedSync = options.extendedSync === true;
  const activeKeys: AnySyncDocKey[] = extendedSync
    ? ALL_SYNC_DOC_KEYS
    : SYNC_DOC_KEYS;
  const state = loadSyncState();
  if (!getSessionToken()) {
    state.lastError = "Nejste přihlášeni.";
    saveSyncState(state);
    return state;
  }
  try {
    migrateLocalIds();
    const manifest = await fetchSyncManifest(apiBase);
    const remote: Partial<SyncDocuments> = {};
    const remoteVersions: Partial<Record<AnySyncDocKey, number>> = {};
    const knownVersion = (key: AnySyncDocKey): number =>
      (EXTENDED_SYNC_DOC_KEYS as string[]).includes(key)
        ? (state.extendedVersions[key as ExtendedSyncDocKey] ?? 0)
        : (state.versions[key as SyncDocKey] ?? 0);
    const storeVersion = (key: AnySyncDocKey, version: number) => {
      if ((EXTENDED_SYNC_DOC_KEYS as string[]).includes(key)) {
        state.extendedVersions[key as ExtendedSyncDocKey] = version;
      } else {
        state.versions[key as SyncDocKey] = version;
      }
    };
    for (const entry of manifest) {
      // Vypnutý extendedSync: nové dokumenty na serveru ignorovat,
      // nestahovat a nepřepisovat (starý režim beze změny).
      if (!activeKeys.includes(entry.docKey)) continue;
      remoteVersions[entry.docKey] = entry.version;
      if (mode !== "device" && knownVersion(entry.docKey) !== entry.version) {
        const { status, data } = await syncFetch<{
          ok: boolean;
          payload?: unknown;
          version?: number;
        }>(apiBase, `/api/sync/${entry.docKey}`);
        if (status === 200 && data.ok && data.payload) {
          (remote as Record<string, unknown>)[entry.docKey] = data.payload;
        }
      }
    }
    const local = buildLocalDocuments({ extendedSync });
    const merged =
      mode === "server" && Object.keys(remote).length > 0
        ? mergeDocuments(
            {
              profiles: remote.profiles ?? local.profiles,
              progress: remote.progress ?? local.progress,
              badges: remote.badges ?? local.badges,
              custom_scenarios: remote.custom_scenarios ?? local.custom_scenarios,
              settings: remote.settings ?? local.settings,
              ...(extendedSync
                ? {
                    coloring: remote.coloring ?? local.coloring,
                    ui_state: remote.ui_state ?? local.ui_state,
                  }
                : {}),
            },
            {},
          )
        : mode === "device"
          ? local
          : mergeDocuments(local, remote);
    applyDocuments(merged);

    for (const docKey of activeKeys) {
      const payload = merged[docKey];
      const baseVersion = remoteVersions[docKey] ?? 0;
      const unchanged =
        mode === "merge" &&
        remote[docKey] !== undefined &&
        JSON.stringify(remote[docKey]) === JSON.stringify(payload);
      if (unchanged) {
        storeVersion(docKey, baseVersion);
        continue;
      }
      let attempt = await syncFetch<{
        ok: boolean;
        version?: number;
        current?: { version: number; payload: unknown };
        error?: string;
      }>(apiBase, `/api/sync/${docKey}`, {
        method: "PUT",
        body: JSON.stringify({ payload, baseVersion, deviceId: state.deviceId }),
      });
      if (attempt.status === 409 && attempt.data.current) {
        // Konflikt: stáhnout serverovou verzi, sloučit, nahrát znovu.
        const remoteDoc = {
          [docKey]: attempt.data.current.payload,
        } as Partial<SyncDocuments>;
        const remerged = mergeDocuments(merged, remoteDoc);
        applyDocuments(remerged);
        attempt = await syncFetch(apiBase, `/api/sync/${docKey}`, {
          method: "PUT",
          body: JSON.stringify({
            payload: remerged[docKey],
            baseVersion: attempt.data.current.version,
            deviceId: state.deviceId,
          }),
        });
      }
      if (attempt.status !== 200 || !attempt.data.ok) {
        throw new Error(attempt.data.error ?? "Synchronizace se nezdařila.");
      }
      storeVersion(docKey, attempt.data.version ?? baseVersion + 1);
    }
    state.dirty = [];
    if (extendedSync) state.extendedDirty = [];
    state.lastSyncAt = nowIso();
    state.lastError = null;
  } catch (e) {
    state.lastError =
      e instanceof Error ? e.message : "Synchronizace čeká na připojení.";
    // Dokumenty zůstávají ve frontě pro další pokus.
    if (state.dirty.length === 0) state.dirty = [...SYNC_DOC_KEYS];
    if (extendedSync && state.extendedDirty.length === 0) {
      state.extendedDirty = [...EXTENDED_SYNC_DOC_KEYS];
    }
  }
  saveSyncState(state);
  return state;
}

let syncTimer: number | undefined;
let syncRunning = false;

/**
 * Plná automatická synchronizace jen pro admin účet (Jiří
 * 15. 12. 2026): při aktivním osobním odemčení sync +
 * extendedSync se synchronizace na zařízení sama zapne
 * v režimu sloučení (bez ztráty, bez volby sloučit/server/
 * zařízení) a hned se spustí vč. rozšířených dokumentů.
 * Souhlas eviduje backend při nastavení účtu, klient ho tu
 * nezakládá. Ruční vypnutí pro tentýž účet na tomto zařízení
 * auto-zapnutí blokuje (SyncState.manuallyDisabledFor).
 * V rámci jednoho běhu aplikace se pro účet spouští nejvýš
 * jednou; další běhy obstará initAutoSync. Trezor se tu
 * neodemyká — jeho synchronizace běží jen po odemčení frází
 * na zařízení (lib/vaultSync, SettingsAccountVault).
 */
let adminAutoSyncStartedFor: string | null = null;

export async function maybeEnableAdminAutoSync(
  apiBase: string,
  overrideKeys: FeatureFlagKey[],
  flags: Record<FeatureFlagKey, boolean>,
  accountEmail: string | null,
): Promise<boolean> {
  if (!getSessionToken()) return false;
  const state = loadSyncState();
  const email = accountEmail?.trim() || state.accountEmail;
  const decision = decideAdminAutoSync({
    overrideKeys,
    flags,
    accountEmail: email,
    manuallyDisabledFor: state.manuallyDisabledFor,
  });
  if (!decision.enable) return false;
  const startedKey = `${apiBase}|${email?.toLowerCase() ?? ""}`;
  if (adminAutoSyncStartedFor === startedKey) return false;
  adminAutoSyncStartedFor = startedKey;
  state.enabled = true;
  if (email) state.accountEmail = email;
  saveSyncState(state);
  await syncNow(apiBase, "merge", { extendedSync: decision.extendedSync });
  return true;
}

/**
 * Automatická synchronizace na pozadí: při startu, návratu online,
 * návratu do popředí, po změně dat (debounce) a každých 15 minut.
 * Běží jen když je zapnutá a rodič je přihlášený. Rozšířené
 * dokumenty (coloring/ui_state) běží jen když účinný přepínač
 * extendedSync drží zapnutý — předává se getterem, aby změna
 * přepínačů platila bez reinicializace (15. 12. 2026).
 */
export function initAutoSync(
  apiBase: string,
  options?: { extendedSync?: boolean } | (() => boolean),
): () => void {
  const extendedSyncNow = (): boolean =>
    typeof options === "function" ? options() === true : options?.extendedSync === true;
  const run = () => {
    const state = loadSyncState();
    if (!state.enabled || !getSessionToken() || syncRunning) return;
    syncRunning = true;
    void syncNow(apiBase, "merge", { extendedSync: extendedSyncNow() }).finally(() => {
      syncRunning = false;
    });
  };
  const debounced = () => {
    window.clearTimeout(syncTimer);
    syncTimer = window.setTimeout(run, 5000);
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") run();
  };
  window.addEventListener("online", run);
  window.addEventListener(SYNC_DIRTY_EVENT, debounced);
  document.addEventListener("visibilitychange", onVisible);
  const interval = window.setInterval(run, 15 * 60 * 1000);
  run();
  return () => {
    window.removeEventListener("online", run);
    window.removeEventListener(SYNC_DIRTY_EVENT, debounced);
    document.removeEventListener("visibilitychange", onVisible);
    window.clearInterval(interval);
    window.clearTimeout(syncTimer);
  };
}

/** Export synchronizovaných dat rodiči (právo na přenositelnost). */
export async function exportSyncData(apiBase: string): Promise<unknown> {
  const { status, data } = await syncFetch<{ ok: boolean; error?: string }>(
    apiBase,
    "/api/sync/export",
  );
  if (status !== 200 || !data.ok) {
    throw new Error(data.error ?? "Export se nezdařil.");
  }
  return data;
}
