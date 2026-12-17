# Firebase Migration – Phase 2B.1: Public Portfolio Data Integration (Development Only)

**Branch:** `feature/firebase-migration` (`main` untouched)  
**Target:** Local Cloud Firestore Emulator (`127.0.0.1:8080`)  
**Production Safety Confirmation:** Production defaults remain on Supabase (`VITE_PUBLIC_DATA_PROVIDER=supabase`). Firebase public reads are strictly blocked in production builds (`import.meta.env.PROD`) and whenever `VITE_USE_FIREBASE_EMULATOR !== "true"`.

---

## 1. Architecture Audit

### Files Inspected
- [`src/lib/supabase.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/supabase.ts)
- [`src/lib/works.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/works.ts)
- [`src/lib/cms.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/cms.ts) (inspected only; not modified in Phase 2B.1)
- [`src/lib/firebase.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase.ts)
- [`firestore.rules`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/firestore.rules)
- [`firestore.indexes.json`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/firestore.indexes.json)
- [`src/routes/index.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/index.tsx), [`src/routes/studio.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/studio.tsx), [`src/routes/work/index.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/work/index.tsx), [`src/routes/work/$projectSlug.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/work/$projectSlug.tsx), [`src/routes/works.$workId.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/routes/works.$workId.tsx)
- [`src/components/site/about-section.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/components/site/about-section.tsx), [`src/components/site/floating-dock.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/components/site/floating-dock.tsx), [`src/components/site/site-footer.tsx`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/components/site/site-footer.tsx)

### Key Finding
All public portfolio routes and UI components read data exclusively through `src/lib/works.ts` (`fetchWorks`, `fetchHomepageWorks`, `fetchPublicSiteSettings`, and their React Query wrappers). No public UI component calls Supabase directly.

---

## 2. Supabase-to-Firebase Query Mapping

| Public Operation | Supabase Query (`src/lib/works.ts`) | Firebase Firestore Query (`src/lib/firebase-public.ts`) | Security & Index Alignment |
| --- | --- | --- | --- |
| All published projects | `from("projects").select("*, categories(name), project_images(...)").eq("status", "published").order("display_order").order("created_at")` | `query(collection(db, "projects"), where("status", "==", "published"), orderBy("display_order", "asc"), orderBy("created_at", "asc"))` + categories & published images joins | Matches `projects` composite index `(status, display_order, created_at)` and `firestore.rules` (`status == 'published'`) |
| Featured homepage projects | Same as above + `.eq("is_featured", true)` | `query(collection(db, "projects"), where("status", "==", "published"), where("is_featured", "==", true), orderBy("display_order", "asc"), orderBy("created_at", "asc"))` | Matches `projects` composite index `(status, is_featured, display_order, created_at)` |
| Published project images | Embedded `project_images(image_url, image_type, display_order)` | `query(collection(db, "project_images"), where("project_status", "==", "published"), orderBy("display_order", "asc"))` | Matches `project_images` composite index `(project_status, display_order)` and `firestore.rules` (`project_status == 'published'`) |
| Categories | Embedded `categories(name)` | `query(collection(db, "categories"), orderBy("display_order", "asc"))` | Single-field index, public read allowed |
| Public site settings | `from("site_settings").select("*").eq("id", "default").maybeSingle()` | `getDoc(doc(db, "site_settings", "default"))` | `firestore.rules` allows `docId == 'default'` |

---

## 3. Files Created & Modified

- **Created:** [`src/lib/firebase-public.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase-public.ts) — Implements `getPublicDataProvider()`, `fetchFirebasePublishedCategories()`, `fetchFirebasePublishedWorks()`, `fetchFirebaseHomepageWorks()`, and `fetchFirebasePublicSiteSettings()`, reusing `mapSupabaseRowToWork` and `mapSupabaseSettingsRow` so all existing `Work` and `SiteSettings` fields, content blocks, styles, crop metadata, and gallery ordering are preserved identically.
- **Modified:** [`src/lib/firebase.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/firebase.ts) — Exported `isFirebaseEmulatorEnabled`.
- **Modified:** [`src/lib/works.ts`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/src/lib/works.ts) — Exported `SupabaseProjectRow`; routed `fetchWorks`, `fetchHomepageWorks`, and `fetchPublicSiteSettings` to dynamically load `./firebase-public` only when `VITE_PUBLIC_DATA_PROVIDER=firebase` (keeping the production Supabase bundle free of `firebase/firestore`).
- **Modified:** [`.env.example`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/.env.example) — Documented `VITE_PUBLIC_DATA_PROVIDER=supabase`.
- **Created:** [`scripts/test-firebase-public-emulator.mjs`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/scripts/test-firebase-public-emulator.mjs) — Automated Emulator test suite verifying public reads against `firestore.rules` using the real 6-table Supabase export.

---

## 4. Provider Selection & Emulator Safety Mechanism

`getPublicDataProvider()` in `src/lib/firebase-public.ts` enforces:
1. Unset or `"supabase"` -> `"supabase"` (production default).
2. `"firebase"` in a production build (`import.meta.env.PROD`) -> throws `"Refusing to use Firebase public data provider in a production build."`
3. `"firebase"` without `VITE_USE_FIREBASE_EMULATOR=true` -> throws `"Firebase public data provider requires VITE_USE_FIREBASE_EMULATOR=true..."`
4. `"firebase"` without `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID` -> throws a clear configuration error.
5. In `src/lib/works.ts`, configuration/safety errors from `firebase-public.ts` propagate directly instead of silently falling back.

---

## 5. Test & Build Results

### Automated Emulator Tests
Executed:
```powershell
$env:JAVA_HOME = 'C:\Program Files\Eclipse Adoptium\jdk-25.0.2.10-hotspot'
$env:PATH = 'C:\Program Files\Eclipse Adoptium\jdk-25.0.2.10-hotspot\bin;' + $env:PATH
npx firebase emulators:exec --only firestore --project shan-portfolio-1a396 "node scripts/test-firebase-public-emulator.mjs"
```
Result: **Exit code `0` (`ALL_FIREBASE_PUBLIC_DATA_TESTS_PASSED`)**
- `PASS 1`: Provider switch defaults to `supabase` and blocks non-emulator and `PROD` Firebase usage.
- `PASS 2`: Empty collections and missing `site_settings` handled safely (`[]` and `DEFAULT_SITE_SETTINGS`).
- `PASS 3`: All `13` published projects from real `exports/` loaded under unauthenticated `firestore.rules`; synthetic `draft` project and `draft` image remained hidden.
- `PASS 4`: All `7` categories loaded in `display_order` and `filterWorks()` category filtering verified.
- `PASS 5`: `fetchFirebaseHomepageWorks()` returned only `featured === true` published works.
- `PASS 6`: Project galleries, `previewImages`, `display_order`, `contentBlocks`, `contentStyles`, and `coverPosition` verified (`dyson-social-media-campaign`, `traces`).
- `PASS 7`: All `site_settings` fields loaded accurately (`ownerName`, `ownerRole`, `location`, `availability`, `defaultCategory`, `autoNumbering`, `showFeaturedOnly`, `aboutGalleryImages`, `aboutBackgroundAnimation`).
- `PASS 8`: Production Supabase default mode verified intact.

### Production Build
- `npm run build` (`tsc -b && vite build`): **Passed (exit code `0`)**; `firebase-public` is code-split into its own async chunk so the default Supabase `index` bundle (`318.88 kB`) is unaffected.

---

## 6. Known Limitations (Phase 2B.1 Scope)
- **CMS, Auth, Likes, and ImageKit Uploads:** Intentionally not migrated yet (remain on Supabase / existing APIs until later phases).
- **Three Unresolved Oversized Images:** The 3 deleted Supabase Storage URLs in `traces` and `aladin-manipulation` remain as-is in the imported export until replaced via ImageKit/CMS Edit Project.
- **UI Rendering:** Zero UI components were modified; layout, animations, and typography remain unchanged.
