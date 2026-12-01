import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { applyMigrations, readMigrations } from '../../scripts/check-migrations.mjs';

vi.mock('server-only', () => ({}));
const state = vi.hoisted(() => ({ rpc: vi.fn(), client: true }));
vi.mock('../../src/db/admin', () => ({ adminClient: () => (state.client ? { rpc: state.rpc } : null) }));
import { saveWaitlist } from '../../src/server/waitlist';

// Story 6.6: the glue to waitlist_join and migration 0009 on a real Postgres with Supabase's roles.

beforeEach(() => {
  state.rpc = vi.fn(async () => ({ data: null, error: null }));
  state.client = true;
});

describe('saveWaitlist against the waitlist_join function', () => {
  it('calls it with exactly the one argument the migration names', async () => {
    expect(await saveWaitlist('a@b.co')).toBe(true);
    expect(state.rpc).toHaveBeenCalledWith('waitlist_join', { p_email: 'a@b.co' });
    expect(readFileSync('supabase/migrations/0009_waitlist.sql', 'utf8')).toMatch(/create function public\.waitlist_join\(p_email text\)/);
  });
  it('no database or a database error is false (the route says 503), without throwing', async () => {
    state.client = false;
    expect(await saveWaitlist('a@b.co')).toBe(false);
    state.client = true;
    state.rpc = vi.fn(async () => ({ data: null, error: { message: 'connection refused at postgres://u:p@h' } }));
    expect(await saveWaitlist('a@b.co')).toBe(false);
  });
});

describe('migration 0009', () => {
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
  const join = (email: string) => as('service_role', 'select public.waitlist_join($1)', [email]);
  const rows = async () => (await db.query<{ email: string }>('select email from public.waitlist order by id')).rows.map((r) => r.email);

  it('stores the address and nothing else: the columns are id, email and the time', async () => {
    await join('first@example.com');
    expect(await rows()).toContain('first@example.com');
    const columns = (await db.query<{ column_name: string }>("select column_name from information_schema.columns where table_name = 'waitlist' order by ordinal_position")).rows.map((c) => c.column_name);
    expect(columns).toEqual(['id', 'email', 'created_at']);
  });
  it('an address already there, in any case, is left alone and raises nothing: one row', async () => {
    await join('Repeat@Example.com');
    await expect(join('repeat@example.com')).resolves.toBeTruthy();
    await expect(join('  REPEAT@EXAMPLE.COM ')).resolves.toBeTruthy();
    expect((await rows()).filter((e) => e.toLowerCase() === 'repeat@example.com')).toEqual(['Repeat@Example.com']);
  });
  it('trims the address it stores', async () => {
    await join('  spaced@example.com  ');
    expect(await rows()).toContain('spaced@example.com');
  });
  it.each([['an address under 3 characters', 'a@'], ['an address over 254 characters', `${'a'.repeat(250)}@b.co`], ['null', null]])('refuses %s', async (_name, email) => {
    await expect(join(email as string)).rejects.toThrow();
  });
  it('removing an address deletes that one row, in any case, and says how many went', async () => {
    await join('gone@example.com');
    await join('stays@example.com');
    expect(((await as('service_role', "select public.waitlist_remove(' GONE@example.com ') as n")).rows[0] as { n: number }).n).toBe(1);
    expect(((await as('service_role', "select public.waitlist_remove('gone@example.com') as n")).rows[0] as { n: number }).n).toBe(0);
    const left = await rows();
    expect(left).not.toContain('gone@example.com');
    expect(left).toContain('stays@example.com');
  });
  it('anon and authenticated can do nothing with the table or the functions', async () => {
    for (const role of ['anon', 'authenticated']) {
      await expect(as(role, 'select * from public.waitlist')).rejects.toThrow();
      await expect(as(role, "insert into public.waitlist (email) values ('x@y.zz')")).rejects.toThrow();
      await expect(as(role, "select public.waitlist_join('x@y.zz')")).rejects.toThrow();
      await expect(as(role, "select public.waitlist_remove('x@y.zz')")).rejects.toThrow();
    }
  });
  it('service_role can read the list but not write the table directly', async () => {
    await expect(as('service_role', 'select count(*) from public.waitlist')).resolves.toBeTruthy();
    await expect(as('service_role', "insert into public.waitlist (email) values ('direct@example.com')")).rejects.toThrow();
    await expect(as('service_role', 'delete from public.waitlist')).rejects.toThrow();
  });
});
