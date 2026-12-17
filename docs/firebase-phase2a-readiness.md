# Firebase Migration – Phase 2A: Migration Readiness & Data Export Validation

**Branch:** `feature/firebase-migration` (`main` untouched)  
**Target Firebase Project:** `shan-portfolio-1a396` (Spark Free Plan)  
**Status:** Readiness Preparation Only — **No production data imported, no live backend switched, no Supabase records/Storage modified.**

---

## 1. Required Export Files & Format

Place the 6 JSON array exports inside `exports/` (gitignored via `.gitignore`):

| File | Required Fields | Relationships / Constraints |
| --- | --- | --- |
| `exports/categories.json` | `id`, `name`, `slug`, `display_order`, `created_at` | `id` UUID PK, unique `name` & `slug` |
| `exports/projects.json` | `id`, `title`, `slug`, `category_id`, `cover_image_url`, `content_blocks`, `content_styles`, `cover_crop_metadata`, `status`, `is_featured`, `display_order`, `likes_count`, `created_at`, `updated_at` | `id` UUID PK, unique `slug`, `category_id` -> `categories.id`, valid JSONB fields |
| `exports/project_images.json` | `id`, `project_id`, `image_url`, `image_type`, `display_order`, `created_at` | `id` UUID PK, `project_id` -> `projects.id`, `image_type` in `preview\|gallery` |
| `exports/cms_admins.json` | `email`, `created_at` | Lowercase admin email PK |
| `exports/project_likes.json` | `id`, `project_id`, `visitor_id`, `created_at` | `project_id` -> `projects.id`, unique `(project_id, visitor_id)` |
| `exports/site_settings.json` | `id`, `owner_name`, `email`, `resume_url`, `about_gallery_images`, `about_bg_animation`, `default_cover_position`, `updated_at` | Single row `id = "default"` |

---

## 2. How to Obtain the Export from Supabase

Because Supabase REST (`rest/v1/*`) currently returns `HTTP 402` (`exceed_cached_egress_quota`), export the 6 tables using **Supabase Dashboard → SQL Editor** or **`pg_dump`** (which bypasses PostgREST egress):

### Option A: Supabase Dashboard → SQL Editor (JSON Export)
Run each query in **Supabase Dashboard → SQL Editor** and click **Download JSON** (save to `exports/<table>.json`):

```sql
select coalesce(json_agg(t), '[]'::json) from (select * from public.categories order by display_order asc) t;
select coalesce(json_agg(t), '[]'::json) from (select * from public.projects order by display_order asc, created_at asc) t;
select coalesce(json_agg(t), '[]'::json) from (select * from public.project_images order by display_order asc) t;
select coalesce(json_agg(t), '[]'::json) from (select * from public.cms_admins order by email asc) t;
select coalesce(json_agg(t), '[]'::json) from (select * from public.project_likes order by created_at asc) t;
select coalesce(json_agg(t), '[]'::json) from (select * from public.site_settings where id = 'default') t;
```

### Option B: Direct Postgres (`psql` / `pg_dump`)
Using your Supabase Postgres connection string from **Project Settings → Database**, export JSON via `psql -Atc "select coalesce(json_agg(t), '[]'::json) from ..."` into `exports/<table>.json`.

---

## 3. Export Validation & Idempotent Import Scripts

- **Validator (`scripts/validate-supabase-export.mjs`):**
  - Read-only inspection of `exports/`.
  - Verifies UUID formats, duplicate IDs/slugs/like-pairs, foreign keys (`projects.category_id`, `project_images.project_id`, `project_likes.project_id`), `status` (`published`|`draft`), `image_type` (`preview`|`gallery`), `likes_count >= 0`, JSON validity (`content_blocks`, `content_styles`, `cover_crop_metadata`), Firestore `< 1 MiB` document size, and remaining `supabase.co/storage` URLs.
  - Run: `node scripts/validate-supabase-export.mjs --dir exports`
- **Idempotent Importer (`scripts/migrate-supabase-to-firebase.mjs`):**
  - Uses deterministic document IDs (`projects/{id}`, `project_images/{id}`, `categories/{id}`, `cms_admins/{email}`, `project_likes/{project_id}__{visitor_id}`, `site_settings/default`) with `{ merge: false }`.
  - Supports `--dry-run` before writing and compares source vs. destination collection counts after import.
  - Never modifies or deletes Supabase records.

### Validation Script Test Results
- `node --check scripts/validate-supabase-export.mjs`: **Passed (exit code `0`)**
- `node --check scripts/migrate-supabase-to-firebase.mjs`: **Passed (exit code `0`)**
- Synthetic fixture validation (`validateExportDirectory`):
  - Valid 6-table fixture -> `ok: true`, `counts` verified.
  - Broken foreign-key fixture (`project_images` referencing missing `project_id`) -> `ok: false`, error accurately caught.

---

## 4. Oversized Images Recovery Status

Rechecked all 3 previously retained `> 25 MB` files (not assumed available):
1. `1796463026040-mock1-4x.png` (`25.94 MB`, `traces`) — **No local copy, no ImageKit copy**; Supabase Storage returns `HTTP 402`.
2. `1796486843655-mock2-copy-4x-100.jpg` (`43.95 MB`, `traces`) — **No local copy, no ImageKit copy**; Supabase Storage returns `HTTP 402`.
3. `1796582137072-artboard-1-4x-100.jpg` (`34.48 MB`, `aladin-manipulation`) — **No local copy, no ImageKit copy**; Supabase Storage returns `HTTP 402`.

**Replacement Requirement:** Do **not** delete their database references. Once migrated (or via `/pcsha` after cutover), re-export these 3 artworks under `25 MB` and upload them to ImageKit via **Edit Project** so `traces` and `aladin-manipulation` have no broken plates. All `53` previously migrated ImageKit URLs in `scripts/migration-manifest.json` remain verified (`HTTP 200`).

---

## 5. Firebase Credential & Admin Setup Checklist

1. **Public Client Config (`VITE_FIREBASE_*` in `.env` / Vercel):**
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`.
   - `VITE_USE_FIREBASE_EMULATOR=false` in production.
2. **Server-Only Credentials (Vercel Environment Variables — NEVER `VITE_*`, NEVER committed):**
   - `CMS_ADMIN_EMAIL=shanpc8303@gmail.com`
   - `FIREBASE_PROJECT_ID=shan-portfolio-1a396`
   - `FIREBASE_CLIENT_EMAIL=<service-account-client-email>`
   - `FIREBASE_PRIVATE_KEY=<service-account-private-key>`
3. **Create Admin User & Custom Claim:**
   - Create `shanpc8303@gmail.com` in **Firebase Console → Authentication → Users** with a new strong password (do not copy Supabase password hashes).
   - Run `node scripts/set-firebase-admin.mjs` locally with `CMS_ADMIN_EMAIL` + `FIREBASE_*` env vars to assign `{ admin: true }` and create `cms_admins/shanpc8303@gmail.com`.

---

## 6. Remaining Blockers & Recommended Next Steps

### Blockers
1. **Live Supabase Export Missing:** `exports/*.json` has not yet been downloaded from Supabase Dashboard / `pg_dump` due to `exceed_cached_egress_quota`.
2. **Firebase Service Account Key:** Needed in local `.env` / Vercel before running production import or `scripts/set-firebase-admin.mjs`.
3. **3 Oversized Images (`> 25 MB`):** Need `< 25 MB` re-exports uploaded to ImageKit.

### Recommended Next Steps (Upon Your Approval)
1. Export the 6 Supabase tables into `exports/*.json` and run `node scripts/validate-supabase-export.mjs --dir exports`.
2. Run `node scripts/migrate-supabase-to-firebase.mjs --dir exports --dry-run` (and test import against the local Firestore Emulator first).
3. Proceed to **Phase 2B** (wire `src/lib/works.ts`, `src/lib/cms.ts`, `api/imagekit-auth.ts`, `api/sitemap.ts`, and `api/likes.ts` on `feature/firebase-migration`, keeping `main` on Supabase).
