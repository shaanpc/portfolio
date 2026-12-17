# Phase 3.2B – Deploy Firestore Security Rules and Indexes

**Branch:** `feature/firebase-migration`  
**Firebase Project:** `shan-portfolio-1a396` (`asia-south1`, `(default)` database)  
**Strict Restrictions Confirmed:** Only `firestore:rules` and `firestore:indexes` were deployed. No Vercel hosting, no data import, no production user creation, no billing changes, no ImageKit changes, no Supabase changes, and no application code changes were performed.

---

## 1. Pre-Deployment Checks

| Check | Command | Result |
| --- | --- | --- |
| Git branch | `git branch --show-current` | `feature/firebase-migration` |
| Firebase CLI auth | `npx firebase login:list` | `Logged in as shanpc8303@gmail.com` |
| Active project | `npx firebase use shan-portfolio-1a396` | `Now using project shan-portfolio-1a396` |
| Existing production indexes | `npx firebase firestore:indexes --project shan-portfolio-1a396` | `{"indexes": [], "fieldOverrides": []}` |
| Local `firestore.indexes.json` | JSON parse check | `4` composite indexes valid |

---

## 2. Deployment Command & Result

Command executed:
```powershell
npx firebase deploy --only firestore:rules,firestore:indexes --project shan-portfolio-1a396
```

Result (**Exit code `0`**):
- `firestore.rules` compiled successfully and released to `cloud.firestore`.
- `firestore.indexes.json` deployed successfully for `(default)` database.
- `+ Deploy complete!`

---

## 3. Post-Deployment Verification (`npx firebase firestore:indexes --project shan-portfolio-1a396`)

All `4` composite indexes are registered in production `(default)` database:

1. **`project_images`**: `project_status` (`ASCENDING`), `display_order` (`ASCENDING`), `__name__` (`ASCENDING`) (`SPARSE_ALL`)
2. **`projects`**: `display_order` (`ASCENDING`), `created_at` (`ASCENDING`), `__name__` (`ASCENDING`) (`SPARSE_ALL`)
3. **`projects`**: `status` (`ASCENDING`), `display_order` (`ASCENDING`), `created_at` (`ASCENDING`), `__name__` (`ASCENDING`) (`SPARSE_ALL`)
4. **`projects`**: `status` (`ASCENDING`), `is_featured` (`ASCENDING`), `display_order` (`ASCENDING`), `created_at` (`ASCENDING`), `__name__` (`ASCENDING`) (`SPARSE_ALL`)

**Build Status Note:** `firebase-tools` `firestore:indexes` outputs the registered index definitions without `indexId` or `CREATING`/`READY` state fields. Because the production `(default)` database currently has 0 documents, index builds typically finalize rapidly, but exact `READY` state should be confirmed in Firebase Console → Firestore Database → Indexes before running production queries.

---

## 4. Remaining Blockers Before Production Cutover

1. Confirm the 4 indexes show **Enabled / Ready** in Firebase Console.
2. Generate Service Account credentials (`FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`) for `shan-portfolio-1a396`.
3. Provision the production admin user (`shanpc8303@gmail.com`) and run `scripts/set-firebase-admin.mjs`.
4. Import the `69` verified records into production Firestore (`scripts/migrate-supabase-to-firebase.mjs --dir exports`) and configure Vercel environment variables.
