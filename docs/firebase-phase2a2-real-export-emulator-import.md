# Firebase Migration – Phase 2A.2: Real Supabase Export Import into Firebase Emulator

**Branch:** `feature/firebase-migration` (`main` untouched)  
**Firebase Project ID:** `shan-portfolio-1a396`  
**Target:** Local Cloud Firestore Emulator (`127.0.0.1:8080`)  
**Production Safety Confirmation:** Production Firestore, Supabase (database & Storage), `exports/*.json`, and Vercel production configuration were **not** modified.

---

## 1. Emulator-Only Safety Confirmation

Inspected [`scripts/migrate-supabase-to-firebase.mjs`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/scripts/migrate-supabase-to-firebase.mjs):
- Passing `--emulator-only` sets `requireEmulator = true`.
- `initAdminFirestore(requireEmulator)` checks `Boolean(process.env.FIRESTORE_EMULATOR_HOST)` and throws `"Refusing to run: --emulator-only requires FIRESTORE_EMULATOR_HOST."` if unset, preventing any connection to production Firestore.
- All Emulator runs used `requireEmulator: true` inside `firebase emulators:exec --only firestore --project shan-portfolio-1a396` with `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`, without `--force-overwrite`.

---

## 2. Exact Commands Executed

1. **Export validation:**
   ```powershell
   node scripts/validate-supabase-export.mjs --dir exports
   ```
   - Exit code: `0` (`ok: true`, `errors: []`).
2. **Emulator-only dry-run:**
   ```powershell
   node scripts/migrate-supabase-to-firebase.mjs --dir exports --dry-run --emulator-only
   ```
   - Exit code: `0` (`mode: "dry-run"`, `valid: true`, `writesPerformed: 0`).
3. **Real export import, full document verification, and repeat-import test in Firestore Emulator:**
   ```powershell
   $env:JAVA_HOME = 'C:\Program Files\Eclipse Adoptium\jdk-25.0.2.10-hotspot'
   $env:PATH = 'C:\Program Files\Eclipse Adoptium\jdk-25.0.2.10-hotspot\bin;' + $env:PATH
   npx firebase emulators:exec --only firestore --project shan-portfolio-1a396 "node C:/Users/nasha/.gemini/antigravity/brain/d980c910-9c37-4fb9-8ef6-7c983496048f/scratch/verify-real-emulator-import.mjs"
   ```
   - Exit code: `0` (`verified: true`, `emulatorHost: "127.0.0.1:8080"`).
4. **Importer Emulator test suite:**
   ```powershell
   npx firebase emulators:exec --only firestore --project shan-portfolio-1a396 "node scripts/test-firebase-importer-emulator.mjs"
   ```
   - Exit code: `0` (`ALL_IMPORTER_AUDIT_TESTS_PASSED`, 7/7 scenarios).
5. **Production build:**
   ```powershell
   npm run build
   ```
   - Exit code: `0` (`tsc -b && vite build`).

---

## 3. Dry-Run Results

`node scripts/migrate-supabase-to-firebase.mjs --dir exports --dry-run --emulator-only` returned:
- `mode`: `"dry-run"`
- `valid`: `true`
- `writesPerformed`: `0`
- `wouldImport`:
  - `categories`: `7`
  - `projects`: `13`
  - `project_images`: `47`
  - `cms_admins`: `1`
  - `project_likes`: `0`
  - `site_settings`: `1`
- `maxDocumentBytes`: `3061`
- `warnings`: `["Found 6 remaining supabase.co/storage URL reference(s) in export."]`

---

## 4. Source vs. Emulator Destination Counts

| Collection | Source Export Count | First Import Count | Repeat Import Count | Notes |
| --- | --- | --- | --- | --- |
| `categories` | `7` | `8` (7 imported + 1 sentinel) | `8` (7 imported + 1 sentinel) | Unrelated sentinel preserved |
| `projects` | `13` | `13` | `13` | Zero duplicates |
| `project_images` | `47` | `47` | `47` | Zero duplicates |
| `cms_admins` | `1` | `1` | `1` | Doc ID `shanpc8303@gmail.com` |
| `project_likes` | `0` | `0` | `0` | Empty collection preserved |
| `site_settings` | `1` | `1` | `1` | Doc ID `default` |

---

## 5. Field-Preservation & Relationship Verification

Every imported document in the Firestore Emulator was read back and verified against the source JSON:

- **Deterministic Document IDs:**
  - All `7` `categories/{id}`, `13` `projects/{id}`, and `47` `project_images/{id}` used exact Supabase UUIDs.
  - `cms_admins` normalized email to lowercase (`shanpc8303@gmail.com`) with `role: "admin"`.
  - `site_settings` used document ID `"default"`.
- **Relationships & Derived Fields:**
  - Every `projects.category_id` matched its `categories/{id}` document and `category_name` matched `categories.name`.
  - Every `project_images.project_id` matched its `projects/{id}` document and `project_status` matched `projects.status` (`published` / `draft`).
  - `display_order` and `status` matched source values across all `13` projects and `47` images.
- **JSON & Complex Fields:**
  - Deep equality verified for `content_blocks`, `content_styles`, and `cover_crop_metadata` on all `13` projects.
  - All `12` actual `site_settings` fields preserved verbatim (`id`, `owner_name`, `owner_role`, `location`, `availability`, `default_category`, `default_cover_position`, `auto_numbering`, `show_featured_only`, `updated_at`, `about_gallery_images`, `about_bg_animation`).
  - `likes_count` initialized to `0` for all `13` projects without modifying source `exports/projects.json`.
  - `project_likes` verified empty (`0` documents).

---

## 6. Image URL Warnings (3 Unresolved Oversized Images / 6 References)

All `6` remaining `supabase.co/storage` URLs were preserved unchanged in the Emulator without deletion or rewriting:
1. `traces` (`content_blocks[1].imageUrl`) and `project_images:4b8b5077-6d4e-462b-b6d6-986878753262` -> `1796463026040-mock1-4x.png`
2. `traces` (`content_blocks[3].imageUrl`) and `project_images:c7b6df75-4d6b-4775-89aa-69bbf53c34dd` -> `1796486843655-mock2-copy-4x-100.jpg`
3. `aladin-manipulation` (`content_blocks[0].imageUrl`) and `project_images:9bd85991-e396-4050-b26a-85c2591f4b0e` -> `1796582137072-artboard-1-4x-100.jpg`

---

## 7. Repeat-Import & Idempotency Results

- Re-running `runImport` on the populated Emulator completed with zero conflicts, zero duplicates, identical counts across all 6 collections, and preserved the pre-seeded unrelated `categories/unrelated-sentinel` document intact.

---

## 8. Environment Notes / Limitations

- Default system `PATH` points to Microsoft OpenJDK 17 (`17.0.20.1`), which `firebase-tools` rejects (`requires Java >= 21`). Setting `JAVA_HOME` and prepending `C:\Program Files\Eclipse Adoptium\jdk-25.0.2.10-hotspot\bin` to `PATH` resolved this for Emulator execution.
- `npm run build` (`tsc -b && vite build`) passed with exit code `0`.
