import { useEffect, useState } from 'react';

/** Trails `value` by `delay` ms; clearing (null) applies at once so "Clear" never lags. */
export function useDebouncedConditions<T>(value: T | null, delay = 300): T | null {
  const [debounced, setDebounced] = useState<T | null>(value);
  useEffect(() => {
    if (value === null) { setDebounced(null); return undefined; }
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}
