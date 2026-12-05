-- Safe, non-destructive migration for About Background Photos & Animation Settings
-- Run this in Supabase Dashboard -> SQL Editor for project rnqxgytefqqvqonaggfz

alter table public.site_settings
  add column if not exists about_gallery_images jsonb not null default '[]'::jsonb;

alter table public.site_settings
  add column if not exists about_bg_animation jsonb not null default '{"enabled":true,"style":"curved"}'::jsonb;

notify pgrst, 'reload schema';

select column_name, data_type, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name = 'site_settings'
  and column_name in ('about_gallery_images', 'about_bg_animation')
order by column_name;
