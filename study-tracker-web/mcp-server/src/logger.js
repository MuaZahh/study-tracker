const LEVEL_RANK = Object.freeze({ debug: 10, info: 20, warn: 30, error: 40 });

/**
 * Minimal structured JSON logger. One JSON object per line on stdout/stderr.
 * Callers must never pass Authorization header values or request bodies.
 *
 * @param {{ logLevel: string }} config
 */
export function createLogger(config) {
  const threshold = LEVEL_RANK[config.logLevel] ?? LEVEL_RANK.info;

  function emit(level, message, fields = {}) {
    if (LEVEL_RANK[level] < threshold) {
      return;
    }
    const line = JSON.stringify({
      severity: level,
      time: new Date().toISOString(),
      message,
      ...fields,
    });
    if (level === 'error' || level === 'warn') {
      console.error(line);
    } else {
      console.log(line);
    }
  }

  return Object.freeze({
    debug: (message, fields) => emit('debug', message, fields),
    info: (message, fields) => emit('info', message, fields),
    warn: (message, fields) => emit('warn', message, fields),
    error: (message, fields) => emit('error', message, fields),
  });
}
