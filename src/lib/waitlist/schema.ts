import { z } from 'zod';

// The body of POST /api/waitlist. Server only: the browser never imports zod. `consent` must be the literal true: a missing,
// false or non-boolean value is not consent. `website` is the honeypot.
export const waitlistBody = z
  .object({
    email: z.string().max(400),
    consent: z.boolean(),
    website: z.string().max(2000).optional(),
    elapsedMs: z.number().finite().min(0).max(1e9),
  })
  .strict();

export type WaitlistBody = z.infer<typeof waitlistBody>;
