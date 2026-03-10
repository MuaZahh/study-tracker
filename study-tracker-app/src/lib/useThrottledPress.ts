import { useRef, useCallback } from 'react';

/**
 * Returns a function that ignores rapid repeated calls within the cooldown period.
 * Use on any button/action to prevent double-taps.
 */
export function useThrottledPress<T extends (...args: any[]) => any>(
  callback: T,
  cooldownMs = 400,
): T {
  const lastPress = useRef(0);
  return useCallback(
    ((...args: any[]) => {
      const now = Date.now();
      if (now - lastPress.current < cooldownMs) return;
      lastPress.current = now;
      return callback(...args);
    }) as T,
    [callback, cooldownMs],
  );
}
