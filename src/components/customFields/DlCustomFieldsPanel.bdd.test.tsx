/**
 * BDD specs for DlCustomFieldsPanel (CRM lead/deal custom fields on the Core data layer).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import React from 'react';

const schemaState = vi.hoisted(() => ({
  value: { fields: [] as any[], isLoading: false, error: null as any },
  code: '' as string,
}));
const panelProps = vi.hoisted(() => ({ current: null as any }));

vi.mock('@so360/shell-context', () => ({
  useDatasetSchema: (code: string) => {
    schemaState.code = code;
    return schemaState.value;
  },
}));

vi.mock('@so360/design-system', () => ({
  Banner: ({ children, action, ...p }: any) => (
    <div role="alert" data-testid={p['data-testid']}>
      {children}
      {action && <button onClick={action.onClick}>{action.label}</button>}
    </div>
  ),
  CustomFieldsPanel: (p: any) => {
    panelProps.current = p;
    return <div data-testid="cf-panel">{p.fields.map((f: any) => f.field_key).join(',')}</div>;
  },
}));

import { DlCustomFieldsPanel, VALIDATION_UNAVAILABLE_MSG, NO_CUSTOM_FIELDS_MSG, dataSettingsPathFor, noCustomFieldsMsgFor } from './DlCustomFieldsPanel';

const FIELDS = [
  { field_key: 'budget', label: 'Budget', field_type: 'number' },
  { field_key: 'sys', label: 'System', field_type: 'text', is_system: true },
];

function renderPanel(over: Partial<React.ComponentProps<typeof DlCustomFieldsPanel>> = {}) {
  const save = vi.fn().mockResolvedValue({});
  const reload = vi.fn();
  render(
    <DlCustomFieldsPanel
      entity="lead" recordId="l1" values={{ budget: 5 }} version={3}
      save={save} reload={reload} {...over}
    />,
  );
  return { save, reload };
}

beforeEach(() => {
  schemaState.value = { fields: FIELDS, isLoading: false, error: null };
  panelProps.current = null;
});

describe('DlCustomFieldsPanel', () => {
  it('Given a lead / When rendered / Then it reads dataset crm.lead and hides system fields', () => {
    renderPanel();
    expect(schemaState.code).toBe('crm.lead');
    expect(screen.getByTestId('cf-panel').textContent).toBe('budget');
    expect(panelProps.current.valuesKey).toBe('custom_fields');
    expect(panelProps.current.record.custom_fields).toEqual({ budget: 5 });
    expect(panelProps.current.version).toBe(3);
  });

  it('Given a deal / When rendered / Then it reads dataset crm.deal', () => {
    renderPanel({ entity: 'deal' });
    expect(schemaState.code).toBe('crm.deal');
  });

  it('Given the schema is loading / Then a loading hint shows and no panel', () => {
    schemaState.value = { fields: [], isLoading: true, error: null };
    renderPanel();
    expect(screen.getByTestId('dl-cf-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('cf-panel')).toBeNull();
  });

  it('Given the schema fails to load / Then a danger banner shows', () => {
    schemaState.value = { fields: [], isLoading: false, error: new Error('x') };
    renderPanel();
    expect(screen.getByTestId('dl-cf-schema-error')).toBeInTheDocument();
  });

  it('When the user saves / Then changed keys and the version are sent and ok is returned', async () => {
    const { save } = renderPanel();
    const res = await panelProps.current.onSave({ budget: 9 }, 3);
    expect(save).toHaveBeenCalledWith({ budget: 9 }, 3);
    expect(res).toEqual({ ok: true });
  });

  it('Given the server answers 409 / Then a conflict result is returned for the reload banner', async () => {
    const err = Object.assign(new Error('stale'), { status: 409 });
    renderPanel({ save: vi.fn().mockRejectedValue(err) });
    const res = await panelProps.current.onSave({ budget: 9 }, 3);
    expect(res.ok).toBe(false);
    expect(res.conflict).toBe(true);
  });

  it('Given the server answers 503 / Then the validation-unavailable message is returned', async () => {
    const err = Object.assign(new Error('Core down'), { status: 503 });
    renderPanel({ save: vi.fn().mockRejectedValue(err) });
    const res = await panelProps.current.onSave({ budget: 9 }, 3);
    expect(res.ok).toBe(false);
    expect(res.conflict).toBeUndefined();
    expect(res.error.message).toBe(VALIDATION_UNAVAILABLE_MSG);
  });

  it('Given another failure / Then the original error is surfaced', async () => {
    const err = Object.assign(new Error('Invalid custom fields'), { status: 400 });
    renderPanel({ save: vi.fn().mockRejectedValue(err) });
    const res = await panelProps.current.onSave({ budget: 'x' }, 3);
    expect(res.error).toBe(err);
  });

  it('When saved or a reload is requested / Then the host record is refetched', async () => {
    const { reload } = renderPanel();
    panelProps.current.onSaved();
    panelProps.current.onReloadRequest();
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(2));
  });

  it('Given a missing version / Then null is sent', async () => {
    const { save } = renderPanel({ version: undefined });
    await panelProps.current.onSave({ budget: 1 }, null);
    expect(save).toHaveBeenCalledWith({ budget: 1 }, null);
  });

  it('Given a partner / When rendered / Then it reads dataset core.partner', () => {
    renderPanel({ entity: 'partner' });
    expect(schemaState.code).toBe('core.partner');
  });

  it('Given create mode / When rendered / Then mode, values and onValuesChange reach the panel and no record is bound', () => {
    const onValuesChange = vi.fn();
    render(<DlCustomFieldsPanel entity="lead" mode="create" values={{ budget: 2 }} onValuesChange={onValuesChange} version={null} />);
    expect(panelProps.current.mode).toBe('create');
    expect(panelProps.current.values).toEqual({ budget: 2 });
    expect(panelProps.current.onValuesChange).toBe(onValuesChange);
  });
});

describe('DlCustomFieldsPanel empty state', () => {
  it('Given no custom fields (only system ones) / When rendered / Then a clear empty state shows instead of the panel', () => {
    schemaState.value = { fields: [{ field_key: 'sys', label: 'System', field_type: 'text', is_system: true }], isLoading: false, error: null };
    renderPanel();
    expect(screen.getByTestId('dl-cf-empty').textContent).toContain(NO_CUSTOM_FIELDS_MSG);
    expect(screen.queryByTestId('cf-panel')).toBeNull();
  });

  it('Given an empty schema and a distinct section title / When rendered / Then the banner names its section so two banners are not identical', () => {
    schemaState.value = { fields: [], isLoading: false, error: null };
    renderPanel({ title: 'Partner custom fields', entity: 'partner' });
    const text = screen.getByTestId('dl-cf-empty').textContent ?? '';
    expect(text).toContain('No partner custom fields are configured yet.');
    expect(text).not.toBe(NO_CUSTOM_FIELDS_MSG);
  });

  it('Given the default or blank title / When the empty message is built / Then the generic wording is kept', () => {
    expect(noCustomFieldsMsgFor()).toBe(NO_CUSTOM_FIELDS_MSG);
    expect(noCustomFieldsMsgFor('  ')).toBe(NO_CUSTOM_FIELDS_MSG);
    expect(noCustomFieldsMsgFor('Custom fields')).toBe(NO_CUSTOM_FIELDS_MSG);
  });

  it('Given an empty schema and the customer section title / When rendered / Then the banner names the customer section', () => {
    schemaState.value = { fields: [], isLoading: false, error: null };
    renderPanel({ title: 'Customer custom fields', entity: 'lead' });
    expect(screen.getByTestId('dl-cf-empty').textContent ?? '').toContain('No customer custom fields are configured yet.');
  });

  it('Given an empty schema and no title / When rendered / Then the generic banner shows', () => {
    schemaState.value = { fields: [], isLoading: false, error: null };
    renderPanel();
    expect(screen.getByTestId('dl-cf-empty').textContent ?? '').toContain(NO_CUSTOM_FIELDS_MSG);
  });

  it('Given an empty schema and a blank title / When rendered / Then the generic banner shows', () => {
    schemaState.value = { fields: [], isLoading: false, error: null };
    renderPanel({ title: '   ' });
    expect(screen.getByTestId('dl-cf-empty').textContent ?? '').toContain(NO_CUSTOM_FIELDS_MSG);
  });

  it('Given the default title in another case / When the message is built / Then the generic wording is kept', () => {
    expect(noCustomFieldsMsgFor('CUSTOM FIELDS')).toBe(NO_CUSTOM_FIELDS_MSG);
    expect(noCustomFieldsMsgFor(' custom fields ')).toBe(NO_CUSTOM_FIELDS_MSG);
  });

  it('Given a title with spaces and capitals / When the message is built / Then it is trimmed and lower-cased inside the sentence', () => {
    expect(noCustomFieldsMsgFor('  Partner Custom Fields ')).toContain('No partner custom fields are configured yet.');
  });

  it('Given a section message / When built / Then it keeps the Data settings guidance', () => {
    expect(noCustomFieldsMsgFor('Partner custom fields')).toContain('Add them in Data settings');
  });

  it('Given the schema has fields / When rendered with a title / Then no empty banner is shown', () => {
    schemaState.value = { fields: FIELDS, isLoading: false, error: null };
    renderPanel({ title: 'Partner custom fields' });
    expect(screen.queryByTestId('dl-cf-empty')).toBeNull();
  });

  it('Given the customer record and partner panels both empty / When their messages are built / Then they differ', () => {
    expect(noCustomFieldsMsgFor('Customer custom fields')).not.toBe(noCustomFieldsMsgFor('Partner custom fields'));
  });

  it('Given an empty schema / When Configure fields is clicked / Then onOpenDataSettings is called', () => {
    schemaState.value = { fields: [], isLoading: false, error: null };
    const onOpenDataSettings = vi.fn();
    renderPanel({ onOpenDataSettings });
    fireEvent.click(screen.getByText('Configure fields'));
    expect(onOpenDataSettings).toHaveBeenCalledTimes(1);
  });

  it('Given an empty schema and no handler / When Configure fields is clicked / Then it navigates to the dataset editor in Data settings', () => {
    schemaState.value = { fields: [], isLoading: false, error: null };
    const assign = vi.fn();
    const orig = window.location;
    Object.defineProperty(window, 'location', { configurable: true, value: { ...orig, assign } });
    renderPanel();
    fireEvent.click(screen.getByText('Configure fields'));
    expect(assign).toHaveBeenCalledWith('/settings/data/crm.lead');
    expect(dataSettingsPathFor('deal')).toBe('/settings/data/crm.deal');
    Object.defineProperty(window, 'location', { configurable: true, value: orig });
  });
});
