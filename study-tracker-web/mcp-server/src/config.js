import { z } from 'zod';

const NODE_ENVS = ['development', 'test', 'production'];
const LOG_LEVELS = ['debug', 'info', 'warn', 'error'];

const DEV_DEFAULT_PROJECT_ID = 'demo-study-tracker';

/**
 * Treat empty-string environment values as absent so defaults apply.
 */
const optionalString = z
  .string()
  .transform((value) => value.trim())
  .transform((value) => (value === '' ? undefined : value))
  .optional();

const envSchema = z.object({
  NODE_ENV: optionalString.pipe(z.enum(NODE_ENVS).default('development')),
  PORT: optionalString.pipe(
    z.coerce
      .number({ message: 'PORT must be a number' })
      .int('PORT must be an integer')
      .min(1, 'PORT must be between 1 and 65535')
      .max(65535, 'PORT must be between 1 and 65535')
      .default(8080)
  ),
  GOOGLE_CLOUD_PROJECT: optionalString,
  FIRESTORE_USER_ID: optionalString.pipe(z.string().default('default-user')),
  STUDY_TIME_ZONE: optionalString.pipe(
    z
      .string()
      .default('Asia/Colombo')
      .refine(isValidTimeZone, {
        message: 'STUDY_TIME_ZONE must be a valid IANA time zone (e.g. Asia/Colombo)',
      })
  ),
  MCP_API_KEY: optionalString,
  LOG_LEVEL: optionalString.pipe(z.enum(LOG_LEVELS).default('info')),
});

function isValidTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export class ConfigError extends Error {
  constructor(problems) {
    const lines = problems.map((problem) => `  - ${problem}`).join('\n');
    super(`Invalid MCP server configuration:\n${lines}`);
    this.name = 'ConfigError';
    this.problems = Object.freeze([...problems]);
  }
}

/**
 * Parse and validate environment configuration.
 *
 * - Fails fast with one aggregated, readable error listing every problem.
 * - MCP_API_KEY is always required: the server must never start unauthenticated.
 * - GOOGLE_CLOUD_PROJECT is required in production; development and test fall
 *   back to a demo emulator project id so local runs never touch production.
 *
 * @param {NodeJS.ProcessEnv} [env=process.env]
 * @returns {Readonly<{nodeEnv: string, port: number, googleCloudProject: string,
 *   firestoreUserId: string, studyTimeZone: string, mcpApiKey: string, logLevel: string}>}
 */
export function loadConfig(env = process.env) {
  const parsed = envSchema.safeParse({
    NODE_ENV: env.NODE_ENV,
    PORT: env.PORT,
    GOOGLE_CLOUD_PROJECT: env.GOOGLE_CLOUD_PROJECT,
    FIRESTORE_USER_ID: env.FIRESTORE_USER_ID,
    STUDY_TIME_ZONE: env.STUDY_TIME_ZONE,
    MCP_API_KEY: env.MCP_API_KEY,
    LOG_LEVEL: env.LOG_LEVEL,
  });

  const problems = [];

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'environment';
      problems.push(`${key}: ${issue.message}`);
    }
    throw new ConfigError(problems);
  }

  const values = parsed.data;
  const isProduction = values.NODE_ENV === 'production';

  if (!values.MCP_API_KEY) {
    problems.push('MCP_API_KEY: required. The server must not start without a Bearer key.');
  }

  let googleCloudProject = values.GOOGLE_CLOUD_PROJECT;
  if (!googleCloudProject) {
    if (isProduction) {
      problems.push('GOOGLE_CLOUD_PROJECT: required in production.');
    } else {
      googleCloudProject = DEV_DEFAULT_PROJECT_ID;
    }
  }

  if (problems.length > 0) {
    throw new ConfigError(problems);
  }

  return Object.freeze({
    nodeEnv: values.NODE_ENV,
    port: values.PORT,
    googleCloudProject,
    firestoreUserId: values.FIRESTORE_USER_ID,
    studyTimeZone: values.STUDY_TIME_ZONE,
    mcpApiKey: values.MCP_API_KEY,
    logLevel: values.LOG_LEVEL,
  });
}
