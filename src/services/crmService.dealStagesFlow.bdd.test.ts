import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const fetchMock = vi.fn();
global.fetch = fetchMock;

import { crmService, orgStaticCache } from './crmService';
import { setPlanFeatureReader, planFlagOn, DEAL_STAGES_FROM_FLOW_FLAG } from './planGate';

function ok(data: any) {
  return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(data)), json: () => Promise.resolve(data) } as any);
}
const urls = () => fetchMock.mock.calls.map(c => String(c[0]));
const flagReader = (on: boolean, loaded = true) =>
  setPlanFeatureReader({ loaded, isFeatureEnabled: (k: string) => (k === DEAL_STAGES_FROM_FLOW_FLAG ? on : true) });

const FLOW_STAGES = [
  { id: 'new', name: 'New', type: 'OPEN', probability: 10, stage_id: 'uuid-new', color: '#111' },
  { id: 'won', name: 'Won', type: 'WON', probability: null, stage_id: null },
];

beforeEach(() => { fetchMock.mockReset(); orgStaticCache.invalidate(); });
afterEach(() => setPlanFeatureReader(null));

describe('planFlagOn', () => {
  it('Given no reader or flags not loaded / When checked / Then it fails closed', () => {
    setPlanFeatureReader(null);
    expect(planFlagOn(DEAL_STAGES_FROM_FLOW_FLAG)).toBe(false);
    flagReader(true, false);
    expect(planFlagOn(DEAL_STAGES_FROM_FLOW_FLAG)).toBe(false);
  });
  it('Given the flag is on / When checked / Then true', () => {
    flagReader(true);
    expect(planFlagOn(DEAL_STAGES_FROM_FLOW_FLAG)).toBe(true);
  });
});

describe('getSettings deal stages from Flow', () => {
  it('Given the flag is on / When settings load / Then stages come from /settings/deal-stages as state codes with anchor and probability', async () => {
    flagReader(true);
    fetchMock.mockImplementation((u: any) => ok(String(u).includes('/settings/deal-stages') ? FLOW_STAGES : []));
    const s = await crmService.getSettings();
    expect(urls().some(u => u.includes('/settings/deal-stages'))).toBe(true);
    expect(urls().some(u => u.includes('/settings/pipeline-stages'))).toBe(false);
    expect(s.deal_stages.map(d => d.id)).toEqual(['new', 'won']);
    expect(s.deal_stages[0]).toMatchObject({ probability: 10, stage_id: 'uuid-new', type: 'OPEN' });
    expect(s.deal_stages[1]).toMatchObject({ probability: null, stage_id: null, type: 'WON' });
  });

  it('Given the flag is off / When settings load / Then the legacy pipeline-stages route is used and no anchor fields are added', async () => {
    flagReader(false);
    fetchMock.mockImplementation((u: any) => ok(String(u).includes('/settings/pipeline-stages') ? [{ id: 'uuid-1', name: 'New', type: 'OPEN' }] : []));
    const s = await crmService.getSettings();
    expect(urls().some(u => u.includes('/settings/deal-stages'))).toBe(false);
    expect(s.deal_stages[0]).toEqual({ id: 'uuid-1', name: 'New', probability: null, type: 'OPEN' });
  });
});

describe('updateSettings with the flag on', () => {
  it('Given the flag is on / When settings are saved / Then no pipeline-stages write is made', async () => {
    flagReader(true);
    fetchMock.mockImplementation(() => ok([]));
    await crmService.updateSettings({ deal_stages: [{ id: 'new', name: 'New', type: 'OPEN' }], lead_stages: [] } as any).catch(() => undefined);
    const stageCalls = fetchMock.mock.calls.filter(c => String(c[0]).includes('/settings/pipeline-stages'));
    expect(stageCalls).toHaveLength(0);
  });
});

describe('getSettings while Shell flags are loading', () => {
  it('Given flags load 100ms after the call and the flag is on / When settings load / Then the Flow route is used, never the legacy pipeline-stages UUIDs', async () => {
    flagReader(true, false);
    fetchMock.mockImplementation((u: any) => ok(String(u).includes('/settings/deal-stages') ? FLOW_STAGES : []));
    setTimeout(() => flagReader(true, true), 100);
    const s = await crmService.getSettings();
    expect(urls().some(u => u.includes('/settings/pipeline-stages'))).toBe(false);
    expect(s.deal_stages.map(d => d.id)).toEqual(['new', 'won']);
  });
});
