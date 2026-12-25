import { z } from 'zod';

type Node = Record<string, unknown>;

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const childrenOf = (node: Node, key: string): Node[] => {
  const value = node[key];
  return Array.isArray(value) ? value.filter(isNode) : [];
};
const requiredKeys = (node: Node) =>
  new Set(Array.isArray(node['required']) ? node['required'] : []);

/** 1, 2, 3, 4, 5 becomes "a whole number from 1 to 5", because only text enums are documented. */
function asRange(values: unknown): Node | null {
  if (!Array.isArray(values)) return null;
  const numbers = values.filter((value) => typeof value === 'number').sort((a, b) => a - b);
  const [first] = numbers;
  if (first === undefined || numbers.length !== values.length) return null;
  if (!numbers.every((value, index) => value === first + index)) return null;
  return { type: 'integer', minimum: first, maximum: first + numbers.length - 1 };
}

function strict(node: Node): Node {
  const range = asRange(node['enum']);
  if (range) return range;

  const result: Node = { ...node };
  delete result['$schema'];
  if (isNode(node['properties'])) {
    const required = requiredKeys(node);
    const properties = Object.entries(node['properties']).map(([key, value]) => {
      const child = strict(isNode(value) ? value : {});
      return [key, required.has(key) ? child : { anyOf: [child, { type: 'null' }] }] as const;
    });
    result['properties'] = Object.fromEntries(properties);
    result['required'] = properties.map(([key]) => key);
    result['additionalProperties'] = false;
  }
  if (isNode(node['items'])) result['items'] = strict(node['items']);
  if (Array.isArray(node['anyOf'])) result['anyOf'] = childrenOf(node, 'anyOf').map(strict);
  return result;
}

/**
 * OpenAI's strict mode guarantees the shape of the answer, but it wants every field to be required.
 * Optional fields are therefore sent as "required, but may be null".
 */
export function toStrictJsonSchema(schema: z.ZodType): Node {
  return strict(z.toJSONSchema(schema, { io: 'input' }));
}

function restore(value: unknown, node: Node): unknown {
  const branch = childrenOf(node, 'anyOf').find((option) => option['type'] !== 'null');
  if (branch && value !== null) return restore(value, branch);

  const items = node['items'];
  if (Array.isArray(value) && isNode(items)) return value.map((entry) => restore(entry, items));

  const properties = node['properties'];
  if (!isNode(value) || !isNode(properties)) return value;
  const required = requiredKeys(node);
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key, entry]) => entry !== null || required.has(key))
      .map(([key, entry]) => {
        const child = properties[key];
        return [key, isNode(child) ? restore(entry, child) : entry];
      }),
  );
}

/** The way back: a null in an optional field means "left out", which is what our schemas expect. */
export function withoutOptionalNulls(value: unknown, schema: z.ZodType): unknown {
  return restore(value, z.toJSONSchema(schema, { io: 'input' }));
}
