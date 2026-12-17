# Phase 2B.4 – Firebase Firestore CMS Migration (Development Only)

**Branch:** `feature/firebase-migration` (`main` untouched)  
**Firebase Project:** `shan-portfolio-1a396`  
**Production Safety Confirmation:** Production Supabase CMS, Supabase Storage (`portfolio-images`, `portfolio-assets`), Supabase packages, production Firestore, and Vercel deployment were **not** modified.

---

## 1. Supabase-to-Firestore CMS Mapping

| CMS Operation | Supabase Implementation (`src/lib/cms.ts`) | Firebase Server-Side Implementation (`api/cms-*.ts` + `src/lib/firebase-cms.ts`) |
| --- | --- | --- |
| List projects (admin) | `sb.from("projects").select(...)` | `GET /api/cms-projects` (reads `projects` ordered by `display_order`, `created_at`) |
| Create / Edit / Reorder projects | `sb.from("projects").upsert(...)` + `syncProjectImages` | `POST` / `PUT /api/cms-projects` (validates title, slug, status, Behance URL, crop metadata, `< 1 MiB` size; merges onto `projects/{id}` without touching `project_images`) |
| Delete project | `sb.from("projects").delete().eq("slug", id)` | `DELETE /api/cms-projects?id=...` + post-delete ImageKit cover cleanup (`POST /api/imagekit-delete`) |
| Categories CRUD | `sb.from("categories")` upsert / delete | `GET` / `POST` / `PUT` / `DELETE /api/cms-categories` (atomic batch rename sync; `409` delete protection when referenced, or `?retargetTo=<id>` safe reassignment) |
| Site settings | `sb.from("site_settings")` | `GET` / `PUT /api/cms-settings` (preserves all exported `site_settings/default` fields, About gallery, animation settings, links, and resume metadata) |
| Resume PDF upload / delete | Supabase Storage `portfolio-assets` | ImageKit upload via `api/imagekit-auth.ts` (`folder=/portfolio-assets/resume`) + `POST /api/imagekit-delete` (only after replacement/DB save; skips Supabase URLs) |

---

## 2. Files Created & Modified

- **Created:**
  - [`api/_http.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/_http.ts) — Shared JSON body parser, Firestore `< 1 MiB` size assertion, and optional Behance URL validator.
  - [`api/cms-projects.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/cms-projects.ts) — Admin-protected Firestore projects CRUD API.
  - [`api/cms-categories.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/cms-categories.ts) — Admin-protected Firestore categories CRUD API with rename sync and delete protection.
  - [`api/cms-settings.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/cms-settings.ts) — Admin-protected Firestore `site_settings/default` & categories sync API.
  - [`api/imagekit-delete.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/imagekit-delete.ts) — Admin-protected server-side ImageKit asset deletion helper (keeps `IMAGEKIT_PRIVATE_KEY` server-only; skips non-ImageKit URLs).
  - [`src/lib/firebase-cms.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase-cms.ts) — Frontend Firebase CMS adapter calling `/api/cms-*` and ImageKit endpoints with Firebase ID tokens.
  - [`scripts/test-firebase-cms-emulator.mjs`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/scripts/test-firebase-cms-emulator.mjs) — Automated Auth + Firestore Emulator CMS & ImageKit test suite.
- **Modified:**
  - [`src/lib/cms.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/cms.ts) — Routed `fetchAllProjectsAdmin`, `saveAllProjectsAdmin`, `upsertProjectAdmin`, `deleteProjectAdmin`, `fetchCmsMeta`, `saveCmsMeta`, `uploadResumePdf`, `deleteResumePdf`, and `deleteCmsStorageFile` to `./firebase-cms` when `VITE_CMS_AUTH_PROVIDER=firebase`.
  - [`src/routes/pcsha.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/pcsha.tsx) — Hid per-project `MultiImageManager` (preview/gallery) and `ProjectContentBuilder` when `session.mode === "firebase"`, retaining title, category, cover upload/crop/zoom, Behance URL, display order, featured, status, and Settings (including About gallery & resume PDF).

---

## 3. Test & Build Results

- **`npm run build` (`tsc -b && vite build`):** **Passed (exit code `0`)**; `firebase-cms` is code-split into `dist/assets/firebase-cms-DxgrWpkk.js`.
- **`scripts/test-firebase-cms-emulator.mjs` (Auth + Firestore Emulators):** **Passed (`ALL_FIREBASE_CMS_EMULATOR_TESTS_PASSED`, exit code `0`, 5/5 test groups):**
  - `PASS 1`: All CMS and ImageKit endpoints reject unauthenticated (`401`) and non-admin (`403`) requests.
  - `PASS 2`: Project CRUD, Behance URL validation (`400` on non-Behance URL), empty Behance URL (`null` allowed), cover crop metadata persistence, and Firestore `1 MiB` document-size rejection passed.
  - `PASS 3`: Category rename syncs `category_name` on referencing projects, un-reassigned delete is blocked (`409`), and `?retargetTo=` safely reassigns and deletes.
  - `PASS 4`: Site settings read/write preserved all exported fields and resume metadata.
  - `PASS 5`: ImageKit auth/delete workflow (mocked external ImageKit HTTP delete + skipping Supabase URLs) and project deletion passed.

---

## 4. Remaining Dependencies Before Production Cutover

- `@supabase/supabase-js`, `src/lib/supabase.ts`, and pre-cutover Supabase fallbacks remain intact until production Firestore data import and Vercel environment cutover are approved.
