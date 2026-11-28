import 'server-only';
import { adminClient } from '../db/admin';
import type { ContactLocale } from '../lib/contact';

/** Stores one cleaned message and returns its id; null if it could not (the route then says 503, the visitor keeps their text). */
export async function saveContact(input: { email: string | null; message: string; locale: ContactLocale }): Promise<number | null> {
  const client = adminClient();
  if (!client) return null; // nothing to store into: say so, never pretend
  const { data, error } = await client.rpc('contact_save', { p_email: input.email, p_message: input.message, p_locale: input.locale });
  if (error || typeof data !== 'number') return null;
  return data;
}

/** Records that the owner was emailed. Best effort: a failure here changes nothing for the visitor. */
export async function markEmailed(id: number): Promise<void> {
  const client = adminClient();
  if (!client) return;
  await client.rpc('contact_mark_emailed', { p_id: id });
}
