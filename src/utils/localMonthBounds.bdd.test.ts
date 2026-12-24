import { describe, it, expect, afterEach } from 'vitest';
import { toDateInputValue } from './datetime';

/**
 * Compensation's default period is the first and last day of the CURRENT month
 * in the user's local calendar. The page builds local Dates and formats them
 * with toDateInputValue; these specs pin that helper in zones east and west of
 * UTC, where toISOString().slice(0, 10) shifts the day.
 *
 * The zone is switched through process.env.TZ. If the runtime ignores that
 * (worker without TZ support) the scenario is skipped rather than guessed.
 */

const ORIGINAL_TZ = process.env.TZ;
afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});

const ZONES: Array<[string, number]> = [
  ['Asia/Dubai', -240], // east of UTC: local midnight is the previous UTC day
  ['Pacific/Auckland', -720], // far east (NZST in August)
  ['America/Los_Angeles', 420], // west of UTC (PDT in August)
  ['UTC', 0],
];

describe.each(ZONES)('Compensation default period in %s', (zone, expectedOffset) => {
  const setZone = (ctx: { skip: () => void }) => {
    process.env.TZ = zone;
    if (new Date(2026, 7, 15).getTimezoneOffset() !== expectedOffset) ctx.skip();
  };

  it('Given August 2026 / When the first day is formatted / Then it is 2026-08-01', (ctx) => {
    setZone(ctx);
    expect(toDateInputValue(new Date(2026, 7, 1))).toBe('2026-08-01');
  });

  it('Given August 2026 / When the last day is formatted / Then it is 2026-08-31', (ctx) => {
    setZone(ctx);
    expect(toDateInputValue(new Date(2026, 8, 0))).toBe('2026-08-31');
  });

  it('Given a leap-year February / When the last day is formatted / Then it is the 29th', (ctx) => {
    setZone(ctx);
    expect(toDateInputValue(new Date(2028, 2, 0))).toBe('2028-02-29');
  });

  it('Given a December / When the last day is formatted / Then it is 31 December of the same year', (ctx) => {
    setZone(ctx);
    expect(toDateInputValue(new Date(2026, 12, 0))).toBe('2026-12-31');
  });
});
