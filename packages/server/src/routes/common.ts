import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

const actorSchema = z.string().trim().min(1).max(160);

export function actorFromRequest(request: FastifyRequest): string {
  const value = request.headers['x-actor'];
  if (Array.isArray(value)) return actorSchema.catch('local-user').parse(value[0]);
  return actorSchema.catch('local-user').parse(value ?? 'local-user');
}

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(48),
}).strict();

export const idParamsSchema = z.object({ id: z.string().trim().min(1).max(240) });
