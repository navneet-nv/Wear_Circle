/** Lower case, no accents, single spaces, and a space at both ends so that only whole words match. */
export function normalise(text: string): string {
  const plain = text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  return ` ${plain.replace(/[^a-z0-9]+/g, ' ').trim()} `;
}

/** Whether a normalised text has one of these words or phrases in it. */
export function mentions(normalised: string, words: readonly string[]): boolean {
  return words.some((word) => normalised.includes(` ${word} `));
}
