import { guarded } from '@/server/admin/http';
import { ratelimit } from '@/server/ratelimit';
import { noticeShown, parseNoticeSetting } from '@/lib/notice';

export const dynamic = 'force-dynamic';

// Does this visitor see the storage notice (FR-12.4, NFR-2.10)? The pages are static and cannot know the country, so the browser
// asks once, on a first visit. The answer comes from the `STORAGE_NOTICE` setting and the host's country header; nothing about
// the visitor is stored or logged, and the answer is never cached.
export function GET(request: Request): Promise<Response> {
  return guarded(async () => {
    const limited = await ratelimit(request, { name: 'notice', limit: 60, windowSeconds: 600 });
    if (limited) return limited;
    const show = noticeShown(parseNoticeSetting(process.env['STORAGE_NOTICE']), request.headers.get('x-vercel-ip-country'));
    return Response.json({ show }, { headers: { 'Cache-Control': 'no-store' } });
  });
}
