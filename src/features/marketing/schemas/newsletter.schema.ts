import { z } from "zod";

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

// Mirrors NewsletterSubscribeRequest in src/features/marketing/api/openapi.yaml.
// No customerId: a signed-in customer is found from the session, never from the body.
export const subscribeSchema = z
  .object({
    email: emailSchema,
    source: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(/^[A-Za-z0-9_-]+$/)
      .optional(),
  })
  .strict();

export type SubscribeInput = z.infer<typeof subscribeSchema>;

// Query of GET /newsletter/confirm and GET /newsletter/unsubscribe.
export const tokenQuerySchema = z.object({
  token: z.string().min(1).max(200),
});

// Query of GET /newsletter/outbox.
export const outboxQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type OutboxQuery = z.infer<typeof outboxQuerySchema>;

export const newsletterStatusQuerySchema = z.object({ email: emailSchema });
