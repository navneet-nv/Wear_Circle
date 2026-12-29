import { FORMALITY, type ItemAttributes } from '@wearcircle/shared';

/** What an item means, in words. Its embedding is compared with that of an occasion. */
export function embeddingText(attributes: ItemAttributes): string {
  const { name, category, colors, pattern, formality, description } = attributes;
  return [
    `${name}.`,
    `${category.replaceAll('_', ' ')}.`,
    `Colours: ${colors.map((color) => color.name).join(', ')}.`,
    `Pattern: ${pattern}.`,
    // The word says more to the model than a number would
    `Formality: ${FORMALITY[formality]}.`,
    description,
  ].join(' ');
}
