# Phase 3.3 – Production Firestore Import Dry Run

**Branch:** `feature/firebase-migration`  
**Firebase Project:** `shan-portfolio-1a396` (`asia-south1`, `(default)` database, `FIRESTORE_NATIVE`, `STANDARD`)  
**Safety Confirmation:** Dry-run only. Zero production Firestore writes, zero production users created, zero rules/indexes/Vercel/ImageKit/Supabase modifications.

---

## 1. Pre-Import Environment & Target Checks

| Check | Command | Result |
| --- | --- | --- |
| Firebase CLI auth | `npx firebase login:list` | `Logged in as shanpc8303@gmail.com` |
| Active project | `npx firebase use shan-portfolio-1a396` | `Now using project shan-portfolio-1a396` |
| Production Firestore DB | `npx firebase firestore:databases:get "(default)" --project shan-portfolio-1a396` | Exists in `asia-south1`, `FIRESTORE_NATIVE`, `STANDARD` |
| Emulator target check | `FIRESTORE_EMULATOR_HOST` unset | `hasEmulatorEnv: false` (targets production, not Emulator) |
| Service Account credentials | `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` | `hasClientEmail: false`, `hasPrivateKey: false` (**not yet set**) |

---

## 2. Export Validation & Dry-Run Results

### Export Validator (`node scripts/validate-supabase-export.mjs --dir exports`)
- `ok`: `true`
- `errors`: `[]`
- `maxDocumentBytes`: `3061` (`dot-to-dot-event-branding`, well under `1,048,576` bytes)
- `counts`:
  - `categories`: `7`
  - `projects`: `13`
  - `project_images`: `47`
  - `cms_admins`: `1`
  - `project_likes`: `0`
  - `site_settings`: `1`
  - **Total:** `69`
- `warnings`: `["Found 6 remaining supabase.co/storage URL reference(s) in export."]` (the 3 known missing oversized images in `traces` `content_blocks[1]`/`[3]`, `aladin-manipulation` `content_blocks[0]`, and their matching `project_images` rows, preserved unchanged).

### Production Importer Dry Run (`node scripts/migrate-supabase-to-firebase.mjs --dir exports --dry-run`)
```json
{
  "mode": "dry-run",
  "valid": true,
  "writesPerformed": 0,
  "wouldImport": {
    "categories": 7,
    "projects": 13,
    "project_images": 47,
    "cms_admins": 1,
    "project_likes": 0,
    "site_settings": 1
  },
  "maxDocumentBytes": 3061,
  "warnings": [
    "Found 6 remaining supabase.co/storage URL reference(s) in export."
  ]
}
```

---

## 3. Conflict Check, Deterministic IDs & Batch Limits

- **Deterministic IDs & Batch Limits (`scripts/migrate-supabase-to-firebase.mjs`):**
  - Uses deterministic document IDs (`categories/{id}`, `projects/{id}`, `project_images/{id}`, `cms_admins/{email}`, `site_settings/{id}`) and commits in batches capped at `400` operations and `4 MiB` payload.
- **Production Conflict Check Status:**
  - `migrate-supabase-to-firebase.mjs --dry-run` returns before initializing `firebase-admin/firestore` (`writesPerformed: 0`), and `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` are not yet set in the environment.
  - Therefore, a live read-only query against production Firestore could not be executed yet; when the real import runs with Service Account credentials, `checkForConflicts(db, ops)` automatically inspects all target document IDs before committing any batch.

---

## 4. Recommendation: **CONDITIONAL GO (Pending Service Account Credentials)**

- **Dry-run & data integrity:** **GO** — all `69` records are valid, deterministic, and within Firestore limits.
- **Pre-condition for Phase 3.4 (Real Production Import):** Configure `FIREBASE_PROJECT_ID=shan-portfolio-1a396`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` (from Firebase Console → Project Settings → Service Accounts) in your shell before running `node scripts/migrate-supabase-to-firebase.mjs --dir exports`.
