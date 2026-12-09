import { describe, it, expect } from 'vitest';
import { kpiDrilldownPath, parseDrilldownParams } from './kpiDrilldown';

const range = { start: '2026-01-01T00:00:00.000Z', end: '2026-12-31T23:59:59.000Z' };

describe('Given KPI drill-down links (Pulse ee6837f2)', () => {
    describe('When Deal Revenue or Avg Deal Size is opened', () => {
        it.each(['revenue', 'avgDealSize'] as const)('Then %s lists won deals in the selected period', (kpi) => {
            const q = new URLSearchParams(kpiDrilldownPath(kpi, range).split('?')[1]);
            expect(q.get('status')).toBe('won');
            expect(q.get('closed_from')).toBe(range.start);
            expect(q.get('closed_to')).toBe(range.end);
        });
    });

    describe('When Pipeline Value is opened', () => {
        it('Then it lists open deals and carries no date window (live snapshot)', () => {
            const path = kpiDrilldownPath('pipeline', range);
            expect(path).toBe('../pipeline?status=open&kpi=pipeline');
        });
    });

    describe('When Win Rate is opened', () => {
        it('Then it lists won + lost deals in the selected period', () => {
            const q = new URLSearchParams(kpiDrilldownPath('winRate', range).split('?')[1]);
            expect(q.get('status')).toBe('closed');
            expect(q.get('closed_from')).toBe(range.start);
        });
    });

    describe('When the dashboard has no range yet', () => {
        it('Then the link has the outcome only', () => {
            expect(kpiDrilldownPath('revenue', null)).toBe('../pipeline?status=won&kpi=revenue');
        });
    });
});

describe('Given Pipeline URL params', () => {
    it('When status and window are valid / Then they are parsed', () => {
        expect(parseDrilldownParams(`?status=won&closed_from=${range.start}&closed_to=${range.end}`))
            .toEqual({ status: 'won', closed_from: range.start, closed_to: range.end });
    });
    it('When status is unknown or missing / Then nothing is applied', () => {
        expect(parseDrilldownParams('?status=bogus')).toEqual({});
        expect(parseDrilldownParams('')).toEqual({});
    });
    it('When the window is garbage / Then it is dropped', () => {
        expect(parseDrilldownParams('?status=lost&closed_from=nope')).toEqual({ status: 'lost' });
    });
    it('When status is open / Then a stray window is ignored', () => {
        expect(parseDrilldownParams(`?status=open&closed_from=${range.start}`)).toEqual({ status: 'open' });
    });
});
