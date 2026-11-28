import { errorResponse, guarded, readBody } from '@/server/admin/http';
import { ratelimit } from '@/server/ratelimit';
import { saveWaitlist } from '@/server/waitlist';
import { FILL_MIN_MS } from '@/lib/contact';
import { checkWaitlistEmail } from '@/lib/waitlist';
import { waitlistBody } from '@/lib/waitlist/schema';

export const dynamic = 'force-dynamic';

// The waiting list on the Plans page (FR-8.11, NFR-2.8): public, no login, no cookie. Limited first; the body is strict; consent
// must be given. Only the email address is stored. A filled honeypot or a form sent in under 3 seconds is answered like a success
// and nothing is stored. An address already on the list gets the same answer as a new one, so the route cannot be used to find
// out who is on it.
export function POST(request: Request): Promise<Response> {
  return guarded(async () => {
    const limited = await ratelimit(request, { name: 'waitlist', limit: 3, windowSeconds: 600 });
    if (limited) return limited;
    const body = await readBody(request, waitlistBody, { maxBytes: 4096 });
    if (!body.ok) return body.response;

    const done = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    if ((body.data.website ?? '') !== '' || body.data.elapsedMs < FILL_MIN_MS) return done();

    if (body.data.consent !== true) return errorResponse(400, 'consent_required', 'Please tick the box to agree.');
    const email = checkWaitlistEmail(body.data.email);
    if (!email.ok) return errorResponse(400, email.why === 'required' ? 'email_required' : 'email_invalid', email.why === 'required' ? 'Please write your email address.' : 'That email address does not look right.');

    if (!(await saveWaitlist(email.email))) return errorResponse(503, 'unavailable', 'Try again shortly.');
    return done();
  });
}
