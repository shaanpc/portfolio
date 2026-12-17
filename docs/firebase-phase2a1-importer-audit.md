# Firebase Migration – Phase 2A.1: Importer Safety Audit & Emulator Dry Run

**Branch:** `feature/firebase-migration` (`main` untouched)  
**Test Target:** Firebase Firestore Emulator (`127.0.0.1:8080`) with synthetic fixtures only  
**Production Safety Confirmation:** **Production Firestore and Supabase (database & Storage) were completely untouched.**

---

## 1. Importer Safety Findings (`scripts/migrate-supabase-to-firebase.mjs`)

1. **Deterministic Document IDs (All 6 Collections):**
   - `categories/{id}` (Supabase UUID)
   - `projects/{id}` (Supabase UUID)
   - `project_images/{id}` (Supabase UUID)
   - `cms_admins/{normalizedEmail}` (lowercase email)
   - `project_likes/{project_id}__{visitor_id}` (composite natural key)
   - `site_settings/{id}` (`"default"`)
   - Re-running the importer updates the exact same document paths and cannot create duplicate documents.
2. **Pre-Write Conflict Protection & Unrelated Document Preservation:**
   - Added `checkForConflicts(db, ops)` before any write batch commits. If a target document ID already exists with differing identity keys (e.g., a different `slug`), the importer aborts without writing unless `--force-overwrite` is explicitly passed.
   - Unrelated documents in Firestore whose IDs are not in the export are never modified or deleted.
3. **Batch Size & Payload Safety:**
   - `commitInBatches(db, ops)` enforces both `<= 400` operations per batch (under Firestore's `500` limit) and `<= 4 MiB` cumulative JSON payload per batch (under Firestore's `10 MiB` limit).
4. **Dry-Run Isolation:**
   - `--dry-run` validates the export directory, computes `likes_count` consistency warnings, and returns immediately **before** initializing Firestore (`writesPerformed: 0`).
5. **Post-Import Verification & `likes_count` Integrity:**
   - Verifies every imported document ID exists in Firestore via `db.getAll(...)` (`verifiedIdsByCollection`) alongside collection counts (`destinationCounts`).
   - Preserves source `projects.likes_count` verbatim without silently mutating it, while surfacing a non-destructive warning if `likes_count` differs from `project_likes` row count.
6. **Strict Emulator Guard:**
   - Added `--emulator-only` / `requireEmulator` flag in `initAdminFirestore()` that throws immediately if `FIRESTORE_EMULATOR_HOST` is unset, preventing accidental writes to production Firestore.

---

## 2. Bugs Fixed During Audit

- **Unconditional Overwrite Risk:** Previously, `migrate-supabase-to-firebase.mjs` overwrote any pre-existing document at a matching ID without checking identity fields (`slug`, `project_id`, `email`). Added `checkForConflicts()` + `--force-overwrite` guard.
- **Missing Payload Byte Limit & ID-Level Verification:** Added `4 MiB` batch byte cap alongside the `400`-op cap, and added `db.getAll(...)` per-ID existence verification alongside collection counts.

---

## 3. Emulator Test Scenarios & Results

Executed `npx firebase emulators:exec --only firestore --project shan-portfolio-1a396 "node scripts/test-firebase-importer-emulator.mjs"` (with `FIREBASE_PRIVATE_KEY` and `FIREBASE_CLIENT_EMAIL` unset):

- **Result:** **7 / 7 scenarios passed (`ALL_IMPORTER_AUDIT_TESTS_PASSED`, exit code `0`)**:
  1. **Dry-run with zero writes:** `writesPerformed: 0`, `projects` count remained `0`.
  2. **First import (all 6 collections):** `categories: 1`, `projects: 2`, `project_images: 2`, `cms_admins: 1`, `project_likes: 1`, `site_settings: 1`; `project_images` `project_status` synced (`draft` / `published`).
  3. **Second identical import (idempotency):** `verifiedIdsByCollection.projects: 2`, pre-existing `unrelated-doc` preserved (`destinationCounts.projects: 3`).
  4. **Interrupted import & recovery:** Pre-seeded partial subset (`1` category + `1` project), re-ran full import -> recovered `100%` of missing docs with zero duplicates.
  5. **Existing conflicting document:** Pre-seeded `projects/{id}` with differing `slug` -> importer threw `Conflicting existing Firestore document(s) detected` without overwriting.
  6. **Invalid foreign key:** `project_images` referencing missing `project_id` -> rejected by pre-import validation with `0` Firestore writes.
  7. **Empty collection (`project_likes: []`) & `likes_count` preservation:** Imported cleanly (`project_likes: 0`) while preserving `projects.likes_count = 1`.

- **TypeScript & Production Build:** `npm run build` (`tsc -b && vite build`) **passed (exit code `0`)**.

---

## 4. Remaining Risks

1. **Multi-Batch Partial Failure:** If a very large import fails mid-way between batch `N` and `N+1`, batch `N` remains committed; safe recovery relies on re-running the idempotent importer (which handles partial state cleanly, as verified in Scenario 4).
2. **Real Export Still Pending:** Validation and Emulator tests used synthetic fixtures; the real 6-table Supabase export (`exports/*.json`) still needs to be validated with `scripts/validate-supabase-export.mjs` once obtained.
