-- Safe, non-destructive migration to store About Background Photos in site_settings
-- Run this in Supabase Dashboard -> SQL Editor for project rnqxgytefqqvqonaggfz

alter table public.site_settings
  add column if not exists about_gallery_images jsonb not null default '[]'::jsonb;

notify pgrst, 'reload schema';
