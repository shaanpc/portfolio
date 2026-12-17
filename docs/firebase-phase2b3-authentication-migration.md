# Phase 2B.3 – Firebase Authentication Migration (Development Only)

**Branch:** `feature/firebase-migration` (`main` untouched)  
**Firebase Project:** `shan-portfolio-1a396`  
**Production Safety Confirmation:** Production `/pcsha` authentication and Vercel deployment remain on Supabase (`VITE_CMS_AUTH_PROVIDER=supabase`, `CMS_AUTH_PROVIDER=supabase`). No Supabase packages, environment variables, database records, or production Firebase resources were modified.

---

## 1. Files Inspected

- [`src/lib/supabase.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/supabase.ts)
- [`src/lib/firebase.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase.ts)
- [`src/lib/cms.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/cms.ts)
- [`src/routes/pcsha.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/pcsha.tsx)
- [`api/_firebase-admin.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/_firebase-admin.ts)
- [`api/imagekit-auth.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/imagekit-auth.ts)
- [`scripts/set-firebase-admin.mjs`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/scripts/set-firebase-admin.mjs)

---

## 2. Files Created & Modified

- **Created:** [`src/lib/firebase-auth.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase-auth.ts) — Implements `getCmsAuthProvider()`, `getFirebaseCmsSession()`, `loginFirebaseCms()`, `logoutFirebaseCms()`, `subscribeFirebaseCmsAuthChange()`, and `getFirebaseCmsBearerToken()` using Firebase Email/Password, `browserLocalPersistence`, `onAuthStateChanged`, `getIdTokenResult(true)` (`admin: true` claim), and Firestore `cms_admins/{email}` verification.
- **Modified:** [`src/lib/cms.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/cms.ts) — Added `"firebase"` to `CmsSession.mode` and routed `subscribeCmsAuthChange`, `getCmsSession`, `loginCms`, `logoutCms`, `uploadCmsImage`, and `uploadCmsVideo` bearer token retrieval to `./firebase-auth` when `VITE_CMS_AUTH_PROVIDER=firebase` (code-split via dynamic import).
- **Modified:** [`src/routes/pcsha.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/pcsha.tsx) — Updated header/session badges for `session.mode === "firebase"` while preserving the login screen and dashboard UI.
- **Modified:** [`api/_firebase-admin.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/_firebase-admin.ts) — Fixed `getFirebaseAdminApp()` to look up `"[DEFAULT]"` explicitly when other named Admin apps exist.
- **Modified:** [`api/imagekit-auth.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/imagekit-auth.ts) — Integrated `verifyFirebaseAdminRequest(req)` (ID token + revocation check + `CMS_ADMIN_EMAIL` + `admin: true` claim + `cms_admins/{email}` allowlist) when `CMS_AUTH_PROVIDER=firebase` or running in the Firebase Emulator Suite, while keeping Supabase fallback active for pre-cutover production.
- **Modified:** [`.env.example`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/.env.example) — Documented `VITE_CMS_AUTH_PROVIDER=supabase` and `CMS_AUTH_PROVIDER=supabase`.
- **Created:** [`scripts/test-firebase-auth-emulator.mjs`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/scripts/test-firebase-auth-emulator.mjs) — Automated Auth + Firestore Emulator & ImageKit API authorization test suite.

---

## 3. Authentication Architecture & Security Checks

### Frontend (`/pcsha`)
- `getCmsAuthProvider()` defaults to `"supabase"`. Selecting `"firebase"` is blocked in production builds (`import.meta.env.PROD`) and whenever `VITE_USE_FIREBASE_EMULATOR !== "true"`.
- Sign-in uses `signInWithEmailAndPassword` (`browserLocalPersistence`), immediately verifies `tokenResult.claims.admin === true` and `cms_admins/{email}` in Firestore, and signs out any unauthorized user.
- `getFirebaseCmsSession()` awaits `auth.authStateReady()` and re-validates both the custom claim and allowlist document.
- `subscribeFirebaseCmsAuthChange()` listens to `onAuthStateChanged` to handle sign-out/session expiration cleanly.

### Backend (`api/imagekit-auth.ts` & `api/_firebase-admin.ts`)
- Calls `verifyFirebaseAdminRequest(req)`:
  1. Extracts `Authorization: Bearer <idToken>`.
  2. Verifies signature & revocation via `verifyIdToken(idToken, true)`.
  3. Enforces server-only `CMS_ADMIN_EMAIL` match.
  4. Enforces `decoded.admin === true` custom claim.
  5. Enforces `cms_admins/{email}` with `role === "admin"` in Firestore.
- Returns `{ token, expire, signature, publicKey, urlEndpoint }` without ever exposing `IMAGEKIT_PRIVATE_KEY` or Firebase Admin credentials.

---

## 4. Admin Provisioning & Emulator Setup

Provision an admin account in the local Emulator (or production at cutover) using [`scripts/set-firebase-admin.mjs`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/scripts/set-firebase-admin.mjs):
```powershell
$env:CMS_ADMIN_EMAIL = "shanpc8303@gmail.com"
$env:FIREBASE_PROJECT_ID = "shan-portfolio-1a396"
node scripts/set-firebase-admin.mjs
```

---

## 5. Test & Build Results

- **`scripts/test-firebase-auth-emulator.mjs` (Auth + Firestore Emulators):** **Passed (`ALL_FIREBASE_AUTH_EMULATOR_TESTS_PASSED`, exit code `0`, 6/6 test groups):**
  - `PASS 1`: Provider switch defaults to `supabase` and blocks non-emulator and `PROD` Firebase usage.
  - `PASS 2`: Admin provisioned via `scripts/set-firebase-admin.mjs`.
  - `PASS 3`: Admin login, `browserLocalPersistence` session check, and ID token retrieval succeeded.
  - `PASS 4`: `api/imagekit-auth.ts` returned HTTP `200` for valid admin token (with no private key leaked) and HTTP `401` for missing, invalid, and revoked tokens (`revokeRefreshTokens`).
  - `PASS 5`: Logout cleared session and notified `onAuthStateChanged` subscriber.
  - `PASS 6`: Non-admin users and accounts removed from `cms_admins` rejected with `403` / sign-out.
- **`npm run build` (`tsc -b && vite build`):** **Passed (exit code `0`)** — TypeScript check passed and `firebase-auth` is code-split into its own async chunk (`dist/assets/firebase-auth-BauKEMfO.js`).
- **`scripts/test-firebase-emulator.mjs` (Auth + Firestore Emulators):** **Passed (`ALL_EMULATOR_TESTS_PASSED`, exit code `0`, 7/7 checks)**.

---

## 6. Remaining Supabase Dependencies (Intentionally Retained)

- CMS database CRUD in `src/lib/cms.ts` (projects, categories, site settings) — scheduled for Phase 2B.4.
- Resume PDF upload/delete (`portfolio-assets` bucket in `src/lib/cms.ts`) — scheduled for Phase 2B.4.
- Public portfolio production fallback (`src/lib/supabase.ts`, `src/lib/works.ts`) and `@supabase/supabase-js` package — retained until production cutover.
