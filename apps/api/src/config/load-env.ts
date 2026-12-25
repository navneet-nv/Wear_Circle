import { EnvError, parseEnv, type Env } from './env.ts';

type Parse<T> = (source: Record<string, string | undefined>) => T;

/** For entrypoints: returns the environment, or prints what is wrong and stops the process. */
export function loadEnvOrExit(): Env;
export function loadEnvOrExit<T>(parse: Parse<T>): T;
export function loadEnvOrExit(parse: Parse<unknown> = parseEnv): unknown {
  try {
    return parse(process.env);
  } catch (error) {
    if (!(error instanceof EnvError)) throw error;
    // The logger needs a valid env, so this one message goes straight to stderr
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  }
}
