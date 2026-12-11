/**
 * Plan gate for service-layer calls.
 *
 * Several CRM pages that a lower plan can open also load optional panels whose
 * backend routes are plan-gated (`@FeatureRequired`). Since previews/dev
 * enforce entitlements like prod, calling them on a plan that excludes the
 * feature returns 403. Callers check `planAllows(flag)` first and use their
 * empty fallback instead of calling a route the plan does not include.
 *
 * The reader is wired from the Shell in `CrmShellInitializer`. Until it is
 * wired (or while the Shell is still loading flags) every check fails open, so
 * an outage or a missing Shell never hides data the plan does include.
 */
export interface PlanFeatureReader {
  /** Shell `effectiveFlagsLoaded` — false while the flag fetch is in flight. */
  loaded: boolean;
  isFeatureEnabled?: (key: string) => boolean;
  isModuleEnabled?: (moduleId: string) => boolean;
}

export const PLAN_FLAGS = {
  ANALYTICS: 'submodule:crm:analytics',
  PARTNERS: 'submodule:crm:partners',
  AUDIT_TRAIL: 'submodule:crm:audit_trail',
  DEAL_NAMING: 'submodule:crm:deal_naming_settings',
  LINKEDIN_SYNC: 'submodule:crm:linkedin_sync',
  MARKETING_AUDIENCES: 'submodule:marketing:audiences',
} as const;

/** Deal pipeline stages come from the Flow module (Settings -> Pipeline is read-only). */
export const DEAL_STAGES_FROM_FLOW_FLAG = 'submodule:crm:deal_stages_from_flow';

let reader: PlanFeatureReader | null = null;

export function setPlanFeatureReader(next: PlanFeatureReader | null): void {
  reader = next;
}

/** True unless the loaded Shell flags say the plan excludes `flag`. */
export function planAllows(flag: string): boolean {
  if (!reader || !reader.loaded || typeof reader.isFeatureEnabled !== 'function') return true;
  try {
    return reader.isFeatureEnabled(flag) !== false;
  } catch {
    return true;
  }
}

/**
 * Fail-CLOSED counterpart of planAllows: true only once the Shell flags are
 * loaded and `flag` is explicitly on. Use for opt-in behaviour (a new route)
 * where "unknown" must mean "today's behaviour".
 */
export function planFlagOn(flag: string): boolean {
  if (!reader || !reader.loaded || typeof reader.isFeatureEnabled !== 'function') return false;
  try {
    return reader.isFeatureEnabled(flag) === true;
  } catch {
    return false;
  }
}

/** True once the Shell flags are loaded (or when there is no Shell to wait for). */
export function planFlagsLoaded(): boolean {
  return !reader || reader.loaded;
}

/**
 * Resolves once planFlagsLoaded() (polls the live reader, which the app
 * re-wires on every Shell render) or after `timeoutMs`; on timeout the caller
 * proceeds fail-closed (planFlagOn false = today's legacy behaviour).
 */
export async function whenPlanFlagsLoaded(timeoutMs = 5000, stepMs = 50): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  while (!planFlagsLoaded()) {
    if (Date.now() >= end) return false;
    await new Promise((r) => setTimeout(r, stepMs));
  }
  return true;
}

/**
 * True unless the loaded Shell says `moduleId` is not enabled for the org.
 * Used for cross-module calls (e.g. Marketing audiences) where the Shell's
 * fail-open flag check cannot see a flag the CRM plan never lists.
 */
export function planHasModule(moduleId: string): boolean {
  if (!reader || !reader.loaded || typeof reader.isModuleEnabled !== 'function') return true;
  try {
    return reader.isModuleEnabled(moduleId) !== false;
  } catch {
    return true;
  }
}
