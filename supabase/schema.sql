-- Portfolio CMS Schema for Supabase (Postgres + Storage + RLS)
-- Run this in your Supabase SQL Editor.

create extension if not exists "pgcrypto";

-- 1. Projects table
create table if not exists public.projects (
  id text primary key,
  title text not null,
  subtitle text,
  category text not null default 'Branding & Identity',
  year text,
  medium text,
  client text,
  description text,
  story text,
  image_src text not null,
  cover_position jsonb not null default '{"x":50,"y":50,"zoom":1,"fit":"cover"}'::jsonb,
  preview_images text[] not null default '{}',
  gallery text[] not null default '{}',
  behance_url text,
  contra_url text,
  featured boolean not null default false,
  status text not null default 'published' check (status in ('published', 'draft')),
  sort_order integer not null default 0,
  project_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Categories table
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into public.categories (name, slug, sort_order) values
  ('Illustration', 'illustration', 1),
  ('Branding & Identity', 'branding-identity', 2),
  ('Packaging Design', 'packaging-design', 3),
  ('Social Media Design', 'social-media-design', 4),
  ('Ad Campaigns', 'ad-campaigns', 5),
  ('Photo Manipulation', 'photo-manipulation', 6),
  ('Visual Storytelling', 'visual-storytelling', 7)
on conflict (name) do nothing;

-- 3. Site settings table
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
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id) values ('default') on conflict (id) do nothing;

-- 4. Row Level Security
alter table public.projects enable row level security;
alter table public.categories enable row level security;
alter table public.site_settings enable row level security;

-- Public can only read published projects
drop policy if exists "Public read published projects" on public.projects;
create policy "Public read published projects"
  on public.projects for select
  using (status = 'published');

-- Authenticated admin can read/write all projects (including drafts)
drop policy if exists "Admin full access projects" on public.projects;
create policy "Admin full access projects"
  on public.projects for all
  to authenticated
  using (true)
  with check (true);

-- Categories policies
drop policy if exists "Public read categories" on public.categories;
create policy "Public read categories"
  on public.categories for select
  using (true);

drop policy if exists "Admin full access categories" on public.categories;
create policy "Admin full access categories"
  on public.categories for all
  to authenticated
  using (true)
  with check (true);

-- Settings policies
drop policy if exists "Public read settings" on public.site_settings;
create policy "Public read settings"
  on public.site_settings for select
  using (true);

drop policy if exists "Admin full access settings" on public.site_settings;
create policy "Admin full access settings"
  on public.site_settings for all
  to authenticated
  using (true)
  with check (true);

-- 5. Storage bucket for uploaded portfolio images
insert into storage.buckets (id, name, public)
values ('portfolio-media', 'portfolio-media', true)
on conflict (id) do nothing;

drop policy if exists "Public read portfolio media" on storage.objects;
create policy "Public read portfolio media"
  on storage.objects for select
  using (bucket_id = 'portfolio-media');

drop policy if exists "Admin upload portfolio media" on storage.objects;
create policy "Admin upload portfolio media"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'portfolio-media');

drop policy if exists "Admin update portfolio media" on storage.objects;
create policy "Admin update portfolio media"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'portfolio-media');

drop policy if exists "Admin delete portfolio media" on storage.objects;
create policy "Admin delete portfolio media"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'portfolio-media');
