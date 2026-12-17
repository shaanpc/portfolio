# Backend Migration Audit — Shan Mohammed PC Portfolio

**Target Domain:** `https://shanpcdesigner.com`  
**Audit Date:** 2026-12-15  
**Scope:** Audit-only assessment for migrating the backend from **Supabase** to **AWS Amplify Basic** (PostgreSQL + Authentication + Data API) while retaining **Vercel** for frontend/serverless hosting and **ImageKit** for media storage/CDN.  
**Live Database Status During Audit:** Live Supabase REST requests currently fail with `exceed_cached_egress_quota`, so schema details below are verified from repository SQL files (`supabase/*.sql`) and source code, and record counts are marked with their verification source.

---

## 1. Current Architecture

- **Frontend Hosting & SPA:** React 19 + Vite 7 + TypeScript + TanStack Router (`src/routes/`) + TanStack Query (`@tanstack/react-query`) deployed on **Vercel** (`vercel.json`).
- **Backend (Current):** **Supabase** providing:
  - PostgreSQL database (`projects`, `categories`, `project_images`, `project_likes`, `site_settings`, `cms_admins`).
  - PostgREST API + RPCs (`is_cms_admin`, `toggle_project_like`, `get_visitor_liked_projects`).
  - Supabase Auth (email/password login for `/pcsha` admin).
  - Supabase Realtime (`postgres_changes` channel on `public.projects` for live like counts).
  - Legacy Supabase Storage (`portfolio-images` bucket for 3 remaining oversized files if not yet replaced; `portfolio-assets` bucket for resume PDF uploads).
- **Media Storage & CDN:** **ImageKit** (`upload.imagekit.io` + `ik.imagekit.io`) authenticated via Vercel serverless endpoint `api/imagekit-auth.ts`.
- **Serverless Routes (Vercel):** `api/imagekit-auth.ts` and `api/sitemap.ts`.

---

## 2. Complete Supabase Dependency Inventory

| File | Functions / Symbols | Purpose |
| --- | --- | --- |
| `src/lib/supabase.ts` | `configuredAdminEmail`, `isSupabaseConfigured`, `getSupabaseHost`, `isAuthorizedAdminEmail`, `getSupabaseClient` | Initializes singleton `SupabaseClient` with `persistSession: true`, `autoRefreshToken: true`; checks admin email allowlist. |
| `src/lib/works.ts` | `mapSupabaseRowToWork`, `fetchWorks`, `fetchHomepageWorks`, `toggleProjectLike`, `fetchProjectLikeCounts`, `fetchVisitorLikedProjects`, `subscribeToProjectLikes`, `mapSupabaseSettingsRow`, `fetchPublicSiteSettings` | Public portfolio reads (`projects`, `categories`, `project_images`, `site_settings`), public like RPCs (`toggle_project_like`, `get_visitor_liked_projects`), and Realtime `postgres_changes` subscription (`public:projects-likes`). |
| `src/lib/cms.ts` | `resolveCategoryIdMap`, `buildProjectPayload`, `syncProjectImages`, `verifySupabaseAdmin`, `subscribeCmsAuthChange`, `getCmsSession`, `loginCms`, `logoutCms`, `migrateSeedWorksToSupabase`, `fetchAllProjectsAdmin`, `saveAllProjectsAdmin`, `upsertProjectAdmin`, `deleteProjectAdmin`, `fetchCmsMeta`, `saveCmsMeta`, `uploadCmsImage`, `uploadCmsVideo`, `uploadResumePdf`, `deleteResumePdf` | Full `/pcsha` CMS auth (`signInWithPassword`, `signOut`, `getSession`, `onAuthStateChange`), admin verification (`is_cms_admin` RPC + `cms_admins` query), project/category/settings CRUD, ImageKit auth token retrieval (`session.access_token`), and resume PDF upload/delete on Supabase Storage. |
| `src/routes/pcsha.tsx` | `PcshaCmsPage` | Protected CMS UI; calls `getCmsSession`, `subscribeCmsAuthChange`, `loginCms`, `logoutCms`, `fetchAllProjectsAdmin`, `fetchCmsMeta`, `upsertProjectAdmin`, `deleteProjectAdmin`, `saveAllProjectsAdmin`, `saveCmsMeta`, `uploadResumePdf`, `deleteResumePdf`, `migrateSeedWorksToSupabase`. |
| `src/components/site/selected-work.tsx` | `useProjectLike`, `SelectedWork` | Calls `toggleProjectLike`, `fetchProjectLikeCounts`, `fetchVisitorLikedProjects`, and `subscribeToProjectLikes`. |
| `api/imagekit-auth.ts` | `verifySupabaseAdminSession`, `handler` | Verifies caller's Supabase Bearer JWT via `/auth/v1/user`, checks `VITE_CMS_ADMIN_EMAIL`, and calls `/rest/v1/rpc/is_cms_admin` before issuing ImageKit HMAC-SHA1 upload signatures. |
| `api/sitemap.ts` | `fetchPublishedProjectEntries`, `handler` | Queries `GET /rest/v1/projects?status=eq.published&select=slug,updated_at,created_at` to generate `/sitemap.xml` dynamically (with `src/data/works.json` fallback). |
| `supabase/*.sql` | `schema.sql`, `add_about_gallery.sql`, `fix_content_blocks_cache.sql`, `setup_project_likes.sql` | Authoritative Postgres DDL, RLS policies, RPCs, Realtime publication, and Storage bucket policies. |
| `scripts/migrate-supabase-to-imagekit.mjs` | Migration CLI | One-off Supabase Storage-to-ImageKit migration/cleanup tool (not used at runtime). |

---

## 3. Database Schema and Relationship Inventory

Verified from `supabase/schema.sql`, `supabase/setup_project_likes.sql`, `supabase/add_about_gallery.sql`, and `supabase/fix_content_blocks_cache.sql`:

### Tables

1. **`public.cms_admins`**
   - `email text primary key`
   - `created_at timestamptz not null default now()`
   - RLS: `Admin read cms_admins` (`SELECT` to `authenticated` where `btrim(lower(email)) = btrim(lower(coalesce(auth.jwt() ->> 'email', '')))`).

2. **`public.categories`**
   - `id uuid primary key default gen_random_uuid()`
   - `name text not null unique`
   - `slug text not null unique`
   - `display_order integer not null default 0`
   - `created_at timestamptz not null default now()`
   - RLS: Public `SELECT` (`using (true)`); `authenticated` `ALL` when `public.is_cms_admin()`.

3. **`public.projects`**
   - `id uuid primary key default gen_random_uuid()`
   - `title text not null`
   - `subtitle text`
   - `slug text not null unique`
   - `category_id uuid references public.categories(id) on delete set null`
   - `project_number text`, `year text`, `client text`, `tools text`, `short_description text`, `detailed_description text`
   - `cover_image_url text not null`
   - `cover_position_x numeric not null default 50`, `cover_position_y numeric not null default 50`, `cover_zoom numeric not null default 1`
   - `cover_crop_metadata jsonb not null default '{"x":50,"y":50,"zoom":1,"fit":"cover"}'::jsonb`
   - `behance_url text`, `contra_url text`
   - `content_blocks jsonb not null default '[]'::jsonb` (array of `ContentBlock` objects: `image`, `gif`, `text`, `photo_grid`, `media`, `embed`, `prototype`, `three_d`)
   - `content_styles jsonb not null default '{"imageSpacing":24,"imageLayout":"contained","imageBackground":"none"}'::jsonb` (also stores optional `embedGap` and `seo: { seoTitle, seoDescription, seoImage, coverAlt }`)
   - `status text not null default 'published' check (status in ('draft', 'published'))`
   - `is_featured boolean not null default false`
   - `display_order integer not null default 0`
   - `likes_count integer not null default 0`
   - `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`
   - RLS: Public `SELECT` where `status = 'published'`; `authenticated` `ALL` when `public.is_cms_admin()`.
   - Realtime: Added to `supabase_realtime` publication.

4. **`public.project_images`**
   - `id uuid primary key default gen_random_uuid()`
   - `project_id uuid not null references public.projects(id) on delete cascade`
   - `image_url text not null`
   - `image_type text not null check (image_type in ('preview', 'gallery'))`
   - `display_order integer not null default 0`
   - `created_at timestamptz not null default now()`
   - RLS: Public `SELECT` if parent `projects.status = 'published'`; `authenticated` `ALL` when `public.is_cms_admin()`.

5. **`public.project_likes`**
   - `id uuid primary key default gen_random_uuid()`
   - `project_id uuid not null references public.projects(id) on delete cascade`
   - `visitor_id text not null check (char_length(btrim(visitor_id)) between 8 and 128)`
   - `created_at timestamptz not null default now()`
   - Constraint: `unique (project_id, visitor_id)`
   - Indexes: `project_likes_project_id_idx (project_id)`, `project_likes_visitor_id_idx (visitor_id)`
   - RLS: No direct public `SELECT`/`INSERT`/`DELETE`; `authenticated` `SELECT`/`DELETE` when `public.is_cms_admin()`.

6. **`public.site_settings`**
   - `id text primary key default 'default'`
   - `owner_name`, `owner_role`, `location`, `availability`, `default_category` (`text not null`)
   - `default_cover_position jsonb not null`
   - `auto_numbering boolean not null default true`, `show_featured_only boolean not null default false`
   - `email`, `behance_url`, `instagram_url`, `linkedin_url`, `x_url`, `contra_url`, `resume_url`, `resume_filename` (`text not null`)
   - `resume_updated_at timestamptz`, `about_gallery_images jsonb not null default '[]'::jsonb`, `about_bg_animation jsonb not null`
   - `updated_at timestamptz not null default now()`
   - RLS: Public `SELECT` (`using (true)`); `authenticated` `ALL` when `public.is_cms_admin()`.

### Functions / RPCs
- `public.is_cms_admin() returns boolean` (`security definer`, checks `cms_admins` against `auth.jwt() ->> 'email'`).
- `public.toggle_project_like(p_slug text, p_visitor_id text) returns jsonb` (`security definer`, row-locks `projects`, toggles `project_likes`, recalculates `projects.likes_count`; granted to `anon, authenticated`).
- `public.get_visitor_liked_projects(p_visitor_id text) returns text[]` (`security definer`, returns liked published slugs for `p_visitor_id`; granted to `anon, authenticated`).

---

## 4. Authentication and Authorization Inventory

- **CMS Login (`/pcsha`):** Calls `sb.auth.signInWithPassword({ email, password })`.
- **Session Persistence:** Managed by `@supabase/supabase-js` (`persistSession: true`, `autoRefreshToken: true`) and subscribed via `sb.auth.onAuthStateChange`.
- **Admin Verification (Two-Layer):**
  1. Client-side env check: `VITE_CMS_ADMIN_EMAIL` matched case-insensitively (`isAuthorizedAdminEmail`).
  2. Database check: `sb.rpc("is_cms_admin")` + `sb.from("cms_admins").select("email")` in `verifySupabaseAdmin`.
- **Route Protection:** `/pcsha` renders a login gate when `session.authenticated === false` and only mounts the CMS editor after `verifySupabaseAdmin` succeeds.
- **Database Write Protection:** All mutations (`projects`, `categories`, `project_images`, `site_settings`) rely on PostgreSQL RLS (`public.is_cms_admin()`).
- **Server-Side Authorization (`api/imagekit-auth.ts`):** Validates the Bearer JWT via Supabase `/auth/v1/user`, checks `VITE_CMS_ADMIN_EMAIL`, and calls `/rest/v1/rpc/is_cms_admin` before signing ImageKit uploads.
- **Migration Note:** Existing Supabase Auth password hashes must **not** be copied; recreate the admin user securely in the new auth system (Better Auth).

---

## 5. ImageKit Integration Inventory

- **Endpoint & Auth Route:** Client requests upload parameters from `POST /api/imagekit-auth` with `Authorization: Bearer <token>`.
- **Signature Generation (`api/imagekit-auth.ts`):** Uses Node `crypto` HMAC-SHA1 (`${token}${expire}`) signed with server-only `IMAGEKIT_PRIVATE_KEY` (10-minute `expire` window, `Cache-Control: no-store`).
- **Client Upload Workflow (`src/lib/cms.ts`):**
  - `uploadCmsImage`: Validates MIME (`image/jpeg`, `jpg`, `png`, `webp`, `gif`) and 25 MB limit (`26,214,400` bytes), uploads directly via `XMLHttpRequest` to `https://upload.imagekit.io/api/v1/files/upload` into `/projects/covers`, `/projects/previews`, or `/projects/gallery` with byte-level progress callbacks (`20%`–`95%` -> `100%`), and appends `?tr=orig-true` when `width * height > 25,000,000`.
  - `uploadCmsVideo`: Validates MP4/WebM/MOV up to 25 MB and uploads to `/projects/videos`.
- **Delete / Replace Behaviour:** `deleteCmsStorageFile` is currently a safe no-op; replacing an image updates the URL in Postgres without deleting from ImageKit.
- **Supabase Dependency:** `api/imagekit-auth.ts` currently depends on Supabase Auth + `is_cms_admin` RPC to verify the admin before issuing ImageKit signatures. No ImageKit Edge Functions exist in Supabase; ImageKit URLs (`https://ik.imagekit.io/...`) are independent of Supabase and require **no** asset re-upload.

---

## 6. Vercel Deployment Dependencies

- **Configuration (`vercel.json`):** Rewrites `/api/(.*)` -> `/api/$1`, `/sitemap.xml` -> `/api/sitemap`, and `/(.*)` -> `/index.html`.
- **Build Command:** `npm run build` (`tsc -b && vite build`, output `dist/`).
- **Serverless API Routes:**
  - `api/imagekit-auth.ts` (depends on Supabase Auth & PostgREST RPC — **must change** for Amplify).
  - `api/sitemap.ts` (depends on Supabase PostgREST `projects` read — **must change** for Amplify Data API).
- **Environment Variable Names (Names Only):**
  - Client-side (`VITE_*`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_CMS_ADMIN_EMAIL`.
  - Server-side: `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `CMS_ADMIN_PASSWORD` (dev-only).
- **Important Gap:** Resume PDF uploads (`uploadResumePdf` / `deleteResumePdf`) still use Supabase Storage (`portfolio-images` / `portfolio-assets`); for full Supabase independence, resume PDFs should move to ImageKit (or S3/Vercel Blob) or `public/resume.pdf`.

---

## 7. AWS Amplify Compatibility Assessment

Verified against current official AWS Amplify documentation (flat-rate **Basic plan** with managed **PostgreSQL 17**, **Better Auth**, **PostgREST-compatible Data API**, and SQL **`migrations/`**):

- **PostgreSQL & SQL Migrations:** Amplify's new backend uses PostgreSQL 17 with native SQL files in `migrations/` and exposes a PostgREST-compatible HTTPS Data API.
  - **Reusable SQL:** Table definitions (`categories`, `projects`, `project_images`, `project_likes`, `site_settings`, `cms_admins`), constraints, indexes, `toggle_project_like`, and `get_visitor_liked_projects` are standard PostgreSQL and directly reusable.
  - **SQL to Adapt:**
    1. Supabase's `auth.jwt() ->> 'email'` does **not** map directly to Amplify's Better Auth schema (`auth."user"` and `auth.uid()`). `public.is_cms_admin()` and `cms_admins` RLS policies must be rewritten to resolve the current user's email from `auth."user" where id = auth.uid()` (or store `auth."user"(id)`).
    2. Remove `supabase_realtime` publication DDL and Supabase `storage.buckets` / `storage.objects` policies from migrations.
    3. Explicitly include `GRANT USAGE ON SCHEMA public`, `GRANT SELECT`, and `GRANT EXECUTE` on RPCs for the anonymous/authenticated Data API roles (new tables in Amplify are private by default).
- **Authentication & External Frontend (Vercel):**
  - Amplify uses **Better Auth** (cookie/session-based) rather than Supabase JWTs in `localStorage`.
  - Because the frontend is hosted externally on **Vercel** (`shanpcdesigner.com` and `*.vercel.app` previews), `amplify.jsonc` must configure `auth.trustedOrigins` and CORS (`Access-Control-Allow-Credentials: true`, explicit origin, no `*`), and the frontend auth client must set `baseURL` to the Amplify backend URL with `credentials: "include"`.
- **Realtime Replacement:** Amplify's PostgreSQL Data API does not include Supabase Realtime WebSockets; `subscribeToProjectLikes` in `src/lib/works.ts` should be replaced with periodic React Query `refetchInterval` or post-mutation invalidation.
- **Vercel Server-to-Backend Calls:**
  - `api/sitemap.ts` can read published projects from the Amplify Data API over HTTPS using the public/anon Data API key (no privileged secrets needed).
  - `api/imagekit-auth.ts` can verify the admin session by forwarding the incoming session cookie (or auth token) to the Amplify Better Auth `/get-session` endpoint + checking `cms_admins` via the Amplify Data API before signing ImageKit uploads.

---

## 8. Required Code Changes (For Future Implementation Phase)

1. **New Backend Config & SQL Migrations:** Initialize Amplify backend (`amplify.jsonc` with `trustedOrigins` for `https://shanpcdesigner.com`) and create `migrations/` SQL adapting `schema.sql` (`auth.uid()` / `auth."user"` in `is_cms_admin()`, public `GRANT`s, no `storage.*` or `supabase_realtime`).
2. **Replace `src/lib/supabase.ts`:** Create `src/lib/amplify.ts` (Better Auth client with `credentials: "include"` + Data API REST helper).
3. **Update `src/lib/works.ts`:** Replace `sb.from(...)` and `sb.rpc(...)` calls with Amplify Data API `fetch` calls; replace `subscribeToProjectLikes` with lightweight polling or no-op.
4. **Update `src/lib/cms.ts` & `src/routes/pcsha.tsx`:** Replace `sb.auth.*` and `sb.from(...)` with Better Auth + Amplify Data API; route `uploadResumePdf` to ImageKit (instead of Supabase Storage) or remove Supabase Storage dependency.
5. **Update `api/imagekit-auth.ts` & `api/sitemap.ts`:** Verify Better Auth session + admin status against Amplify in `imagekit-auth.ts`; fetch published slugs from Amplify Data API in `sitemap.ts`.
6. **Dependencies & Env Vars:** Remove `@supabase/supabase-js` once cut over; add Amplify client / Better Auth client and Amplify backend URL/key env vars in Vercel.

---

## 9. Data Migration Plan

1. **Unblock / Export Data from Supabase:** Because Supabase currently returns `exceed_cached_egress_quota`, obtain a complete SQL/CSV/JSON export via **Supabase Dashboard → Database → Backups / SQL Editor** or wait for the quota reset/upgrade, capturing:
   - `cms_admins`, `categories`, `projects`, `project_images`, `project_likes`, `site_settings`.
2. **Preserve Media URLs:** Keep all existing `https://ik.imagekit.io/...` URLs intact. Replace any remaining broken/unmigrated Supabase Storage URLs (notably the 3 `> 25 MB` files in `traces` and `aladin-manipulation`) via `/pcsha` or optimized ImageKit uploads.
3. **Apply Schema to Amplify PostgreSQL:** Run adapted SQL migrations in `migrations/`.
4. **Import Data in FK Order:** `categories` -> `projects` (preserving UUID `id`, `slug`, `content_blocks`, `content_styles`, `likes_count`) -> `project_images` -> `project_likes` -> `site_settings` -> `cms_admins`.
5. **Recreate Admin Account:** Sign up / create the `shanpc8303@gmail.com` admin account freshly in Amplify Better Auth with a new strong password (do **not** migrate password hashes).

### Historical Data Inventory (Prior to Quota Block)
- **Verified from `scripts/migration-manifest.json` (2026-12-09) & prior Phase 3B audit:**
  - `projects`: **13** rows (`12` published slugs: `traces`, `dyson-social-media-campaign`, `plug-packaging-design`, `philips-trimmer`, `aladin-manipulation`, `max-builders-branding`, `dot-to-dot-event-branding`, `traditional-keralam-sweet-campaign`, `ratatouille-manipulation`, `fevicol-social-media-ad`, `happydent-ad`, `art-portfolio`; plus `1` draft).
  - `project_images`: **47** rows.
  - `site_settings`: **1** row (`id = 'default'`).
  - **ImageKit assets verified in manifest:** **53** unique URLs (`146.77 MB`), plus `3` oversized files (`104.37 MB`) previously on Supabase Storage.
- **Exact current counts requiring live DB export:** `categories` count, `cms_admins` count, `project_likes` count, and whether any `seo` fields (`content_styles.seo`) were edited after 2026-12-09.

---

## 10. Security Risks and Mitigations

- **Cross-Site Cookie / CORS Exposure:** With Vercel frontend + Amplify backend on separate domains, restrict `trustedOrigins` strictly to `https://shanpcdesigner.com` (and controlled preview URLs) with `SameSite=None; Secure` cookies; never use `Access-Control-Allow-Origin: *` with credentials.
- **ImageKit Auth Bypass:** `api/imagekit-auth.ts` must fail closed (`401`/`403`) if the Amplify Better Auth session or `cms_admins` check fails; `IMAGEKIT_PRIVATE_KEY` remains strictly server-side on Vercel.
- **Public Data API Over-Exposure:** Verify Postgres `GRANT`s and RLS policies so `project_likes` visitor IDs, `cms_admins`, and `draft` projects are never readable without admin auth.
- **Like Spam / Concurrency:** Keep `toggle_project_like` as a `SECURITY DEFINER` Postgres function with `FOR UPDATE` row locking and visitor ID length validation.

---

## 11. Free-Plan Limitations and Possible Service Interruptions

Verified against official AWS Amplify documentation:
- **AWS Amplify Basic Plan ($0/month):**
  - **Zero overage billing — hard pauses:** When a monthly limit is reached, that resource pauses until the next billing cycle instead of billing overages.
  - **Compute:** **100 BCU-hours/month** per backend (max 1 BCU on Basic).
  - **Cold Starts (5-Minute Idle Auto-Sleep):** The serverless PostgreSQL backend scales to 0 BCUs after **5 minutes** of inactivity; the next visitor/API request incurs a multi-second wake-up delay (affecting first page load, `/sitemap.xml` crawlers, and `/pcsha` login).
  - **Storage & Limits:** **1 GB** PostgreSQL storage per backend, **100 GB** data transfer, **1 million** requests/month, max **2** backends.
- **Vercel Hobby Plan:** 10s serverless function timeout (watch cold-start wake-up + `/api/sitemap` / `/api/imagekit-auth` latency).
- **ImageKit Free Plan:** **20 GB** storage & **20 GB/month** bandwidth, **25 MB** max upload file size, and **25 MP** default image transform limit (handled via `?tr=orig-true`).

---

## 12. Rollback Strategy

1. Keep the existing **Supabase** project intact (read-only backup) until Amplify cutover is verified in production.
2. Keep all backend calls abstracted behind `src/lib/works.ts`, `src/lib/cms.ts`, `api/imagekit-auth.ts`, and `api/sitemap.ts`.
3. Retain a Git tag/branch of the Supabase-wired commit and keep Supabase env var names documented in `.env.example` so Vercel can revert to Supabase (or pivot to Firebase Spark) by switching env vars and redeploying the pre-migration commit.

---

## 13. Testing Checklist (Post-Migration)

- [ ] Homepage (`/`), `/work`, and all 12 published `/work/<slug>` routes load with HTTP 200 and full project data/SEO metadata.
- [ ] Cold-start wake-up from Amplify 5-minute idle sleep completes within Vercel's serverless timeout for `/api/sitemap` and `/api/imagekit-auth`.
- [ ] All ImageKit images and videos load (`200`) with zero broken URLs.
- [ ] Public project likes (`toggle_project_like`, `get_visitor_liked_projects`) persist across reloads.
- [ ] `/pcsha` login succeeds with recreated admin account; unauthenticated access and non-admin emails are rejected.
- [ ] Project create, edit, reorder, publish/draft toggle, SEO field save, and ImageKit image/video upload work end-to-end.
- [ ] `https://shanpcdesigner.com/sitemap.xml` dynamically lists published projects and excludes `/pcsha`, `/studio`, `/stacking-cards`.

---

## 14. Unverified Items Requiring Manual Confirmation

1. **Live Supabase Export:** Required due to current `exceed_cached_egress_quota` block to confirm exact current counts for `categories`, `cms_admins`, `project_likes`, `projects.seo` fields, and the 3 oversized image URLs.
2. **AWS Region Availability:** Confirm in the AWS Console which region you will provision Amplify Basic in (only select AWS regions support the new Amplify PostgreSQL backend) and verify latency to Vercel's function region.
3. **Vercel Preview Origins in Better Auth:** Confirm whether your Amplify Better Auth version supports wildcard `https://*.vercel.app` in `trustedOrigins` or requires explicit preview URLs.
4. **Resume PDF Hosting:** Confirm whether `uploadResumePdf` in `/pcsha` should be migrated to ImageKit or kept static at `public/resume.pdf`.
