import { errorResponse, guarded, readBody } from '@/server/admin/http';
import { markEmailed, saveContact } from '@/server/contact';
import { sendContactMail } from '@/server/mail';
import { ratelimit } from '@/server/ratelimit';
import { checkEmail, checkMessage, cleanMessage, FILL_MIN_MS } from '@/lib/contact';
import { contactBody } from '@/lib/contact/schema';

export const dynamic = 'force-dynamic';

// The contact form (FR-12.2, AD-28, NFR-2.8): public, no login, no cookie. Limited first; the body is strict; the text is
// cleaned here, never trusted from the browser. The message is stored first and the email to the owner is best effort, so a
// mail failure never loses a message. A filled honeypot or a form sent in under 3 seconds is answered like a success and
// nothing is stored or sent, so a bot learns nothing. Only the message, the optional address and the language are stored.
export function POST(request: Request): Promise<Response> {
  return guarded(async () => {
    const limited = await ratelimit(request, { name: 'contact', limit: 3, windowSeconds: 600 });
    if (limited) return limited;
    const body = await readBody(request, contactBody, { maxBytes: 8192 });
    if (!body.ok) return body.response;

    const done = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    if ((body.data.website ?? '') !== '' || body.data.elapsedMs < FILL_MIN_MS) return done();

    const message = cleanMessage(body.data.message);
    const problem = checkMessage(message);
    if (problem === 'required') return errorResponse(400, 'message_required', 'Please write a message.');
    if (problem === 'too-long') return errorResponse(400, 'message_too_long', 'The message is too long.');
    const email = checkEmail(body.data.email);
    if (!email.ok) return errorResponse(400, 'email_invalid', 'That email address does not look right.');

    const input = { email: email.email, message, locale: body.data.locale };
    const id = await saveContact(input);
    if (id === null) return errorResponse(503, 'unavailable', 'Try again shortly.');

    // The message is safe now. Whatever happens to the email, the visitor is thanked.
    try {
      if (await sendContactMail(input)) await markEmailed(id);
    } catch {
      // left unmarked: the owner can still read it in the admin list
    }
    return done();
  });
}
