# Supabase Likes Feature – Source Code and Database Reconciliation Audit

**Audit Date:** 2026-12-16  
**Scope:** Strictly read-only reconciliation between application source code, repository SQL files (`supabase/*.sql`), historical audit docs, and the live Supabase database (`rnqxgytefqqvqonaggfz`).  
**No code, database tables, rules, exports, or production configs were modified.**

---

## 1. Evidence from Application Source Code

The frontend **does** implement a full project-likes UI and client state layer, wired to Supabase RPCs and Realtime:

1. **UI & Optimistic Local State (`src/components/site/selected-work.tsx`):**
   - `LIKED_STORAGE_KEY = "shan_pc_liked_works"` (`localStorage` cache of liked project slugs).
   - `useProjectLike` (lines 64–160) renders the like button on `WorksCoverCard`, optimistically updates `liked`, `likeCount`, and `localStorage`, and calls `toggleProjectLike(work.id)`.
   - **Rollback on RPC failure (lines 137–147):** If `toggleProjectLike(work.id)` returns `null` (which happens whenever the Supabase RPC is missing or errors), `useProjectLike` **immediately reverts** `liked`, `likeCount`, and `localStorage` back to their previous values.
2. **Visitor Identity, Queries, RPCs & Realtime (`src/lib/works.ts`):**
   - `VISITOR_ID_KEY = "shan_pc_visitor_id"` (lines 934–1003): generates and persists an anonymous visitor UUID in `localStorage` and a cookie.
   - `toggleProjectLike` (lines 1010–1046): calls `sb.rpc("toggle_project_like", { p_slug, p_visitor_id })`; catches/logs warning and returns `null` if the RPC does not exist.
   - `fetchProjectLikeCounts` (lines 1048–1068): queries `sb.from("projects").select("slug, likes_count").eq("status", "published")`; returns `null` if `likes_count` column is missing.
   - `fetchVisitorLikedProjects` (lines 1070–1085): calls `sb.rpc("get_visitor_liked_projects", { p_visitor_id })`; returns `null` if the RPC is missing.
   - `subscribeToProjectLikes` (lines 1087–1122): subscribes to `postgres_changes` `UPDATE` events on `public.projects`.
   - `mapSupabaseRowToWork` (line 820): defaults `likesCount` to `0` when `row.likes_count` is not a number (`undefined`/`null`).
3. **Seed Data (`src/data/works.json`):**
   - All `13` seed entries contain `"likesCount": 0`.

---

## 2. Evidence from Repository SQL vs. Live Supabase Database

- **Repository SQL (`supabase/schema.sql` & `supabase/setup_project_likes.sql`):**
  - Both files define `projects.likes_count integer not null default 0`, `public.project_likes`, `public.toggle_project_like(text, text)`, and `public.get_visitor_liked_projects(text)`.
- **Live Supabase Database (`rnqxgytefqqvqonaggfz` — SQL Editor findings & `exports/projects.json`):**
  - Public tables present: `categories`, `cms_admins`, `project_images`, `projects`, `site_settings` (**no `public.project_likes` table**).
  - `exports/projects.json` (13 live rows exported 2026-12-16): **none** of the 13 project objects contain a `likes_count` column.
  - Public functions present: `is_cms_admin`, `rls_auto_enable` (**no `toggle_project_like` or `get_visitor_liked_projects` functions**).

---

## 3. Root Cause Determination

Comparing the evidence against the 5 possibilities:

1. **Was likes functionality never implemented in code?** **No** — it is fully implemented in `selected-work.tsx`, `works.ts`, and `supabase/setup_project_likes.sql`.
2. **Are likes stored only in browser storage?** **No** — `localStorage` (`shan_pc_liked_works`) is only an optimistic cache and **explicitly rolls back** when `toggleProjectLike()` returns `null`.
3. **Were likes implemented in another Supabase project or never applied to this one?** **Yes (never applied to `rnqxgytefqqvqonaggfz`)** — `supabase/setup_project_likes.sql` was authored in the repository, but that SQL migration was never executed in the live Supabase SQL Editor for `rnqxgytefqqvqonaggfz`.
4. **Did the original migration audit (`docs/backend-migration-audit.md`) describe the repo SQL rather than the live DB?** **Yes** — because live REST queries were blocked or failed on `likes_count`, the schema audit documented `supabase/schema.sql` and `supabase/setup_project_likes.sql` from the repo, assuming those migrations had been applied to `rnqxgytefqqvqonaggfz`.

---

## 4. Source of Truth & Actual Likes Architecture

- **Current Source of Truth in Live Production:** There are **zero persisted project likes** in `rnqxgytefqqvqonaggfz` (`0` `project_likes` rows, no `likes_count` column; all projects effectively have `likes_count = 0`).
- **Correct Migration Requirements for Firebase Spark:**
  1. **No `project_likes.json` export is needed from Supabase** (the table does not exist in `rnqxgytefqqvqonaggfz`; treat `project_likes` as `[]` / `0` records in `exports/project_likes.json`).
  2. **Initialize `likes_count: 0`** on all `13` imported `projects` documents in Firestore (which `scripts/migrate-supabase-to-firebase.mjs` already does via `Math.max(0, Number(p.likes_count ?? 0))`).
  3. **Make `project_likes.json` optional in `scripts/validate-supabase-export.mjs`** (already treated as optional with a warning if missing, or supply `[]`).
  4. **Implement `api/likes.ts` in Phase 2B** (Vercel Serverless + Firebase Admin SDK `runTransaction` + `FieldValue.increment(±1)`) so the existing frontend like UI (`selected-work.tsx` + `works.ts`) begins persisting real likes in Firestore without needing any UI redesign.
