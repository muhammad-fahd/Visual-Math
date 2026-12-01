import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { applyMigrations, readMigrations } from '../../scripts/check-migrations.mjs';

vi.mock('server-only', () => ({}));
const state = vi.hoisted(() => ({ rpc: vi.fn(), client: true }));
vi.mock('../../src/db/admin', () => ({ adminClient: () => (state.client ? { rpc: state.rpc } : null) }));

import { markEmailed, saveContact } from '../../src/server/contact';
import { sendContactMail, sendMail, type MailEnv } from '../../src/server/mail';

// Story 6.4: the mail module (Resend, best effort, never throws), the glue to the contact functions, and the migration.

const ENV: MailEnv = { RESEND_API_KEY: 're_test_key', MAIL_FROM: 'Visual Math <contact@mail.example.com>', CONTACT_TO: 'owner@example.com' };
const ok = () => new Response('{"id":"1"}', { status: 200 });
const fetcher = (answer: () => Response | Promise<Response> = ok) => vi.fn<(url: unknown, init?: RequestInit) => Promise<Response>>(async () => answer());
const sent = (f: ReturnType<typeof fetcher>) => JSON.parse(f.mock.calls[0]![1]!.body as string) as Record<string, unknown>;

describe('sendMail (Resend)', () => {
  it('posts one JSON request to the Resend API with the key, the sender, the owner and a plain-text body', async () => {
    const f = fetcher();
    expect(await sendMail({ to: 'owner@example.com', subject: 'Subject', text: 'Body' }, ENV, f as unknown as typeof fetch)).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0]![0]).toBe('https://api.resend.com/emails');
    const init = f.mock.calls[0]![1]!;
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer re_test_key');
    expect(sent(f)).toEqual({ from: 'Visual Math <contact@mail.example.com>', to: ['owner@example.com'], subject: 'Subject', text: 'Body' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
  it('sets reply_to only to a valid address', async () => {
    const f = fetcher();
    await sendMail({ to: 'o@e.co', subject: 's', text: 't', replyTo: 'ali@example.com' }, ENV, f as unknown as typeof fetch);
    expect(sent(f)['reply_to']).toBe('ali@example.com');
    const g = fetcher();
    await sendMail({ to: 'o@e.co', subject: 's', text: 't', replyTo: 'a@b.co\nBcc: x@y.zz' }, ENV, g as unknown as typeof fetch);
    expect(sent(g)).not.toHaveProperty('reply_to');
  });
  it.each([
    ['no key', { ...ENV, RESEND_API_KEY: undefined }],
    ['an empty key', { ...ENV, RESEND_API_KEY: '  ' }],
    ['no sender', { ...ENV, MAIL_FROM: undefined }],
    ['a sender with a line break', { ...ENV, MAIL_FROM: 'a@b.co\nBcc: x@y.zz' }],
    ['a key with a line break', { ...ENV, RESEND_API_KEY: 'k\nX: y' }],
  ])('%s: false, and no request at all', async (_name, env) => {
    const f = fetcher();
    expect(await sendMail({ to: 'o@e.co', subject: 's', text: 't' }, env, f as unknown as typeof fetch)).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
  it('a refused request, a network error and a timeout are false, never an exception', async () => {
    expect(await sendMail({ to: 'o@e.co', subject: 's', text: 't' }, ENV, fetcher(() => new Response('no', { status: 403 })) as unknown as typeof fetch)).toBe(false);
    expect(await sendMail({ to: 'o@e.co', subject: 's', text: 't' }, ENV, (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch)).toBe(false);
    expect(await sendMail({ to: 'o@e.co', subject: 's', text: 't' }, ENV, (async () => { throw new DOMException('timeout', 'TimeoutError'); }) as unknown as typeof fetch)).toBe(false);
  });
});

describe('sendContactMail', () => {
  it('has a fixed subject and a plain-text body with the language, the address and the message', async () => {
    const f = fetcher();
    expect(await sendContactMail({ message: '<b>Hello</b>', email: 'ali@example.com', locale: 'ur' }, ENV, f as unknown as typeof fetch)).toBe(true);
    const body = sent(f);
    expect(body['subject']).toBe('New message from the Visual Math contact form');
    expect(body['to']).toEqual(['owner@example.com']);
    expect(body['text']).toBe('Language: Urdu\nReply to: ali@example.com\n\n<b>Hello</b>');
    expect(body).not.toHaveProperty('html');
    expect(body['reply_to']).toBe('ali@example.com');
  });
  it('without an address it says so and sets no reply_to', async () => {
    const f = fetcher();
    await sendContactMail({ message: 'Hi', email: null, locale: 'en' }, ENV, f as unknown as typeof fetch);
    expect(sent(f)['text']).toBe('Language: English\nReply to: (no address given)\n\nHi');
    expect(sent(f)).not.toHaveProperty('reply_to');
  });
  it('the visitor never changes the subject or the recipient', async () => {
    const f = fetcher();
    await sendContactMail({ message: 'Subject: gotcha\nTo: x@y.zz', email: null, locale: 'en' }, ENV, f as unknown as typeof fetch);
    expect(sent(f)['subject']).toBe('New message from the Visual Math contact form');
    expect(sent(f)['to']).toEqual(['owner@example.com']);
  });
  it('without CONTACT_TO nothing is sent', async () => {
    const f = fetcher();
    expect(await sendContactMail({ message: 'Hi', email: null, locale: 'en' }, { ...ENV, CONTACT_TO: undefined }, f as unknown as typeof fetch)).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
});

beforeEach(() => {
  state.rpc = vi.fn(async () => ({ data: 7, error: null }));
  state.client = true;
});

describe('the glue to contact_save and contact_mark_emailed', () => {
  it('calls the functions with exactly the arguments the migration names, and returns the id', async () => {
    expect(await saveContact({ email: 'a@b.co', message: 'Hi', locale: 'en' })).toBe(7);
    expect(state.rpc).toHaveBeenCalledWith('contact_save', { p_email: 'a@b.co', p_message: 'Hi', p_locale: 'en' });
    await markEmailed(7);
    expect(state.rpc).toHaveBeenCalledWith('contact_mark_emailed', { p_id: 7 });
    const sql = readFileSync('supabase/migrations/0008_contact_message.sql', 'utf8');
    expect(sql).toMatch(/create function public\.contact_save\(p_email text, p_message text, p_locale text\)/);
    expect(sql).toMatch(/create function public\.contact_mark_emailed\(p_id bigint\)/);
  });
  it('no database, a database error or an odd answer is null (the route says 503), without throwing', async () => {
    state.client = false;
    expect(await saveContact({ email: null, message: 'x', locale: 'en' })).toBeNull();
    await expect(markEmailed(1)).resolves.toBeUndefined();
    state.client = true;
    state.rpc = vi.fn(async () => ({ data: null, error: { message: 'connection refused at postgres://u:p@h' } }));
    expect(await saveContact({ email: null, message: 'x', locale: 'en' })).toBeNull();
    state.rpc = vi.fn(async () => ({ data: 'seven', error: null }));
    expect(await saveContact({ email: null, message: 'x', locale: 'en' })).toBeNull();
  });
});

describe('migration 0008 on a real Postgres with Supabase roles', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await applyMigrations(readMigrations());
  });
  const as = async (role: string, sql: string, params: unknown[] = []) => {
    await db.exec(`set role ${role}`);
    try {
      return await db.query(sql, params);
    } finally {
      await db.exec('reset role');
    }
  };
  const save = (email: string | null, message: string, locale = 'en') => as('service_role', 'select public.contact_save($1, $2, $3) as id', [email, message, locale]);

  it('stores a message and returns its id; nothing about the sender but what was sent', async () => {
    const r = await save('ali@example.com', 'Hello');
    const id = (r.rows[0] as { id: number }).id;
    const row = (await db.query<{ email: string; message: string; locale: string; emailed: boolean; handled: boolean }>('select email, message, locale, emailed, handled from public.contact_message where id = $1', [id])).rows[0];
    expect(row).toEqual({ email: 'ali@example.com', message: 'Hello', locale: 'en', emailed: false, handled: false });
    const columns = (await db.query<{ column_name: string }>("select column_name from information_schema.columns where table_name = 'contact_message' order by ordinal_position")).rows.map((c) => c.column_name);
    expect(columns).toEqual(['id', 'email', 'message', 'locale', 'emailed', 'created_at', 'handled', 'handled_at']);
  });
  it('an empty or blank address is stored as null', async () => {
    const a = (await save('', 'one')).rows[0] as { id: number };
    const b = (await save('   ', 'two')).rows[0] as { id: number };
    for (const id of [a.id, b.id]) expect((await db.query<{ email: string | null }>('select email from public.contact_message where id = $1', [id])).rows[0]!.email).toBeNull();
  });
  it('marking as emailed only sets the flag', async () => {
    const id = ((await save(null, 'three')).rows[0] as { id: number }).id;
    await as('service_role', 'select public.contact_mark_emailed($1)', [id]);
    expect((await db.query<{ emailed: boolean; message: string }>('select emailed, message from public.contact_message where id = $1', [id])).rows[0]).toEqual({ emailed: true, message: 'three' });
  });
  it.each([
    ['an empty message', null, '', 'en'],
    ['a message over 2000 characters', null, 'a'.repeat(2001), 'en'],
    ['a language that is not offered', null, 'x', 'fr'],
    ['an address over 254 characters', `${'a'.repeat(250)}@b.co`, 'x', 'en'],
    ['an address under 3 characters', 'a@', 'x', 'en'],
  ])('the table refuses %s', async (_name, email, message, locale) => {
    await expect(save(email, message, locale)).rejects.toThrow();
  });
  it('anon and authenticated can do nothing with the table or the functions', async () => {
    for (const role of ['anon', 'authenticated']) {
      await expect(as(role, 'select * from public.contact_message')).rejects.toThrow();
      await expect(as(role, "insert into public.contact_message (message, locale) values ('x', 'en')")).rejects.toThrow();
      await expect(as(role, "select public.contact_save(null, 'x', 'en')")).rejects.toThrow();
      await expect(as(role, 'select public.contact_mark_emailed(1)')).rejects.toThrow();
      await expect(as(role, 'select public.contact_purge()')).rejects.toThrow();
    }
  });
  it('service_role cannot write the table directly, only through the functions', async () => {
    await expect(as('service_role', "insert into public.contact_message (message, locale) values ('x', 'en')")).rejects.toThrow();
    await expect(as('service_role', 'delete from public.contact_message')).rejects.toThrow();
    await expect(as('service_role', 'select count(*) from public.contact_message')).resolves.toBeTruthy();
  });
  it('the purge removes messages handled more than 12 months ago and nothing else', async () => {
    await db.exec(`
      insert into public.contact_message (message, locale, handled, handled_at) values
        ('old handled', 'en', true, now() - interval '13 months'),
        ('new handled', 'en', true, now() - interval '2 months'),
        ('old open', 'en', false, null);
      update public.contact_message set created_at = now() - interval '14 months' where message = 'old open';
    `);
    const r = await as('service_role', 'select public.contact_purge() as n');
    expect((r.rows[0] as { n: number }).n).toBe(1);
    const left = (await db.query<{ message: string }>("select message from public.contact_message where message in ('old handled','new handled','old open') order by message")).rows.map((x) => x.message);
    expect(left).toEqual(['new handled', 'old open']);
  });
});

describe('mail failures are logged without a secret, an address or the body', () => {
  it('a refused request and a network error each log one line with the status or the error name only', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await sendMail({ to: 'owner@example.com', subject: 's', text: 'private words', replyTo: 'ali@example.com' }, ENV, fetcher(() => new Response('bad key re_test_key', { status: 403 })) as unknown as typeof fetch);
    await sendMail({ to: 'owner@example.com', subject: 's', text: 'private words' }, ENV, (async () => { throw new TypeError('fetch failed for owner@example.com'); }) as unknown as typeof fetch);
    const lines = spy.mock.calls.map((c) => String(c[0]));
    spy.mockRestore();
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0]!)).toEqual({ level: 'error', event: 'mail.failed', status: 403 });
    expect(JSON.parse(lines[1]!)).toEqual({ level: 'error', event: 'mail.failed', error: 'TypeError' });
    for (const line of lines) for (const secret of ['re_test_key', 'owner@example.com', 'ali@example.com', 'private words']) expect(line).not.toContain(secret);
  });
  it('a request that works logs nothing', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await sendMail({ to: 'owner@example.com', subject: 's', text: 't' }, ENV, fetcher() as unknown as typeof fetch);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
