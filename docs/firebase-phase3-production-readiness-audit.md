# Phase 3.1 – Firebase Production Readiness Audit (READ-ONLY)

**Branch:** `feature/firebase-migration` (`main` untouched)  
**Firebase Project ID:** `shan-portfolio-1a396`  
**Audit Date:** 2026-12-17  
**Strict Rule:** Read-only inspection only. No deployments, no production Firestore writes, no Firebase user changes, no Vercel env changes, and no Supabase modifications were performed.

---

## 1. Executive Summary

| Area | Status | Summary |
| --- | --- | --- |
| Firebase Production Project & CLI | **PASS (Auth & DB Verified)** | Logged in as `shanpc8303@gmail.com`. Verified project `shan-portfolio-1a396` (`681845886168`), web app `shan-portfolio-web` (`1:681845886168:web:baf77d15cafda6d80d1bad`), and `(default)` Firestore DB (`FIRESTORE_NATIVE`, `STANDARD`, `asia-south1`) |
| Firestore Rules & Indexes (`firestore.rules`, `firestore.indexes.json`) | **NEEDS ATTENTION (Not Deployed Yet)** | Local `firestore.rules` & `firestore.indexes.json` are valid, but `npx firebase firestore:indexes --project shan-portfolio-1a396` returned `{"indexes": [], "fieldOverrides": []}` — rules and composite indexes must be deployed before cutover |
| Production Code Readiness (`firebase-public.ts`, `firebase-auth.ts`) | **FAIL (Expected Phase 2B Guard)** | `getPublicDataProvider()` and `getCmsAuthProvider()` intentionally throw in `import.meta.env.PROD` or when `VITE_USE_FIREBASE_EMULATOR !== "true"`. Must be updated in Phase 3.2 before production cutover |
| Server-Side Auth & Admin SDK (`api/_firebase-admin.ts`, `api/cms-*.ts`, `api/imagekit-auth.ts`) | **PASS** | Verifies ID token + revocation (`verifyIdToken(token, true)`), `CMS_ADMIN_EMAIL`, `admin: true` claim, and `cms_admins/{email}` |
| Environment Variables Checklist | **NEEDS ATTENTION** | Server-side `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` must be generated from Firebase Console and added to Vercel before cutover |
| Data Migration Script (`scripts/migrate-supabase-to-firebase.mjs`) | **PASS** | Supports production Firestore, `--dry-run`, conflict checks, idempotent deterministic IDs, batch limits, and per-doc verification (`69` source records verified) |
| ImageKit Integration | **PASS** | Private key server-only; old asset cleanup runs only after DB save; resume PDF migrated to ImageKit (`/portfolio-assets/resume`) |
| Vercel Deployment Configuration (`vercel.json`, `vite.config.ts`) | **PASS (with Preview Check)** | SPA + `/api/*` + `/sitemap.xml` rewrites intact; preview deployment recommended to verify Vercel `@vercel/node` bundling of `api/*.ts` |
| Billing & Spark Plan Compatibility | **PASS** | Architecture uses only Auth, Firestore, Vercel serverless, and ImageKit — no Firebase Storage or Cloud Functions required; fits Firebase Spark free plan |

---

## 2. Firebase Production Configuration Findings (Verified via Read-Only Firebase CLI)

- **Firebase CLI Authentication (`npx firebase login:list`):**
  - `Logged in as shanpc8303@gmail.com`
- **Firebase Project (`npx firebase projects:list`):**
  - Display Name: `shan-portfolio`
  - Project ID: `shan-portfolio-1a396`
  - Project Number: `681845886168`
- **Registered Web App (`npx firebase apps:list --project shan-portfolio-1a396`):**
  - `shan-portfolio-web` (`1:681845886168:web:baf77d15cafda6d80d1bad`, Platform: `WEB`)
- **Firestore Database (`npx firebase firestore:databases:list` & `databases:get "(default)" --project shan-portfolio-1a396`):**
  - Name: `projects/shan-portfolio-1a396/databases/(default)`
  - Type: `FIRESTORE_NATIVE`
  - Edition: `STANDARD`
  - Location: `asia-south1`
  - Delete Protection: `DELETE_PROTECTION_DISABLED`
  - Point-in-Time Recovery: `POINT_IN_TIME_RECOVERY_DISABLED`
- **Deployed Composite Indexes (`npx firebase firestore:indexes --project shan-portfolio-1a396`):**
  - Returned `{"indexes": [], "fieldOverrides": []}` — **no composite indexes are deployed in production yet**.
- **Items Not Exposed Directly by `firebase-tools` CLI (Confirm in Firebase Console before cutover):**
  - **Deployed `firestore.rules`:** `firebase-tools` CLI does not provide a read-only rules print command; deploy `firestore.rules` + `firestore.indexes.json` together via `npx firebase deploy --only firestore:rules,firestore:indexes --project shan-portfolio-1a396` in Phase 3.2.
  - **Authentication Email/Password & Billing Plan:** Confirmed as enabled on **Spark (Free)** in your Phase 2 project setup; verify Email/Password is enabled and plan remains **Spark** in Firebase Console -> Authentication / Usage and billing.

---

## 3. Firestore Security Review (`PASS` on Local Rules & Indexes; Deployment Pending)

Inspected [`firestore.rules`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/firestore.rules) and [`firestore.indexes.json`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/firestore.indexes.json):
- **Public Reads:** `projects` allows read only if `resource.data.status == 'published' || isCmsAdmin()`; `project_images` allows read only if `resource.data.project_status == 'published' || isCmsAdmin()`; `categories` allows read (`true`); `site_settings/{docId}` allows read only for `docId == 'default'`.
- **Private Collections:** `cms_admins/{email}` allows read only for the signed-in matching email (`write: if false`); `project_likes/{likeId}` denies all client reads/writes (`allow read, write: if false`).
- **Admin Writes:** Client writes require `isCmsAdmin()` (`request.auth.token.admin == true` AND `exists(.../cms_admins/$(normalizedEmail()))`) plus `validProject` / `validProjectImage` field validation.
- **Composite Indexes:** All 4 composite indexes in `firestore.indexes.json` cover public (`status`, `display_order`, `created_at` and `status`, `is_featured`, `display_order`, `created_at`) and CMS queries.

---

## 4. Authentication & Security Review

- **Client Auth (`src/lib/firebase.ts`, `src/lib/firebase-auth.ts`):**
  - `src/lib/firebase.ts` only connects Emulators when `VITE_USE_FIREBASE_EMULATOR === "true"`.
  - **Blocker (`FAIL` until Phase 3.2):** `getPublicDataProvider()` in [`src/lib/firebase-public.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase-public.ts) and `getCmsAuthProvider()` in [`src/lib/firebase-auth.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase-auth.ts) currently throw if `import.meta.env.PROD` is `true` or `VITE_USE_FIREBASE_EMULATOR !== "true"`.
  - When `VITE_CMS_AUTH_PROVIDER=firebase`, `src/lib/cms.ts` never falls back to `/api/cms/login` (local studio fallback).
- **Server Auth (`api/_firebase-admin.ts`, `api/imagekit-auth.ts`, `api/cms-*.ts`):**
  - **Status: `PASS`**. `verifyFirebaseAdminRequest(req)` enforces `verifyIdToken(idToken, true)` (revocation check), server-only `CMS_ADMIN_EMAIL`, `decoded.admin === true`, and `cms_admins/{email}` (`role === "admin"`).
  - Client bundle scan (`dist/assets/*.js`) confirmed zero Firebase Admin credentials or private keys reach the browser.

---

## 5. Production Environment Variable Checklist (`NEEDS ATTENTION`)

| Variable Name | Scope | Required | Purpose | Source | Status |
| --- | --- | --- | --- | --- | --- |
| `VITE_PUBLIC_DATA_PROVIDER` | Client | Required | Selects `"firebase"` public reads | Vercel Env (`firebase` at cutover) | Currently `supabase` default in prod |
| `VITE_CMS_AUTH_PROVIDER` | Client | Required | Selects `"firebase"` CMS auth/CRUD | Vercel Env (`firebase` at cutover) | Currently `supabase` default in prod |
| `VITE_USE_FIREBASE_EMULATOR` | Client | Required | Must be `"false"` in production | Vercel Env (`false`) | Must be `"false"` in Vercel |
| `VITE_FIREBASE_API_KEY` | Client | Required | Firebase Web API key | Firebase Console (`shan-portfolio-web`) | Known (in `.env.local`) |
| `VITE_FIREBASE_AUTH_DOMAIN` | Client | Required | Auth domain | `shan-portfolio-1a396.firebaseapp.com` | Known |
| `VITE_FIREBASE_PROJECT_ID` | Client | Required | Firebase project ID | `shan-portfolio-1a396` | Known |
| `VITE_FIREBASE_STORAGE_BUCKET` | Client | Optional | Web config bucket identifier | `shan-portfolio-1a396.firebasestorage.app` | Known |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Client | Optional | Web config sender ID | `681845886168` | Known |
| `VITE_FIREBASE_APP_ID` | Client | Required | Firebase Web App ID | `1:681845886168:web:baf77d15cafda6d80d1bad` | Known |
| `VITE_CMS_ADMIN_EMAIL` | Client | Optional | Pre-fills email input in `/pcsha` | `shanpc8303@gmail.com` | Known |
| `CMS_AUTH_PROVIDER` | Server | Required | Forces `api/imagekit-auth.ts` to Firebase Admin | Vercel Env (`firebase` at cutover) | Must be set in Vercel |
| `CMS_ADMIN_EMAIL` | Server | Required | Server-side admin email check | `shanpc8303@gmail.com` | Must be set in Vercel |
| `FIREBASE_PROJECT_ID` | Server | Required | Firebase Admin SDK project ID | `shan-portfolio-1a396` | Must be set in Vercel |
| `FIREBASE_CLIENT_EMAIL` | Server | Required | Service Account `client_email` | Firebase Console -> Service Accounts | **Not yet configured** |
| `FIREBASE_PRIVATE_KEY` | Server | Required | Service Account `private_key` | Firebase Console -> Service Accounts | **Not yet configured** |
| `IMAGEKIT_PUBLIC_KEY` | Server | Required | ImageKit upload auth response | ImageKit Dashboard | Already in Vercel |
| `IMAGEKIT_PRIVATE_KEY` | Server | Required | Signs ImageKit uploads & deletes | ImageKit Dashboard | Already in Vercel |
| `IMAGEKIT_URL_ENDPOINT` | Server | Required | ImageKit CDN base URL | `https://ik.imagekit.io/n7e2dbkldx` | Already in Vercel |

---

## 6. Data Import Readiness (`PASS`)

Inspected [`scripts/migrate-supabase-to-firebase.mjs`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/scripts/migrate-supabase-to-firebase.mjs) against `exports/*.json` (`69` records):
- **Production Support:** `initAdminFirestore(false)` uses `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` when `FIRESTORE_EMULATOR_HOST` is unset.
- **Safety:** Supports `--dry-run`, `checkForConflicts()` (refuses overwrite without `--force-overwrite`), `400`-op / `4 MiB` batch caps, deterministic IDs (idempotent), `db.getAll` per-document verification, and preserves `exports/*.json` and Supabase untouched.
- **Remaining Asset Warnings:** `6` Supabase Storage references (3 deleted oversized images in `traces` and `aladin-manipulation` legacy fields) are preserved as-is without breaking cover cards.
- **Behance URLs:** `11/13` published projects have `behance_url`; `traces` and `arabic-typography` have `behance_url: null` (render non-clickable until added via `/pcsha`).

---

## 7. ImageKit & Vercel Deployment Readiness

- **ImageKit (`PASS`):** Cover uploads, cover replacements (old cover deleted via `/api/imagekit-delete` only after DB save), and resume PDF (`/portfolio-assets/resume`) all use ImageKit with `IMAGEKIT_PRIVATE_KEY` strictly server-side. Zero Firebase Storage or Cloud Functions dependencies.
- **Vercel (`PASS` with Preview Check):**
  - [`vercel.json`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/vercel.json) routes `/api/(.*)` -> `/api/$1`, `/sitemap.xml` -> `/api/sitemap`, and `/(.*)` -> `/index.html`.
  - [`api/sitemap.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/sitemap.ts) emits `/`, `/work`, and `/studio` cleanly.
  - **Note:** Verify Vercel `@vercel/node` builds `api/cms-*.ts`, `api/imagekit-auth.ts`, and `api/imagekit-delete.ts` on a Vercel **Preview** deployment before production cutover.

---

## 8. Billing & Cost Considerations (`PASS` – Spark Plan)

- **Firestore Spark Quotas:** 50,000 reads/day, 20,000 writes/day, 20,000 deletes/day, 1 GiB storage.
- With ~13–20 projects, static `/sitemap.xml`, and zero `project_images` / `project_likes` public queries, public traffic consumes minimal reads (14–20 reads per cold load, cached by React Query). Fits comfortably within Spark Free.

---

## 9. Exact Files Needing Changes Before Cutover (Phase 3.2)

1. [`src/lib/firebase-public.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase-public.ts) — Allow `getPublicDataProvider()` to return `"firebase"` in `import.meta.env.PROD` when `VITE_USE_FIREBASE_EMULATOR !== "true"`.
2. [`src/lib/firebase-auth.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase-auth.ts) — Allow `getCmsAuthProvider()` to return `"firebase"` in `import.meta.env.PROD` when `VITE_USE_FIREBASE_EMULATOR !== "true"`.
3. *(Optional UI polish)* [`src/routes/pcsha.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/pcsha.tsx) — Hide obsolete project editor fields (`Client`, `Tools / Medium`, `Short Description`, `Detailed Project Story`, `Contra URL`, `SEO & Social Sharing`, `CmsLivePreview`) in Firebase mode.

---

## 10. Recommended Safe Migration Sequence (Wait for Approval)

1. **Preserve Supabase Backup:** Keep Supabase project, tables, and Storage completely untouched throughout cutover.
2. **Firebase CLI Login & Preflight:** Run `npx firebase login`, verify `shan-portfolio-1a396` Spark plan, `(default)` Firestore DB, and Email/Password provider.
3. **Deploy Firestore Rules & Indexes:** `npx firebase deploy --only firestore:rules,firestore:indexes --project shan-portfolio-1a396`.
4. **Provision Production Admin:** Create `shanpc8303@gmail.com` in Firebase Console Authentication, generate Service Account credentials (`FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`), and run `node scripts/set-firebase-admin.mjs` against production.
5. **Production Firestore Import:** Run `node scripts/migrate-supabase-to-firebase.mjs --dir exports --dry-run` first, then run without `--dry-run` (with `FIRESTORE_EMULATOR_HOST` unset), and verify `69/69` document counts.
6. **Code Cutover Readiness (Phase 3.2):** Remove the `PROD`/emulator-only blocks in `firebase-public.ts` and `firebase-auth.ts` and run `npm run build`.
7. **Vercel Env Configuration & Preview Deploy:** Add all Firebase & ImageKit env vars to Vercel Preview/Production, test on a **Preview** URL first, then promote/merge `feature/firebase-migration` -> `main`.
8. **Live Verification:** Test `/`, `/work`, `/studio`, `/sitemap.xml`, and `/pcsha` login + temporary project CRUD + ImageKit upload.
9. **Rollback Procedure (If Any Issue Occurs):** In Vercel Environment Variables, set `VITE_PUBLIC_DATA_PROVIDER=supabase`, `VITE_CMS_AUTH_PROVIDER=supabase`, `CMS_AUTH_PROVIDER=supabase` and redeploy (takes < 2 minutes, restoring Supabase immediately).
10. **Final Supabase Retirement:** Only after explicit administrator approval following stable production operation.
