import { EnvError, parseEnv, type Env } from './env.ts';

/** For entrypoints: returns the environment, or prints what is wrong and stops the process. */
export function loadEnvOrExit(): Env {
  try {
    return parseEnv(process.env);
  } catch (error) {
    if (!(error instanceof EnvError)) throw error;
    // The logger needs a valid env, so this one message goes straight to stderr
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  }
}
