# Firebase Migration – Phase 0: Pre-Implementation Readiness Check

**Project:** `shan-portfolio` (`projectId: shan-portfolio-1a396`)  
**Target Stack:** Firebase Spark (Auth + Firestore `(default)`) + Vercel (Hosting + Serverless APIs) + ImageKit (All Media)  
**Verification Date:** 2026-12-15  
**Scope:** Verification-only. No production code, Firebase resources, Supabase records, ImageKit assets, or Vercel env vars were modified.

---

## 1. Supabase Data Export Readiness

### Required Tables, Columns & Relationships
Verified from `supabase/schema.sql`, `supabase/setup_project_likes.sql`, `supabase/add_about_gallery.sql`, and `supabase/fix_content_blocks_cache.sql`:
1. **`public.categories`**: `id` (UUID PK), `name` (unique), `slug` (unique), `display_order`, `created_at`.
2. **`public.projects`**: `id` (UUID PK), `title`, `subtitle`, `slug` (unique), `category_id` (UUID FK -> `categories.id` `on delete set null`), `project_number`, `year`, `client`, `tools`, `short_description`, `detailed_description`, `cover_image_url`, `cover_position_x`, `cover_position_y`, `cover_zoom`, `cover_crop_metadata` (JSONB), `behance_url`, `contra_url`, `content_blocks` (JSONB), `content_styles` (JSONB, including `seo`), `status` (`published` | `draft`), `is_featured`, `display_order`, `likes_count`, `created_at`, `updated_at`.
3. **`public.project_images`**: `id` (UUID PK), `project_id` (UUID FK -> `projects.id` `on delete cascade`), `image_url`, `image_type` (`preview` | `gallery`), `display_order`, `created_at`.
4. **`public.project_likes`**: `id` (UUID PK), `project_id` (UUID FK -> `projects.id` `on delete cascade`), `visitor_id`, `created_at`, unique `(project_id, visitor_id)`.
5. **`public.cms_admins`**: `email` (text PK), `created_at`.
6. **`public.site_settings`**: `id` (`'default'` PK), `owner_name`, `owner_role`, `location`, `availability`, `default_category`, `default_cover_position` (JSONB), `auto_numbering`, `show_featured_only`, `email`, `behance_url`, `instagram_url`, `linkedin_url`, `x_url`, `contra_url`, `resume_url`, `resume_filename`, `resume_updated_at`, `about_gallery_images` (JSONB), `about_bg_animation` (JSONB), `updated_at`.

### How to Export Despite Cached-Egress Restriction
Live Supabase REST (`rest/v1/*`) currently returns `402` (`exceed_cached_egress_quota`), so `scripts/migrate-supabase-to-imagekit.mjs` cannot fetch live rows over REST right now. Obtain the full export via one of:
1. **Supabase Dashboard → Database → Backups / SQL Editor** (export each table to JSON/CSV via `COPY ... TO STDOUT` or Dashboard table CSV export, or download a `pg_dump` backup if available).
2. **Direct Postgres Connection (`pg_dump`)** using the Supabase Postgres connection string (bypasses PostgREST cached-egress API).
3. Wait for the Supabase billing cycle egress reset if Dashboard SQL Editor is also restricted.

### Export Completeness & Pre-Import Validation
Before importing into Firestore, the export validator must verify:
- All 6 JSON/CSV files are present and non-empty (`categories`, `projects`, `project_images`, `cms_admins`, `site_settings`, plus `project_likes` if any likes exist).
- Every `projects.id`, `project_images.id`, and `categories.id` is a valid UUID; `projects.slug` values are unique; `projects.content_blocks`, `projects.content_styles`, and `cover_crop_metadata` parse as valid JSON.
- Every `project_images.project_id` and `project_likes.project_id` resolves to an existing `projects.id`; every non-null `projects.category_id` resolves to an existing `categories.id`.
- Timestamps are normalized to ISO-8601 strings; `likes_count >= 0`.

---

## 2. Three Oversized Images Verification

Checked local workspace, ImageKit (`GET https://api.imagekit.io/v1/files`), and Supabase Storage (`HEAD`):

| Filename | Size | Project | Local Copy | ImageKit Copy | Supabase Storage Status |
| --- | --- | --- | --- | --- | --- |
| `1796463026040-mock1-4x.png` | `25.94 MB` | `traces` | **Not found** | **None** | `HTTP 402` (`exceed_cached_egress_quota`) |
| `1796486843655-mock2-copy-4x-100.jpg` | `43.95 MB` | `traces` | **Not found** | **None** | `HTTP 402` (`exceed_cached_egress_quota`) |
| `1796582137072-artboard-1-4x-100.jpg` | `34.48 MB` | `aladin-manipulation` | **Not found** | **None** | `HTTP 402` (`exceed_cached_egress_quota`) |

- **ImageKit Live Check:** `53 / 53` migrated URLs in `scripts/migration-manifest.json` still return **`HTTP 200`** (with `0` failures).
- **Important Finding:** None of the 3 oversized images exist locally or on ImageKit (`IK_TOTAL_FILES: 58`, `0` matches). Unless you already replaced them in `/pcsha` or have the original exports on your machine, they will need to be re-exported under `25 MB` and uploaded via `/pcsha` -> ImageKit. *(Note: `scripts/covers-gallery-deletion-report.json` does not exist locally, while `scripts/deletion-report.json` confirms the earlier `53`-file deletion.)*

---

## 3. Remaining Supabase Media Dependencies

- **Codebase (`src/`, `public/`, `index.html`):** `0` hardcoded `supabase.co/storage` URLs.
- **Project Covers, Galleries, Videos & About Gallery:** All `53` migrated assets are on ImageKit and return `HTTP 200`. Any remaining Supabase URLs in the live DB (cannot be queried directly right now due to `402`) are limited to the 3 oversized files above (if not yet replaced) and potentially `site_settings.resume_url`.
- **Resume PDF (`src/lib/cms.ts`):** `uploadResumePdf` and `deleteResumePdf` still target Supabase Storage (`portfolio-images` / `portfolio-assets`); `public/resume.pdf` also exists locally as the default fallback (`/resume.pdf`). **Action during implementation:** route `uploadResumePdf` to ImageKit `/documents/resume` via `/api/imagekit-auth`.

---

## 4. Migration Script Readiness (`scripts/migrate-supabase-to-firebase.mjs` Design)

- **Idempotency & UUID Preservation:** Every document uses its deterministic Supabase primary key (`projects/{id}`, `project_images/{id}`, `categories/{id}`, `site_settings/default`, `cms_admins/{email}`, `project_likes/{projectId}__{visitorId}`) with `set(..., { merge: false })`. Re-running cannot create duplicate documents.
- **Resumability:** Batched writes (`<= 400` ops per batch) with per-batch logging and retry support; failed runs can be safely re-executed from the same export.
- **Count Verification:** After import, the script reads back Firestore collection counts and compares them 1:1 against the export counts, plus spot-checks slugs, `project_images.project_status`, `content_blocks`, `seo`, and `likes_count`.
- **Supabase Rollback Safety:** The import script reads strictly from the exported files and never modifies or deletes any Supabase database or Storage records.

---

## 5. Security Review

- **Server-Only Credentials:** `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `IMAGEKIT_PRIVATE_KEY`, and `CMS_ADMIN_EMAIL` are strictly server-side Vercel env vars (never `VITE_*`).
- **Admin Authorization:** Protected Vercel endpoints verify `Authorization: Bearer <firebaseIdToken>` via `adminAuth.verifyIdToken(token, true)` AND check `decoded.admin === true`, `decoded.email === CMS_ADMIN_EMAIL`, and `cms_admins/{email}` in Firestore. Custom claims are assigned once via a local Admin SDK script.
- **Firestore Rules:** Draft projects (`status != 'published'`) and draft images (`project_status != 'published'`) are denied to public users; `cms_admins` is admin-self-read only; `project_likes` is `allow read, write: if false` for all clients.
- **Public Likes API (`api/likes.ts`) Limitations:**
  - Enforces strict `slug` / `visitorId` format validation, published-only check, `1 KB` body limit, and `FieldValue.increment(±1)` inside `runTransaction` with `>= 0` guard.
  - **Known Trade-off:** Because Spark has no Redis/Cloud Functions, per-IP rate limiting in `api/likes.ts` is **per-serverless-instance** (not globally shared across Vercel edge/lambda instances), and **`Origin` / `Referer` header validation alone is not sufficient abuse protection** against automated non-browser HTTP clients (which can spoof headers). It provides baseline friction without violating the Spark-only constraint.

---

## 6. Outstanding Blockers

1. **Supabase Data Export Required (`HTTP 402`):** Must export the 6 tables from Supabase Dashboard / `pg_dump` before live data can be imported into Firestore.
2. **3 Oversized Images (`> 25 MB`):** Must be re-exported under `25 MB` and uploaded to ImageKit (or confirmed already replaced in the DB export) so `traces` and `aladin-manipulation` have no broken images.
3. **Firebase Service Account Credentials:** Required in Vercel / local `.env` (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `CMS_ADMIN_EMAIL`) to run Admin SDK endpoints and Emulator/integration tests.

---

## 7. Final Go / No-Go Recommendation

- **Code & Emulator Implementation:** **GO** — Architecture, Security Rules, indexes, transactional likes, and ImageKit/Resume PDF workflows are fully specified and ready to implement and test in the Firebase Emulator Suite.
- **Production Cutover:** **NO-GO UNTIL** (1) the 6 Supabase tables are exported and validated, (2) the 3 oversized images are confirmed replaced or re-exported under `25 MB`, and (3) all Emulator + Vercel Preview tests pass.
