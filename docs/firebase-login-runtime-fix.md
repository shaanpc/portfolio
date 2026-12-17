# Firebase Login Runtime Fix Report (`/pcsha`)

**Branch:** `feature/firebase-migration`  
**Firebase Project:** `shan-portfolio-1a396`  
**Production Safety Confirmation:** No `main` merge, no Vercel deployment, no production Firebase changes, and no Supabase removal were performed.

---

## 1. Root Cause

Although [`src/lib/cms.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/cms.ts) already routed `getCmsSession()`, `loginCms()`, and `logoutCms()` to Firebase Authentication when `VITE_CMS_AUTH_PROVIDER=firebase`, the login screen in [`src/routes/pcsha.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/pcsha.tsx) still gated its UI on `isSupabaseConfigured` alone:

- `isSupabaseConfigured` is `false` when running against Firebase without Supabase env vars.
- As a result, `src/routes/pcsha.tsx` hid the **Admin Email** `<input>` (`{isSupabaseConfigured && ...}`), initialized `email` to `""`, and rendered `"Local CMS mode active (set VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY for Vercel production)."`.
- Submitting the form then called `loginCms({ email: "", password })`, which entered `loginFirebaseCms()` and immediately threw `"Admin email is required."`.

---

## 2. Files Changed

- [`src/lib/cms.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/cms.ts) — Added and exported `getActiveCmsAuthMode(): "firebase" | "supabase" | "local"`.
- [`src/routes/pcsha.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/pcsha.tsx) — Replaced `isSupabaseConfigured` UI/session-fallback checks with `authMode = getActiveCmsAuthMode()`.

---

## 3. Exact Fix Implemented

1. Exported `getActiveCmsAuthMode()` from `src/lib/cms.ts` (`"firebase"` when `VITE_CMS_AUTH_PROVIDER` is `"firebase"`, `"supabase"` when `isSupabaseConfigured` is true, else `"local"`).
2. In `src/routes/pcsha.tsx`:
   - Rendered the editable **Admin Email** field whenever `authMode === "firebase" || authMode === "supabase"`.
   - Initialized `email` in Firebase mode from `VITE_CMS_ADMIN_EMAIL` (`shanpc8303@gmail.com`), remaining fully editable.
   - Updated the login footer notice to show `"Protected by Firebase Authentication & Firestore Admin Allowlist."` in Firebase mode while preserving the existing Supabase and Local CMS messages for their respective modes.
   - Updated fallback `session.mode` on unauthenticated/logout states to use `authMode`.

---

## 4. Authentication & Firestore Verification Results

- **Firestore Emulator (`127.0.0.1:8080`) Data Counts (via Firebase Admin SDK):**
  - `categories`: `7`
  - `projects`: `13`
  - `project_images`: `47`
  - `cms_admins`: `1`
  - `project_likes`: `0`
  - `site_settings`: `1`
  - **Total:** `69` records intact.
- **Auth Emulator (`127.0.0.1:9099`) & `http://localhost:5173` Verification:**
  - Verified `/src/routes/pcsha.tsx?tsr-split=component` served by Vite (`5173`) includes `getActiveCmsAuthMode` and `"Protected by Firebase Authentication & Firestore Admin Allowlist."`.
  - Earlier Phase 2B.3 & 2B.4 Emulator test suites (`scripts/test-firebase-auth-emulator.mjs`, `scripts/test-firebase-cms-emulator.mjs`, `scripts/test-firebase-public-emulator.mjs`) passed (`ALL_FIREBASE_AUTH_EMULATOR_TESTS_PASSED`, `ALL_FIREBASE_CMS_EMULATOR_TESTS_PASSED`, `ALL_FIREBASE_PUBLIC_DATA_TESTS_PASSED`); they were not re-run destructively against the active `8080`/`9099` Emulator session so your live `69` imported records remain untouched.

---

## 5. Build & Behance Test Results

- **`npm run build` (`tsc -b && vite build`):** **Passed (exit code `0`)**.
- **`node scripts/test-behance-navigation.mjs`:** **Passed (`ALL_BEHANCE_NAVIGATION_TESTS_PASSED`, exit code `0`)**.

---

## 6. Browser Verification & Manual Steps

- Automated Chrome DevTools browser inspection remains unavailable in this environment (`DevToolsActivePort` not found because Chrome remote debugging is not enabled).
- **Manual verification steps on `http://localhost:5173/pcsha`:**
  1. Hard-refresh `http://localhost:5173/pcsha` (`Ctrl+Shift+R`).
  2. Confirm **Admin Email** (`shanpc8303@gmail.com`, editable) and **Password** inputs are both visible, and the footer reads `"Protected by Firebase Authentication & Firestore Admin Allowlist."`.
  3. Sign in with `shanpc8303@gmail.com` and your Auth Emulator password (`pcshan@123`).
  4. Confirm the dashboard opens with `"Firebase Live"` and all `13` projects listed.
