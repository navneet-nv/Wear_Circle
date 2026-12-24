import { z } from 'zod';

export const ProblemFieldErrorSchema = z.object({ path: z.string(), message: z.string() });
export type ProblemFieldError = z.infer<typeof ProblemFieldErrorSchema>;

/** RFC 9457 problem details: the body of every API error. */
export const ProblemDetailsSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int().min(400).max(599),
  detail: z.string(),
  instance: z.string(),
  errors: z.array(ProblemFieldErrorSchema).optional(),
});
export type ProblemDetails = z.infer<typeof ProblemDetailsSchema>;

/** Builds the `{ data, nextCursor }` page shape for any item schema. */
export function PaginatedSchema<T extends z.ZodType>(itemSchema: T) {
  return z.strictObject({ data: z.array(itemSchema), nextCursor: z.string().nullable() });
}
