import { z } from 'zod';
import { LOCALES, RAW_MESSAGE_MAX } from './index';

// The body of POST /api/contact. Server only: the browser never imports zod (it would ship in the bundle). `website` is the
// honeypot (a person never sees it; its length is not limited tightly so a bot that fills it is answered, not refused).
export const contactBody = z
  .object({
    message: z.string().max(RAW_MESSAGE_MAX),
    email: z.string().max(400).optional(),
    locale: z.enum(LOCALES),
    website: z.string().max(2000).optional(),
    elapsedMs: z.number().finite().min(0).max(1e9),
  })
  .strict();

export type ContactBody = z.infer<typeof contactBody>;
