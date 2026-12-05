-- Safe, idempotent setup for Public Project Likes in Supabase
-- Run this in Supabase Dashboard -> SQL Editor for project rnqxgytefqqvqonaggfz
-- (Does NOT recreate tables or delete existing project records.)

-- 1. Ensure likes_count column exists on public.projects
alter table public.projects
  add column if not exists likes_count integer not null default 0;

-- 2. Create project_likes tracking table (one like per visitor per project)
create table if not exists public.project_likes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  visitor_id text not null check (char_length(btrim(visitor_id)) between 8 and 128),
  created_at timestamptz not null default now(),
  constraint project_likes_project_visitor_unique unique (project_id, visitor_id)
);

create index if not exists project_likes_project_id_idx on public.project_likes (project_id);
create index if not exists project_likes_visitor_id_idx on public.project_likes (visitor_id);

-- 3. Enable RLS on project_likes (all public mutations/reads go through security definer RPCs)
alter table public.project_likes enable row level security;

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

-- 4. Atomic, concurrency-safe like/unlike RPC (never trusts client-submitted counts)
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

-- 5. Fetch which published project slugs a visitor has liked without exposing other visitors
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

-- 6. Enable Realtime updates on public.projects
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

-- 7. Refresh PostgREST schema cache
notify pgrst, 'reload schema';

-- 8. Verify setup
select routine_name
from information_schema.routines
where routine_schema = 'public'
  and routine_name in ('toggle_project_like', 'get_visitor_liked_projects')
order by routine_name;
