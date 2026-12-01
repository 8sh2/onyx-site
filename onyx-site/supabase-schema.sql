-- =====================================================================
-- OnYx team site — Supabase schema
-- شغّل هذا الملف مرة وحدة في Supabase: SQL Editor > New query > Run
-- قبل التشغيل: غيّر الإيميل في آخر الملف لإيميلك (المدير)
-- =====================================================================

-- ---------- staff: who can sign in and edit (by email) ----------
create table if not exists public.staff (
  email text primary key check (email = lower(email)),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where email = lower(coalesce(auth.jwt() ->> 'email', '')) and is_admin);
$$;

-- ---------- content tables ----------
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 60),
  role text, avatar text, bio text check (char_length(bio) <= 1200),
  skills text[] default '{}', city text, joined text,
  phone text, email text, x text, ig text, tt text, snap text, gh text, li text, site text,
  badge text, sort_order int
);

create table if not exists public.works (
  id uuid primary key default gen_random_uuid(),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null check (char_length(title) between 1 and 80),
  category text, year text, image text,
  description text check (char_length(description) <= 1000),
  client text, link text, members uuid[] default '{}'
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null, "desc" text, sort_order int
);

create table if not exists public.supporters (
  id uuid primary key default gen_random_uuid(),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null, tier text, logo text, link text, sort_order int
);

create table if not exists public.faq (
  id uuid primary key default gen_random_uuid(),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  q text not null, a text not null, sort_order int
);

create table if not exists public.team_info (
  id int primary key default 1 check (id = 1),
  updated_at timestamptz not null default now(),
  tagline text, about text, vision text, "supportText" text, "supportLink" text,
  phone text, email text, city text, hours text, x text, ig text, tt text, snap text
);
insert into public.team_info (id) values (1) on conflict do nothing;

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 60),
  contact text not null check (char_length(contact) between 1 and 120),
  type text check (char_length(type) <= 40),
  text text not null check (char_length(text) between 1 and 1500),
  done boolean not null default false
);

-- ---------- row level security ----------
alter table public.staff      enable row level security;
alter table public.members    enable row level security;
alter table public.works      enable row level security;
alter table public.services   enable row level security;
alter table public.supporters enable row level security;
alter table public.faq        enable row level security;
alter table public.team_info  enable row level security;
alter table public.messages   enable row level security;

-- staff list: admins manage; each signed-in person can see their own row
drop policy if exists staff_read on public.staff;
create policy staff_read on public.staff for select using (public.is_admin() or email = lower(coalesce(auth.jwt() ->> 'email','')));
drop policy if exists staff_write on public.staff;
create policy staff_write on public.staff for all using (public.is_admin()) with check (public.is_admin());

-- members & works: everyone reads; staff add; owner or admin edits/deletes
do $$
declare t text;
begin
  foreach t in array array['members','works'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select using (true)', t);
    execute format('drop policy if exists %1$s_insert on public.%1$s', t);
    execute format('create policy %1$s_insert on public.%1$s for insert with check (public.is_staff() and created_by = auth.uid())', t);
    execute format('drop policy if exists %1$s_update on public.%1$s', t);
    execute format('create policy %1$s_update on public.%1$s for update using (public.is_admin() or (public.is_staff() and created_by = auth.uid())) with check (public.is_admin() or (public.is_staff() and created_by = auth.uid()))', t);
    execute format('drop policy if exists %1$s_delete on public.%1$s', t);
    execute format('create policy %1$s_delete on public.%1$s for delete using (public.is_admin() or (public.is_staff() and created_by = auth.uid()))', t);
  end loop;
  -- admin-only content
  foreach t in array array['services','supporters','faq','team_info'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select using (true)', t);
    execute format('drop policy if exists %1$s_write on public.%1$s', t);
    execute format('create policy %1$s_write on public.%1$s for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- only admins may set badge / order on members (others keep the old value)
create or replace function public.members_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    if tg_op = 'INSERT' then new.badge := null; new.sort_order := null;
    else new.badge := old.badge; new.sort_order := old.sort_order; new.created_by := old.created_by; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists members_guard on public.members;
create trigger members_guard before insert or update on public.members for each row execute function public.members_guard();

-- messages: anyone can send; only admins read / update / delete
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert with check (done = false);
drop policy if exists messages_admin on public.messages;
create policy messages_admin on public.messages for select using (public.is_admin());
drop policy if exists messages_update on public.messages;
create policy messages_update on public.messages for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists messages_delete on public.messages;
create policy messages_delete on public.messages for delete using (public.is_admin());

grant usage on schema public to anon, authenticated;
grant select on public.members, public.works, public.services, public.supporters, public.faq, public.team_info to anon, authenticated;
grant insert on public.messages to anon, authenticated;
grant all on public.members, public.works, public.services, public.supporters, public.faq, public.team_info, public.messages, public.staff to authenticated;

-- ---------- image storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 10485760, array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do nothing;

drop policy if exists images_read on storage.objects;
create policy images_read on storage.objects for select using (bucket_id = 'images');
drop policy if exists images_upload on storage.objects;
create policy images_upload on storage.objects for insert to authenticated with check (bucket_id = 'images' and public.is_staff());
drop policy if exists images_delete on storage.objects;
create policy images_delete on storage.objects for delete to authenticated using (bucket_id = 'images' and (public.is_admin() or owner = auth.uid()));

-- =====================================================================
-- المدير الأول: غيّر الإيميل لإيميلك (بحروف صغيرة) ثم شغّل الملف
-- =====================================================================
insert into public.staff (email, is_admin) values ('asemhamd2011@gmail.com', true)
on conflict (email) do update set is_admin = true;
