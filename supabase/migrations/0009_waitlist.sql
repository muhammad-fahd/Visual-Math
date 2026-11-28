-- Story 6.6: the waiting list on the Plans page (FR-8.11, PRD section 14 item 4). A visitor who ticked the consent box gives an
-- email address; that address is the only thing stored: no language, no IP, no user agent, no cookie. The row exists only because
-- consent was given, and `created_at` is when. Same rules as before (AD-8): row level security with no policy, nothing for anon
-- or authenticated, only service_role, and writes only through the functions below.

create table public.waitlist (
  id         bigint generated always as identity primary key,
  email      text not null check (char_length(email) between 3 and 254),
  created_at timestamptz not null default now()
);
-- One row per address, whatever its case.
create unique index waitlist_email_key on public.waitlist (lower(email));

alter table public.waitlist enable row level security;
revoke all on public.waitlist from public, anon, authenticated;
revoke all on sequence public.waitlist_id_seq from public, anon, authenticated;
revoke all on public.waitlist from service_role;
grant select on public.waitlist to service_role; -- the owner or the admin reads the list; it changes rows through the functions

-- Adds an address. An address that is already there is left as it was and nothing is raised, so a repeat looks exactly like a first
-- time and the form cannot be used to find out who is on the list.
create function public.waitlist_join(p_email text)
returns void
language sql security definer set search_path = '' as $$
  insert into public.waitlist (email) values (btrim(p_email))
  on conflict (lower(email)) do nothing;
$$;

-- Removes one address (case-insensitive) when its owner asks, and says how many rows went (0 or 1).
create function public.waitlist_remove(p_email text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.waitlist where lower(email) = lower(btrim(p_email));
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.waitlist_join(text), public.waitlist_remove(text) from public, anon, authenticated;
grant execute on function public.waitlist_join(text), public.waitlist_remove(text) to service_role;
