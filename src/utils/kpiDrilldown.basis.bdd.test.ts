import { describe, it, expect } from 'vitest';
import { computeKpiBasis, describeKpiBasis, parseDrilldownKpi, canOpenKpiDrilldown } from './kpiDrilldown';

const money = (n: number) => `$${n.toFixed(0)}`;
const stages = [
    { id: 'new', type: 'OPEN', probability: 20 },
    { id: 'proposal', type: 'OPEN', probability: null },
    { id: 'won', type: 'WON' },
    { id: 'lost', type: 'LOST' },
];
const deals = [
    { value: 1000, status: 'open', current_flow_state: 'new' },
    { value: 500, status: 'open', current_flow_state: 'proposal' },
    { value: 3000, status: 'won', current_flow_state: 'won' },
    { value: 1000, status: 'won', current_flow_state: 'won' },
    // Lost by outcome but still parked in an open stage: status wins over the column.
    { value: 700, status: 'lost', current_flow_state: 'new' },
];

describe('Given the deals behind a dashboard KPI (Pulse ee6837f2)', () => {
    describe('When the Win Rate basis is computed', () => {
        it('Then numerator = won, denominator = won + lost, and the rate matches', () => {
            const b = computeKpiBasis('winRate', deals, stages);
            expect(b).toMatchObject({ won: 2, lost: 1, count: 3, winRate: 66.7 });
            expect(describeKpiBasis(b, money).text).toBe('2 won ÷ 3 closed (2 won + 1 lost) = 66.7%.');
        });
        it('Then nothing closed gives 0 and an explicit empty message, never NaN', () => {
            const b = computeKpiBasis('winRate', [], stages);
            expect(b.winRate).toBe(0);
            expect(describeKpiBasis(b, money).text).toBe('No deals were won or lost in this period.');
        });
    });

    describe('When the Deal Revenue basis is computed', () => {
        it('Then it sums the won deals only', () => {
            const b = computeKpiBasis('revenue', deals, stages);
            expect(b).toMatchObject({ count: 2, total: 4000 });
            expect(describeKpiBasis(b, money)).toEqual({ title: 'Deal Revenue', text: 'Sum of 2 won deals closed in this period = $4000.' });
        });
        it('Then a single won deal reads in the singular and none reads as empty', () => {
            expect(describeKpiBasis(computeKpiBasis('revenue', [deals[2]], stages), money).text).toBe('Sum of 1 won deal closed in this period = $3000.');
            expect(describeKpiBasis(computeKpiBasis('revenue', [], stages), money).text).toBe('No won deals in this period.');
        });
    });

    describe('When the Avg Deal Size basis is computed', () => {
        it('Then it shows won total ÷ won count', () => {
            const b = computeKpiBasis('avgDealSize', deals, stages);
            expect(b.average).toBe(2000);
            expect(describeKpiBasis(b, money).text).toBe('$4000 won ÷ 2 won deals = $2000 per deal.');
        });
        it('Then no won deals means no average (0, explicit message)', () => {
            const b = computeKpiBasis('avgDealSize', [deals[0]], stages);
            expect(b.average).toBe(0);
            expect(describeKpiBasis(b, money).text).toBe('No won deals in this period, so there is no average.');
        });
    });

    describe('When the Pipeline Value basis is computed', () => {
        it('Then it sums open deals only and weights by configured stage probability (unset = full value)', () => {
            const b = computeKpiBasis('pipeline', deals, stages);
            expect(b).toMatchObject({ count: 2, total: 1500, weighted: 700, hasProbability: true });
            expect(describeKpiBasis(b, money).text).toBe('Sum of 2 open deals (Won and Lost excluded) = $1500. Weighted by stage probability: $700.');
        });
        it('Then with no stage probability configured the weighted line is omitted', () => {
            const b = computeKpiBasis('pipeline', [deals[1]], stages);
            expect(b.hasProbability).toBe(false);
            expect(describeKpiBasis(b, money).text).toBe('Sum of 1 open deal (Won and Lost excluded) = $500.');
        });
        it('Then a deal without status falls back to its column type, and a bad value counts as 0', () => {
            const b = computeKpiBasis('pipeline', [
                { value: 'x', current_flow_state: 'new' },
                { value: 900, current_flow_state: 'won' },
                { value: 100, current_flow_state: 'lost' },
            ], stages);
            expect(b).toMatchObject({ count: 1, total: 0, won: 1, lost: 1 });
            expect(describeKpiBasis(computeKpiBasis('pipeline', [], stages), money).text).toBe('No open deals.');
        });
    });
});

describe('Given a Pipeline URL', () => {
    it('When kpi matches its outcome filter / Then the KPI is returned', () => {
        expect(parseDrilldownKpi('?status=closed&kpi=winRate')).toBe('winRate');
        expect(parseDrilldownKpi('?status=won&kpi=avgDealSize')).toBe('avgDealSize');
    });
    it('When kpi is unknown, missing or its filter was changed / Then no KPI', () => {
        expect(parseDrilldownKpi('?status=won&kpi=bogus')).toBeUndefined();
        expect(parseDrilldownKpi('?status=won')).toBeUndefined();
        expect(parseDrilldownKpi('?status=open&kpi=winRate')).toBeUndefined();
    });
});

describe('Given the shell permissions (AC7)', () => {
    it('When permissions are not loaded / Then drill-down stays available (server enforces scope)', () => {
        expect(canOpenKpiDrilldown(null)).toBe(true);
        expect(canOpenKpiDrilldown({ permissionsLoaded: false, hasPermission: () => false })).toBe(true);
        expect(canOpenKpiDrilldown({ permissionsLoaded: true })).toBe(true);
    });
    it('When loaded / Then deals.read decides', () => {
        expect(canOpenKpiDrilldown({ permissionsLoaded: true, hasPermission: (p) => p === 'deals.read' })).toBe(true);
        expect(canOpenKpiDrilldown({ permissionsLoaded: true, hasPermission: () => false })).toBe(false);
    });
});
