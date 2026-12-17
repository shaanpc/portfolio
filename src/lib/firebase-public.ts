import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  where,
  type Firestore,
} from "firebase/firestore";
import {
  getFirebaseDb,
  isFirebaseConfigured,
  isFirebaseEmulatorFlagSet,
} from "./firebase";
import {
  mapSupabaseRowToWork,
  mapSupabaseSettingsRow,
  type SiteSettings,
  type SupabaseProjectRow,
  type Work,
} from "./works";

export type PublicDataProvider = "supabase" | "firebase";

export interface PublicCategory {
  id: string;
  name: string;
  slug: string;
  display_order: number;
}

/**
 * Resolves the active public portfolio data provider.
 * Defaults to "supabase" for production safety. "firebase" is strictly
 * restricted to local development with the Firestore Emulator enabled.
 */
export function getPublicDataProvider(): PublicDataProvider {
  const raw = (import.meta.env?.VITE_PUBLIC_DATA_PROVIDER as string | undefined)
    ?.trim()
    .toLowerCase();

  if (!raw || raw === "supabase") {
    return "supabase";
  }

  if (raw !== "firebase") {
    throw new Error(
      `Unsupported VITE_PUBLIC_DATA_PROVIDER="${raw}". Expected "supabase" or "firebase".`,
    );
  }

  if (import.meta.env?.PROD && isFirebaseEmulatorFlagSet) {
    throw new Error(
      "Refusing to run: VITE_USE_FIREBASE_EMULATOR=true cannot be enabled in a production build.",
    );
  }

  if (!isFirebaseConfigured) {
    throw new Error(
      "Firebase public data provider requires VITE_FIREBASE_API_KEY, VITE_FIREBASE_PROJECT_ID, and VITE_FIREBASE_APP_ID.",
    );
  }

  return "firebase";
}

function resolveFirestoreDb(dbOverride?: Firestore): Firestore {
  if (dbOverride) return dbOverride;
  getPublicDataProvider();
  const db = getFirebaseDb();
  if (!db) {
    throw new Error("Firebase Firestore is not configured.");
  }
  return db;
}

function mapDocsToWorks(
  projectDocs: Record<string, unknown>[],
  categoriesById: Map<string, string>,
  imagesByProjectId: Map<
    string,
    { image_url: string; image_type: string; display_order: number }[]
  >,
): Work[] {
  return projectDocs.map((docData, idx) => {
    const projectId = String(docData.id ?? "");
    const categoryId =
      typeof docData.category_id === "string" ? docData.category_id : undefined;
    const categoryName =
      (categoryId ? categoriesById.get(categoryId) : undefined) ??
      (typeof docData.category_name === "string" ? docData.category_name : undefined) ??
      "Branding & Identity";

    const row: SupabaseProjectRow = {
      id: projectId,
      title: String(docData.title ?? "Untitled Project"),
      subtitle: (docData.subtitle as string | null | undefined) ?? null,
      slug: String(docData.slug ?? projectId),
      project_number: (docData.project_number as string | null | undefined) ?? null,
      year: (docData.year as string | null | undefined) ?? null,
      tools: (docData.tools as string | null | undefined) ?? null,
      client: (docData.client as string | null | undefined) ?? null,
      short_description: (docData.short_description as string | null | undefined) ?? null,
      detailed_description:
        (docData.detailed_description as string | null | undefined) ?? null,
      cover_image_url: String(docData.cover_image_url ?? ""),
      cover_position_x:
        typeof docData.cover_position_x === "number" ? docData.cover_position_x : null,
      cover_position_y:
        typeof docData.cover_position_y === "number" ? docData.cover_position_y : null,
      cover_zoom: typeof docData.cover_zoom === "number" ? docData.cover_zoom : null,
      cover_crop_metadata:
        (docData.cover_crop_metadata as SupabaseProjectRow["cover_crop_metadata"]) ?? null,
      behance_url: (docData.behance_url as string | null | undefined) ?? null,
      contra_url: (docData.contra_url as string | null | undefined) ?? null,
      content_blocks: docData.content_blocks ?? [],
      content_styles: docData.content_styles ?? null,
      status: docData.status === "draft" ? "draft" : "published",
      is_featured: Boolean(docData.is_featured),
      display_order: typeof docData.display_order === "number" ? docData.display_order : idx,
      likes_count: typeof docData.likes_count === "number" ? docData.likes_count : 0,
      created_at: (docData.created_at as string | null | undefined) ?? null,
      updated_at: (docData.updated_at as string | null | undefined) ?? null,
      categories: { name: categoryName },
      project_images: imagesByProjectId.get(projectId) ?? [],
    };

    return mapSupabaseRowToWork(row, idx);
  });
}

export async function fetchFirebasePublishedCategories(
  dbOverride?: Firestore,
): Promise<PublicCategory[]> {
  const db = resolveFirestoreDb(dbOverride);
  const q = query(collection(db, "categories"), orderBy("display_order", "asc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: String(data.id ?? d.id),
      name: String(data.name ?? ""),
      slug: String(data.slug ?? ""),
      display_order: typeof data.display_order === "number" ? data.display_order : 0,
    };
  });
}

export async function fetchFirebasePublishedWorks(
  dbOverride?: Firestore,
): Promise<Work[]> {
  const db = resolveFirestoreDb(dbOverride);
  const projectsQuery = query(
    collection(db, "projects"),
    where("status", "==", "published"),
    orderBy("display_order", "asc"),
    orderBy("created_at", "asc"),
  );

  const [projectsSnap, categories] = await Promise.all([
    getDocs(projectsQuery),
    fetchFirebasePublishedCategories(db),
  ]);

  const categoriesById = new Map(categories.map((c) => [c.id, c.name]));
  const projectDocs = projectsSnap.docs.map((d) => ({
    ...d.data(),
    id: String(d.data().id ?? d.id),
  }));

  return mapDocsToWorks(projectDocs, categoriesById, new Map());
}

export async function fetchFirebaseHomepageWorks(
  dbOverride?: Firestore,
): Promise<Work[]> {
  const db = resolveFirestoreDb(dbOverride);
  const featuredQuery = query(
    collection(db, "projects"),
    where("status", "==", "published"),
    where("is_featured", "==", true),
    orderBy("display_order", "asc"),
    orderBy("created_at", "asc"),
  );

  const [projectsSnap, categories] = await Promise.all([
    getDocs(featuredQuery),
    fetchFirebasePublishedCategories(db),
  ]);

  const categoriesById = new Map(categories.map((c) => [c.id, c.name]));
  const projectDocs = projectsSnap.docs.map((d) => ({
    ...d.data(),
    id: String(d.data().id ?? d.id),
  }));

  return mapDocsToWorks(projectDocs, categoriesById, new Map());
}

export async function fetchFirebasePublicSiteSettings(
  dbOverride?: Firestore,
): Promise<SiteSettings> {
  const db = resolveFirestoreDb(dbOverride);
  const snap = await getDoc(doc(db, "site_settings", "default"));
  if (!snap.exists()) {
    return mapSupabaseSettingsRow(undefined);
  }
  return mapSupabaseSettingsRow(snap.data() as Record<string, unknown>);
}
