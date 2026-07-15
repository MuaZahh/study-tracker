import { loadConfig } from './config.js';
import { createApp } from './app.js';
import { createLogger } from './logger.js';
import { getDb } from './firebaseAdmin.js';
import { createFirestoreStudyRepository } from './repositories/firestoreStudyRepository.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

function main() {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }

  const logger = createLogger(config);
  const repository = createFirestoreStudyRepository({
    db: getDb(config),
    userId: config.firestoreUserId,
    timeZone: config.studyTimeZone,
    logger,
  });
  const app = createApp(config, { repository, logger });

  const httpServer = app.listen(config.port, '0.0.0.0', () => {
    logger.info('listening', {
      port: config.port,
      nodeEnv: config.nodeEnv,
      project: config.googleCloudProject,
    });
  });

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info('shutdown initiated', { signal });
    const forceExit = setTimeout(() => {
      logger.error('shutdown timed out; forcing exit', { signal });
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExit.unref();
    httpServer.close((error) => {
      if (error) {
        logger.error('shutdown error', { error: error.message });
        process.exit(1);
      }
      logger.info('shutdown complete', { signal });
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main();
