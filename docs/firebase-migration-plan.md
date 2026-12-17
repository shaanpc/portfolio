# Firebase Spark Migration Plan — Shan Mohammed PC Portfolio (Revised)

**Project:** `shan-portfolio` (`projectId: shan-portfolio-1a396`)  
**Plan:** Firebase **Spark (Free)** — Cloud Firestore `(default)` + Firebase Authentication (Email/Password)  
**Target Domain:** `https://shanpcdesigner.com`  
**Status:** Revised Plan Only — **No production code, Firestore rules, collections, Supabase data, or Vercel env vars have been modified.**

---

## 1. Target Architecture

- **Frontend Hosting & Serverless API:** **Vercel** (React 19 + Vite 7 + TypeScript + TanStack Router/Query).
- **Database & Auth:** **Firebase Spark** (Cloud Firestore `(default)` + Firebase Authentication Email/Password).
- **Media Storage & CDN:** **ImageKit** for all project images, videos, and resume PDFs (no Firebase Storage).
- **Server-Side Logic:** **Vercel Serverless Functions** (`api/*.ts`) using `firebase-admin` (no Cloud Functions, no Blaze upgrade).
- **Rollback Backup:** Existing **Supabase** project remains untouched until end-to-end verification is complete.

---

## 2. Firestore Collections & Data Mapping

All existing PostgreSQL UUIDs, slugs, SEO metadata, JSON `content_blocks`, ImageKit URLs, crop positions, display order, status, and relationships are preserved.

### 2.1 `projects/{projectId}` (Document ID = existing Supabase `projects.id` UUID)
- `id` (`string`, preserved UUID), `title` (`string`), `subtitle` (`string | null`), `slug` (`string`, unique)
- `category_id` (`string | null`, FK to `categories/{id}`), `category_name` (`string`, denormalized for single-query public reads)
- `project_number`, `year`, `client`, `tools`, `short_description`, `detailed_description` (`string | null`)
- `cover_image_url` (`string`), `cover_position_x` (`number`), `cover_position_y` (`number`), `cover_zoom` (`number`), `cover_crop_metadata` (`map`: `{ x, y, zoom, fit }`)
- `behance_url`, `contra_url` (`string | null`)
- `content_blocks` (`array<map>`), `content_styles` (`map`, including `seo: { seoTitle, seoDescription, seoImage, coverAlt }`)
- `status` (`"published"` | `"draft"`), `is_featured` (`boolean`), `display_order` (`number`), `likes_count` (`number`, `>= 0`)
- `created_at`, `updated_at` (`string` ISO)

### 2.2 `project_images/{imageId}` (Document ID = existing Supabase `project_images.id` UUID)
- `id` (`string`, preserved UUID), `project_id` (`string`, FK to `projects/{id}`)
- `project_status` (`"published"` | `"draft"`, kept in sync atomically via Firestore `writeBatch` whenever the parent project's `status` or images change)
- `image_url` (`string`), `image_type` (`"preview"` | `"gallery"`), `display_order` (`number`), `created_at` (`string` ISO)

### 2.3 `categories/{categoryId}` (Document ID = existing Supabase `categories.id` UUID)
- `id`, `name`, `slug`, `display_order` (`number`), `created_at` (`string` ISO)

### 2.4 `cms_admins/{normalizedEmail}` (Document ID = lowercase trimmed admin email)
- `email` (`string`, lowercase), `role` (`"admin"`), `created_at` (`string` ISO)

### 2.5 `project_likes/{projectId}__{visitorId}` (Private — Server Admin SDK Only)
- `project_id` (`string`), `project_slug` (`string`), `visitor_id` (`string`, 8–128 chars), `created_at` (`string` ISO)

### 2.6 `site_settings/default`
- Preserves all fields from `public.site_settings`, with `resume_url` migrated from Supabase Storage to ImageKit (`/documents/resume`).

---

## 3. Admin Security & Authentication

1. **Firebase Email/Password Auth (`/pcsha`):**
   - Uses `signInWithEmailAndPassword(auth, email, password)` with `browserLocalPersistence` (automatic ID token refresh).
2. **Server-Only Authorization Control (`CMS_ADMIN_EMAIL`):**
   - Backend endpoints (`api/imagekit-auth.ts`) validate against **server-only `CMS_ADMIN_EMAIL`** (never `VITE_CMS_ADMIN_EMAIL`, which is only a non-authoritative UI convenience).
   - `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` are strictly server-only Vercel environment variables (never `VITE_*`).
3. **Dual Server-Side Gate on Every Protected Endpoint:**
   - Verify the `Authorization: Bearer <firebaseIdToken>` via `adminAuth.verifyIdToken(token, true)` (checks revocation/expiry).
   - Require **both**:
     1. `decoded.admin === true` custom claim AND `decoded.email?.toLowerCase() === process.env.CMS_ADMIN_EMAIL?.trim().toLowerCase()`.
     2. Existing `cms_admins/{normalizedEmail}` document in Firestore (`role == "admin"`).
4. **Secure Admin Account Creation & Custom Claim Assignment:**
   - Step 1: Create `shanpc8303@gmail.com` in **Firebase Console → Authentication → Users** with a fresh strong password (never copy Supabase password hashes).
   - Step 2: Run a one-time local Admin SDK script (`scripts/set-firebase-admin.mjs`, using local service-account credentials, never committed) that calls `adminAuth.setCustomUserClaims(uid, { admin: true })` and writes `cms_admins/shanpc8303@gmail.com`.
   - Step 3: Admin signs out and back in so the refreshed ID token includes `admin: true`.

---

## 4. Firestore Security Rules (`firestore.rules`)

- **Rule Read Accounting:**
  - Public queries filter `status == 'published'` (for `projects`) and `project_status == 'published'` (for `project_images`). Because `resource.data.status == 'published'` evaluates **first** in `resource.data.status == 'published' || isCmsAdmin()`, public reads short-circuit and trigger **0** `exists()` rule reads.
  - Only admin operations evaluate `isCmsAdmin()`, which performs **1** `exists()` read on `cms_admins/{email}` per admin request (well within Spark's 50k/day limit).
  - Denormalizing `project_status` on `project_images` avoids a `get()` rule read per image document.

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() {
      return request.auth != null && request.auth.token.email != null;
    }

    function normalizedEmail() {
      return request.auth.token.email.lower();
    }

    function isCmsAdmin() {
      return isSignedIn()
        && request.auth.token.admin == true
        && exists(/databases/$(database)/documents/cms_admins/$(normalizedEmail()));
    }

    function validProject(data) {
      return data.title is string && data.title.size() > 0 && data.title.size() <= 200
        && data.slug is string && data.slug.matches('^[a-z0-9-]+$')
        && data.status in ['published', 'draft']
        && data.cover_image_url is string
        && data.display_order is int
        && data.likes_count is int && data.likes_count >= 0
        && data.is_featured is bool;
    }

    function validProjectImage(data) {
      return data.project_id is string && data.project_id.size() > 0
        && data.project_status in ['published', 'draft']
        && data.image_type in ['preview', 'gallery']
        && data.image_url is string && data.image_url.size() > 0
        && data.display_order is int;
    }

    // Public reads published projects only; admins have full validated write access
    match /projects/{projectId} {
      allow read: if resource.data.status == 'published' || isCmsAdmin();
      allow create, update: if isCmsAdmin() && validProject(request.resource.data);
      allow delete: if isCmsAdmin();
    }

    // Public reads images of published projects only; admins have full validated write access
    match /project_images/{imageId} {
      allow read: if resource.data.project_status == 'published' || isCmsAdmin();
      allow create, update: if isCmsAdmin() && validProjectImage(request.resource.data);
      allow delete: if isCmsAdmin();
    }

    match /categories/{categoryId} {
      allow read: if true;
      allow create, update: if isCmsAdmin()
        && request.resource.data.name is string && request.resource.data.name.size() > 0
        && request.resource.data.slug is string && request.resource.data.slug.size() > 0;
      allow delete: if isCmsAdmin();
    }

    match /site_settings/{docId} {
      allow read: if docId == 'default';
      allow create, update: if isCmsAdmin() && docId == 'default';
      allow delete: if false;
    }

    // Private admin allowlist: admin can read own record only; no client writes
    match /cms_admins/{email} {
      allow read: if isSignedIn() && normalizedEmail() == email;
      allow write: if false;
    }

    // Private visitor likes: completely blocked from client SDKs (managed via Vercel Admin SDK)
    match /project_likes/{likeId} {
      allow read, write: if false;
    }
  }
}
```

---

## 5. Consistent `project_images.project_status` Updates

Whenever a project is saved, published, unpublished (`published` <-> `draft`), or its images are synced in `src/lib/cms.ts`:
- `upsertProjectAdmin`, `saveAllProjectsAdmin`, and `syncProjectImages` use a single Firestore **`writeBatch(db)`** that:
  1. Writes the updated `projects/{projectId}` document (`status`, metadata, `content_blocks`, `content_styles`).
  2. Queries `project_images` where `project_id == projectId`, deletes removed image docs, inserts/updates current image docs with `project_status: project.status`, and updates `project_status` on all remaining `project_images` docs in the **same atomic batch** (up to 500 ops/batch; portfolio projects have ~1–15 images each).
- On `deleteProjectAdmin`, the same `writeBatch(db)` deletes `projects/{projectId}` and all associated `project_images` documents atomically.

---

## 6. Transactional Likes & Public Likes API (`api/likes.ts`)

### 6.1 Atomic Like Toggle Transaction (`POST /api/likes`)
1. Validate `slug` (`^[a-z0-9-]+$`, length `1..120`) and `visitorId` (`^[a-zA-Z0-9_-]{8,128}$`).
2. Look up the project by `where("slug", "==", slug).limit(1)` (**1 read**); return `404` if not found or `status !== "published"`.
3. Execute `adminDb.runTransaction(async (tx) => { ... })`:
   - Read `projectRef` (`projects/{projectId}`) and `likeRef` (`project_likes/${projectId}__${visitorId}`) inside the transaction (**2 reads**).
   - Verify `projectSnap.data().status === "published"`.
   - Let `currentLikes = Math.max(0, Number(projectSnap.data().likes_count ?? 0))`.
   - If `likeSnap.exists`:
     - `tx.delete(likeRef)`
     - If `currentLikes > 0`, `tx.update(projectRef, { likes_count: FieldValue.increment(-1) })`, returning `{ liked: false, likesCount: currentLikes - 1 }`; else set `likes_count: 0` (prevents negative counts).
   - Else (`!likeSnap.exists`):
     - `tx.set(likeRef, { project_id: projectId, project_slug: slug, visitor_id: visitorId, created_at: new Date().toISOString() })`
     - `tx.update(projectRef, { likes_count: FieldValue.increment(1) })`
     - Return `{ liked: true, likesCount: currentLikes + 1 }`.
4. **Concurrency Safety:** Firestore transactions automatically serialize/retry on contention between concurrent toggles on the same `projectRef` or `likeRef`, and **never** scan or recount `project_likes`.

### 6.2 Public Likes Read (`GET /api/likes?visitorId=...`) & Abuse Protection
- Validate `visitorId` (`^[a-zA-Z0-9_-]{8,128}$`).
- Query `project_likes` where `visitor_id == visitorId` (`limit(100)`) and return **only** `{ slugs: string[] }` (never expose `visitor_id` or other visitors' records).
- **Abuse Protection:** Enforce `POST` JSON body size cap (`<= 1 KB`), strict `Content-Type: application/json`, origin/referer check for `shanpcdesigner.com` (and localhost/preview in non-prod), and in-memory per-IP rate limiting per serverless instance (e.g., max 30 like toggles / 60s / IP) returning `429` when exceeded.

---

## 7. ImageKit, Resume PDF, Sitemap & Realtime Replacement

- **`api/imagekit-auth.ts`:** Verifies Firebase ID token + `admin: true` claim + `CMS_ADMIN_EMAIL` + `cms_admins` doc before issuing ImageKit HMAC-SHA1 upload params.
- **Resume PDF (`uploadResumePdf` in `src/lib/cms.ts`):** Uploads `.pdf` (`<= 10 MB`) to ImageKit `/documents/resume` via `/api/imagekit-auth` and stores the ImageKit URL in `site_settings/default`. `deleteResumePdf` is a safe no-op (or optional admin-verified server delete).
- **`api/sitemap.ts`:** Queries `adminDb.collection("projects").where("status", "==", "published").orderBy("display_order", "asc")` with `Cache-Control: public, s-maxage=300, stale-while-revalidate=600`.
- **Realtime Replacement:** Remove `subscribeToProjectLikes` WebSocket listener in `src/lib/works.ts`; rely on `POST /api/likes` response + TanStack Query `invalidateQueries` + optional `60_000 ms` `refetchInterval` when tab is visible.

---

## 8. Verified Firestore Indexes (`firestore.indexes.json`)

Based on exact queries in `src/lib/works.ts`, `src/lib/cms.ts`, `api/sitemap.ts`, and `api/likes.ts`:

| Collection | Fields Indexed | Query Caller |
| --- | --- | --- |
| `projects` | `(status ASC, display_order ASC, created_at ASC)` | `fetchWorks()`, `api/sitemap.ts` |
| `projects` | `(status ASC, is_featured ASC, display_order ASC, created_at ASC)` | `fetchHomepageWorks()` |
| `projects` | `(display_order ASC, created_at ASC)` | `fetchAllProjectsAdmin()` |
| `project_images` | `(project_status ASC, display_order ASC)` | `fetchWorks()`, `fetchHomepageWorks()` |

*(Single-field queries — `project_images` by `project_id`, `projects` by `slug`, `project_likes` by `visitor_id`, `categories` by `display_order` — use Firestore's automatic single-field indexes and need no composite entries.)*

---

## 9. Migration Safety & Verification

1. **Export & Completeness Check:** Export `categories`, `projects`, `project_images`, `project_likes`, `site_settings`, and `cms_admins` from Supabase (never deleting or modifying Supabase records). Validate JSON schema, non-empty required fields, and zero missing FK references before import.
2. **Idempotent Import (`scripts/migrate-supabase-to-firebase.mjs`):**
   - Uses deterministic document IDs (`doc(collection, row.id)` for `projects`, `project_images`, `categories`; `doc('site_settings/default')`; `doc('cms_admins', email)`; `doc('project_likes', '${project_id}__${visitor_id}')`) with `set(..., { merge: false })` so re-runs are 100% idempotent.
   - Preserves every UUID, slug, `content_blocks`, `content_styles` (including `seo`), `cover_crop_metadata`, `category_id`, `likes_count`, and ImageKit URLs.
3. **Verification Report:** Script compares source export counts vs. Firestore destination counts per collection and verifies sample slugs, image counts, and `likes_count` totals match 1:1.

---

## 10. Firebase Emulator Suite Test Plan

Run locally against `firebase emulators:start --only auth,firestore` + local Vite/Vercel dev:
1. **Public Published Reads:** Unauthenticated client reads `status == 'published'` projects, `project_status == 'published'` images, `categories`, and `site_settings/default` -> **allowed**.
2. **Public Draft Project & Image Denial:** Unauthenticated client attempts `getDoc` / `getDocs` on `status == 'draft'` project and `project_status == 'draft'` image -> **`PERMISSION_DENIED`**.
3. **Private Collection Denial:** Unauthenticated client reads/writes `project_likes` or `cms_admins` -> **`PERMISSION_DENIED`**.
4. **Admin Login & Non-Admin Denial:** Admin (`admin: true` + in `cms_admins`) signs in and creates/edits/deletes a project -> **allowed**; signed-in user without `admin: true` or without `cms_admins` doc attempts write -> **`PERMISSION_DENIED`**.
5. **ImageKit Upload Auth:** `POST /api/imagekit-auth` with valid admin ID token -> `200` signed params; missing/non-admin token -> `401`/`403`.
6. **Transactional Likes & Concurrency:** `POST /api/likes` toggles `likes_count` `+1`/`-1`, rejects invalid `visitorId`/`slug` (`400`), rejects draft slugs (`404`), never goes `< 0`, and passes 5 parallel concurrent toggles with accurate final count.
7. **Publish / Unpublish Consistency:** Toggling a project `published` <-> `draft` atomically updates `project_images.project_status` in the same `writeBatch`, immediately hiding/showing its images to public reads.
8. **Sitemap & Resume PDF:** `/sitemap.xml` includes only published projects; `uploadResumePdf` uploads to ImageKit `/documents/resume` and saves URL in `site_settings/default`.

---

## 11. Cost & Spark Free-Tier Monitoring

- **Spark Plan Limits (Hard Caps — Never Upgrades to Blaze):**
  - **Storage:** `1 GiB` (portfolio dataset `< 5 MB`).
  - **Reads:** `50,000 / day` | **Writes:** `20,000 / day` | **Deletes:** `20,000 / day` | **Egress:** `10 GiB / month`.
- **Monitoring:** Check **Firebase Console → Firestore → Usage** daily during the first week post-cutover and configure Firebase Budget/Quota email alerts (or console check) to watch read spikes; TanStack Query `staleTime` (`5 min`) + `/sitemap.xml` CDN caching (`5 min`) keep daily reads minimal.

---

## 12. Security Risks Discovered, Remaining Blockers & Files to Modify

### Security Risks Discovered
1. **Client `VITE_CMS_ADMIN_EMAIL` Reliance:** Using `VITE_*` on the server would tie authorization to a client-exposed variable; corrected to server-only `CMS_ADMIN_EMAIL`.
2. **Negative `likes_count` / Race Condition Risk:** Full-collection recounting in `project_likes` wastes Spark read quota and risks races; corrected to `FieldValue.increment(±1)` inside `runTransaction` with `>= 0` guard.
3. **Rule `get()` Read Amplification:** Checking parent `projects/{id}` via `get()` in `project_images` rules would double Firestore reads; mitigated via batch-synced `project_status`.
4. **Best-Effort Rate Limiting on Spark:** Without Redis/Cloud Functions, per-IP rate limiting in `api/likes.ts` is per-serverless-instance (good baseline abuse friction, not globally shared state).

### Remaining Decisions / Blockers
1. **Supabase Data Export:** Live Supabase currently returns `exceed_cached_egress_quota`; a Dashboard SQL/CSV/JSON export (or quota reset) is needed before running the data import script.
2. **Oversized Assets (`> 25 MB`):** The 3 previously identified `> 25 MB` files in `traces` and `aladin-manipulation` should be re-uploaded/replaced via `/pcsha` -> ImageKit if not already done.
3. **Firebase Service Account Key:** Needed as server-only Vercel env vars (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`) + `CMS_ADMIN_EMAIL` before testing `/api/*`.

### Files That Will Be Modified During Implementation
- `package.json` (add `firebase`, `firebase-admin`; remove `@supabase/supabase-js` after cutover verification)
- `src/lib/firebase.ts` *(new)*, `src/lib/works.ts`, `src/lib/cms.ts`, `src/routes/pcsha.tsx`, `src/components/site/selected-work.tsx`
- `api/_firebase-admin.ts` *(new)*, `api/likes.ts` *(new)*, `api/imagekit-auth.ts`, `api/sitemap.ts`
- `firestore.rules` *(new)*, `firestore.indexes.json` *(new)*
- `scripts/set-firebase-admin.mjs` *(new)*, `scripts/migrate-supabase-to-firebase.mjs` *(new)*
- `.env.example` (document new variable names only, no secrets)
