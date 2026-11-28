import { describe, it, expect } from 'vitest';
import { conditionsToFilter } from './leadConditionAdapter';

describe('Given a drawer condition group', () => {
  it.each([
    ['not_contains', 'ncontains', 'x'],
    ['starts_with', 'starts_with', 'x'],
    ['ends_with', 'ends_with', 'x'],
    ['gte', 'gte', '5'],
    ['lte', 'lte', '5'],
    ['between', 'between', ['1', '5']],
    ['in', 'in', ['a', 'b']],
    ['contains', 'contains', 'x'],
    ['equals', 'eq', 'x'],
  ] as const)('when the operator is %s, then the API filter op is %s with the same value', (operator, op, value) => {
    const out = conditionsToFilter({ combinator: 'and', children: [{ field: 'company', operator: operator as any, value: value as any }] });
    expect(out?.rules[0]).toMatchObject({ field: 'company', op, value });
  });
  it('when an operator needs no value, then it maps to is_null / not_null', () => {
    const out = conditionsToFilter({ combinator: 'or', children: [{ field: 'company', operator: 'is_empty' }, { field: 'email', operator: 'is_not_empty' }] });
    expect(out?.rules.map((r: any) => r.op)).toEqual(['is_null', 'not_null']);
  });
});
