import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';

const flags = vi.hoisted(() => ({ on: new Set<string>(), loaded: true, throws: false }));
const mockGet = vi.hoisted(() => vi.fn());

vi.mock('@so360/shell-context', async (importOriginal) => ({ ...(await importOriginal<any>()),
    useShellBridge: () => {
        if (flags.throws) throw new Error('no shell bridge');
        return {
            effectiveFlagsLoaded: flags.loaded,
            isFeatureEnabled: (key: string) => flags.on.has(key),
        };
    },
}));
vi.mock('../../utils/formatters', () => ({
    useCRMFormatters: () => ({ formatCurrency: (v: number) => `AED ${v}` }),
}));
vi.mock('../../services/reWidgetsService', async (importActual) => {
    const actual = await importActual<typeof import('../../services/reWidgetsService')>();
    return { ...actual, reWidgetsService: { get: (...a: any[]) => mockGet(...a) } };
});

import REWidgets from './REWidgets';
import { normalizeREWidgets } from '../../services/reWidgetsService';

const FLAG = 'submodule:crm:re_widgets';
const full = () => normalizeREWidgets({
    inventory_by_project: [{ project: 'Marina', available: 84, held: 12, sold: 24 }],
    pipeline_by_project: [{ project: 'Marina', value: 38000000, count: 9 }],
    holds_expiring: [{ item_id: 'i1', unit_number: 'MH-A-1201', project: 'Marina', hours_left: 6 }],
    source_performance: [{ source: 'Meta', leads: 50, won: 19, rate: 38 }, { source: 'Bayut', leads: 50, won: 11, rate: 22 }],
    agent_leaderboard: [
        { person_id: 'p1', user_id: 'u1', name: 'Asha Rep', leads: 12, deals_won: 3, won_value: 4500000, conversion_rate: 25 },
        { person_id: null, user_id: 'u2', name: 'Bala Rep', leads: 40, deals_won: 5, won_value: 900000, conversion_rate: 12.5 },
    ],
});

beforeEach(() => {
    vi.clearAllMocks();
    flags.on.clear();
    flags.loaded = true;
    flags.throws = false;
    mockGet.mockResolvedValue(full());
});

describe('Given the RE dashboard widgets', () => {
    describe('When the re_widgets flag is off (non-RE tenant)', () => {
        it('Then nothing renders and no request is made', async () => {
            const { container } = render(<REWidgets />);
            await Promise.resolve();
            expect(container).toBeEmptyDOMElement();
            expect(mockGet).not.toHaveBeenCalled();
        });
    });

    describe('When the shell flags are not loaded yet', () => {
        it('Then the flag reads as off and nothing is fetched', async () => {
            flags.on.add(FLAG);
            flags.loaded = false;
            const { container } = render(<REWidgets />);
            await Promise.resolve();
            expect(container).toBeEmptyDOMElement();
            expect(mockGet).not.toHaveBeenCalled();
        });
    });

    describe('When the flag is on and data loads', () => {
        it('Then the four cards show inventory, pipeline, expiring holds and source conversion', async () => {
            flags.on.add(FLAG);
            render(<REWidgets />);
            await screen.findByTestId('re-widgets');

            const inv = screen.getByTestId('re-widget-inventory');
            expect(within(inv).getByText('Marina')).toBeInTheDocument();
            expect(within(inv).getByText('84A')).toBeInTheDocument();
            expect(within(inv).getByText('12H')).toBeInTheDocument();
            expect(within(inv).getByText('24S')).toBeInTheDocument();

            expect(within(screen.getByTestId('re-widget-pipeline')).getByText('AED 38000000')).toBeInTheDocument();

            const holds = screen.getByTestId('re-widget-holds');
            expect(within(holds).getByText('MH-A-1201')).toBeInTheDocument();
            expect(within(holds).getByText('6h')).toBeInTheDocument();

            const src = screen.getByTestId('re-widget-sources');
            expect(within(src).getByText('Meta')).toBeInTheDocument();
            expect(within(src).getByText('38%')).toBeInTheDocument();
            expect(within(src).getByText('22%')).toBeInTheDocument();
        });

        it('Then an empty section explains itself instead of leaving a blank card', async () => {
            flags.on.add(FLAG);
            mockGet.mockResolvedValue({ ...full(), holds_expiring: [] });
            render(<REWidgets />);
            const holds = await screen.findByTestId('re-widget-holds');
            expect(within(holds).getByText('No holds expiring')).toBeInTheDocument();
        });
    });

    describe('When the flag is on but every section is empty', () => {
        it('Then nothing renders', async () => {
            flags.on.add(FLAG);
            mockGet.mockResolvedValue(normalizeREWidgets({}));
            const { container } = render(<REWidgets />);
            await waitFor(() => expect(mockGet).toHaveBeenCalled());
            expect(container).toBeEmptyDOMElement();
        });
    });

    describe('When the request fails', () => {
        it('Then the widgets stay hidden and nothing throws', async () => {
            flags.on.add(FLAG);
            mockGet.mockRejectedValue(new Error('404'));
            const { container } = render(<REWidgets />);
            await waitFor(() => expect(mockGet).toHaveBeenCalled());
            expect(container).toBeEmptyDOMElement();
        });
    });
});

describe('Given the RE widgets with sparse or long data', () => {
    beforeEach(() => { flags.on.add(FLAG); });

    describe('When inventory, pipeline and sources are all empty but a hold exists', () => {
        it('Then each empty card explains itself', async () => {
            mockGet.mockResolvedValue(normalizeREWidgets({ holds_expiring: [{ unit_number: 'X-1', hours_left: 3 }] }));
            render(<REWidgets />);
            await screen.findByTestId('re-widgets');
            expect(within(screen.getByTestId('re-widget-inventory')).getByText('No units yet')).toBeInTheDocument();
            expect(within(screen.getByTestId('re-widget-pipeline')).getByText('No open deals')).toBeInTheDocument();
            expect(within(screen.getByTestId('re-widget-sources')).getByText('No leads yet')).toBeInTheDocument();
        });
    });

    describe('When holds have under an hour, six hours or more than six hours left', () => {
        it('Then they read <1h in red, 6h in red and 7h in amber, keyed even without an item id', async () => {
            mockGet.mockResolvedValue(normalizeREWidgets({
                holds_expiring: [
                    { unit_number: 'U-0', hours_left: 0, project: 'Palm' },
                    { unit_number: 'U-6', hours_left: 6 },
                    { item_id: 'i7', unit_number: 'U-7', hours_left: 7 },
                ],
            }));
            render(<REWidgets />);
            const holds = await screen.findByTestId('re-widget-holds');
            expect(within(holds).getByText('<1h').className).toMatch(/text-danger/);
            expect(within(holds).getByText('6h').className).toMatch(/text-danger/);
            expect(within(holds).getByText('7h').className).toMatch(/text-warning/);
            expect(within(holds).getByText('U-0')).toHaveAttribute('title', 'Palm');
            expect(within(holds).getByText('U-6')).not.toHaveAttribute('title');
        });
    });

    describe('When a section has more than five rows', () => {
        it('Then only the first five show', async () => {
            const projects = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
            mockGet.mockResolvedValue(normalizeREWidgets({
                inventory_by_project: projects.map((project) => ({ project, available: 1, held: 0, sold: 0 })),
                pipeline_by_project: projects.map((project) => ({ project, value: 1, count: 1 })),
                holds_expiring: projects.map((p, i) => ({ unit_number: `H-${p}`, hours_left: i + 1 })),
                source_performance: projects.map((source, i) => ({ source, rate: 60 - i })),
            }));
            render(<REWidgets />);
            await screen.findByTestId('re-widgets');
            for (const id of ['re-widget-inventory', 're-widget-pipeline', 're-widget-holds', 're-widget-sources']) {
                expect(within(screen.getByTestId(id)).getAllByRole('listitem')).toHaveLength(5);
            }
            expect(within(screen.getByTestId('re-widget-inventory')).queryByText('P6')).not.toBeInTheDocument();
        });
    });

    describe('When the dashboard unmounts before the request settles', () => {
        it('Then a late success or failure is ignored', async () => {
            let resolveGet: (v: unknown) => void = () => {};
            mockGet.mockReturnValueOnce(new Promise((r) => { resolveGet = r; }));
            render(<REWidgets />).unmount();
            resolveGet(full());

            let rejectGet: (e: unknown) => void = () => {};
            mockGet.mockReturnValueOnce(new Promise((_, rej) => { rejectGet = rej; }));
            render(<REWidgets />).unmount();
            rejectGet(new Error('late'));

            await Promise.resolve();
            expect(screen.queryByTestId('re-widgets')).not.toBeInTheDocument();
        });
    });

    describe('When the flag turns off after the widgets showed', () => {
        it('Then they disappear', async () => {
            const view = render(<REWidgets />);
            await screen.findByTestId('re-widgets');
            flags.on.delete(FLAG);
            view.rerender(<REWidgets />);
            await waitFor(() => expect(screen.queryByTestId('re-widgets')).not.toBeInTheDocument());
        });
    });
});

describe('Given a shell that throws while rendering the widgets', () => {
    let errorSpy: ReturnType<typeof vi.spyOn>;
    beforeEach(() => { errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {}); });
    afterEach(() => { errorSpy.mockRestore(); });

    it('When the bridge throws / Then the boundary swallows it and renders nothing', () => {
        flags.throws = true;
        const { container } = render(<REWidgets />);
        expect(container).toBeEmptyDOMElement();
        expect(mockGet).not.toHaveBeenCalled();
    });

    it('When the bridge throws and the Shell reporter exists / Then the crash is reported but the UI stays silent', () => {
        const report = vi.fn();
        (window as any).__NEONBEE_REPORT_ERROR__ = report;
        flags.throws = true;
        try {
            const { container } = render(<REWidgets />);
            expect(container).toBeEmptyDOMElement();
            expect(report).toHaveBeenCalledTimes(1);
            expect((report.mock.calls[0][0] as Error).message).toBe('no shell bridge');
        } finally {
            delete (window as any).__NEONBEE_REPORT_ERROR__;
        }
    });
});

describe('Given the Top agents win % (Pulse 04f835e6)', () => {
    beforeEach(() => { flags.on.add(FLAG); });

    it('When an agent has won deals but 0% lead conversion / Then the win_rate is shown, not 0%', async () => {
        mockGet.mockResolvedValue(normalizeREWidgets({
            agent_leaderboard: [
                { person_id: null, user_id: 'u1', name: 'Praveen', leads: 35, deals_won: 27, won_value: 192800, conversion_rate: 0, win_rate: 87.1 },
                { person_id: null, user_id: 'u2', name: 'Dhanooj', leads: 0, deals_won: 1, won_value: 120000, conversion_rate: 0, win_rate: 100 },
            ],
        }));
        render(<REWidgets />);
        const card = await screen.findByTestId('re-widget-agents');
        const rows = within(card).getAllByRole('listitem');
        expect(within(rows[0]).getByText('87.1%')).toBeInTheDocument();
        expect(within(rows[0]).queryByText('0%')).toBeNull();
        expect(within(rows[1]).getByText('100%')).toBeInTheDocument();
    });

    it('When an older server sends no win_rate / Then the lead conversion is shown as before', async () => {
        mockGet.mockResolvedValue(normalizeREWidgets({
            agent_leaderboard: [{ user_id: 'u1', name: 'Solo', leads: 4, deals_won: 1, won_value: 5, conversion_rate: 25 }],
        }));
        render(<REWidgets />);
        const card = await screen.findByTestId('re-widget-agents');
        expect(within(card).getByText('25%')).toBeInTheDocument();
    });
});

describe('Given the Top agents leaderboard card', () => {
    beforeEach(() => { flags.on.add(FLAG); });

    describe('When agents load', () => {
        it('Then each shows rank, name, leads, wins, conversion and won value in the server order', async () => {
            render(<REWidgets />);
            const card = await screen.findByTestId('re-widget-agents');
            const rows = within(card).getAllByRole('listitem');
            expect(rows).toHaveLength(2);

            expect(within(rows[0]).getByText('1')).toBeInTheDocument();
            expect(within(rows[0]).getByText('Asha Rep')).toBeInTheDocument();
            expect(within(rows[0]).getByText('12 leads')).toBeInTheDocument();
            expect(within(rows[0]).getByText('3 won')).toBeInTheDocument();
            expect(within(rows[0]).getByText('25%')).toBeInTheDocument();
            expect(within(rows[0]).getByText('AED 4500000')).toBeInTheDocument();

            expect(within(rows[1]).getByText('2')).toBeInTheDocument();
            expect(within(rows[1]).getByText('Bala Rep')).toBeInTheDocument();
            expect(within(rows[1]).getByText('12.5%')).toBeInTheDocument();
            expect(within(rows[1]).getByText('AED 900000')).toBeInTheDocument();
        });

        it('Then the card spans the full widget row', async () => {
            render(<REWidgets />);
            const card = await screen.findByTestId('re-widget-agents');
            // Comb Grid: the leaderboard sits in a full-width Grid.Item (span="full").
            expect(card.closest('[data-testid="grid-item"]')).toHaveAttribute('data-span', 'full');
            expect(screen.getByTestId('re-widget-sources').className).not.toMatch(/col-span/);
        });
    });

    describe('When no agent has activity but other sections do', () => {
        it('Then the card explains itself', async () => {
            mockGet.mockResolvedValue({ ...full(), agent_leaderboard: [] });
            render(<REWidgets />);
            const card = await screen.findByTestId('re-widget-agents');
            expect(within(card).getByText('No agent activity yet')).toBeInTheDocument();
        });
    });

    describe('When only the leaderboard has data', () => {
        it('Then the widgets still show', async () => {
            mockGet.mockResolvedValue(normalizeREWidgets({
                agent_leaderboard: [{ user_id: 'u1', name: 'Solo', leads: 1, deals_won: 0, won_value: 0, conversion_rate: 0 }],
            }));
            render(<REWidgets />);
            const card = await screen.findByTestId('re-widget-agents');
            expect(within(card).getByText('Solo')).toBeInTheDocument();
        });
    });

    describe('When more than five agents arrive, some without ids', () => {
        it('Then only the top five show and id-less rows still render', async () => {
            mockGet.mockResolvedValue({
                ...full(),
                agent_leaderboard: Array.from({ length: 7 }, (_, i) => ({
                    person_id: null, user_id: null, name: `Agent ${i + 1}`, leads: 1, deals_won: 1, won_value: 100 - i, conversion_rate: 100,
                })),
            });
            render(<REWidgets />);
            const card = await screen.findByTestId('re-widget-agents');
            expect(within(card).getAllByRole('listitem')).toHaveLength(5);
            expect(within(card).getByText('Agent 5')).toBeInTheDocument();
            expect(within(card).queryByText('Agent 6')).not.toBeInTheDocument();
        });
    });
});

describe('Given the dashboard period (Pulse 04f835e6)', () => {
    it('When a range is passed / Then the widgets are fetched for that period', async () => {
        flags.on.add(FLAG);
        const range = { start: '2026-10-01T00:00:00.000Z', end: '2026-12-31T23:59:59.999Z' };
        render(<REWidgets range={range} />);
        await screen.findByTestId('re-widgets');
        expect(mockGet).toHaveBeenCalledWith(range);
    });
    it('When the period changes / Then the widgets are fetched again for the new period', async () => {
        flags.on.add(FLAG);
        const { rerender } = render(<REWidgets range={{ start: '2026-01-01T00:00:00Z', end: '2026-12-31T00:00:00Z' }} />);
        await screen.findByTestId('re-widgets');
        rerender(<REWidgets range={{ start: '2026-12-01T00:00:00Z', end: '2026-12-31T00:00:00Z' }} />);
        await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
        expect(mockGet).toHaveBeenLastCalledWith({ start: '2026-12-01T00:00:00Z', end: '2026-12-31T00:00:00Z' });
    });
    it('When no range is passed / Then the widgets are fetched without a period (all time)', async () => {
        flags.on.add(FLAG);
        render(<REWidgets />);
        await screen.findByTestId('re-widgets');
        expect(mockGet).toHaveBeenCalledWith();
    });
});
