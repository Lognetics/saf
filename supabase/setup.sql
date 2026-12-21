-- Synia Aid Foundation site editor: database, access rules and file storage.

create table if not exists public.admins (
  email      text primary key,
  role       text not null default 'editor' check (role in ('owner', 'editor')),
  created_at timestamptz not null default now()
);

create table if not exists public.site_content (
  id         text primary key check (id in ('draft', 'published')),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

create table if not exists public.site_history (
  id           bigserial primary key,
  data         jsonb not null,
  published_at timestamptz not null default now(),
  published_by text,
  note         text
);

-- Is the signed-in person on the list of people allowed to edit?
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

alter table public.admins       enable row level security;
alter table public.site_content enable row level security;
alter table public.site_history enable row level security;

-- admins: you can see your own row (the portal checks it at sign-in); changes go through the `admins` function.
create policy admins_select_self on public.admins for select to authenticated
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- site_content: anyone may read what is published (it is the public website's own text);
-- only editors may read or write the draft; publishing is done by the `publish` function.
create policy content_read_published on public.site_content for select to anon, authenticated using (id = 'published');
create policy content_read_all on public.site_content for select to authenticated using (public.is_admin());
create policy content_insert_draft on public.site_content for insert to authenticated with check (id = 'draft' and public.is_admin());
create policy content_update_draft on public.site_content for update to authenticated using (id = 'draft' and public.is_admin()) with check (id = 'draft' and public.is_admin());

create policy history_read on public.site_history for select to authenticated using (public.is_admin());

-- Pictures and PDFs uploaded in the editor.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = true, file_size_limit = 52428800,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

-- (No select policy: files in a public bucket are served by address without one, and this stops anyone listing the bucket.)
create policy media_insert on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_admin());
create policy media_delete on storage.objects for delete to authenticated using (bucket_id = 'media' and public.is_admin());

-- First owner. More people are added from inside the editor (People with access).
insert into public.admins (email, role) values ('lognetics@gmail.com', 'owner') on conflict (email) do update set role = 'owner';
