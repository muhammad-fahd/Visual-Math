-- Story 6.4: the contact form (FR-12.2, AD-28). A visitor sends a message and, if they want an answer, an email address.
-- Nothing else about the visitor is stored: no IP, no user agent, no cookie, no identifier. Same rules as before (AD-8): row
-- level security with no policy, nothing for anon or authenticated, only service_role, and writes only through the functions
-- below. The message is stored first; the email to the owner is best effort and `emailed` says whether it went out.

create table public.contact_message (
  id         bigint generated always as identity primary key,
  email      text check (email is null or char_length(email) between 3 and 254),
  message    text not null check (char_length(message) between 1 and 2000),
  locale     text not null check (locale in ('en', 'ur')),
  emailed    boolean not null default false,
  created_at timestamptz not null default now(),
  handled    boolean not null default false,
  handled_at timestamptz,
  check (handled = (handled_at is not null))
);
create index contact_message_open_idx on public.contact_message (created_at) where not handled;
create index contact_message_handled_idx on public.contact_message (handled_at) where handled;

alter table public.contact_message enable row level security;
revoke all on public.contact_message from public, anon, authenticated;
revoke all on sequence public.contact_message_id_seq from public, anon, authenticated;
revoke all on public.contact_message from service_role;
grant select on public.contact_message to service_role; -- the admin list (Story 7.6) reads; it changes rows through its own functions

-- Stores one message and returns its id. The server has already cleaned the text and checked the address; the checks above are
-- the backstop.
create function public.contact_save(p_email text, p_message text, p_locale text)
returns bigint
language sql security definer set search_path = '' as $$
  insert into public.contact_message (email, message, locale)
  values (nullif(btrim(p_email), ''), p_message, p_locale)
  returning id;
$$;

-- Marks a message as emailed to the owner. Only ever sets the flag.
create function public.contact_mark_emailed(p_id bigint)
returns void
language sql security definer set search_path = '' as $$
  update public.contact_message set emailed = true where id = p_id;
$$;

-- Retention (AD-17): handled messages go 12 months after they were handled. The daily job calls this.
create function public.contact_purge() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.contact_message where handled and handled_at < now() - interval '12 months';
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.contact_save(text, text, text), public.contact_mark_emailed(bigint), public.contact_purge() from public, anon, authenticated;
grant execute on function public.contact_save(text, text, text), public.contact_mark_emailed(bigint), public.contact_purge() to service_role;
