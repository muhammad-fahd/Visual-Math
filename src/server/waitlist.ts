import 'server-only';
import { adminClient } from '../db/admin';

/** Adds an address to the waiting list (an address already there is left alone). False if it could not; the route then says 503. */
export async function saveWaitlist(email: string): Promise<boolean> {
  const client = adminClient();
  if (!client) return false; // nothing to store into: say so, never pretend
  const { error } = await client.rpc('waitlist_join', { p_email: email });
  return !error;
}
