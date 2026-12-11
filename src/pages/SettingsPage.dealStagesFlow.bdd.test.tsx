import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

const flags = vi.hoisted(() => ({ on: new Set<string>(), loaded: true }));

vi.mock('../services/crmService', () => ({
    crmService: {
        getSettings: vi.fn().mockResolvedValue({
            deal_stages: [
                { id: 'new', name: 'New', type: 'OPEN', probability: 25, stage_id: 'u1' },
                { id: 'won', name: 'Won', type: 'WON', probability: null, stage_id: null },
            ],
            lead_stages: [], lead_custom_fields: [], deal_custom_fields: [], lead_sources: [],
            lead_scoring: [], score_categories: [], source_type_options: [],
        }),
        updateSettings: vi.fn(),
        updateDealNamingSettings: vi.fn(),
    },
    settingsApi: {
        sourceTypes: { create: vi.fn(), update: vi.fn(), delete: vi.fn() },
        scoringRules: { getAll: vi.fn().mockResolvedValue([]), create: vi.fn(), update: vi.fn(), delete: vi.fn(), recalculate: vi.fn() },
        scoreCategories: { getAll: vi.fn().mockResolvedValue([]), update: vi.fn() },
    },
}));

vi.mock('@so360/shell-context', () => ({
    useBusinessSettings: () => ({ settings: { base_currency: 'USD', document_language: 'en-US', timezone: 'UTC' } }),
    useShellBridge: () => ({
        effectiveFlagsLoaded: flags.loaded,
        isFeatureEnabled: (key: string) => (key === 'submodule:crm:settings' ? true : flags.on.has(key)),
        isFeatureHidden: () => false,
    }),
}));

import SettingsPage from './SettingsPage';

const FLAG = 'submodule:crm:deal_stages_from_flow';

beforeEach(() => { flags.on.clear(); flags.loaded = true; });

describe('Given CRM Settings -> Pipeline', () => {
    describe('When the deal_stages_from_flow flag is on', () => {
        it('Then a Flow banner with Open in Flow is shown, rows are read-only, and probability shows Not set when absent', async () => {
            flags.on.add(FLAG);
            const onOpenFlow = vi.fn();
            render(<SettingsPage onOpenFlow={onOpenFlow} />);
            expect(await screen.findByTestId('crm-deal-stages-flow-banner')).toBeInTheDocument();
            fireEvent.click(screen.getByRole('button', { name: /open in flow/i }));
            expect(onOpenFlow).toHaveBeenCalled();
            expect(screen.getByTestId('crm-deal-stage-prob-new')).toHaveTextContent('25%');
            expect(screen.getByTestId('crm-deal-stage-prob-won')).toHaveTextContent('Not set');
            expect(screen.queryByRole('button', { name: /add stage/i })).toBeNull();
            expect(screen.queryByRole('textbox', { name: /stage name/i })).toBeNull();
        });
    });

    describe('When the flag is off', () => {
        it('Then the editable pipeline card with Add stage is unchanged', async () => {
            render(<SettingsPage />);
            await waitFor(() => expect(screen.getByRole('button', { name: /add stage/i })).toBeInTheDocument());
            expect(screen.queryByTestId('crm-deal-stages-flow-banner')).toBeNull();
        });
    });

    describe('When the shell flags are still loading', () => {
        it('Then neither the editable pipeline form nor the Flow banner is shown (no legacy flash)', async () => {
            flags.loaded = false;
            flags.on.add(FLAG);
            render(<SettingsPage />);
            await new Promise((r) => setTimeout(r, 50));
            expect(screen.queryByRole('button', { name: /add stage/i })).toBeNull();
            expect(screen.queryByTestId('crm-deal-stages-flow-banner')).toBeNull();
        });
    });
});
