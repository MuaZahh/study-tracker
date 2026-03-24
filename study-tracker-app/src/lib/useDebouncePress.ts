import { useRef, useCallback } from 'react';

/**
 * Returns a wrapped function that ignores rapid subsequent calls within the delay period.
 * Use on any button/action to prevent double-taps.
 *
 * @param callback - The function to debounce
 * @param delay - Cooldown period in milliseconds (default 400ms)
 */
export function useDebouncePress<T extends (...args: any[]) => any>(
  callback: T,
  delay = 400,
): T {
  const lastPress = useRef(0);
  return useCallback(
    ((...args: any[]) => {
      const now = Date.now();
      if (now - lastPress.current < delay) return;
      lastPress.current = now;
      return callback(...args);
    }) as T,
    [callback, delay],
  );
}
