// Stub for @so360/design-system — vi.mock() in each test overrides these
import React from 'react';
import { useNavigate } from 'react-router-dom';
// Mirrors the real Button: leading/trailing icons render around the label.
export const Button = ({ children, onClick, type, disabled, leftIcon, rightIcon, leadingIcon, trailingIcon, variant, size, loading, selected, fullWidth: _f, ...rest }: any) =>
  React.createElement('button', { onClick, type, disabled, 'data-comb': 'button', 'data-variant': variant, 'data-size': size, 'data-loading': loading ? 'true' : undefined, ...(selected ? { 'data-selected': 'true', 'aria-current': 'true' } : null), ...rest },
    leadingIcon ?? leftIcon ?? null, children, trailingIcon ?? rightIcon ?? null);
export const Input = (props: any) => props;
// ---- Form primitives: render native elements carrying label, testid, value/onChange ----
const FieldWrap = ({ id, label, hint, error, children }: any) =>
  label || hint || error
    ? React.createElement('div', null,
        label ? React.createElement('label', { htmlFor: id }, label) : null,
        children,
        hint ? React.createElement('p', null, hint) : null,
        error ? React.createElement('p', { role: 'alert' }, error) : null)
    : children;
export const TextField = ({ label, hint, error, required, name, id, size: _s, leadingIcon: _li, 'data-testid': testId, ...rest }: any) => {
  const fid = label ? `f-${name}` : id;
  return React.createElement(FieldWrap, { id: fid, label, hint, error },
    React.createElement('input', { ...rest, id: fid, name, required, 'data-testid': testId, 'aria-invalid': error ? true : undefined }));
};
export const Textarea = ({ label, hint, error, required, name, id, size: _s, 'data-testid': testId, ...rest }: any) => {
  const fid = label ? `f-${name}` : id;
  return React.createElement(FieldWrap, { id: fid, label, hint, error },
    React.createElement('textarea', { ...rest, id: fid, name, required, 'data-testid': testId, 'aria-invalid': error ? true : undefined }));
};
export const Select = ({ value, onChange, options = [], placeholder, label, hint, error, size: _sz, required, name, className: _c, ...rest }: any) => {
  const el = React.createElement('select', { id: rest.id ?? (label ? `f-${name}` : undefined), name, required, disabled: rest.disabled, title: rest.title, multiple: rest.multiple, value: value ?? '', onChange: (e: any) => { onChange?.(e); rest.onValueChange?.(e.target.value); }, 'aria-label': rest['aria-label'] ?? (label ? undefined : placeholder), 'data-testid': rest['data-testid'] },
    placeholder ? React.createElement('option', { key: '__ph', value: '', disabled: true }, placeholder) : null,
    options.map((o: any) => React.createElement('option', { key: String(o.value), value: o.value, disabled: o.disabled }, o.label)));
  return label || error || hint ? React.createElement('div', null, label ? React.createElement('label', { htmlFor: el?.props?.id ?? `f-${name}` }, label) : null, el, hint ? React.createElement('p', null, hint) : null, error ? React.createElement('p', { role: 'alert' }, error) : null) : el;
};
export const Modal = ({ open, onClose, title, description, footer, children, dismissible = true, 'data-testid': testId }: any) => {
  React.useEffect(() => {
    if (!open || !dismissible) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [open, dismissible, onClose]);
  return open
    ? React.createElement(React.Fragment, null,
      React.createElement('div', { 'data-testid': 'modal-overlay', className: 'fixed inset-0 bg-overlay/70', onClick: dismissible ? onClose : undefined }),
      React.createElement('div', { role: 'dialog', 'aria-modal': 'true', 'aria-label': typeof title === 'string' ? title : undefined, 'data-testid': testId, className: 'relative flex max-h-[90vh] flex-col' },
        React.createElement('h2', null, title),
        description ? React.createElement('div', null, description) : null,
        React.createElement('button', { type: 'button', 'aria-label': 'Close', disabled: !dismissible, onClick: dismissible ? onClose : undefined }, 'x'),
        React.createElement('div', null, children),
        footer ? React.createElement('div', null, footer) : null))
    : null;
};
export const Drawer = ({ isOpen, onClose, title, subtitle, footer, toolbar, children, name, 'data-testid': testId }: any) => {
  React.useEffect(() => {
    if (!isOpen) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [isOpen, onClose]);
  return isOpen
    ? React.createElement('aside', { role: 'dialog', 'aria-label': typeof title === 'string' ? title : undefined, 'data-testid': testId ?? (name ? `drawer-${name}` : undefined) },
        React.createElement('h2', null, title),
        subtitle ? React.createElement('p', null, subtitle) : null,
        React.createElement('button', { type: 'button', 'aria-label': 'Close', onClick: onClose }, 'x'),
        toolbar ?? null,
        React.createElement('div', null, children),
        footer ? React.createElement('div', null, footer) : null)
    : null;
};
export const ColorPicker = ({ value, onChange, name, 'aria-label': ariaLabel, 'data-testid': testId }: any) =>
  React.createElement('input', { type: 'color', name, value, 'aria-label': ariaLabel, 'data-testid': testId, onChange: (e: any) => onChange?.(e.target.value) });
export const Slider = ({ value, onChange, min = 0, max = 100, step = 1, name, 'aria-label': ariaLabel, 'data-testid': testId }: any) =>
  React.createElement('input', { type: 'range', name, min, max, step, value, 'aria-label': ariaLabel, 'data-testid': testId, onChange: (e: any) => onChange?.(Number(e.target.value)) });
export const PortalProvider = ({ children }: any) => React.createElement(React.Fragment, null, children);
export const usePortalContainer = () => (typeof document !== 'undefined' ? document.body : null);
export const Card = ({ title, actions, footer, children, 'data-testid': testId }: any) =>
    React.createElement('div', { 'data-testid': testId }, title ? React.createElement('h3', null, title) : null, actions, children, footer);
export const Badge = ({ children, onClick, tone, size, variant, title, 'data-testid': testId }: any) =>
  React.createElement('span', { onClick, title, 'data-testid': testId, 'data-tone': tone, 'data-size': size, 'data-variant': variant }, children);
export const Spinner = (props: any) => props;
export const Tooltip = (props: any) => props;
export const QuotaGate = ({ children }: any) => React.createElement(React.Fragment, null, children);
export const QuotaBar = ({ used, limit, isUnlimited, label }: any) =>
  React.createElement('div', { 'data-testid': 'quota-bar', 'data-used': String(used ?? 0), 'data-unlimited': String(!!isUnlimited) }, `${label ?? ''}: ${used ?? 0}`);
export const Pagination = ({ page, currentPage, pageSize, pageSizeOptions, onPageSizeChange, total, totalItems, totalPages, onPageChange }: any) => {
  const cur = Number(page ?? currentPage ?? 1);
  const pages = totalPages ?? 1;
  return React.createElement('nav', { 'data-testid': 'pagination', 'data-page': String(page ?? currentPage ?? ''), 'data-size': String(pageSize ?? ''), 'data-total': String(total ?? totalItems ?? '') },
    onPageChange ? React.createElement('button', { type: 'button', disabled: cur <= 1, onClick: () => onPageChange(cur - 1) }, 'Previous') : null,
    onPageChange ? React.createElement('span', null, `Page ${cur} of ${pages}`) : null,
    onPageChange ? React.createElement('button', { type: 'button', disabled: cur >= pages, onClick: () => onPageChange(cur + 1) }, 'Next') : null,
    onPageSizeChange && pageSizeOptions ? React.createElement('select', { 'aria-label': 'Rows per page', value: String(pageSize), onChange: (e: any) => onPageSizeChange(Number(e.target.value)) }, ...pageSizeOptions.map((o: number) => React.createElement('option', { key: o, value: String(o) }, String(o)))) : null);
};
export const DeleteConfirmDialog = () => null;
export const CrossLinkChip = ({ label, id }: any) =>
  React.createElement('span', { 'data-testid': 'cross-link-chip' }, label ?? id ?? '');
export const RelatedRecordsPanel = () => null;

// FeatureGate / FeatureRoute — 5-state model
export type FeatureState = 'enabled' | 'read_only' | 'locked' | 'disabled' | 'hidden';
export interface FeatureRouteProps {
  state: string;
  loading?: boolean;
  children: React.ReactNode;
  hiddenFallback?: React.ReactNode;
  lockedFallback?: React.ReactNode;
  disabledFallback?: React.ReactNode;
}
export const FeatureRoute = ({ state, loading, children, hiddenFallback = null, lockedFallback, disabledFallback }: FeatureRouteProps): React.ReactElement | null => {
  if (loading) return null;
  if (state === 'hidden') return (hiddenFallback as React.ReactElement) ?? null;
  if (state === 'locked') return (lockedFallback as React.ReactElement) ?? null;
  if (state === 'disabled') return (disabledFallback as React.ReactElement) ?? null;
  return React.createElement(React.Fragment, null, children);
};
export interface FeatureGateProps {
  flag: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}
export const FeatureGate = ({ loading, children }: any): any => loading ? null : React.createElement(React.Fragment, null, children);

// Universal toast — plain functions so specs can vi.spyOn(toast, 'success') etc.
export const toast = {
  success: (_message: string, _opts?: any) => 'toast-id',
  error: (_message: string, _opts?: any) => 'toast-id',
  warning: (_message: string, _opts?: any) => 'toast-id',
  info: (_message: string, _opts?: any) => 'toast-id',
  promise: (p: any, _msgs?: any) => p,
  dismiss: (_id?: string) => {},
};
export const useToast = () => toast;
export const getErrorMessage = (_e: any, fallback?: string) => fallback ?? 'error';
export const attachToastErrorHandler = () => 0;
export const toastBus = {
  show: () => {},
  dismiss: () => {},
  subscribe: () => () => {},
  getToasts: () => [],
};

// People Connect selectors — clicking the stub picks fixed ids so specs can
// drive onChange without the real dropdown.
export const DepartmentSelector = ({ value, onChange, placeholder }: any) =>
  React.createElement('button', { type: 'button', 'data-testid': 'department-selector', 'data-value': value ?? '', onClick: () => onChange('dept-1') }, placeholder ?? 'Department');
export const UserSelector = ({ value, onChange, multiSelect, placeholder }: any) =>
  React.createElement('button', {
    type: 'button',
    'data-testid': 'user-selector',
    'data-value': Array.isArray(value) ? value.join(',') : (value ?? ''),
    onClick: () => onChange(multiSelect ? ['user-1', 'user-2'] : 'user-1'),
  }, placeholder ?? 'User');

// useConfirm — specs control the answer via mockConfirm.mockResolvedValueOnce(false)
import { vi } from 'vitest';
export const mockConfirm = vi.fn(async (_opts?: any) => true);
export const useConfirm = () => [mockConfirm, null] as const;


// ListFilters stub — quick fields inline, `Filters · N` button toggles a drawer with all fields, chips for applied values.
export const isConditionGroup = (v: any) => !!v && typeof v === 'object' && Array.isArray(v.children) && typeof v.combinator === 'string';
export const countConditions = (g: any): number => (g?.children ?? []).reduce((n: number, c: any) => n + (isConditionGroup(c) ? countConditions(c) : 1), 0);
const lfActive = (v: any) => v != null && v !== '' && v !== false && !(Array.isArray(v) && v.length === 0) && !(typeof v === 'object' && !Array.isArray(v) && !Object.values(v).some((x) => x != null && x !== ''));
const lfControl = (f: any, values: any, onChange: (v: any) => void, setOne: (k: string, v: any) => void) => {
  const v = values[f.key];
  const name = `filter-${f.key}`;
  if (f.type === 'custom') return React.createElement('div', { key: f.key, 'data-testid': name }, f.render?.(v, (n: any) => setOne(f.key, n)));
  if (f.type === 'conditions') {
    const group = isConditionGroup(v) ? v : { combinator: 'and', children: [] };
    const first = (f.conditionFields ?? [])[0];
    return React.createElement('div', { key: f.key, 'data-testid': name },
      group.children.map((c: any, i: number) => React.createElement('div', { key: i, 'data-slot': 'condition-rule' },
        React.createElement('input', { 'aria-label': 'Value', value: c.value ?? '', onChange: (e: any) => setOne(f.key, { ...group, children: group.children.map((x: any, j: number) => (j === i ? { ...x, value: e.target.value } : x)) }) }))),
      React.createElement('button', { type: 'button', onClick: () => setOne(f.key, { ...group, children: [...group.children, { field: first?.key ?? '', operator: 'contains', value: '' }] }) }, 'Add condition'));
  }
  if (f.type === 'select')
    return React.createElement('select', { key: f.key, 'aria-label': f.label, 'data-testid': name, value: typeof v === 'string' ? v : (typeof f.default === 'string' ? f.default : ''), onChange: (e: any) => setOne(f.key, e.target.value || null) },
      f.default === undefined ? React.createElement('option', { value: '' }, f.label) : null, (f.options ?? []).map((o: any) => React.createElement('option', { key: o.value, value: o.value, 'data-count': o.count }, o.label)));
  if (f.type === 'segment')
    return React.createElement('div', { key: f.key, role: 'radiogroup', 'aria-label': f.label, 'data-testid': name },
      (f.options ?? []).map((o: any) => React.createElement('label', { key: o.value }, React.createElement('input', { type: 'radio', name, value: o.value, checked: (v ?? f.default) === o.value, 'aria-checked': (v ?? f.default) === o.value, onChange: () => setOne(f.key, o.value) }), o.label)));
  if (f.type === 'switch')
    return React.createElement('input', { key: f.key, type: 'checkbox', role: 'switch', 'aria-label': f.label, 'data-testid': name, checked: !!v, onChange: (e: any) => setOne(f.key, e.target.checked) });
  if (f.type === 'multiselect')
    return React.createElement('select', { key: f.key, multiple: true, 'aria-label': f.label, 'data-testid': name, value: Array.isArray(v) ? v : [], onChange: (e: any) => setOne(f.key, Array.from(e.target.selectedOptions).map((o: any) => o.value)) },
      (f.options ?? []).map((o: any) => React.createElement('option', { key: o.value, value: o.value, 'data-count': o.count }, o.label)));
  if (f.type === 'boolean')
    return React.createElement('input', { key: f.key, type: 'checkbox', 'aria-label': f.label, 'data-testid': name, checked: !!v, onChange: (e: any) => setOne(f.key, e.target.checked || null) });
  if (f.type === 'daterange')
    return React.createElement('span', { key: f.key }, ['start', 'end'].map((side) => React.createElement('input', { key: side, type: 'date', 'aria-label': `${f.label} ${side}`, 'data-testid': `${name}-${side}`, value: (v as any)?.[side] ?? '', onChange: (e: any) => setOne(f.key, { ...(v as any), [side]: e.target.value }) })));
  if (f.type === 'numberrange')
    return React.createElement('span', { key: f.key }, ['min', 'max'].map((side) => React.createElement('input', { key: side, type: 'number', 'aria-label': `${f.label} ${side}`, 'data-testid': `${name}-${side}`, value: (v as any)?.[side] ?? '', onChange: (e: any) => setOne(f.key, { ...(v as any), [side]: e.target.value === '' ? null : Number(e.target.value) }) })));
  return React.createElement('input', { key: f.key, type: f.type === 'date' ? 'date' : 'text', 'aria-label': f.label, 'data-testid': name, value: typeof v === 'string' ? v : '', onChange: (e: any) => setOne(f.key, e.target.value || null) });
};
export const ListFilters = ({ fields = [], values = {}, onChange, onClear }: any) => {
  const [open, setOpen] = React.useState(false);
  const setOne = (k: string, v: any) => onChange({ ...values, [k]: v });
  const quick = fields.filter((f: any) => f.quick).slice(0, 3);
  const activeFields = fields.filter((f: any) => lfActive(values[f.key]) && values[f.key] !== f.default);
  const drawerCount = activeFields.filter((f: any) => !f.quick).length;
  return React.createElement(React.Fragment, null,
    quick.map((f: any) => lfControl(f, values, onChange, setOne)),
    React.createElement('button', { type: 'button', 'data-testid': 'filters-button', onClick: () => setOpen((o) => !o) }, drawerCount ? `Filters · ${drawerCount}` : 'Filters'),
    open ? React.createElement('div', { role: 'dialog', 'aria-label': 'Filters', 'data-testid': 'filters-drawer' },
      fields.filter((f: any) => !f.quick).map((f: any) => React.createElement('label', { key: f.key }, f.label, lfControl(f, values, onChange, setOne))),
      React.createElement('button', { type: 'button', onClick: onClear }, 'Clear'),
      React.createElement('button', { type: 'button', onClick: () => setOpen(false) }, 'Apply')) : null,
    activeFields.length ? React.createElement('div', { 'data-testid': 'filter-chips' },
      activeFields.map((f: any) => React.createElement('button', { key: f.key, type: 'button', 'aria-label': `Remove ${f.label} filter`, onClick: () => setOne(f.key, null) }, `${f.label}: ${f.formatValue ? f.formatValue(values[f.key]) : Array.isArray(values[f.key]) ? values[f.key].join(', ') : String(f.options?.find((o: any) => o.value === values[f.key])?.label ?? (typeof values[f.key] === 'object' ? '' : values[f.key]))}`)),
      React.createElement('button', { type: 'button', onClick: onClear }, 'Clear all')) : null);
};
export const SearchInput = ({ value, onChange, onSearch, onClear: _oc, debounceMs: _d, loading: _l, shortcutHint: _s, size: _sz, placeholder, 'data-testid': testId, ...rest }: any) =>
  React.createElement('input', { type: 'search', placeholder, 'aria-label': rest['aria-label'] ?? placeholder, 'data-testid': testId, value: value ?? '', onChange: (e: any) => { onChange?.(e.target.value); onSearch?.(e.target.value); } });

// Comb trail (mirrors DS PageTrail): scope root auto-prepended, `←` goes to the last trail item via scope.navigate.
const CombScopeCtx = React.createContext<{ root?: { label: string; to: string }; navigate?: (to: string) => void }>({});
export const CombScope = ({ root, navigate, children }: any) => React.createElement(CombScopeCtx.Provider, { value: { root, navigate } }, children);
export const Trail = ({ trail, onBack, backLabel }: any) => {
  const scope = React.useContext(CombScopeCtx);
  // Specs that mock react-router's useNavigate observe the scope navigate through it (the real app wires scope.navigate = useNavigate()).
  let routerNav: any; try { routerNav = useNavigate(); } catch { routerNav = undefined; }
  if (!trail && !onBack) return null;
  let items: any[] = trail ?? [];
  if (scope.root && !(items[0] && items[0].to === scope.root.to)) items = [{ label: scope.root.label, to: scope.root.to }, ...items];
  const last = items[items.length - 1];
  const go = (i: any) => (i.onClick ? i.onClick() : (scope.navigate ?? routerNav)?.(i.to));
  return React.createElement(React.Fragment, null,
    onBack ? React.createElement('button', { 'aria-label': backLabel ?? 'Back', onClick: onBack }) : last ? React.createElement('button', { 'aria-label': `Back to ${last.label}`, 'data-comb-id': 'back', onClick: () => go(last) }) : null,
    items.length ? React.createElement('nav', { 'data-comb-id': 'breadcrumb', 'aria-label': 'Breadcrumb' }, items.map((i: any) => React.createElement('a', { key: i.label, 'data-comb': 'navitem', 'data-comb-to': i.to, href: i.to, onClick: (e: any) => { e.preventDefault(); go(i); } }, i.label))) : null);
};
// Comb page templates — slots render in template order with data-slot markers so specs can assert layout contract.
const slot = (name: string, node: any) => (node ? React.createElement('div', { 'data-slot': name }, node) : null);
// ---- Title area v2 (PageAction objects, filters/search/tabs/export/meta specs) ----
const isPA = (v: any) => !!v && typeof v === 'object' && !Array.isArray(v) && !React.isValidElement(v) && typeof v.id === 'string' && typeof v.label === 'string';
const ICON_KINDS = ['export', 'import', 'print', 'share', 'refresh', 'settings'];
const paButton = (a: any, text: boolean) => {
  const btn = React.createElement('button', {
    key: a.id, type: 'button', 'data-comb-action': a.id, 'data-testid': a.id, 'aria-label': text ? undefined : a.label, title: a.disabledReason,
    disabled: !!a.disabled || undefined, 'aria-disabled': a.disabled ? 'true' : undefined,
    onClick: a.disabled ? undefined : a.onSelect,
  }, text ? [a.icon ?? null, a.label] : (a.icon ?? null));
  const q = a.gate?.quota;
  const exceeded = !!q && !q.isUnlimited && q.limit > 0 && q.used >= q.limit && q.disableOnExceeded;
  return exceeded ? React.cloneElement(btn, { disabled: true, 'aria-disabled': 'true', onClick: undefined }) : btn;
};
const renderAct = (a: any, i?: number) => (isPA(a) ? paButton(a, true) : React.isValidElement(a) ? React.cloneElement(a, { key: i }) : a);
const MoreMenu = ({ items }: any) => {
  const [open, setOpen] = React.useState(false);
  if (!items.length) return null;
  const ordered = [...items.filter((a: any) => a.kind !== 'danger'), ...items.filter((a: any) => a.kind === 'danger')];
  return React.createElement(React.Fragment, null,
    React.createElement('button', { type: 'button', 'aria-label': 'More actions', 'aria-haspopup': 'menu', 'aria-expanded': open, onClick: () => setOpen((o) => !o) }, '⋯'),
    open ? React.createElement('div', { role: 'menu' }, ordered.map((a: any) => React.createElement('button', { key: a.id, role: 'menuitem', disabled: !!a.disabled || undefined, 'data-danger': String(a.kind === 'danger'), onClick: () => { setOpen(false); a.onSelect?.(); } }, a.label))) : null);
};
/** R1 right cluster: secondaries (first 2 visible, the rest into the menu), icon actions (export/refresh/...), then the menu, primary last. */
const titleActions = (p: any) => {
  const sec = (p.secondaryActions ?? p.headerSecondaryActions ?? []) as any[];
  const secArr = Array.isArray(sec) ? sec : [sec];
  const visible = secArr.slice(0, 2);
  const spill = secArr.slice(2).filter(isPA);
  const more = [...spill, ...((p.moreActions ?? []) as any[])];
  const icons = [
    ...(p.export ? [{ id: 'export', label: 'Export', kind: 'export', onSelect: p.export.onExport, disabled: p.export.disabled }] : []),
    ...more.filter((a) => ICON_KINDS.includes(a.kind)),
  ];
  const menu = more.filter((a) => !ICON_KINDS.includes(a.kind));
  return React.createElement(React.Fragment, null,
    p.legacyActions ?? p.actions ?? null,
    visible.map((a, i) => renderAct(a, i)),
    icons.map((a) => paButton(a, false)),
    React.createElement(MoreMenu, { items: menu }),
    p.primaryAction ? (isPA(p.primaryAction) ? paButton(p.primaryAction, true) : p.primaryAction) : null);
};
const isCfg = (f: any) => !!f && typeof f === 'object' && !React.isValidElement(f) && Array.isArray(f.fields);
const r2Filters = (f: any) => (isCfg(f) ? React.createElement(ListFilters, f) : f);
const isCfgBanner = (b: any) => !!b && typeof b === 'object' && !React.isValidElement(b);
const r2Search = (s: any) => (s && typeof s === 'object' && !React.isValidElement(s) ? React.createElement(SearchInput, s) : s);
const r2Tabs = (t: any) => (t && !Array.isArray(t) && !React.isValidElement(t) && Array.isArray(t.items) ? React.createElement(Tabs, t) : t);
export const ListPageTemplate = (p: any) =>
  React.createElement('div', { 'data-template': 'list', 'data-comb-path': 'ListPage', 'aria-busy': p.loading || undefined }, mirrorStatus(p.loading),
    mirrorNotice(p.notice),
    React.createElement('header', { 'data-slot': 'header' },
      React.createElement(Trail, p), React.createElement('h1', null, p.title), quotaSlot(p.quota), p.count != null ? React.createElement('span', { 'data-slot': 'count' }, p.count) : null,
      slot('actions', titleActions(p)), slot('overflow', Array.isArray(p.overflowActions) ? p.overflowActions.map((a: any) => React.createElement('button', { key: a.label, onClick: a.onSelect }, a.label)) : p.overflowActions)),
    p.banner && !isCfgBanner(p.banner) ? p.banner : (isCfgBanner(p.banner) ? React.createElement('div', { role: 'alert', 'data-variant': p.banner.variant }, p.banner.title ?? null, p.banner.message, p.banner.action ? React.createElement('button', { type: 'button', onClick: p.banner.action.onClick }, p.banner.action.label) : null) : null),
    React.createElement(KpiRegion, { kpis: p.kpis, collapsible: p.kpisCollapsible }),
    React.createElement('div', { 'data-slot': 'toolbar' }, p.views ? React.createElement('div', { 'data-slot': 'views' }, p.views) : null, r2Tabs(p.tabs), r2Search(p.search), p.filterConfig ? React.createElement(ListFilters, p.filterConfig) : null, r2Filters(p.filters), p.toolbar, p.toolbarEnd,
      (p.selectedCount ?? 0) > 0 ? React.createElement('div', { 'data-slot': 'bulk' }, React.createElement('span', null, `${p.selectedCount} selected`), p.bulkActions, React.createElement('button', { type: 'button', onClick: p.onClearSelection }, 'Clear selection')) : null),
    p.loading ? Skeleton.Table({ announce: false, 'data-slot': 'loading', count: p.loadingRows, itemTestId: 'list-skeleton-row' }) : null,
    !p.loading && (p.isEmpty ?? p.empty !== undefined) ? React.createElement('div', { 'data-slot': 'empty' }, p.empty) : null,
    !p.loading && p.isFilteredEmpty ? React.createElement('div', { 'data-slot': 'filtered-empty' }, React.createElement('button', { onClick: p.onClearFilters }, 'Clear filters')) : null,
    !p.loading && !(p.isEmpty ?? p.empty !== undefined) ? p.children : null,
    slot('pagination', p.pagination));
export const DetailPageTemplate = (p: any) =>
  React.createElement('div', { 'data-template': 'detail', 'data-comb-path': 'DetailPage', 'aria-busy': p.loading || undefined }, mirrorStatus(p.loading),
    mirrorNotice(p.notice),
    React.createElement('header', { 'data-slot': 'header' },
      React.createElement(Trail, p),
      React.createElement('h1', null, p.title), quotaSlot(p.quota), slot('status', p.status), slot('meta', p.meta),
      slot('actions', titleActions(p)),
      slot('overflow', p.overflowActions && p.overflowActions.map((a: any) =>
        React.createElement('button', { key: a.label, onClick: a.onSelect, 'data-danger': String(!!a.danger) }, a.label)))),
    p.tabs ? React.createElement('div', { 'data-slot': 'tabs', role: 'tablist' }, p.tabs.map((t: any) =>
      React.createElement('button', { key: t.id, role: 'tab', 'aria-selected': t.id === p.activeTab, onClick: () => p.onTabChange?.(t.id) }, t.label))) : null,
    p.loading && !(p.tabs && p.tabs.length) && p.loadingTabs > 0 ? Skeleton.Tabs({ announce: false, 'data-slot': 'tabs-loading' }) : null,
    p.loading ? Skeleton.Detail({ announce: false, 'data-slot': 'loading', itemTestId: 'detail-skeleton-block' }) : React.createElement('main', { 'data-slot': 'main' }, p.children),
    slot('rail', p.sidePanel),
    p.loading && !p.sidePanel && p.loadingAside ? Skeleton.Aside({ announce: false, 'data-slot': 'side-panel-loading' }) : null);
export const FormPageTemplate = (p: any) =>
  React.createElement('div', { 'data-template': 'form', 'data-comb-path': 'FormPage', 'aria-busy': p.loading || undefined }, mirrorStatus(p.loading),
    mirrorNotice(p.notice),
    React.createElement('header', { 'data-slot': 'header' }, React.createElement(Trail, p), React.createElement('h1', null, p.title)),
    p.loading ? Skeleton.Form({ announce: false, 'data-slot': 'loading' }) : (p.sections ?? []).map((sec: any) => React.createElement('section', { key: sec.id, 'data-slot': 'section' }, React.createElement('h2', null, sec.title), sec.content)),
    p.loading ? null : p.children,
    React.createElement('footer', { 'data-slot': 'footer' }, p.destructiveAction,
      p.onCancel ? React.createElement('button', { type: 'button', onClick: p.onCancel }, p.cancelLabel ?? 'Cancel') : null, p.secondaryAction, p.primaryAction));
export const EmptyState = ({ title, description, action }: any) =>
  React.createElement('div', { 'data-testid': 'empty-state' }, React.createElement('p', null, title), description ? React.createElement('p', null, description) : null,
    action ? (React.isValidElement(action) ? action : React.createElement('button', { onClick: (action as any).onClick }, (action as any).label)) : null);
// Mirrors DS ResultState: role alert on error else status, Comb result root keyed by name ?? title.
export const ResultState = ({ status, name, title, description, primaryAction, secondaryAction }: any) =>
  React.createElement('div', { role: status === 'error' ? 'alert' : 'status', 'data-comb': 'result', 'data-comb-id': name ?? title, 'data-status': status },
    React.createElement('h2', null, title),
    description ? React.createElement('p', null, description) : null,
    primaryAction || secondaryAction ? React.createElement('div', null, secondaryAction, primaryAction) : null);
export const ConfirmDialog = ({ open, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', onConfirm, onCancel }: any) =>
  open ? React.createElement('div', { role: 'dialog' }, React.createElement('h2', null, title), React.createElement('p', null, message),
    React.createElement('button', { onClick: onCancel }, cancelLabel), React.createElement('button', { onClick: onConfirm }, confirmLabel)) : null;
export const Tabs = ({ items = [], value, onChange, end }: any) =>
  React.createElement('div', { role: 'tablist' },
    items.map((t: any) =>
      React.createElement('button', { key: t.id, role: 'tab', 'aria-selected': t.id === value, onClick: () => onChange?.(t.id) }, t.icon, t.label)),
    end ? React.createElement('div', { 'data-slot': 'tabs-end' }, end) : null);
// ---- Mirrors of packages/design-system: Skeleton presets, PageNotice, QuotaChip, PageContainer loading status ----
const mkEl = React.createElement;
const skAnnounce = (p: any) => (p.announce === false ? null : mkEl('span', { className: 'sr-only' }, 'Loading…'));
const skItems = (n: number, id: string) => Array.from({ length: n }, (_, i) => mkEl('div', { key: i, 'data-testid': id, 'aria-hidden': 'true' }));
const skPreset = (name: string, item: string | null, dflt: number) => (props: any = {}) =>
  mkEl('div', {
    'data-testid': props['data-testid'] ?? `skeleton-${name}`, 'data-slot': props['data-slot'], 'data-comb-path': props['data-comb-path'],
    role: props.announce === false ? undefined : 'status', 'aria-busy': 'true', className: props.className,
  }, skAnnounce(props), item ? skItems(Math.max(1, Math.floor(props.count ?? dflt)), props.itemTestId ?? item) : null);
const SkeletonBase = ({ variant = 'text', lines = 1, announce = true, ...rest }: any = {}) =>
  mkEl('div', { 'data-testid': rest['data-testid'] ?? `skeleton-${variant}`, 'aria-busy': 'true' }, announce ? mkEl('span', { className: 'sr-only' }, 'Loading…') : null,
    Array.from({ length: variant === 'text' ? Math.max(1, lines) : 1 }, (_, i) => mkEl('div', { key: i, 'data-testid': 'skeleton-item', 'aria-hidden': 'true' })));
export const Skeleton = Object.assign(SkeletonBase, {
  Table: skPreset('table', 'skeleton-row', 6), Cards: skPreset('cards', 'skeleton-card', 3), Form: skPreset('form', 'skeleton-field', 6),
  Fields: skPreset('fields', 'skeleton-field', 4), Detail: skPreset('detail', 'skeleton-block', 3), Kpis: skPreset('kpis', 'skeleton-kpi', 4),
  Settings: skPreset('settings', 'skeleton-settings-card', 2), List: skPreset('list', 'skeleton-list-item', 8), Dashboard: skPreset('dashboard', null, 0),
  Canvas: skPreset('canvas', null, 0), Header: skPreset('header', null, 0), Toolbar: skPreset('toolbar', null, 0),
  Tabs: skPreset('tabs', null, 0), Aside: skPreset('aside', null, 0), Page: skPreset('page', null, 0),
});
/** PageNotice: a node or array; falsy entries dropped; several stack. */
const mirrorNotice = (notice: any) => {
  if (!notice) return null;
  const items = React.Children.toArray(notice).filter((c: any) => c !== '');
  if (items.length === 0) return null;
  if (items.length === 1) return mkEl('div', { 'data-slot': 'notice' }, items[0]);
  return mkEl('div', { 'data-slot': 'notice', 'data-stacked': 'true' }, items.map((c: any, i: number) => mkEl('div', { key: i, 'data-slot': 'notice-item' }, c)));
};
const quotaNum = (v: number) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : v >= 1_000 ? `${(v / 1_000).toFixed(1)}K` : String(Number.isInteger(v) ? v : Math.round(v * 100) / 100));
/** QuotaChip: `quota` object -> chip with a role=meter; any other node renders as-is. */
const mirrorQuota = (q: any) => {
  if (!q) return null;
  if (React.isValidElement(q) || typeof q !== 'object' || !('label' in q) || !('used' in q)) return q;
  const { label, used, limit, isUnlimited = false, warnAt = 0.8, onUpgrade, onBuyMore, showBuyMore = false, upgradeLabel = 'Upgrade' } = q as any;
  const ratio = limit > 0 ? used / limit : used > 0 ? 1 : 0;
  const upgrade = onUpgrade ?? onBuyMore;
  const name = isUnlimited ? `${label}: ${used} used, unlimited` : `${label}: ${used} of ${limit} used`;
  return mkEl('span', { 'data-slot': 'quota', 'data-testid': (q as any)['data-testid'] ?? 'quota-chip', 'data-unlimited': isUnlimited ? 'true' : 'false', 'data-tone': isUnlimited ? 'unlimited' : ratio >= 1 ? 'danger' : ratio >= warnAt ? 'warning' : 'normal' },
    mkEl('span', null, label), mkEl('span', null, isUnlimited ? `${quotaNum(used)} / ∞` : `${quotaNum(used)} / ${quotaNum(limit)}`),
    isUnlimited ? mkEl('span', { className: 'sr-only' }, name) : mkEl('span', { role: 'meter', 'aria-label': name, 'aria-valuemin': 0, 'aria-valuemax': Math.max(limit, 1), 'aria-valuenow': Math.min(used, Math.max(limit, 1)) }),
    upgrade && !isUnlimited && (showBuyMore || ratio >= warnAt) ? mkEl('button', { type: 'button', 'data-slot': 'quota-upgrade', onClick: upgrade }, upgradeLabel) : null);
};
/** PageContainer: aria-busy + the ONE sr-only "Loading…" status while a template is loading. */
const mirrorStatus = (loading: any) => (loading ? mkEl('span', { role: 'status', 'data-testid': 'page-loading-status', className: 'sr-only' }, 'Loading…') : null);
/** List KPI strip: `kpisCollapsible` starts closed unless `defaultOpen`; the "KPIs" toggle opens it. */
const isKpiSpecs = (k: any) => Array.isArray(k) && k.length > 0 && k.every((x: any) => x && typeof x === 'object' && !React.isValidElement(x) && 'label' in x && 'value' in x);
const KpiRegion = ({ kpis: kpisProp, collapsible }: any) => {
  const kpis = isKpiSpecs(kpisProp) ? kpisProp.map((k: any) => React.createElement(KpiCard, { key: k.id, label: k.label, value: k.value, hint: k.hint, badge: k.badge, active: k.active, onClick: k.onClick, 'data-testid': k.testId })) : kpisProp;
  const cfg = collapsible ? (typeof collapsible === 'object' ? collapsible : {}) : null;
  const [open, setOpen] = React.useState(!!cfg?.defaultOpen);
  if (!kpis) return null;
  if (!cfg) return React.createElement('div', { 'data-slot': 'kpis' }, kpis);
  return React.createElement(React.Fragment, null,
    React.createElement('button', { type: 'button', 'data-slot': 'kpi-toggle', 'aria-expanded': open, onClick: () => setOpen((o: boolean) => !o) }, cfg.label ?? 'KPIs'),
    React.createElement('div', { 'data-slot': 'kpis', 'data-state': open ? 'open' : 'closed', hidden: !open }, kpis));
};
const quotaSlot = mirrorQuota;
export const DashboardPageTemplate = (p: any) =>
  React.createElement('div', { 'data-template': 'dashboard', 'data-comb-path': 'DashboardPage', 'aria-busy': p.loading || undefined }, mirrorStatus(p.loading),
    mirrorNotice(p.notice),
    React.createElement('header', { 'data-slot': 'header' },
      React.createElement(Trail, p), React.createElement('h1', null, p.title), quotaSlot(p.quota), p.description ? React.createElement('p', null, p.description) : null,
      slot('meta', p.meta && !isPA(p.meta) && typeof p.meta === 'object' && 'label' in p.meta && !React.isValidElement(p.meta) ? (p.meta.kind === 'quota' ? mirrorQuota(p.meta) : p.meta.label) : p.meta), slot('actions', titleActions(p))),
    slot('filters', r2Filters(p.filters)), slot('tabs', r2Tabs(p.tabs)), slot('toolbar-end', p.toolbarEnd),
    p.loading ? Skeleton.Dashboard({ announce: false, 'data-slot': 'loading' }) : [slot('kpis', p.kpis), slot('primary', p.primary), slot('secondary', p.secondary), slot('bottom', p.bottom), p.children]);
export const SettingsPageTemplate = (p: any) =>
  React.createElement('div', { 'data-template': 'settings', 'data-comb-path': 'SettingsPage', 'aria-busy': p.loading || undefined }, mirrorStatus(p.loading),
    mirrorNotice(p.notice),
    React.createElement('header', { 'data-slot': 'header' }, React.createElement(Trail, p), React.createElement('h1', null, p.title), quotaSlot(p.quota),
      p.description ? React.createElement('p', null, p.description) : null,
      p.metaChip && p.metaChip.label ? React.createElement('span', { 'data-slot': 'meta' }, p.metaChip.label) : null,
      slot('primary-action', titleActions(p))),
    isCfgBanner(p.banner) ? React.createElement('div', { role: 'alert', 'data-variant': p.banner.variant, 'data-slot': 'banner' }, p.banner.title ?? null, p.banner.message, p.banner.action ? React.createElement('button', { type: 'button', onClick: p.banner.action.onClick }, p.banner.action.label) : null) : (p.banner ?? null),
    React.createElement('nav', { 'data-slot': 'sections', role: 'tablist' }, (p.sections ?? []).map((s: any) =>
      React.createElement('button', { key: s.id, role: 'tab', 'aria-selected': s.id === p.activeSection, onClick: () => p.onSectionChange?.(s.id) }, s.label))),
    p.loading && !p.keepChildrenWhileLoading ? Skeleton.Settings({ announce: false, 'data-slot': 'loading' }) : React.createElement('main', { 'data-slot': 'main' }, p.children));
export const SettingsCard = (p: any) =>
  React.createElement('section', null, p.title ? React.createElement('h2', null, p.title) : null, p.children);
const slugifyId = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
// Mirrors the real Menu: items render only while open; ids derive from `name`.
export const Menu = ({ trigger, items = [], name, 'data-testid': testId }: any) => {
    const [open, setOpen] = React.useState(false);
    const id = testId ?? (name ? name : 'menu');
    React.useEffect(() => {
        if (!open) return;
        const h = (e: any) => { if (!e.target?.closest?.('[role="menu"],[aria-haspopup="menu"]')) setOpen(false); };
        document.addEventListener('mousedown', h);
        return () => document.removeEventListener('mousedown', h);
    }, [open]);
    const trig = React.cloneElement(trigger, {
        onClick: (e: any) => { trigger.props?.onClick?.(e); setOpen((o: boolean) => !o); },
        'aria-haspopup': 'menu', 'aria-expanded': open,
    });
    return React.createElement(React.Fragment, null, trig, open ? React.createElement('div', { role: 'menu', 'data-testid': id },
        items.map((it: any, i: number) => React.createElement('button', {
            key: `${it.label}-${i}`, role: 'menuitem', 'data-testid': `${id}-${slugifyId(it.label)}`, 'aria-disabled': it.disabled ? 'true' : undefined,
            onClick: (e: any) => { e.stopPropagation(); if (it.disabled) return; it.onSelect(); setOpen(false); },
        }, it.label))) : null);
};
export const KpiCard = ({ label, value, hint, badge, active, onClick, 'data-testid': testId }: any) =>
    React.createElement('div', { 'data-testid': testId, onClick, ...(onClick ? { role: 'button', 'aria-pressed': !!active } : {}) }, React.createElement('span', null, label), badge != null && badge !== false ? React.createElement('span', { 'data-testid': 'kpi-badge' }, badge) : null, React.createElement('span', null, value),
        hint != null && hint !== false ? React.createElement('span', { 'data-slot': 'kpi-hint' }, hint) : null);
export const StatusBadge = ({ status, label, 'data-testid': testId }: any) => React.createElement('span', { 'data-testid': testId, 'data-status': status }, label ?? status);
export const Link = ({ children, ...rest }: any) => React.createElement('a', rest, children);
export const Alert = ({ title, children, variant, action, 'data-testid': testId }: any) =>
    React.createElement('div', { role: 'alert', 'data-variant': variant, 'data-testid': testId }, title ? React.createElement('p', null, title) : null, children,
        action ? React.createElement('button', { type: 'button', onClick: action.onClick }, action.label) : null);

export const SegmentedControl = ({ options = [], value, onChange, 'data-testid': testId, 'aria-label': ariaLabel }: any) =>
  React.createElement(
    'div',
    { role: 'radiogroup', 'aria-label': ariaLabel, 'data-testid': testId },
    options.map((o: any) =>
      React.createElement(
        'button',
        { key: o.value, type: 'button', role: 'radio', 'aria-checked': value === o.value, 'aria-pressed': value === o.value, disabled: o.disabled, onClick: () => onChange?.(o.value) },
        o.label,
      ),
    ),
  );

// Form primitive stubs — native elements carrying label, testid, value/onChange.
const fieldWrap = (name: any, label: any, error: any, el: any, id?: any) =>
  label || error ? React.createElement('div', null, label ? React.createElement('label', { htmlFor: el?.props?.id ?? `f-${name}` }, label) : null, el, error ? React.createElement('p', { role: 'alert' }, error) : null) : el;
const numberStub = (kind: string) => ({ label, hint: _h, error, size: _sz, name, value, onChange, currency: _cur, locale: _loc, fractionDigits: _fd, allowNegative: _an, defaultValue, ...rest }: any) =>
  fieldWrap(name, label, error, React.createElement('input', {
    id: rest.id ?? (label ? `f-${name}` : undefined), name, type: 'number', 'data-kind': kind,
    ...(value !== undefined ? { value: value ?? '' } : { defaultValue: defaultValue ?? '' }),
    onChange: (e: any) => onChange?.(e.target.value === '' ? null : Number(e.target.value)), ...rest }));
export const NumberInput = numberStub('number');
export const CurrencyInput = numberStub('currency');
export const DatePicker = ({ label, hint: _h, error, size: _sz, name, onChange, weekStartsOn: _w, isDateDisabled: _d, today: _t, trailing: _tr, ...rest }: any) =>
  fieldWrap(name, label, error, React.createElement('input', { id: rest.id ?? (label ? `f-${name}` : undefined), name, type: 'date', onChange: (e: any) => onChange?.(e.target.value), ...rest }));
export const DateInput = DatePicker;
export const TimePicker = ({ label, hint: _h, error, size: _sz, name, onChange, format: _f, step: _st, minTime: _mi, maxTime: _ma, ...rest }: any) =>
  fieldWrap(name, label, error, React.createElement('input', { id: rest.id ?? (label ? `f-${name}` : undefined), name, type: 'time', onChange: (e: any) => onChange?.(e.target.value), ...rest }));
export const Checkbox = ({ label, description: _d, indeterminate: _i, name, ...rest }: any) =>
  React.createElement('label', null, React.createElement('input', { type: 'checkbox', name, ...rest }), label);
export const Switch = ({ label, name, checked, onCheckedChange, disabled, 'data-testid': testId, ...rest }: any) =>
  React.createElement('button', { type: 'button', role: 'switch', name, 'aria-checked': !!checked, 'aria-label': label, disabled, 'data-testid': testId, onClick: () => onCheckedChange?.(!checked), ...rest });
export const RadioGroup = ({ name, label, options = [], value, onChange, disabled, 'data-testid': testId }: any) =>
  React.createElement('div', { role: 'radiogroup', 'aria-label': label, 'data-testid': testId ?? `radio-${name}` },
    options.map((o: any) => React.createElement('label', { key: o.value }, React.createElement('input', { type: 'radio', name, value: o.value, checked: value === o.value, disabled: disabled || o.disabled, 'data-testid': `radio-${name}-${o.value}`, onChange: () => onChange?.(o.value) }), o.label)));
export const IconButton = ({ label, icon, variant, size, tooltipSide: _t, hideTooltip: _h, selected, loading, ...rest }: any) =>
  React.createElement('button', { type: 'button', 'aria-label': label, title: label, 'data-comb': 'icon-button', 'data-variant': variant, 'data-size': size, 'data-selected': selected ? 'true' : undefined, 'data-loading': loading ? 'true' : undefined, ...rest }, icon);
export const ColumnsMenu = ({ label = 'Columns' }: any) => React.createElement('button', { type: 'button', 'aria-label': label }, label);
export const DataTable = ({ columns = [], rows = [], rowKey, loading, emptyState, onRowClick, rowActions, getRowProps, hiddenColumns, sortKey, sortDir, onSortChange, footer, selectedKeys, onSelectionChange, 'data-testid': testId }: any) => {
  const [open, setOpen] = React.useState<string | null>(null);
  if (loading) return React.createElement('div', { 'data-testid': 'datatable-loading' });
  if (rows.length === 0) return React.createElement('div', null, emptyState);
  const hid = new Set(hiddenColumns ?? []);
  const cols = columns.filter((c: any) => !hid.has(c.key));
  return React.createElement('table', { 'data-testid': testId },
    React.createElement('thead', null, React.createElement('tr', null,
      onSelectionChange ? React.createElement('th', { key: '__sel' }) : null,
      cols.map((c: any) => React.createElement('th', { key: c.key, 'aria-sort': sortKey === c.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined },
        c.sortable && onSortChange
          ? React.createElement('button', { type: 'button', 'data-testid': `${testId ?? 'datatable'}-sort-${c.key}`, onClick: () => onSortChange(c.key, sortKey === c.key && sortDir === 'asc' ? 'desc' : 'asc') }, c.header)
          : c.header)),
      rowActions ? React.createElement('th', { key: '__act' }) : null)),
    React.createElement('tbody', null, rows.map((r: any) => {
      const key = rowKey(r);
      const { className: _cn, ...rp } = getRowProps?.(r) ?? {};
      return React.createElement('tr', { key, ...rp, onClick: onRowClick ? () => onRowClick(r) : undefined },
        onSelectionChange ? React.createElement('td', { key: '__sel' }, React.createElement('input', { type: 'checkbox', 'aria-label': 'Select row', checked: !!selectedKeys?.has(key), onClick: (e: any) => e.stopPropagation(), onChange: () => { const n = new Set(selectedKeys ?? []); n.has(key) ? n.delete(key) : n.add(key); onSelectionChange(n); } })) : null,
        cols.map((c: any) => React.createElement('td', { key: c.key, 'data-align': c.align }, c.render ? c.render(r) : String(r[c.key] ?? ''))),
        rowActions ? React.createElement('td', { key: '__act', onClick: (e: any) => e.stopPropagation() },
          React.createElement('button', { type: 'button', 'aria-label': 'Row actions', 'data-testid': `${testId ?? 'datatable'}-actions-${key}`, onClick: () => setOpen(open === key ? null : key) }, 'Actions'),
          open === key ? React.createElement('div', { role: 'menu' }, rowActions(r).map((it: any, i: number) => React.createElement('button', { key: `${it.label}-${i}`, role: 'menuitem', disabled: it.disabled, onClick: () => { it.onSelect(); setOpen(null); } }, it.label))) : null) : null);
    })),
    footer ? React.createElement('tfoot', null, React.createElement('tr', null, React.createElement('td', { colSpan: cols.length + 2 }, footer))) : null);
};
export const DateTimePicker = ({ label, hint: _h, error, name, onChange, defaultTime: _dt, minDate: _mi, maxDate: _ma, format: _f, step: _st, today: _t, ...rest }: any) =>
  fieldWrap(name, label, error, React.createElement('input', { id: rest.id ?? (label ? `f-${name}` : undefined), name, type: 'datetime-local', onChange: (e: any) => onChange?.(e.target.value), ...rest }));

// ---- Comb layout primitives: passthrough wrappers carrying data-testid / className ----
const passthrough = (defaultTestId: string, tag = 'div') => ({ children, className, 'data-testid': testId, as, ...rest }: any) =>
  React.createElement(as || tag, { className, 'data-testid': testId ?? defaultTestId, ...(rest['aria-label'] ? { 'aria-label': rest['aria-label'] } : {}),
    // Grid.Item span (3 | 4 | 6 | 8 | 12 | 'full') drives the real DS column classes; expose it for layout specs.
    ...(rest.span != null && typeof rest.span !== 'object' ? { 'data-span': String(rest.span) } : {}) }, children);
export const GridItem = passthrough('grid-item');
export const Grid: any = passthrough('grid');
Grid.Item = GridItem;
export const Stack = passthrough('stack');
export const Region = ({ title, description, actions, children, 'data-testid': testId }: any) =>
  React.createElement('section', { 'data-testid': testId ?? 'region' },
    title ? React.createElement('h2', null, title) : null,
    description ? React.createElement('p', null, description) : null,
    actions ?? null,
    children);
export const Split = ({ rail, children, 'data-testid': testId }: any) =>
  React.createElement('div', { 'data-testid': testId ?? 'split' },
    React.createElement('div', { 'data-testid': 'split-main' }, children),
    rail ? React.createElement('aside', { 'data-testid': 'split-rail' }, rail) : null);
export const FormField = ({ label, children }: any) =>
  React.createElement('div', null, label ? React.createElement('label', null, label) : null, children);
export const Progress = ({ value, max = 100, label, showValue, 'data-testid': testId }: any) =>
  React.createElement('div', { role: 'progressbar', 'aria-valuenow': value, 'aria-valuemax': max, 'data-testid': testId }, label ?? null, showValue ? String(value) : null);

// ---- Real DS patterns that carry behaviour the specs rely on (search, gaps, direction) ----
// @ts-ignore -- resolved by the vitest '@ds-real' alias
export { PeopleSelector } from '@ds-real/components/PeopleSelector';
// @ts-ignore -- resolved by the vitest '@ds-real' alias
export { Sparkline } from '@ds-real/components/Sparkline';
// @ts-ignore -- resolved by the vitest '@ds-real' alias
export { TrendIndicator } from '@ds-real/components/TrendIndicator';
// @ts-ignore -- resolved by the vitest '@ds-real' alias
export { StatusLegend } from '@ds-real/components/StatusLegend';
// Mirrors the real FileUpload: a role="button" drop zone (UploadCloud icon + prompt)
// whose click opens the hidden file input. No aria-label on the zone so
// getByLabelText still resolves to the input alone.
export const FileUpload = ({ name, 'aria-label': ariaLabel, accept, disabled, multiple, onChange, prompt, 'data-testid': testId }: any) => {
  const inputRef = React.useRef<HTMLInputElement>(null);
  return React.createElement('div', {
      role: 'button', tabIndex: disabled ? -1 : 0, 'aria-disabled': disabled || undefined,
      onClick: () => { if (!disabled) inputRef.current?.click(); },
    },
    React.createElement('svg', { 'data-testid': 'icon-UploadCloud', 'aria-hidden': 'true' }),
    prompt != null ? React.createElement('span', { 'data-slot': 'upload-prompt' }, prompt) : null,
    React.createElement('input', { ref: inputRef, type: 'file', name, 'aria-label': ariaLabel, accept, disabled, multiple, 'data-testid': testId, onClick: (e: any) => e.stopPropagation(), onChange: (e: any) => onChange?.(Array.from(e.target.files ?? [])) }));
};

export const ChipGroup = ({ name, label, options = [], value = [], onChange, 'data-testid': testId }: any) =>
  React.createElement('div', { role: 'group', 'aria-label': label ?? name, 'data-testid': testId },
    options.map((o: any) => React.createElement('button', {
      key: o.value, type: 'button', role: 'checkbox', 'aria-checked': value.includes(o.value),
      onClick: () => onChange(value.includes(o.value) ? value.filter((v: string) => v !== o.value) : [...value, o.value]),
    }, o.label)));

export const Banner = ({ children, action, 'data-testid': testId }: any) =>
  React.createElement('div', { role: 'alert', 'data-testid': testId }, children,
    action ? React.createElement('button', { type: 'button', onClick: action.onClick }, action.label) : null);
export const CustomFieldsPanel = ({ title, fields = [], 'data-testid': testId }: any) =>
  React.createElement('section', { 'aria-label': title, 'data-testid': testId ?? 'cf-panel-stub' }, fields.map((f: any) => f.field_key).join(','));

export const CountUp = ({ value }: any) => React.createElement(React.Fragment, null, value);
export const useCountUp = (v: number) => v;
export const KpiGrid = ({ children }: any) => React.createElement('div', null, children);
// Stepper (used by LeadJourneyStepper): renders each step label so getByText works.
export const Stepper = ({ steps = [], current, className }: any) =>
  React.createElement('ol', { className, 'data-testid': 'stepper' },
    steps.map((s: any, i: number) =>
      React.createElement('li', { key: i, 'aria-current': i === current ? 'step' : undefined }, s.label)));

/** Selectable item/row class helpers: values copied from packages/design-system/src/utils/selectableItem.ts. */
export const ITEM_BASE = 'relative transition-colors duration-nb-short3';
export const ITEM_HOVER = 'hover:bg-fg/state-hover';
export const ITEM_FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-1 focus-visible:ring-offset-surface';
export const ITEM_SELECTED = 'bg-selected text-selected-fg font-semibold shadow-nb-selected-bar rtl:shadow-nb-selected-bar-rtl hover:bg-selected-hover';
export const ITEM_SELECTED_ATTR = 'data-[selected=true]:bg-selected data-[selected=true]:text-selected-fg data-[selected=true]:font-semibold data-[selected=true]:shadow-nb-selected-bar rtl:data-[selected=true]:shadow-nb-selected-bar-rtl data-[selected=true]:hover:bg-selected-hover data-[selected=true]:hover:text-selected-fg data-[selected=true]:active:bg-selected-hover';
export const ROW_HOVER = 'hover:bg-surface-hover';
export const ROW_CHECKED = 'bg-selected hover:bg-selected-hover';
export const ROW_SELECTED = 'bg-selected text-selected-fg font-semibold hover:bg-selected-hover [&>td:first-child]:shadow-nb-selected-bar rtl:[&>td:first-child]:shadow-nb-selected-bar-rtl';
export const ITEM_ACTIVE = 'bg-fg/state-hover';
export const ITEM_DISABLED = 'opacity-50 cursor-not-allowed';
export const selectableItemClass = (opts: { selected?: boolean; disabled?: boolean; focus?: boolean } = {}): string => {
  const { selected = false, disabled = false, focus = true } = opts;
  return [ITEM_BASE, focus ? ITEM_FOCUS : '', disabled ? ITEM_DISABLED : selected ? ITEM_SELECTED : ITEM_HOVER, disabled && selected ? ITEM_SELECTED : ''].filter(Boolean).join(' ');
};
