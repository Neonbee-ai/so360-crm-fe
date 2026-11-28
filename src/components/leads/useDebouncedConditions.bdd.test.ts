import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDebouncedConditions } from './useDebouncedConditions';

afterEach(() => vi.useRealTimers());

describe('Given the conditions drawer feeding the leads query', () => {
  it('when conditions change rapidly, then only the last value is applied after 300ms', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ v }) => useDebouncedConditions<string>(v), { initialProps: { v: 'a' as string | null } });
    rerender({ v: 'ab' }); rerender({ v: 'abc' });
    act(() => { vi.advanceTimersByTime(299); });
    expect(result.current).toBe('a');
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current).toBe('abc');
  });
  it('when conditions are cleared, then null applies immediately', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ v }) => useDebouncedConditions<string>(v, 300), { initialProps: { v: 'a' as string | null } });
    rerender({ v: null });
    expect(result.current).toBeNull();
  });
});
