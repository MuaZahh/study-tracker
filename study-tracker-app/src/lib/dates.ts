/**
 * Local-timezone date utilities.
 *
 * IMPORTANT: Never use `date.toISOString().split('T')[0]` for date-only
 * operations — `toISOString()` converts to UTC, which shifts the date for
 * users in non-zero UTC offsets (e.g. IST → dates appear one day early).
 *
 * Use these helpers instead to stay in the device's local timezone.
 */

/** Format a Date as YYYY-MM-DD in the device's LOCAL timezone. */
export function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Get today's date as YYYY-MM-DD in the device's LOCAL timezone. */
export function todayLocal(): string {
  return formatLocalDate(new Date());
}
