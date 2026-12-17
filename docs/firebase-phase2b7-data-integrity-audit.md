# Phase 2B.7 – Firestore Data Integrity Audit

**Branch:** `feature/firebase-migration`  
**Audit Type:** Strictly Read-Only (No documents modified, deleted, or imported)  
**Target:** Local Firestore Emulator (`127.0.0.1:8080`) vs. `exports/*.json`

---

## 1. Collection Counts Comparison

| Collection | Source Export (`exports/*.json`) | Live Firestore Emulator | Difference |
| --- | --- | --- | --- |
| `categories` | `7` | `7` | `0` |
| `projects` | `13` | `13` | `0` |
| `project_images` | `47` | `47` | `0` |
| `cms_admins` | `1` | `1` | `0` |
| `project_likes` | `0` | `0` | `0` |
| `site_settings` | `1` | `1` | `0` |
| **Total** | **`69`** | **`69`** | **`0`** |

---

## 2. Original Source Project IDs & Slugs (`exports/projects.json`)

1. `0b08f465-4d9a-4724-9ba9-8a4d327d9657` | `traces` | `Traces`
2. `a72f9ef9-5578-4caa-9b1a-4a262b347c35` | `dyson-social-media-campaign` | `Dyson Supersonic`
3. `f02528eb-da92-4e95-b5cc-7fbc3edb9e2b` | `plug-packaging-design` | `Plug`
4. `61b0abd6-0820-42ef-80f1-32e496379840` | `philips-trimmer` | `Philips Trimmer`
5. `0928cab5-3b35-4b57-a96b-aa7ccee91cc4` | `aladin-manipulation` | `Aladin`
6. `3772b09c-4a91-4815-8062-375374c5afe3` | `max-builders-branding` | `Max Builders`
7. `d965f6fd-3dbe-4300-8ade-070d46292518` | `dot-to-dot-event-branding` | `Dot To Dot`
8. `8320ea4b-a6e2-4d69-bd13-1c74d17d0247` | `traditional-keralam-sweet-campaign` | `Thaen Mittai`
9. `814f7842-6572-454f-a20c-588d71fcbe8a` | `ratatouille-manipulation` | `Ratatouille Reimagined`
10. `f9d10fca-8d08-4fa1-95cc-c7bdb771957c` | `fevicol-social-media-ad` | `Fevicol`
11. `b02c19f5-ef4c-4428-bbd3-f70bd97fc98f` | `happydent-ad` | `Happydent`
12. `845f23f9-45dc-470a-a914-1d4262029184` | `art-portfolio` | `Art Portfolio`
13. `8607fc25-b3ff-4b2e-aeb5-937a09274d03` | `arabic-typography` | `arabic typography`

---

## 3. Live Firestore Emulator Project IDs & Slugs

All `13` documents in `projects` match the `13` source IDs, slugs, and titles 1:1:

1. `0928cab5-3b35-4b57-a96b-aa7ccee91cc4` | `aladin-manipulation` | `Aladin` (`published`)
2. `0b08f465-4d9a-4724-9ba9-8a4d327d9657` | `traces` | `Traces` (`published`)
3. `3772b09c-4a91-4815-8062-375374c5afe3` | `max-builders-branding` | `Max Builders` (`published`)
4. `61b0abd6-0820-42ef-80f1-32e496379840` | `philips-trimmer` | `Philips Trimmer` (`published`)
5. `814f7842-6572-454f-a20c-588d71fcbe8a` | `ratatouille-manipulation` | `Ratatouille Reimagined` (`published`)
6. `8320ea4b-a6e2-4d69-bd13-1c74d17d0247` | `traditional-keralam-sweet-campaign` | `Thaen Mittai` (`published`)
7. `845f23f9-45dc-470a-a914-1d4262029184` | `art-portfolio` | `Art Portfolio` (`published`)
8. `8607fc25-b3ff-4b2e-aeb5-937a09274d03` | `arabic-typography` | `arabic typography` (`published`)
9. `a72f9ef9-5578-4caa-9b1a-4a262b347c35` | `dyson-social-media-campaign` | `Dyson Supersonic` (`published`)
10. `b02c19f5-ef4c-4428-bbd3-f70bd97fc98f` | `happydent-ad` | `Happydent` (`published`)
11. `d965f6fd-3dbe-4300-8ade-070d46292518` | `dot-to-dot-event-branding` | `Dot To Dot` (`published`)
12. `f02528eb-da92-4e95-b5cc-7fbc3edb9e2b` | `plug-packaging-design` | `Plug` (`published`)
13. `f9d10fca-8d08-4fa1-95cc-c7bdb771957c` | `fevicol-social-media-ad` | `Fevicol` (`published`)

---

## 4. Explanation of the Earlier `projects: 14` Discrepancy

- In the initial Phase 2B.6 check, the Emulator held `14` projects because an interactive test project (`id: 50121080-ee33-4dbc-8a8b-256ec13e7ab4`, `slug: arabic-typography-2`, `title: common brand`) had been created manually through the `/pcsha` UI during local testing (`createWorkSlug` produced `arabic-typography-2` and `api/cms-projects.ts` assigned a new UUID).
- It was **not** a duplicate created by `migrate-supabase-to-firebase.mjs` and was **not** from `exports/projects.json`.
- After the Emulators were restarted cleanly at the end of Phase 2B.6 and seeded from `exports/`, the temporary UI test record is no longer present and the live Emulator matches `exports/` **1:1 (69/69 documents)**.

---

## 5. Integrity Checks

- **Duplicate slugs:** `0` (`DUP_SLUGS: []`).
- **Broken `category_id` references:** `0` (`BROKEN_CAT_REFS: 0`).
- **Cover URL & Behance URL mismatches vs. `exports/projects.json`:** `0` (`URL_MISMATCHES: 0`).
- **Phase 2B.6 CMS test project (`firebase-cms-verification-test`):** Confirmed deleted (`TEST_PROJECT_STILL_EXISTS: false`).

---

## 6. Recommended Next Action

Data integrity in the local Firestore Emulator is **100% verified (69/69 records, 0 discrepancies)**. You are ready to review the local site/CMS one last time and proceed to **Phase 3 (Production Firestore Import & Cutover)** when ready.
