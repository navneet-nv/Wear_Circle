const RETRYABLE = {
  /** No answer within the time limit. */
  timeout: true,
  /** The provider is down, overloaded or limiting us. */
  unavailable: true,
  /** The photo could not be downloaded. */
  image_unavailable: true,
  /** The answer broke the schema twice. */
  invalid_output: true,
  /** The provider declined to answer. */
  refused: false,
  /** The provider could not use the request, for example a broken photo. */
  rejected: false,
  /** The account has no credit left. */
  out_of_credit: false,
  /** Wrong key, or a model that does not exist. */
  misconfigured: false,
} as const;

export type AiErrorCode = keyof typeof RETRYABLE;

/** `retryable` says whether the same call can work later without anyone fixing something first. */
export class AiError extends Error {
  override name = 'AiError';
  readonly code: AiErrorCode;
  readonly retryable: boolean;

  constructor(code: AiErrorCode, message: string) {
    super(message);
    this.code = code;
    this.retryable = RETRYABLE[code];
  }
}
