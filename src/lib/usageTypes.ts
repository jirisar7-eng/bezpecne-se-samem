/**
 * Způsob užívání aplikace a limity dětských profilů
 * (Jiří 14. 12. 2026). Výběr je vícenásobný: rodič může být
 * zároveň učitel nebo vedoucí kroužku. Domácí licence je
 * okamžitě dostupná při registraci (5 profilů zdarma);
 * škola/kroužek/organizace až po schválení administrátorem
 * (škola 30 profilů = celá třída, více učitelů pod školou).
 * Vše zdarma, žádný poplatek.
 */
export type UsageType = "home" | "school" | "club" | "organization" | "other";

export const USAGE_TYPES: Array<{
  key: UsageType;
  labelCs: string;
  labelSk: string;
  defaultProfileLimit: number;
  approvalRequired: boolean;
}> = [
  { key: "home", labelCs: "Doma", labelSk: "Doma", defaultProfileLimit: 5, approvalRequired: false },
  { key: "school", labelCs: "Škola / školka", labelSk: "Škola / škôlka", defaultProfileLimit: 30, approvalRequired: true },
  { key: "club", labelCs: "Kroužek / volnočasová aktivita", labelSk: "Krúžok / voľnočasová aktivita", defaultProfileLimit: 30, approvalRequired: true },
  { key: "organization", labelCs: "Jiná organizace", labelSk: "Iná organizácia", defaultProfileLimit: 30, approvalRequired: true },
  { key: "other", labelCs: "Jiné", labelSk: "Iné", defaultProfileLimit: 5, approvalRequired: false },
];

export const USAGE_TYPE_KEYS = USAGE_TYPES.map((t) => t.key);

export function normalizeUsageTypes(value: unknown): UsageType[] | null {
  if (!Array.isArray(value)) return null;
  const set = new Set(value.filter((v): v is UsageType => USAGE_TYPE_KEYS.includes(v as UsageType)));
  if (set.size !== value.length) return null;
  return USAGE_TYPE_KEYS.filter((k) => set.has(k));
}

const LOCAL_KEY = "mz_usage_types";
const PENDING_KEY = "mz_usage_types_pending";

/** Lokální zrcadlo pro Control instalaci a limit bez účtu. */
export function loadLocalUsageTypes(): UsageType[] {
  try {
    return normalizeUsageTypes(JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "[]")) ?? [];
  } catch {
    return [];
  }
}
export function saveLocalUsageTypes(types: UsageType[]): void {
  try {
    if (types.length) localStorage.setItem(LOCAL_KEY, JSON.stringify(types));
    else localStorage.removeItem(LOCAL_KEY);
  } catch { /* úložiště může být nedostupné */ }
}
/** Výběr z registrace přes Google: uloží se po návratu. */
export function savePendingUsageTypes(types: UsageType[]): void {
  try { localStorage.setItem(PENDING_KEY, JSON.stringify(types)); } catch { /* ignore */ }
}
export function takePendingUsageTypes(): UsageType[] {
  try {
    const value = normalizeUsageTypes(JSON.parse(localStorage.getItem(PENDING_KEY) ?? "[]")) ?? [];
    localStorage.removeItem(PENDING_KEY);
    return value;
  } catch {
    return [];
  }
}

/** Limit bez serveru: nejvyšší z vybraných typů, jinak domácí 5. */
export function localProfileLimit(types: UsageType[]): number {
  if (!types.length) return 5;
  return Math.max(
    ...types.map((k) => USAGE_TYPES.find((t) => t.key === k)?.defaultProfileLimit ?? 5),
  );
}

export interface OrganizationInfo {
  id: number;
  name: string;
  usageType: UsageType;
  domain: string | null;
  maxTeachers: number;
  profilesPerTeacher: number;
  totalProfileLimit: number;
  aiEnabled: boolean;
  aiSupervisionRequired: boolean;
  memberRole: "admin" | "teacher";
  emailType: "organization" | "personal";
}
