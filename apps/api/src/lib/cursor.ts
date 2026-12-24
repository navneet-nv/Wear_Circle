import { z } from 'zod';
import { badRequest } from './errors.ts';

/** Where a page ended. The ID breaks ties between documents created in the same millisecond. */
export type Cursor = { createdAt: Date; id: string };

const CursorSchema = z.strictObject({
  createdAt: z.iso.datetime(),
  _id: z.string().regex(/^[0-9a-f]{24}$/),
});

export function encodeCursor({ createdAt, id }: Cursor): string {
  return Buffer.from(JSON.stringify({ createdAt, _id: id })).toString('base64url');
}

/** Cursors come back from the client, so a broken one is a 400, never a crash. */
export function decodeCursor(value: string): Cursor {
  try {
    const json: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    const { createdAt, _id } = CursorSchema.parse(json);
    return { createdAt: new Date(createdAt), id: _id };
  } catch {
    throw badRequest('The page cursor is not valid. Start again from the first page.');
  }
}
