# Firebase CMS Runtime Verification Report (Read-Only)

**Inspected URL:** `http://localhost:5173/pcsha`  
**Branch:** `feature/firebase-migration`  
**Status:** Read-only diagnostic complete. No code, data, or environment variables were modified.

---

## 1. Active Authentication Provider

- **Runtime `VITE_CMS_AUTH_PROVIDER`:** Unset (`""`, resolves to `"supabase"` default in [`src/lib/firebase-auth.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase-auth.ts)).
- **Runtime `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`:** Also unset in the `5173` Vite process (no `.env` or `.env.local` file exists in the workspace; only `.env.example` exists).
- **Actual Active Session Mode:** **Local Studio fallback (`mode: "local"`)** — verified directly via `GET http://localhost:5173/api/cms/session`, which returned:
  ```json
  200 {"authenticated":false,"mode":"local"}
  ```
- **Conclusion:** The running `/pcsha` app on `http://localhost:5173` is **not** using Firebase Authentication and **not** using Supabase Auth; it is in Local Studio password-only fallback mode.

---

## 2. Active Database & ImageKit Providers

| Operation | Active Runtime Behavior on `http://localhost:5173` | Evidence |
| --- | --- | --- |
| Public portfolio reads (`fetchWorks`, `fetchHomepageWorks`) | Local `/api/works` (`src/data/works.json`) fallback | `VITE_PUBLIC_DATA_PROVIDER` and `VITE_SUPABASE_*` are unset |
| CMS project reads & writes | Local `/api/cms/projects` (`src/data/works.json`) fallback | `mode: "local"` in `src/lib/cms.ts` |
| Category & site settings operations | Local `/api/cms/meta` (`src/data/cms-meta.json`) fallback | `mode: "local"` in `src/lib/cms.ts` |
| `/api/cms-projects` (Firebase Admin API) | Returns `500 {"error":"Firebase Admin SDK is not configured on the server."}` | Probed `GET http://localhost:5173/api/cms-projects` |
| `/api/imagekit-auth` | Returns `500 {"error":"ImageKit environment variables (IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, IMAGEKIT_URL_ENDPOINT) are not configured."}` | Probed `GET http://localhost:5173/api/imagekit-auth`; local uploads fall back to `/api/upload` (`public/uploads/`) |

- **ImageKit Auth Provider:** Because `CMS_AUTH_PROVIDER` is unset and Emulators are not running, `shouldUseFirebaseAdminAuth()` in [`api/imagekit-auth.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/api/imagekit-auth.ts) evaluates to `false` (Supabase JWT path), and `IMAGEKIT_*` env vars are not loaded in the `5173` server.
- **Remaining Supabase Runtime Dependency:** None active at runtime on `5173` (since `VITE_SUPABASE_*` are unset), though Supabase code paths remain the default fallback in `src/lib/works.ts`, `src/lib/cms.ts`, and `api/imagekit-auth.ts`.

---

## 3. Firebase Emulator Connection Status

- **Firestore Emulator (`127.0.0.1:8080`):** **Not running** (`TcpTestSucceeded: False`).
- **Firebase Auth Emulator (`127.0.0.1:9099`):** **Not running** (`TcpTestSucceeded: False`).
- **Production Firebase Risk:** **None** — `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` are unset on the server, and `getPublicDataProvider()` / `getCmsAuthProvider()` block `"firebase"` whenever `VITE_USE_FIREBASE_EMULATOR !== "true"`.

---

## 4. Why the CMS Interface Looks Unchanged & Obsolete Editor Fields

1. **Why it looks unchanged:**
   - First, `http://localhost:5173` is running in `mode: "local"`, not `mode: "firebase"`.
   - Second, in [`src/routes/pcsha.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/pcsha.tsx), Phase 2B.4 only hid `MultiImageManager` (preview thumbnails) and `ProjectContentBuilder` (content blocks) when `session.mode === "firebase"`, leaving the metadata form (`lines 1500–1703`) and `<CmsLivePreview />` visible.
2. **Field Audit (`src/routes/pcsha.tsx` Project Editor):**
   - **Retain (Required for Behance Portfolio):**
     - Project Title (`title`)
     - Category (`category`)
     - Year (`year`, optional metadata shown on `ProjectCard`)
     - Behance URL (`behanceUrl`)
     - Show on Homepage (`featured`)
     - Published / Draft status (`status`) & Display Order
     - Cover Image upload/replace + `CoverImageEditor` (crop X/Y, zoom, fit)
   - **Obsolete (Should be hidden/removed in simplified editor):**
     - Client (`client`)
     - Tools / Medium (`medium` / `ToolsMultiSelect`)
     - Project # (`projectNumber`, if auto-numbered)
     - Short Description (`description`)
     - Detailed Project Story (`story`)
     - Contra URL (`contraUrl`)
     - SEO & Social Sharing (`seoTitle`, `seoDescription`, `seoImage`, `coverAlt`)
     - `MultiImageManager` & `ProjectContentBuilder` (already hidden in `firebase` mode, still shown in `local`/`supabase` modes)
     - `CmsLivePreview` (detail preview block)
     - *(Note: `subtitle` is still displayed on homepage `WorksCoverCard` as fallback when present, so keeping or hiding it is optional.)*

---

## 5. Exact Environment Configuration Required for Firebase Development Mode

To run `http://localhost:5173/pcsha` against the local Firebase Emulators, start `npx firebase emulators:start --only auth,firestore` (with `69` records imported and `shanpc8303@gmail.com` provisioned via `scripts/set-firebase-admin.mjs`) and configure `.env.local` (never committed) with:

```ini
VITE_PUBLIC_DATA_PROVIDER=firebase
VITE_CMS_AUTH_PROVIDER=firebase
VITE_USE_FIREBASE_EMULATOR=true

VITE_FIREBASE_API_KEY=<web-api-key-or-test-key>
VITE_FIREBASE_AUTH_DOMAIN=shan-portfolio-1a396.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=shan-portfolio-1a396
VITE_FIREBASE_STORAGE_BUCKET=shan-portfolio-1a396.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=681845886168
VITE_FIREBASE_APP_ID=<web-app-id>
VITE_CMS_ADMIN_EMAIL=shanpc8303@gmail.com

# Server-only (for Vite dev API routes & Vercel)
CMS_AUTH_PROVIDER=firebase
CMS_ADMIN_EMAIL=shanpc8303@gmail.com
FIREBASE_PROJECT_ID=shan-portfolio-1a396
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080

# ImageKit (server-side private key)
IMAGEKIT_PUBLIC_KEY=<your-imagekit-public-key>
IMAGEKIT_PRIVATE_KEY=<your-imagekit-private-key>
IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/n7e2dbkldx
```
