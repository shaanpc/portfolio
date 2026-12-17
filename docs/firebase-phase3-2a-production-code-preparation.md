# Phase 3.2A – Prepare Production Firebase Support (Local Code Only)

**Branch:** `feature/firebase-migration` (`main` untouched)  
**Firebase Project:** `shan-portfolio-1a396` (`asia-south1`, Standard edition)  
**Production Safety Confirmation:** Local application code and tests only. No production deployment, no production Firestore import, no rules/indexes deployment, no production user creation, no Vercel environment changes, and no Supabase modifications were performed.

---

## 1. Changes Implemented

1. **[`src/lib/firebase.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase.ts):**
   - Added `isFirebaseEmulatorFlagSet` (`VITE_USE_FIREBASE_EMULATOR === "true"`).
   - Updated `isFirebaseEmulatorEnabled = !import.meta.env?.PROD && isFirebaseEmulatorFlagSet` and guarded `connectLocalEmulatorsIfEnabled()` with `if (import.meta.env?.PROD || !useEmulator || emulatorsConnected) return;` so Emulator connections can **never** activate in production builds.
2. **[`src/lib/firebase-public.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase-public.ts):**
   - Updated `getPublicDataProvider()` so `VITE_PUBLIC_DATA_PROVIDER=firebase` is allowed in both development and production builds when `VITE_USE_FIREBASE_EMULATOR=false`.
   - Rejects `import.meta.env.PROD && isFirebaseEmulatorFlagSet` with an explicit error, and rejects missing `VITE_FIREBASE_API_KEY` / `VITE_FIREBASE_PROJECT_ID` / `VITE_FIREBASE_APP_ID`.
   - Replaced `resolveEmulatorDb()` with `resolveFirestoreDb()`, keeping `"supabase"` as the default rollback option.
3. **[`src/lib/firebase-auth.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase-auth.ts):**
   - Updated `getCmsAuthProvider()` so `VITE_CMS_AUTH_PROVIDER=firebase` is allowed in both development and production builds when `VITE_USE_FIREBASE_EMULATOR=false`.
   - Rejects `import.meta.env.PROD && isFirebaseEmulatorFlagSet` and missing Firebase web config clearly without falling back to Local CMS.
4. **[`src/routes/pcsha.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/pcsha.tsx):**
   - Added `.catch((err) => ...)` on `getCmsSession()` so production Firebase configuration errors display clearly on the login screen rather than failing silently or entering Local CMS mode.
5. **[`scripts/test-firebase-public-emulator.mjs`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/scripts/test-firebase-public-emulator.mjs) & [`scripts/test-firebase-auth-emulator.mjs`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/scripts/test-firebase-auth-emulator.mjs):**
   - Updated `PASS 1` checks to verify production Firebase (`PROD=true`, `VITE_USE_FIREBASE_EMULATOR=false`) returns `"firebase"`, `PROD=true` + `VITE_USE_FIREBASE_EMULATOR=true` throws, missing config throws, and default/unset provider returns `"supabase"` for rollback.

---

## 2. Test & Build Results

| Suite | Command | Result |
| --- | --- | --- |
| Production Build | `npm run build` (`tsc -b && vite build`) | **Passed (exit code `0`)** |
| Export Validation | `node scripts/validate-supabase-export.mjs --dir exports` | **Passed (`ok: true`, `0` errors)** |
| Behance Navigation & Sitemap | `node scripts/test-behance-navigation.mjs` | **Passed (`ALL_BEHANCE_NAVIGATION_TESTS_PASSED`)** |
| Firebase Public Data Emulator Suite | `scripts/test-firebase-public-emulator.mjs` | **Passed (`ALL_FIREBASE_PUBLIC_DATA_TESTS_PASSED`, 8/8)** |
| Firebase Auth Emulator Suite | `scripts/test-firebase-auth-emulator.mjs` | **Passed (`ALL_FIREBASE_AUTH_EMULATOR_TESTS_PASSED`, 6/6)** |
| Firebase CMS Emulator Suite | `scripts/test-firebase-cms-emulator.mjs` | **Passed (`ALL_FIREBASE_CMS_EMULATOR_TESTS_PASSED`, 5/5)** |

---

## 3. Next Steps (Awaiting Explicit Approval)

1. Deploy `firestore.rules` and `firestore.indexes.json` to `shan-portfolio-1a396`.
2. Provision production admin user (`shanpc8303@gmail.com`) and Service Account credentials (`FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`).
3. Run production Firestore import (`scripts/migrate-supabase-to-firebase.mjs --dir exports`) and verify `69/69` documents.
4. Configure Vercel environment variables and verify on a Preview deployment before merging to `main`.
