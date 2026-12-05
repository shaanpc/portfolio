-- Portfolio CMS Schema for Supabase (Postgres + Storage + Admin RLS)
-- Run this in your Supabase SQL Editor, then add your admin email to public.cms_admins.

create extension if not exists "pgcrypto";

-- 0. Explicitly authorized CMS administrators
create table if not exists public.cms_admins (
  email text primary key,
  created_at timestamptz not null default now()
);

-- IMPORTANT: Replace with your actual Supabase Auth admin email before logging into /pcsha:
-- insert into public.cms_admins (email) values ('your-admin@example.com') on conflict do nothing;

create or replace function public.is_cms_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.cms_admins a
    where btrim(lower(a.email)) = btrim(lower(coalesce(auth.jwt() ->> 'email', '')))
  );
$$;

grant execute on function public.is_cms_admin() to authenticated;

-- 1. Categories table
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into public.categories (name, slug, display_order) values
  ('Illustration', 'illustration', 1),
  ('Branding & Identity', 'branding-identity', 2),
  ('Packaging Design', 'packaging-design', 3),
  ('Social Media Design', 'social-media-design', 4),
  ('Ad Campaigns', 'ad-campaigns', 5),
  ('Photo Manipulation', 'photo-manipulation', 6),
  ('Visual Storytelling', 'visual-storytelling', 7)
on conflict (name) do nothing;

-- 2. Projects table
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text,
  slug text not null unique,
  category_id uuid references public.categories(id) on delete set null,
  project_number text,
  year text,
  client text,
  tools text,
  short_description text,
  detailed_description text,
  cover_image_url text not null,
  cover_position_x numeric not null default 50,
  cover_position_y numeric not null default 50,
  cover_zoom numeric not null default 1,
  cover_crop_metadata jsonb not null default '{"x":50,"y":50,"zoom":1,"fit":"cover"}'::jsonb,
  behance_url text,
  contra_url text,
  content_blocks jsonb not null default '[]'::jsonb,
  content_styles jsonb not null default '{"imageSpacing":24,"imageLayout":"contained","imageBackground":"none"}'::jsonb,
  status text not null default 'published' check (status in ('draft', 'published')),
  is_featured boolean not null default false,
  display_order integer not null default 0,
  likes_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.projects add column if not exists content_blocks jsonb not null default '[]'::jsonb;
alter table public.projects add column if not exists content_styles jsonb not null default '{"imageSpacing":24,"imageLayout":"contained","imageBackground":"none"}'::jsonb;
alter table public.projects add column if not exists likes_count integer not null default 0;

-- 2b. Public project likes (one like per visitor per project)
create table if not exists public.project_likes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  visitor_id text not null check (char_length(btrim(visitor_id)) between 8 and 128),
  created_at timestamptz not null default now(),
  constraint project_likes_project_visitor_unique unique (project_id, visitor_id)
);

create index if not exists project_likes_project_id_idx on public.project_likes (project_id);
create index if not exists project_likes_visitor_id_idx on public.project_likes (visitor_id);

-- Atomic, concurrency-safe toggle function (never trusts client-submitted counts)
drop function if exists public.toggle_project_like(text, integer);

create or replace function public.toggle_project_like(p_slug text, p_visitor_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_visitor text := btrim(coalesce(p_visitor_id, ''));
  v_project_id uuid;
  v_exists boolean;
  v_liked boolean;
  v_count integer;
begin
  if char_length(v_visitor) < 8 or char_length(v_visitor) > 128 then
    raise exception 'Invalid visitor identifier';
  end if;

  -- Lock the published project row to serialize concurrent likes/unlikes on the same project
  select id into v_project_id
  from public.projects
  where slug = p_slug and status = 'published'
  for update;

  if v_project_id is null then
    raise exception 'Published project not found';
  end if;

  select exists (
    select 1
    from public.project_likes
    where project_id = v_project_id and visitor_id = v_visitor
  ) into v_exists;

  if v_exists then
    delete from public.project_likes
    where project_id = v_project_id and visitor_id = v_visitor;
    v_liked := false;
  else
    insert into public.project_likes (project_id, visitor_id)
    values (v_project_id, v_visitor)
    on conflict (project_id, visitor_id) do nothing;
    v_liked := true;
  end if;

  select count(*)::integer into v_count
  from public.project_likes
  where project_id = v_project_id;

  update public.projects
  set likes_count = v_count
  where id = v_project_id;

  return jsonb_build_object(
    'liked', v_liked,
    'likesCount', v_count
  );
end;
$$;

grant execute on function public.toggle_project_like(text, text) to anon, authenticated;

-- Fetch which published project slugs a given visitor has liked without exposing other visitors' rows
create or replace function public.get_visitor_liked_projects(p_visitor_id text)
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(p.slug), '{}'::text[])
  from public.project_likes pl
  join public.projects p on p.id = pl.project_id
  where pl.visitor_id = btrim(coalesce(p_visitor_id, ''))
    and p.status = 'published';
$$;

grant execute on function public.get_visitor_liked_projects(text) to anon, authenticated;

-- 3. Project images table (preview thumbnails & detail gallery slides)
create table if not exists public.project_images (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  image_url text not null,
  image_type text not null check (image_type in ('preview', 'gallery')),
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 4. Site settings table
create table if not exists public.site_settings (
  id text primary key default 'default',
  owner_name text not null default 'Shan pc',
  owner_role text not null default 'Graphic Designer & Visual Storyteller',
  location text not null default 'Kozhikode, India',
  availability text not null default 'Available for select commissions',
  default_category text not null default 'Branding & Identity',
  default_cover_position jsonb not null default '{"x":50,"y":50,"zoom":1,"fit":"cover"}'::jsonb,
  auto_numbering boolean not null default true,
  show_featured_only boolean not null default false,
  email text not null default 'connectshanpc@gmail.com',
  behance_url text not null default 'https://www.behance.net/shaanpc',
  instagram_url text not null default 'https://www.instagram.com/shaan.pc',
  linkedin_url text not null default 'https://www.linkedin.com/in/shanpc',
  x_url text not null default 'https://x.com/shanpc_',
  contra_url text not null default 'https://contra.com/shan_pc_xwkl28gv',
  resume_url text not null default '/resume.pdf',
  resume_filename text not null default 'Shan_Mohammed_PC_Resume.pdf',
  resume_updated_at timestamptz,
  about_gallery_images jsonb not null default '[]'::jsonb,
  about_bg_animation jsonb not null default '{"enabled":true,"style":"curved"}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_settings add column if not exists email text not null default 'connectshanpc@gmail.com';
alter table public.site_settings add column if not exists behance_url text not null default 'https://www.behance.net/shaanpc';
alter table public.site_settings add column if not exists instagram_url text not null default 'https://www.instagram.com/shaan.pc';
alter table public.site_settings add column if not exists linkedin_url text not null default 'https://www.linkedin.com/in/shanpc';
alter table public.site_settings add column if not exists x_url text not null default 'https://x.com/shanpc_';
alter table public.site_settings add column if not exists contra_url text not null default 'https://contra.com/shan_pc_xwkl28gv';
alter table public.site_settings add column if not exists resume_url text not null default '/resume.pdf';
alter table public.site_settings add column if not exists resume_filename text not null default 'Shan_Mohammed_PC_Resume.pdf';
alter table public.site_settings add column if not exists resume_updated_at timestamptz;
alter table public.site_settings add column if not exists about_gallery_images jsonb not null default '[]'::jsonb;
alter table public.site_settings add column if not exists about_bg_animation jsonb not null default '{"enabled":true,"style":"curved"}'::jsonb;

insert into public.site_settings (id) values ('default') on conflict (id) do nothing;

-- 5. Row Level Security
alter table public.cms_admins enable row level security;
alter table public.categories enable row level security;
alter table public.projects enable row level security;
alter table public.project_likes enable row level security;
alter table public.project_images enable row level security;
alter table public.site_settings enable row level security;

drop policy if exists "Admin read cms_admins" on public.cms_admins;
create policy "Admin read cms_admins"
  on public.cms_admins for select
  to authenticated
  using (btrim(lower(email)) = btrim(lower(coalesce(auth.jwt() ->> 'email', ''))));

-- Categories: public read, admin write
drop policy if exists "Public read categories" on public.categories;
create policy "Public read categories"
  on public.categories for select
  using (true);

drop policy if exists "Admin full access categories" on public.categories;
create policy "Admin full access categories"
  on public.categories for all
  to authenticated
  using (public.is_cms_admin())
  with check (public.is_cms_admin());

-- Projects: public reads published only, admin full access
drop policy if exists "Public read published projects" on public.projects;
create policy "Public read published projects"
  on public.projects for select
  using (status = 'published');

drop policy if exists "Admin full access projects" on public.projects;
create policy "Admin full access projects"
  on public.projects for all
  to authenticated
  using (public.is_cms_admin())
  with check (public.is_cms_admin());

-- Project likes: direct table access blocked for anon/public (all mutations/reads go through security definer RPCs), admin read/manage
drop policy if exists "Admin read project_likes" on public.project_likes;
create policy "Admin read project_likes"
  on public.project_likes for select
  to authenticated
  using (public.is_cms_admin());

drop policy if exists "Admin delete project_likes" on public.project_likes;
create policy "Admin delete project_likes"
  on public.project_likes for delete
  to authenticated
  using (public.is_cms_admin());

-- Enable Supabase Realtime on projects so live like count updates broadcast to all visitors
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'projects'
    ) then
      alter publication supabase_realtime add table public.projects;
    end if;
  end if;
end $$;

-- Project images: public reads images of published projects only, admin full access
drop policy if exists "Public read published project_images" on public.project_images;
create policy "Public read published project_images"
  on public.project_images for select
  using (
    exists (
      select 1 from public.projects p
      where p.id = project_id and p.status = 'published'
    )
  );

drop policy if exists "Admin full access project_images" on public.project_images;
create policy "Admin full access project_images"
  on public.project_images for all
  to authenticated
  using (public.is_cms_admin())
  with check (public.is_cms_admin());

-- Settings: public read, admin write
drop policy if exists "Public read settings" on public.site_settings;
create policy "Public read settings"
  on public.site_settings for select
  using (true);

drop policy if exists "Admin full access settings" on public.site_settings;
create policy "Admin full access settings"
  on public.site_settings for all
  to authenticated
  using (public.is_cms_admin())
  with check (public.is_cms_admin());

-- 6. Storage bucket: portfolio-images (50 MB max file size)
insert into storage.buckets (id, name, public, file_size_limit)
values ('portfolio-images', 'portfolio-images', true, 52428800)
on conflict (id) do update
set file_size_limit = 52428800;

drop policy if exists "Public read portfolio-images" on storage.objects;
create policy "Public read portfolio-images"
  on storage.objects for select
  using (bucket_id = 'portfolio-images');

drop policy if exists "Admin upload portfolio-images" on storage.objects;
create policy "Admin upload portfolio-images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'portfolio-images' and public.is_cms_admin());

drop policy if exists "Admin update portfolio-images" on storage.objects;
create policy "Admin update portfolio-images"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'portfolio-images' and public.is_cms_admin());

drop policy if exists "Admin delete portfolio-images" on storage.objects;
create policy "Admin delete portfolio-images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'portfolio-images' and public.is_cms_admin());

-- 7. Storage bucket: portfolio-assets (resume PDF & downloadable assets)
insert into storage.buckets (id, name, public)
values ('portfolio-assets', 'portfolio-assets', true)
on conflict (id) do nothing;

drop policy if exists "Public read portfolio-assets" on storage.objects;
create policy "Public read portfolio-assets"
  on storage.objects for select
  using (bucket_id = 'portfolio-assets');

drop policy if exists "Admin upload portfolio-assets" on storage.objects;
create policy "Admin upload portfolio-assets"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'portfolio-assets' and public.is_cms_admin());

drop policy if exists "Admin update portfolio-assets" on storage.objects;
create policy "Admin update portfolio-assets"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'portfolio-assets' and public.is_cms_admin());

drop policy if exists "Admin delete portfolio-assets" on storage.objects;
create policy "Admin delete portfolio-assets"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'portfolio-assets' and public.is_cms_admin());

-- 8. Refresh PostgREST schema cache so newly added columns are immediately visible
notify pgrst, 'reload schema';
