# Phase 2B.1 – Firebase Migration Architecture Review & Behance Portfolio Simplification Plan

**Branch:** `feature/firebase-migration` (`main` untouched)  
**Firebase Project:** `shan-portfolio-1a396`  
**Status:** Audit & Planning Only (No Phase 2B.2 code changes, no Supabase removal, no production cutover)

---

## 1. Current Architecture Audit

### 1.1 Public Portfolio Data Reads
- [`src/lib/works.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/works.ts) is the single data gateway for all public pages (`src/routes/index.tsx`, `src/routes/studio.tsx`, `src/routes/work/index.tsx`, `src/routes/work/$projectSlug.tsx`, `src/routes/works.$workId.tsx`) and site components (`about-section.tsx`, `floating-dock.tsx`, `site-footer.tsx`).
- Production currently reads from Supabase (`projects` joined with `categories` and `project_images`, plus `site_settings`), with `/api/works`, `/api/cms/meta`, and `src/data/works.json` fallbacks.
- Phase 2B.1 added [`src/lib/firebase-public.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase-public.ts), gated by `VITE_PUBLIC_DATA_PROVIDER=firebase` + `VITE_USE_FIREBASE_EMULATOR=true` + `!import.meta.env.PROD` for local Emulator reads only.

### 1.2 Admin Authentication & CMS (`/pcsha`)
- [`src/lib/cms.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/cms.ts) and [`src/routes/pcsha.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/pcsha.tsx) currently use Supabase Auth (`signInWithPassword`, `getSession`, `onAuthStateChange`, `signOut`) plus `isAuthorizedAdminEmail()` (`VITE_CMS_ADMIN_EMAIL`) and Supabase RLS (`is_cms_admin()`).
- Local-studio fallback mode (`CMS_ADMIN_PASSWORD`) is also present when Supabase env vars are omitted.

### 1.3 CMS CRUD & Media Management
- `src/lib/cms.ts` currently manages:
  - Full project CRUD (`fetchAllProjectsAdmin`, `saveAllProjectsAdmin`, `upsertProjectAdmin`, `deleteProjectAdmin`) including `project_images` (`preview` and `gallery`), `content_blocks`, and `content_styles`.
  - Categories (`resolveCategoryIdMap`, `fetchCmsMeta`, `saveCmsMeta`).
  - Site settings (`site_settings/default`: owner info, `default_cover_position`, `auto_numbering`, `show_featured_only`, `about_gallery_images`, `about_bg_animation`, `links`, resume metadata).
  - Media uploads: `uploadCmsImage` and `uploadCmsVideo` upload to ImageKit via `api/imagekit-auth.ts`; `uploadResumePdf` and `deleteResumePdf` still use Supabase Storage bucket `portfolio-assets`.

### 1.4 Project Likes & Realtime Subscriptions
- `src/lib/works.ts` exports `toggleProjectLike`, `fetchProjectLikeCounts`, `fetchVisitorLikedProjects`, and `subscribeToProjectLikes` (Supabase Realtime channel on `projects` + RPCs).
- As confirmed in the likes reconciliation audit, the live Supabase database has no `project_likes` table or `likes_count` column; `selected-work.tsx` and `project-detail.tsx` reference these helpers.

### 1.5 API Routes & Internal Project Detail Routes
- [`api/imagekit-auth.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/imagekit-auth.ts): Verifies Supabase JWT via `/auth/v1/user` and `/rest/v1/rpc/is_cms_admin`, then signs ImageKit upload parameters using `IMAGEKIT_PRIVATE_KEY`.
- [`api/sitemap.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/sitemap.ts): Queries Supabase `projects` REST API to generate `/work/<slug>` URLs in `/sitemap.xml` (configured via [`vercel.json`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/vercel.json)).
- [`api/_firebase-admin.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/_firebase-admin.ts): Already implemented with `verifyFirebaseAdminRequest(req)` (verifying Firebase ID token, server-only `CMS_ADMIN_EMAIL`, `admin: true` custom claim, and `cms_admins/{email}` allowlist).
- Internal project detail routes & UI:
  - [`src/routes/work/$projectSlug.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/work/$projectSlug.tsx) & [`src/routes/works.$workId.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/works.$workId.tsx)
  - [`src/components/site/project-detail.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/components/site/project-detail.tsx) & [`src/components/site/project-navigation.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/components/site/project-navigation.tsx)
  - Project card links in [`src/components/site/project-card.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/components/site/project-card.tsx) and [`src/components/site/selected-work.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/components/site/selected-work.tsx) currently link to `/work/$projectSlug`.

### 1.6 Exported `behance_url` Readiness Check
Audit of the `13` published projects in `exports/projects.json`:
- **11 projects** already have valid `behance_url` values.
- **2 projects** currently have `behance_url: null`:
  1. `traces` (`status: "published"`, `is_featured: true`, `display_order: 0`)
  2. `arabic-typography` (`status: "published"`, `is_featured: false`)

---

## 2. Proposed Simplified Architecture

- **Public Portfolio:**
  - Keep homepage (`/`), Works archive (`/work`), Studio/About (`/studio`), navigation, animations, typography, and project cards intact.
  - Clicking any project card (in `SelectedWork` or `ProjectCard` on `/work`) opens `work.behanceUrl` directly in a new browser tab (`target="_blank" rel="noopener noreferrer"`).
  - Remove internal project-detail pages (`/work/$projectSlug`, `/works/$workId`, `ProjectDetail`, `ProjectNavigation`), project likes/realtime subscriptions, and project-detail SEO/sitemap entries (`/sitemap.xml` retains `/`, `/work`, `/studio`).
- **Backend & Media:**
  - **Database:** Cloud Firestore (Spark free plan).
  - **Authentication:** Firebase Authentication (Email/Password) for `/pcsha`.
  - **Media CDN:** ImageKit for project cover images, About gallery images, and resume PDF (no Firebase Storage).
  - **Serverless API:** Vercel Functions using `api/_firebase-admin.ts` for ImageKit upload auth (and optional admin-only endpoints).

---

## 3. Simplified Firestore Data Model

Existing historical fields in imported Firestore documents are **not** deleted or altered during planning. For the simplified portfolio going forward, each collection requires:

### 3.1 `projects/{id}`
Minimum active fields:
- `id`: `string` (UUID)
- `slug`: `string` (unique identifier)
- `title`: `string`
- `category_id`: `string | null`
- `category_name`: `string`
- `cover_image_url`: `string` (ImageKit URL)
- `cover_position_x`: `number` (`0–100`)
- `cover_position_y`: `number` (`0–100`)
- `cover_zoom`: `number` (`0.25–3`)
- `cover_crop_metadata`: `{ x: number, y: number, zoom: number, fit: "cover" | "contain" }`
- `behance_url`: `string` (target external URL)
- `display_order`: `number`
- `is_featured`: `boolean`
- `status`: `"published" | "draft"`
- `year`: `string | null` (optional, shown on card metadata if present)
- `created_at`: `string` (ISO timestamp)
- `updated_at`: `string` (ISO timestamp)

*(Legacy fields such as `content_blocks`, `content_styles`, `subtitle`, `tools`, `client`, `short_description`, `detailed_description`, `contra_url`, and `likes_count` remain untouched in existing documents for backward compatibility; `project_images` and `project_likes` are no longer queried by the simplified public site.)*

### 3.2 `categories/{id}`
- `id`, `name`, `slug`, `display_order`, `created_at`

### 3.3 `site_settings/default`
- `id` (`"default"`), `owner_name`, `owner_role`, `location`, `availability`, `default_category`, `default_cover_position`, `auto_numbering`, `show_featured_only`, `about_gallery_images`, `about_bg_animation`, `email`, `behance_url`, `instagram_url`, `linkedin_url`, `x_url`, `contra_url`, `resume_url`, `resume_filename`, `resume_updated_at`, `updated_at`

### 3.4 `cms_admins/{email}`
- `email` (lowercased), `role: "admin"`, `created_at`

---

## 4. Firebase Authentication Migration Plan (`/pcsha`)

1. **Client Sign-In:** Replace Supabase Auth in `src/lib/cms.ts` with `signInFirebaseEmail`, `signOutFirebase`, and `onAuthStateChanged` from `src/lib/firebase.ts`.
2. **Admin Provisioning:** Create the Firebase Email/Password user for `shanpc8303@gmail.com` and assign `{ admin: true }` custom claim via the server-side setup script (`scripts/setup-firebase-admin.mjs`), matching `cms_admins/shanpc8303@gmail.com`.
3. **Server-Side Verification:** All protected Vercel endpoints call `verifyFirebaseAdminRequest(req)` in `api/_firebase-admin.ts`, which verifies:
   - Valid, non-revoked Firebase ID token (`verifyIdToken(token, true)`).
   - `decoded.email` matches server-only `CMS_ADMIN_EMAIL`.
   - `decoded.admin === true` custom claim.
   - `cms_admins/{email}` document exists in Firestore.
4. **Firestore Rules Alignment:** Keep `isCmsAdmin()` in `firestore.rules` enforcing both `request.auth.token.admin == true` and `exists(/databases/$(database)/documents/cms_admins/$(normalizedEmail()))`. Never expose `FIREBASE_PRIVATE_KEY`, `FIREBASE_CLIENT_EMAIL`, or `CMS_ADMIN_EMAIL` via `VITE_*` variables.

---

## 5. CMS Migration Plan (`/pcsha`)

### Retained & Migrated to Firestore
- **Auth:** Admin login/logout & session persistence via Firebase Auth.
- **Projects:** Create, edit, delete, reorder (`display_order`), publish/unpublish (`status`), and feature toggle (`is_featured`).
- **Project Editor Fields:**
  - Title
  - Category (with category creation/management in `categories`)
  - Cover image upload & replacement (ImageKit)
  - Cover crop, zoom, fit, and focal-point positioning (`CoverImageEditor`)
  - Behance project URL (`behance_url`, validated `https://` URL)
- **Site Settings:** Owner profile, social links, About gallery images (ImageKit), About background animation, `auto_numbering`, `show_featured_only`, `default_cover_position`, and Resume PDF upload/removal (migrated from Supabase Storage to ImageKit or external URL).

### Removed from `/pcsha`
- Multi-image `preview` / `gallery` manager (`MultiImageManager` & `project_images` writes).
- Rich `content_blocks` builder (`ProjectContentBuilder`), video uploads, and `content_styles` editor.
- Internal project-detail live preview (`CmsLivePreview` detail mode) and `migrateSeedWorksToSupabase`.

---

## 6. ImageKit Integration Plan

- Keep existing ImageKit CDN URLs and `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT`.
- Update [`api/imagekit-auth.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/imagekit-auth.ts) to replace `verifySupabaseAdminSession(token)` with `verifyFirebaseAdminRequest(req)` from `api/_firebase-admin.ts`.
- Frontend uploaders (`uploadCmsImage`, and `uploadResumePdf` once migrated off Supabase Storage) send `Authorization: Bearer <firebaseIdToken>` obtained via `getFirebaseIdToken()` to `/api/imagekit-auth`.
- Do **not** migrate media to Firebase Storage.

---

## 7. Supabase Removal Checklist (Execute Only After Production Cutover Verification)

1. **Frontend Imports & Files:** Remove `src/lib/supabase.ts`, Supabase branches in `src/lib/works.ts` and `src/lib/cms.ts`, and `migrateSeedWorksToSupabase`.
2. **Backend API Usage:** Remove Supabase auth check in `api/imagekit-auth.ts`; update `api/sitemap.ts` (static routes only or Firestore-backed if needed).
3. **Database & Storage:** Ensure all covers, About gallery images, and resume PDF live on ImageKit (replace the 3 deleted Supabase Storage URLs if any remain in active use, though detail blocks are being retired).
4. **Environment Variables:** Remove `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` from Vercel after cutover.
5. **Dependencies:** Uninstall `@supabase/supabase-js` from `package.json` and remove `supabase-vendor` chunking in `vite.config.ts`.

---

## 8. Risks & Dependencies

1. **Missing `behance_url` on 2 Published Projects (`traces` and `arabic-typography`):** Clicking those cards cannot open a Behance project until URLs are supplied (or a safe fallback such as disabling click / linking to `https://www.behance.net/shanpc` is agreed upon).
2. **Resume PDF Storage:** `uploadResumePdf` / `deleteResumePdf` in `src/lib/cms.ts` currently target Supabase Storage `portfolio-assets`; must be switched to ImageKit before Supabase removal.
3. **Sitemap & SEO:** Removing `/work/$projectSlug` means `api/sitemap.ts` should stop emitting `/work/<slug>` URLs so search engines do not receive 404s.
4. **Firestore Rules Validation:** `firestore.rules` `validProject(data)` currently requires `likes_count is int && likes_count >= 0`; when creating new projects from `/pcsha`, default `likes_count: 0` (or update `validProject`) so writes succeed.

---

## 9. Recommended Implementation Order

1. **Phase 2B.2 – Behance Card Redirect & Route Simplification:** Update `ProjectCard` and `SelectedWork` to open `behanceUrl` in a new tab (with explicit handling for missing `behance_url` on `traces` and `arabic-typography`), remove `/work/$projectSlug` and `/works/$workId`, remove likes UI/subscriptions, and update `api/sitemap.ts`.
2. **Phase 2B.3 – Firebase Auth & ImageKit Auth Migration:** Switch `/pcsha` login/session to Firebase Auth and update `api/imagekit-auth.ts` to `verifyFirebaseAdminRequest(req)`.
3. **Phase 2B.4 – Simplified CMS CRUD on Firestore + Resume on ImageKit:** Migrate `/pcsha` project, category, and site-settings writes to Firestore Emulator, simplify the editor UI to title/category/cover+crop/Behance URL/order/status, and test end-to-end in the Emulator Suite.
4. **Phase 3 – Production Data Import, Env Cutover & Verification:** Import verified data into production Firestore, provision admin custom claim, switch Vercel env vars (`VITE_PUBLIC_DATA_PROVIDER=firebase`, `VITE_USE_FIREBASE_EMULATOR=false`), verify live site & `/pcsha`, and only then execute the Supabase removal checklist.
