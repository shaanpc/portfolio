-- Safe, non-destructive migration & PostgREST schema cache reload
-- Run this in Supabase Dashboard -> SQL Editor for project rnqxgytefqqvqonaggfz
-- (Does NOT recreate tables or delete any project records.)

alter table public.projects
  add column if not exists content_blocks jsonb not null default '[]'::jsonb;

alter table public.projects
  add column if not exists content_styles jsonb not null default '{"imageSpacing":24,"imageLayout":"contained","imageBackground":"none"}'::jsonb;

-- Ensure any legacy rows with NULL values get safe defaults
update public.projects
set
  content_blocks = coalesce(content_blocks, '[]'::jsonb),
  content_styles = coalesce(
    content_styles,
    '{"imageSpacing":24,"imageLayout":"contained","imageBackground":"none"}'::jsonb
  )
where content_blocks is null or content_styles is null;

-- Force PostgREST to reload its schema cache immediately
notify pgrst, 'reload schema';

-- Verify both columns exist on public.projects
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name = 'projects'
  and column_name in ('content_blocks', 'content_styles')
order by column_name;
