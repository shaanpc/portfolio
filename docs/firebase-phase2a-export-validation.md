# Firebase Migration – Phase 2A Export Validation Report

## 1. Silent Validator Root Cause & Fix

### Root Cause
Running `node scripts/validate-supabase-export.mjs --dir exports` on Windows exited silently with code `0` and no output because of a URL-format mismatch in the CLI entrypoint guard:

- `import.meta.url` on Windows resolves to `file:///C:/Users/...` (three slashes after `file:`).
- The previous guard compared it against `` `file://${process.argv[1]?.replace(/\\/g, "/")}` ``, which produced `file://C:/Users/...` (two slashes after `file:`).
- Because the strings never matched, `validateExportDirectory()` was never invoked from the CLI.

### Fix Applied
- Updated [`scripts/validate-supabase-export.mjs`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/scripts/validate-supabase-export.mjs) to import `fileURLToPath` from `node:url` and `resolve` from `node:path`, and replaced the CLI guard with `if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]))`.
- Wrapped CLI execution in `try/catch`, setting `process.exitCode = 1` when `!report.ok` or on thrown errors (and `0` on success), and included `schemaObservations` in the JSON report.
- Also updated [`scripts/migrate-supabase-to-firebase.mjs`](file:///c:/Users/nasha/OneDrive/Desktop/portfolio/scripts/migrate-supabase-to-firebase.mjs) to use `pathToFileURL(path.resolve(process.argv[1])).href` for cross-platform Windows CLI execution.

### Exit-Code Verification
- **Valid exports (`--dir exports`)**: `ok: true`, `errors: []`, exited with code `0`.
- **Intentionally invalid fixture** (invalid UUID, invalid slug, invalid status, missing `category_id`, 0 `cms_admins`): `ok: false`, `errors` populated with 5 validation errors, exited with code `1`.

## 2. Validation Command & Complete Output

Command executed:
```powershell
node scripts/validate-supabase-export.mjs --dir exports
```

Exit code: `0`

Complete output:
```json
{
  "ok": true,
  "exportDir": "C:\\Users\\nasha\\OneDrive\\Desktop\\portfolio\\exports",
  "counts": {
    "categories": 7,
    "projects": 13,
    "project_images": 47,
    "cms_admins": 1,
    "project_likes": 0,
    "site_settings": 1
  },
  "maxDocumentBytes": 3061,
  "maxDocumentSlug": "dot-to-dot-event-branding",
  "schemaObservations": {
    "projectsWithoutLikesCount": 13,
    "projectLikesEmpty": true,
    "siteSettingsKeys": [
      "id",
      "owner_name",
      "owner_role",
      "location",
      "availability",
      "default_category",
      "default_cover_position",
      "auto_numbering",
      "show_featured_only",
      "updated_at",
      "about_gallery_images",
      "about_bg_animation"
    ]
  },
  "supabaseStorageRefsCount": 6,
  "supabaseStorageRefs": [
    {
      "loc": "projects.content_blocks[1].imageUrl:traces",
      "url": "https://rnqxgytefqqvqonaggfz.supabase.co/storage/v1/object/public/portfolio-images/projects/gallery/1796463026040-mock1-4x.png"
    },
    {
      "loc": "projects.content_blocks[3].imageUrl:traces",
      "url": "https://rnqxgytefqqvqonaggfz.supabase.co/storage/v1/object/public/portfolio-images/projects/gallery/1796486843655-mock2-copy-4x-100.jpg"
    },
    {
      "loc": "projects.content_blocks[0].imageUrl:aladin-manipulation",
      "url": "https://rnqxgytefqqvqonaggfz.supabase.co/storage/v1/object/public/portfolio-images/projects/gallery/1796582137072-artboard-1-4x-100.jpg"
    },
    {
      "loc": "project_images:4b8b5077-6d4e-462b-b6d6-986878753262",
      "url": "https://rnqxgytefqqvqonaggfz.supabase.co/storage/v1/object/public/portfolio-images/projects/gallery/1796463026040-mock1-4x.png"
    },
    {
      "loc": "project_images:9bd85991-e396-4050-b26a-85c2591f4b0e",
      "url": "https://rnqxgytefqqvqonaggfz.supabase.co/storage/v1/object/public/portfolio-images/projects/gallery/1796582137072-artboard-1-4x-100.jpg"
    },
    {
      "loc": "project_images:c7b6df75-4d6b-4775-89aa-69bbf53c34dd",
      "url": "https://rnqxgytefqqvqonaggfz.supabase.co/storage/v1/object/public/portfolio-images/projects/gallery/1796486843655-mock2-copy-4x-100.jpg"
    }
  ],
  "errors": [],
  "warnings": [
    "Found 6 remaining supabase.co/storage URL reference(s) in export."
  ]
}
```

## 3. Summary of Validation Checks

| Check | Result | Details |
| --- | --- | --- |
| `categories.json` | Passed | 7 records, all valid UUIDs, unique IDs and slugs |
| `projects.json` | Passed | 13 records, all valid UUIDs, unique IDs and slugs, valid `status` (`published`/`draft`), valid `category_id` foreign keys, valid JSON `content_blocks`, `content_styles`, and `cover_crop_metadata` |
| `project_images.json` | Passed | 47 records, all valid UUIDs, unique IDs, all `project_id` foreign keys exist in `projects`, valid `image_type` (`preview`/`gallery`) |
| `cms_admins.json` | Passed | 1 record (`shanpc8303@gmail.com`) |
| `project_likes.json` | Passed | 0 records (`[]`) |
| `site_settings.json` | Passed | 1 record (`id: "default"`) |
| Firestore 1 MiB limit | Passed | Largest serialized project (`dot-to-dot-event-branding`) is `3061` bytes (< `1048576` bytes) |
| Errors | `0` | `errors: []` |
| Warnings | `1` | `Found 6 remaining supabase.co/storage URL reference(s) in export.` |

## 4. Schema Differences Observed

1. **`projects.json` omits `likes_count` (`projectsWithoutLikesCount: 13`)**:
   - The live Supabase `projects` table does not have a `likes_count` column.
   - `validate-supabase-export.mjs` validates `Number(p.likes_count ?? 0)` without mutating or requiring the column in the export.
   - `migrate-supabase-to-firebase.mjs` preserves all exported fields and initializes `likes_count: Number(p.likes_count ?? 0)` (`0`) when creating Firestore documents.
2. **`project_likes.json` is empty (`0` records)**:
   - Consistent with the Supabase likes reconciliation audit (`projectLikesEmpty: true`).
3. **`site_settings.json` extra fields preserved**:
   - All 12 exported keys (`id`, `owner_name`, `owner_role`, `location`, `availability`, `default_category`, `default_cover_position`, `auto_numbering`, `show_featured_only`, `updated_at`, `about_gallery_images`, `about_bg_animation`) are preserved intact by both the validator and the importer (`...s`).

## 5. Remaining Supabase Storage URLs (6 References / 3 Unique Assets)

All 6 remaining `supabase.co/storage` references point to the 3 previously deleted oversized files:

1. **`traces` (`projects.content_blocks[1].imageUrl`)** and **`project_images:4b8b5077-6d4e-462b-b6d6-986878753262`**
   - `https://rnqxgytefqqvqonaggfz.supabase.co/storage/v1/object/public/portfolio-images/projects/gallery/1796463026040-mock1-4x.png`
2. **`traces` (`projects.content_blocks[3].imageUrl`)** and **`project_images:c7b6df75-4d6b-4775-89aa-69bbf53c34dd`**
   - `https://rnqxgytefqqvqonaggfz.supabase.co/storage/v1/object/public/portfolio-images/projects/gallery/1796486843655-mock2-copy-4x-100.jpg`
3. **`aladin-manipulation` (`projects.content_blocks[0].imageUrl`)** and **`project_images:9bd85991-e396-4050-b26a-85c2591f4b0e`**
   - `https://rnqxgytefqqvqonaggfz.supabase.co/storage/v1/object/public/portfolio-images/projects/gallery/1796582137072-artboard-1-4x-100.jpg`

These references are preserved without modification in the export and will need manual replacement via ImageKit / CMS Edit Project.

## 6. Restrictions Confirmation

- `exports/*.json` files were **not** modified.
- No data was imported into Firebase.
- Supabase records, Storage, and production configuration were **not** modified.
