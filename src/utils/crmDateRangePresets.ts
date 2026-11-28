import type { DateRangePreset } from '@so360/design-system';

/** Server date_range keys the CRM API understands (week starts Sunday, "this" ranges end today). */
export type CrmRangeKey = 'today' | 'yesterday' | 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'this_year';

export interface CrmRange { start: string; end: string }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = (t: Date, offset: number) => new Date(t.getFullYear(), t.getMonth(), t.getDate() + offset);

const DEFS: Record<CrmRangeKey, { label: string; range: (t: Date) => CrmRange }> = {
  today: { label: 'Today', range: (t) => ({ start: iso(t), end: iso(t) }) },
  yesterday: { label: 'Yesterday', range: (t) => ({ start: iso(day(t, -1)), end: iso(day(t, -1)) }) },
  this_week: { label: 'This week', range: (t) => ({ start: iso(day(t, -t.getDay())), end: iso(t) }) },
  last_week: { label: 'Last week', range: (t) => ({ start: iso(day(t, -t.getDay() - 7)), end: iso(day(t, -t.getDay() - 1)) }) },
  this_month: { label: 'This month', range: (t) => ({ start: iso(new Date(t.getFullYear(), t.getMonth(), 1)), end: iso(t) }) },
  last_month: { label: 'Last month', range: (t) => ({ start: iso(new Date(t.getFullYear(), t.getMonth() - 1, 1)), end: iso(new Date(t.getFullYear(), t.getMonth(), 0)) }) },
  this_year: { label: 'This year', range: (t) => ({ start: iso(new Date(t.getFullYear(), 0, 1)), end: iso(t) }) },
};

/** Presets for a DS `daterange` filter field, limited to `keys`. */
export const crmDatePresets = (keys: CrmRangeKey[]): DateRangePreset[] =>
  keys.map((k) => ({ label: DEFS[k].label, getRange: (t: Date) => DEFS[k].range(t) }));

/** Concrete dates of a preset key (to show a selected preset in the picker). */
export const rangeForKey = (key: CrmRangeKey, today = new Date()): CrmRange => DEFS[key].range(today);

/** The preset key whose dates equal `r` today, or null (= a custom range). */
export const keyForRange = (r: { start?: string; end?: string }, keys: CrmRangeKey[], today = new Date()): CrmRangeKey | null =>
  keys.find((k) => { const x = DEFS[k].range(today); return x.start === (r.start ?? '') && x.end === (r.end ?? ''); }) ?? null;
