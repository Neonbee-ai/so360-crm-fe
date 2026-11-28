import type { ConditionFieldDef, ConditionGroup, ConditionOperator, ConditionRule } from '@so360/design-system';
import { filterableFields, serializeFilter, type FilterGroup, type FilterOperator, type FilterRule } from './leadFilterModel';

/** DS ConditionBuilder operators → the lead-query operators the backend `filter` param accepts. */
const OPERATOR_MAP: Record<ConditionOperator, FilterOperator> = {
  equals: 'eq',
  not_equals: 'neq',
  contains: 'contains',
  not_contains: 'ncontains',
  starts_with: 'starts_with',
  ends_with: 'ends_with',
  gt: 'gt',
  gte: 'gte',
  lt: 'lt',
  lte: 'lte',
  between: 'between',
  in: 'in',
  is_empty: 'is_null',
  is_not_empty: 'not_null',
};

/** Fields a lead condition can test (attribution columns only when the flag is on). */
export function leadConditionFields(includeAttribution: boolean): ConditionFieldDef[] {
  return filterableFields(includeAttribution).map((f) => ({
    key: f.key,
    label: f.label,
    type: f.type === 'enum' || f.type === 'boolean' ? 'select' : f.type,
    ...(f.options ? { options: f.options } : {}),
  }));
}

const isGroupNode = (n: ConditionRule | ConditionGroup): n is ConditionGroup => 'children' in n;

const toFilterNode = (n: ConditionRule | ConditionGroup): FilterRule | FilterGroup =>
  isGroupNode(n)
    ? { combinator: n.combinator, rules: n.children.map(toFilterNode) }
    : { field: n.field, op: OPERATOR_MAP[n.operator], value: n.value };

/** Cleaned (incomplete rules pruned) backend filter tree for a drawer condition group, or null when nothing is set. */
export function conditionsToFilter(group: ConditionGroup | null | undefined): FilterGroup | null {
  if (!group) return null;
  return serializeFilter({ combinator: group.combinator, rules: group.children.map(toFilterNode) });
}
