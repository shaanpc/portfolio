# Firebase Migration – Phase 1: Development Implementation Report

**Branch:** `feature/firebase-migration` (`main` untouched)  
**Target Firebase Project:** `shan-portfolio-1a396` (Spark Free Plan)  
**Production Backend Status:** **Unchanged** — live website continues running on Supabase (`src/lib/supabase.ts`, `src/lib/works.ts`, `src/lib/cms.ts`, `api/imagekit-auth.ts`, `api/sitemap.ts` untouched).

---

## 1. Files Created / Modified

- **Created:**
  - `src/lib/firebase.ts`: Firebase App, Email/Password Auth (`browserLocalPersistence`), Firestore `(default)`, and local Emulator Suite connection (`VITE_USE_FIREBASE_EMULATOR === "true"`).
  - `api/_firebase-admin.ts`: Server-only `firebase-admin` singleton + `verifyFirebaseAdminRequest(req)` enforcing `verifyIdToken(token, true)`, server-only `CMS_ADMIN_EMAIL`, `admin: true` custom claim, and Firestore `cms_admins/{email}` allowlist.
  - `firebase.json`: Firebase Emulator Suite configuration (`auth` on `127.0.0.1:9099`, `firestore` on `127.0.0.1:8080`, `singleProjectMode: true`).
  - `firestore.rules`: Public published-only reads (`projects`, `project_images`), strict field validation (`validProject`, `validProjectImage`), `cms_admins` self-read only, and `project_likes` fully locked (`allow read, write: if false`).
  - `firestore.indexes.json`: The 4 required composite indexes matching `src/lib/works.ts`, `src/lib/cms.ts`, and `api/sitemap.ts`.
  - `scripts/set-firebase-admin.mjs`: Idempotent CLI script to assign `{ admin: true }` custom claim and register `cms_admins/{email}` (works on Emulator and production).
  - `scripts/test-firebase-emulator.mjs`: Automated Firebase Emulator Suite verification suite.
- **Modified:**
  - `package.json` / `package-lock.json`: Added `firebase`, `firebase-admin`, and devDependencies `firebase-tools`, `@firebase/rules-unit-testing`. (`@supabase/supabase-js` retained untouched.)
  - `.env.example`: Documented public `VITE_FIREBASE_*`, `VITE_USE_FIREBASE_EMULATOR`, and server-only `CMS_ADMIN_EMAIL`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` variable names (no secrets).

---

## 2. Phase 1C Consistency Checks

1. **Firestore 1 MiB Document Limit:** Inspected all seed projects in `src/data/works.json`. The largest document (`traces-illustration-story`) is **4,467 bytes** (~0.43% of Firestore's `1,048,576`-byte limit).
2. **Atomic `project_images.project_status` Sync:** Verified via `writeBatch` in the Emulator test that unpublishing (`published` -> `draft`) atomically updates both `projects/{id}.status` and `project_images/{id}.project_status`, immediately denying public reads on both.
3. **Concurrent CMS Writes Prevention:** Firestore `writeBatch` groups parent project status/metadata updates with child `project_images` updates/deletes so partial unpublish states cannot occur.
4. **Transactional Likes (`FieldValue.increment`):** Verified `5` parallel concurrent like transactions on the same project in Firestore Emulator produced `likes_count === 5` with `0` lost increments and `>= 0` non-negative guard.

---

## 3. Build & Emulator Test Results

### Production Build & TypeScript (`npm run build`)
- Command: `npm run build` (`tsc -b && vite build`)
- Result: **Passed (exit code `0`)** — all `2,351` modules transformed cleanly; existing Supabase production code unaffected.

### Firebase Emulator Suite Tests (`scripts/test-firebase-emulator.mjs`)
- Command: `npx firebase emulators:exec --only auth,firestore --project shan-portfolio-1a396 "node scripts/test-firebase-emulator.mjs"` (using Eclipse Adoptium JDK `25.0.2+10`)
- Result: **All 7 test groups passed (`ALL_EMULATOR_TESTS_PASSED`, exit code `0`)**:
  1. `PASS: Public published-project, image, category, and settings reads`
  2. `PASS: Public draft-project, draft-image, cms_admins, and project_likes denials` (`PERMISSION_DENIED`)
  3. `PASS: Non-admin and missing-claim CMS writes denied` (`PERMISSION_DENIED`)
  4. `PASS: Admin CRUD and atomic writeBatch publish/unpublish sync`
  5. `PASS: Firebase Auth Emulator sign-in & admin custom claim verification`
  6. `PASS: 5 concurrent transactional likes produced likes_count = 5`
  7. `PASS: Largest seed document (traces-illustration-story) is 4467 bytes (< 1 MiB limit)`

---

## 4. Remaining Blockers Before Phase 2 (Data Import & App Wiring)

1. **Supabase Data Export:** Live Supabase REST still returns `exceed_cached_egress_quota`; export the 6 tables (`categories`, `projects`, `project_images`, `cms_admins`, `project_likes`, `site_settings`) via Supabase Dashboard / `pg_dump` before running data import.
2. **Three Oversized Images (`> 25 MB`):** Re-export and upload replacements under `25 MB` for `traces` (`25.94 MB`, `43.95 MB`) and `aladin-manipulation` (`34.48 MB`) if not already replaced.
3. **Firebase Service Account Credentials & Admin Account:** Create `shanpc8303@gmail.com` in Firebase Auth Console and configure server-only `FIREBASE_*` + `CMS_ADMIN_EMAIL` env vars before production deployment.
