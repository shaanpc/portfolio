import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Copy,
  Eye,
  FolderKanban,
  GripVertical,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Pencil,
  Plus,
  Search,
  Settings,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CmsLivePreview } from "@/components/cms/cms-live-preview";
import { CoverImageEditor } from "@/components/cms/cover-image-editor";
import { MultiImageManager } from "@/components/cms/multi-image-manager";
import {
  deleteProjectAdmin,
  fetchAllProjectsAdmin,
  fetchCmsMeta,
  getCmsSession,
  loginCms,
  logoutCms,
  migrateSeedWorksToSupabase,
  saveAllProjectsAdmin,
  saveCmsMeta,
  subscribeCmsAuthChange,
  upsertProjectAdmin,
  type CmsMeta,
  type CmsSession,
  type MigrationReport,
} from "@/lib/cms";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  createWorkSlug,
  DEFAULT_COVER_POSITION,
  DEFAULT_SITE_SETTINGS,
  type Work,
} from "@/lib/works";

export const Route = createFileRoute("/pcsha")({
  head: () => ({
    meta: [
      { title: "Studio CMS — Shan pc" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PcshaCmsPage,
});

type NavSection = "overview" | "projects" | "editor" | "categories" | "settings";

function createBlankProject(
  projects: Work[],
  defaultCategory: string,
  defaultPos = DEFAULT_COVER_POSITION,
): Work {
  const nextNum = String(projects.length + 1).padStart(2, "0");
  return {
    id: "",
    title: "",
    subtitle: "",
    category: defaultCategory,
    year: String(new Date().getFullYear()),
    medium: "",
    client: "",
    description: "",
    story: "",
    imageSrc: "",
    coverPosition: { ...defaultPos },
    previewImages: [],
    gallery: [],
    behanceUrl: "",
    contraUrl: "",
    featured: false,
    status: "draft",
    sortOrder: projects.length,
    projectNumber: nextNum,
  };
}

function PcshaCmsPage() {
  const queryClient = useQueryClient();

  const [session, setSession] = useState<CmsSession | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [section, setSection] = useState<NavSection>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [projects, setProjects] = useState<Work[]>([]);
  const [meta, setMeta] = useState<CmsMeta>({
    categories: [],
    settings: { ...DEFAULT_SITE_SETTINGS },
  });
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // All Projects filters
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState("All");
  const [filterStatus, setFilterStatus] = useState<"all" | "published" | "draft">("all");
  const [sortBy, setSortBy] = useState<"order" | "newest" | "oldest">("order");
  const dragProjectIdRef = useRef<string | null>(null);

  // Delete confirmation modal
  const [confirmDelete, setConfirmDelete] = useState<Work | null>(null);

  // Editor state
  const [editingOriginalId, setEditingOriginalId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Work>(() =>
    createBlankProject([], DEFAULT_SITE_SETTINGS.defaultCategory),
  );
  const [newCategoryInline, setNewCategoryInline] = useState("");
  const [savingProject, setSavingProject] = useState(false);
  const [previewModalWork, setPreviewModalWork] = useState<Work | null>(null);

  // Categories page state
  const [newCategoryName, setNewCategoryName] = useState("");

  // Migration state
  const [migrating, setMigrating] = useState(false);
  const [migrationReport, setMigrationReport] = useState<MigrationReport | null>(null);

  function showToast(type: "success" | "error", text: string) {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }

  async function loadCmsData() {
    setLoadingData(true);
    try {
      const [loadedProjects, loadedMeta] = await Promise.all([
        fetchAllProjectsAdmin(),
        fetchCmsMeta(),
      ]);
      setProjects(loadedProjects);
      setMeta(loadedMeta);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to load CMS data");
    } finally {
      setLoadingData(false);
    }
  }

  useEffect(() => {
    let active = true;
    getCmsSession()
      .then((s) => {
        if (!active) return;
        setSession(s);
        if (s.authenticated) {
          void loadCmsData();
        }
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });

    const unsub = subscribeCmsAuthChange(() => {
      if (!active) return;
      setSession((prev) => {
        if (prev?.authenticated) {
          setLoginError("Your session expired. Please sign in again.");
        }
        return { authenticated: false, mode: isSupabaseConfigured ? "supabase" : "local" };
      });
      setProjects([]);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const next = await loginCms({ email, password });
      setSession(next);
      setPassword("");
      await loadCmsData();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    await logoutCms();
    setSession({ authenticated: false, mode: isSupabaseConfigured ? "supabase" : "local" });
    setProjects([]);
  }

  function startCreateNew() {
    setEditingOriginalId(null);
    setDraft(
      createBlankProject(
        projects,
        meta.settings.defaultCategory,
        meta.settings.defaultCoverPosition,
      ),
    );
    setSection("editor");
    setMobileMenuOpen(false);
  }

  function startEditProject(work: Work) {
    setEditingOriginalId(work.id);
    setDraft({
      ...work,
      coverPosition: work.coverPosition ?? { ...meta.settings.defaultCoverPosition },
      previewImages: work.previewImages ?? [],
      gallery: work.gallery ?? [],
    });
    setSection("editor");
    setMobileMenuOpen(false);
  }

  async function handleSaveProject(targetStatus: "draft" | "published") {
    if (!draft.title.trim()) {
      showToast("error", "Project title is required.");
      return;
    }
    if (!draft.imageSrc.trim()) {
      showToast("error", "Please upload a main cover image.");
      return;
    }

    setSavingProject(true);
    try {
      const existingIds = new Set(
        projects.filter((p) => p.id !== editingOriginalId).map((p) => p.id),
      );
      const finalId =
        editingOriginalId ||
        draft.id.trim() ||
        createWorkSlug(draft.title, existingIds);

      const toSave: Work = {
        ...draft,
        id: finalId,
        status: targetStatus,
        projectNumber:
          draft.projectNumber ||
          String(
            editingOriginalId
              ? projects.findIndex((p) => p.id === editingOriginalId) + 1
              : projects.length + 1,
          ).padStart(2, "0"),
      };

      const nextList = await upsertProjectAdmin(toSave, projects);
      setProjects(nextList);
      setEditingOriginalId(finalId);
      setDraft(toSave);
      await queryClient.invalidateQueries({ queryKey: ["works"] });
      showToast(
        "success",
        targetStatus === "published"
          ? "Project published to live portfolio."
          : "Project saved as draft.",
      );
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to save project");
    } finally {
      setSavingProject(false);
    }
  }

  async function handleTogglePublish(work: Work) {
    const nextStatus = work.status === "draft" ? "published" : "draft";
    try {
      const nextList = await upsertProjectAdmin({ ...work, status: nextStatus }, projects);
      setProjects(nextList);
      await queryClient.invalidateQueries({ queryKey: ["works"] });
      showToast(
        "success",
        nextStatus === "published" ? `Published "${work.title}".` : `Moved "${work.title}" to drafts.`,
      );
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to update status");
    }
  }

  async function handleToggleFeatured(work: Work) {
    const nextFeatured = !work.featured;
    try {
      const nextList = await upsertProjectAdmin({ ...work, featured: nextFeatured }, projects);
      setProjects(nextList);
      await queryClient.invalidateQueries({ queryKey: ["works"] });
      showToast(
        "success",
        nextFeatured
          ? `Added "${work.title}" to Homepage.`
          : `Removed "${work.title}" from Homepage.`,
      );
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to update homepage visibility");
    }
  }

  async function handleDuplicateProject(work: Work) {
    const existingIds = new Set(projects.map((p) => p.id));
    const copyId = createWorkSlug(`${work.title} copy`, existingIds);
    const copy: Work = {
      ...work,
      id: copyId,
      title: `${work.title} (Copy)`,
      status: "draft",
      sortOrder: projects.length,
      projectNumber: String(projects.length + 1).padStart(2, "0"),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    try {
      const nextList = await upsertProjectAdmin(copy, projects);
      setProjects(nextList);
      await queryClient.invalidateQueries({ queryKey: ["works"] });
      showToast("success", `Duplicated "${work.title}" as draft.`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Duplicate failed");
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    try {
      const nextList = await deleteProjectAdmin(confirmDelete.id, projects);
      setProjects(nextList);
      if (editingOriginalId === confirmDelete.id) {
        setEditingOriginalId(null);
        setSection("projects");
      }
      await queryClient.invalidateQueries({ queryKey: ["works"] });
      showToast("success", `Deleted "${confirmDelete.title}".`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Delete failed");
    } finally {
      setConfirmDelete(null);
    }
  }

  async function handleDropReorder(targetId: string) {
    const sourceId = dragProjectIdRef.current;
    dragProjectIdRef.current = null;
    if (!sourceId || sourceId === targetId) return;
    const fromIdx = projects.findIndex((p) => p.id === sourceId);
    const toIdx = projects.findIndex((p) => p.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const reordered = [...projects];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    const renumbered = reordered.map((p, idx) => ({
      ...p,
      sortOrder: idx,
      projectNumber: meta.settings.autoNumbering
        ? String(idx + 1).padStart(2, "0")
        : p.projectNumber,
    }));
    setProjects(renumbered);
    try {
      await saveAllProjectsAdmin(renumbered);
      await queryClient.invalidateQueries({ queryKey: ["works"] });
      showToast("success", "Display order updated.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Reorder failed");
    }
  }

  async function handleAddCategory(nameRaw: string, selectInDraft = false) {
    const cleaned = nameRaw.trim();
    if (!cleaned) return;
    if (meta.categories.some((c) => c.toLowerCase() === cleaned.toLowerCase())) {
      if (selectInDraft) setDraft((d) => ({ ...d, category: cleaned }));
      setNewCategoryInline("");
      setNewCategoryName("");
      return;
    }
    const nextMeta: CmsMeta = {
      ...meta,
      categories: [...meta.categories, cleaned],
    };
    try {
      await saveCmsMeta(nextMeta);
      setMeta(nextMeta);
      if (selectInDraft) setDraft((d) => ({ ...d, category: cleaned }));
      setNewCategoryInline("");
      setNewCategoryName("");
      showToast("success", `Added category "${cleaned}".`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to add category");
    }
  }

  async function handleDeleteCategory(cat: string) {
    const inUse = projects.some((p) => p.category === cat);
    if (inUse) {
      showToast("error", `Cannot delete "${cat}" while projects use it.`);
      return;
    }
    const nextMeta: CmsMeta = {
      ...meta,
      categories: meta.categories.filter((c) => c !== cat),
    };
    try {
      await saveCmsMeta(nextMeta);
      setMeta(nextMeta);
      showToast("success", `Removed category "${cat}".`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to remove category");
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    try {
      await saveCmsMeta(meta);
      showToast("success", "Dashboard settings saved.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to save settings");
    }
  }

  const publishedCount = useMemo(
    () => projects.filter((p) => p.status !== "draft").length,
    [projects],
  );
  const draftCount = useMemo(
    () => projects.filter((p) => p.status === "draft").length,
    [projects],
  );

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (filterCategory !== "All" && p.category !== filterCategory) return false;
      if (filterStatus === "published" && p.status === "draft") return false;
      if (filterStatus === "draft" && p.status !== "draft") return false;
      if (q) {
        const hay = `${p.title} ${p.subtitle ?? ""} ${p.category} ${p.year ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "newest") {
      return [...list].sort((a, b) =>
        (b.updatedAt || b.year || "").localeCompare(a.updatedAt || a.year || ""),
      );
    }
    if (sortBy === "oldest") {
      return [...list].sort((a, b) =>
        (a.updatedAt || a.year || "").localeCompare(b.updatedAt || b.year || ""),
      );
    }
    return list;
  }, [projects, searchQuery, filterCategory, filterStatus, sortBy]);

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-50 text-sm text-neutral-500">
        Verifying session…
      </div>
    );
  }

  // Dedicated Protected Login Screen
  if (!session?.authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-50 px-6 py-12">
        <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-8 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.12)]">
          <div className="flex items-center gap-2.5 text-neutral-950">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-neutral-950 text-white">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h1 className="font-heading text-lg font-semibold leading-tight">
                Portfolio Studio CMS
              </h1>
              <p className="text-xs text-neutral-500">Private workspace · /pcsha</p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="mt-7 space-y-4">
            {isSupabaseConfigured && (
              <label className="block">
                <span className="text-xs font-medium text-neutral-700">Admin Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="shan@example.com"
                  className="mt-1.5 w-full rounded-lg border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-neutral-950 outline-none transition focus:border-neutral-950"
                />
              </label>
            )}

            <label className="block">
              <span className="text-xs font-medium text-neutral-700">Password</span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter studio password"
                className="mt-1.5 w-full rounded-lg border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-neutral-950 outline-none transition focus:border-neutral-950"
              />
            </label>

            {loginError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full rounded-lg bg-neutral-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50"
            >
              {loggingIn ? "Signing in…" : "Sign in to Dashboard"}
            </button>
          </form>

          <p className="mt-5 text-[11px] text-neutral-400">
            {isSupabaseConfigured
              ? "Protected by Supabase Authentication & Row Level Security."
              : "Local CMS mode active (set VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY for Vercel production)."}
          </p>
        </div>
      </div>
    );
  }

  const navItems: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "projects", label: "All Projects", icon: FolderKanban },
    { id: "editor", label: editingOriginalId ? "Edit Project" : "Add New Project", icon: Plus },
    { id: "categories", label: "Categories", icon: Tag },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const editorProjectNum =
    draft.projectNumber ||
    String(
      editingOriginalId
        ? projects.findIndex((p) => p.id === editingOriginalId) + 1
        : projects.length + 1,
    ).padStart(2, "0");

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-950 lg:flex">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.type === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-neutral-200 bg-neutral-950 text-white"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-950 text-xs font-semibold text-white">
            SP
          </div>
          <span className="font-heading text-sm font-semibold">Studio CMS</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label="Toggle dashboard menu"
          className="rounded-lg border border-neutral-200 p-2 text-neutral-700"
        >
          {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col justify-between border-r border-neutral-200 bg-white p-5 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div>
          <div className="flex items-center gap-3 px-2 pb-6">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-neutral-950 text-xs font-semibold text-white">
              SP
            </div>
            <div>
              <p className="font-heading text-sm font-semibold leading-tight">Shan pc CMS</p>
              <p className="text-[11px] text-neutral-500">
                {session.mode === "supabase" ? "Supabase Live" : "Local Studio"}
              </p>
            </div>
          </div>

          <nav aria-label="Dashboard navigation" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === "editor" && section !== "editor") {
                      startCreateNew();
                    } else {
                      setSection(item.id);
                      setMobileMenuOpen(false);
                    }
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
                    active
                      ? "bg-neutral-950 text-white"
                      : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t border-neutral-200 pt-4">
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="flex w-full items-center justify-between rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-50"
          >
            <span>View Public Site</span>
            <Eye className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-neutral-600 transition hover:bg-red-50 hover:text-red-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1 p-5 sm:p-8 lg:p-10">
        {loadingData ? (
          <div className="py-20 text-center text-sm text-neutral-500">Loading workspace…</div>
        ) : (
          <>
            {/* OVERVIEW */}
            {section === "overview" && (
              <div className="mx-auto max-w-5xl space-y-8">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="font-heading text-2xl font-semibold tracking-tight">
                      Overview
                    </h1>
                    <p className="mt-1 text-sm text-neutral-500">
                      Manage projects, drafts, categories, and cover framing.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={startCreateNew}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-4 py-2.5 text-xs font-medium text-white transition hover:bg-neutral-800"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add New Project</span>
                  </button>
                </div>

                {/* Stats */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { label: "Total Projects", value: projects.length },
                    { label: "Published", value: publishedCount },
                    { label: "Drafts", value: draftCount },
                    { label: "Categories", value: meta.categories.length },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-xl border border-neutral-200 bg-white p-5 shadow-xs"
                    >
                      <p className="text-xs font-medium text-neutral-500">{stat.label}</p>
                      <p className="mt-2 font-heading text-3xl font-semibold text-neutral-950">
                        {stat.value}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Recent Projects */}
                <div className="rounded-xl border border-neutral-200 bg-white shadow-xs">
                  <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
                    <h2 className="text-sm font-semibold text-neutral-950">Recent Projects</h2>
                    <button
                      type="button"
                      onClick={() => setSection("projects")}
                      className="text-xs font-medium text-neutral-600 hover:text-neutral-950"
                    >
                      View all →
                    </button>
                  </div>

                  <div className="divide-y divide-neutral-100">
                    {projects.slice(0, 6).map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <img
                            src={p.imageSrc}
                            alt={p.title}
                            className="h-11 w-14 shrink-0 rounded-lg border border-neutral-200 object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-neutral-950">
                              {p.title}
                            </p>
                            <p className="text-xs text-neutral-500">{p.category}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              p.status === "draft"
                                ? "bg-amber-50 text-amber-800"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {p.status === "draft" ? "Draft" : "Published"}
                          </span>
                          <span className="hidden text-xs text-neutral-400 sm:inline">
                            {p.updatedAt ? new Date(p.updatedAt).toLocaleDateString() : p.year || "—"}
                          </span>
                          <button
                            type="button"
                            onClick={() => startEditProject(p)}
                            className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Edit</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ALL PROJECTS */}
            {section === "projects" && (
              <div className="mx-auto max-w-6xl space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="font-heading text-2xl font-semibold tracking-tight">
                      All Projects ({filteredProjects.length})
                    </h1>
                    <p className="mt-1 text-sm text-neutral-500">
                      Drag rows to reorder, toggle publish status, duplicate, or edit.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={startCreateNew}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-4 py-2.5 text-xs font-medium text-white hover:bg-neutral-800"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add New Project</span>
                  </button>
                </div>

                {/* Filters */}
                <div className="grid gap-3 rounded-xl border border-neutral-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search projects…"
                      className="w-full rounded-lg border border-neutral-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-neutral-950"
                    />
                  </div>

                  <select
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value)}
                    className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs outline-none focus:border-neutral-950"
                  >
                    <option value="All">All Categories</option>
                    {meta.categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  <select
                    value={filterStatus}
                    onChange={(e) =>
                      setFilterStatus(e.target.value as "all" | "published" | "draft")
                    }
                    className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs outline-none focus:border-neutral-950"
                  >
                    <option value="all">All Statuses</option>
                    <option value="published">Published</option>
                    <option value="draft">Drafts</option>
                  </select>

                  <select
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(e.target.value as "order" | "newest" | "oldest")
                    }
                    className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs outline-none focus:border-neutral-950"
                  >
                    <option value="order">Custom Display Order</option>
                    <option value="newest">Newest First</option>
                    <option value="oldest">Oldest First</option>
                  </select>
                </div>

                {/* Project List */}
                <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xs">
                  <div className="divide-y divide-neutral-100">
                    {filteredProjects.map((p, idx) => (
                      <div
                        key={p.id}
                        draggable={sortBy === "order"}
                        onDragStart={() => {
                          dragProjectIdRef.current = p.id;
                        }}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (sortBy === "order") void handleDropReorder(p.id);
                        }}
                        className="flex flex-col gap-4 px-5 py-4 transition hover:bg-neutral-50/70 md:flex-row md:items-center md:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <span
                            title={sortBy === "order" ? "Drag to reorder" : undefined}
                            className="cursor-grab text-neutral-400"
                          >
                            <GripVertical className="h-4 w-4" />
                          </span>
                          <span className="w-7 font-mono text-xs text-neutral-400">
                            {p.projectNumber || String(idx + 1).padStart(2, "0")}
                          </span>
                          <img
                            src={p.imageSrc}
                            alt={p.title}
                            className="h-12 w-16 shrink-0 rounded-lg border border-neutral-200 object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-neutral-950">
                              {p.title}
                            </p>
                            <p className="text-xs text-neutral-500">
                              {p.category} {p.year ? `· ${p.year}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {p.featured && (
                            <span className="rounded-full bg-neutral-950 px-2.5 py-0.5 text-[11px] font-medium text-white">
                              Featured
                            </span>
                          )}

                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              p.status === "draft"
                                ? "bg-amber-50 text-amber-800"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {p.status === "draft" ? "Draft" : "Published"}
                          </span>

                          <button
                            type="button"
                            onClick={() => void handleToggleFeatured(p)}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                              p.featured
                                ? "border-neutral-950 bg-neutral-950 text-white hover:bg-neutral-800"
                                : "border-neutral-200 text-neutral-700 hover:bg-neutral-100"
                            }`}
                          >
                            {p.featured ? "On Homepage" : "Show on Home"}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleTogglePublish(p)}
                            className="rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
                          >
                            {p.status === "draft" ? "Publish" : "Unpublish"}
                          </button>

                          <button
                            type="button"
                            onClick={() => setPreviewModalWork(p)}
                            title="Preview"
                            className="rounded-lg border border-neutral-200 p-1.5 text-neutral-600 hover:bg-neutral-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleDuplicateProject(p)}
                            title="Duplicate"
                            className="rounded-lg border border-neutral-200 p-1.5 text-neutral-600 hover:bg-neutral-100"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => startEditProject(p)}
                            className="inline-flex items-center gap-1 rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setConfirmDelete(p)}
                            title="Delete"
                            className="rounded-lg border border-neutral-200 p-1.5 text-neutral-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ADD / EDIT PROJECT */}
            {section === "editor" && (
              <div className="mx-auto max-w-5xl space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="font-heading text-2xl font-semibold tracking-tight">
                      {editingOriginalId ? `Edit: ${draft.title || "Project"}` : "Add New Project"}
                    </h1>
                    <p className="mt-1 text-sm text-neutral-500">
                      Project #{editorProjectNum} ·{" "}
                      {draft.status === "published" ? "Published" : "Draft"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={savingProject}
                      onClick={() => void handleSaveProject("draft")}
                      className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-xs font-medium text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-50"
                    >
                      Save as Draft
                    </button>
                    <button
                      type="button"
                      disabled={savingProject}
                      onClick={() => void handleSaveProject("published")}
                      className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50"
                    >
                      {savingProject ? "Saving…" : "Publish Project"}
                    </button>
                  </div>
                </div>

                {/* Basic Information */}
                <div className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5">
                  <h2 className="text-sm font-semibold text-neutral-950">Basic Information</h2>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs font-medium text-neutral-700">Project Title *</span>
                      <input
                        type="text"
                        value={draft.title}
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                        placeholder="e.g. Horizon Brand Identity"
                        className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                      />
                    </label>

                    <label className="block">
                      <span className="text-xs font-medium text-neutral-700">Project Subtitle</span>
                      <input
                        type="text"
                        value={draft.subtitle ?? ""}
                        onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                        placeholder="e.g. Visual System & Packaging"
                        className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                      />
                    </label>

                    <div>
                      <span className="text-xs font-medium text-neutral-700">Category</span>
                      <select
                        value={draft.category}
                        onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-950"
                      >
                        {meta.categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                      <div className="mt-2 flex gap-2">
                        <input
                          type="text"
                          value={newCategoryInline}
                          onChange={(e) => setNewCategoryInline(e.target.value)}
                          placeholder="Add new category…"
                          className="flex-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs outline-none focus:border-neutral-950"
                        />
                        <button
                          type="button"
                          onClick={() => void handleAddCategory(newCategoryInline, true)}
                          className="rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium hover:bg-neutral-50"
                        >
                          Add
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="text-xs font-medium text-neutral-700">Year</span>
                        <input
                          type="text"
                          value={draft.year ?? ""}
                          onChange={(e) => setDraft({ ...draft, year: e.target.value })}
                          placeholder="2026"
                          className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                        />
                      </label>

                      <label className="block">
                        <span className="text-xs font-medium text-neutral-700">Project #</span>
                        <input
                          type="text"
                          value={editorProjectNum}
                          onChange={(e) => setDraft({ ...draft, projectNumber: e.target.value })}
                          className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 font-mono text-sm outline-none focus:border-neutral-950"
                        />
                      </label>
                    </div>

                    <label className="block">
                      <span className="text-xs font-medium text-neutral-700">Client</span>
                      <input
                        type="text"
                        value={draft.client ?? ""}
                        onChange={(e) => setDraft({ ...draft, client: e.target.value })}
                        placeholder="Client or Studio name"
                        className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                      />
                    </label>

                    <label className="block">
                      <span className="text-xs font-medium text-neutral-700">
                        Tools / Medium (separated by ·)
                      </span>
                      <input
                        type="text"
                        value={draft.medium ?? ""}
                        onChange={(e) => setDraft({ ...draft, medium: e.target.value })}
                        placeholder="Adobe Illustrator · Adobe Photoshop"
                        className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className="text-xs font-medium text-neutral-700">Short Description</span>
                    <textarea
                      rows={2}
                      value={draft.description ?? ""}
                      onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                      placeholder="Concise summary shown on the Home project card…"
                      className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-neutral-700">
                      Detailed Project Story
                    </span>
                    <textarea
                      rows={4}
                      value={draft.story ?? ""}
                      onChange={(e) => setDraft({ ...draft, story: e.target.value })}
                      placeholder="Full concept & process notes shown on the project detail page…"
                      className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                    />
                  </label>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs font-medium text-neutral-700">Behance URL</span>
                      <input
                        type="url"
                        value={draft.behanceUrl ?? ""}
                        onChange={(e) => setDraft({ ...draft, behanceUrl: e.target.value })}
                        placeholder="https://www.behance.net/gallery/..."
                        className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-neutral-700">Contra URL</span>
                      <input
                        type="url"
                        value={draft.contraUrl ?? ""}
                        onChange={(e) => setDraft({ ...draft, contraUrl: e.target.value })}
                        placeholder="https://contra.com/p/..."
                        className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                      />
                    </label>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-neutral-200 px-3.5 py-3 transition hover:bg-neutral-50">
                    <div>
                      <p className="text-xs font-medium text-neutral-900">Show on Homepage</p>
                      <p className="text-xs text-neutral-500">
                        Display this project in the homepage featured works section.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(draft.featured)}
                      onChange={(e) => setDraft({ ...draft, featured: e.target.checked })}
                      className="h-4 w-4 accent-neutral-950"
                    />
                  </label>
                </div>

                {/* A. Main Cover Image & Positioning */}
                <CoverImageEditor
                  imageSrc={draft.imageSrc}
                  position={draft.coverPosition ?? DEFAULT_COVER_POSITION}
                  onImageChange={(url) => setDraft((d) => ({ ...d, imageSrc: url }))}
                  onPositionChange={(pos) => setDraft((d) => ({ ...d, coverPosition: pos }))}
                />

                {/* B. Project Preview Images */}
                <MultiImageManager
                  title="B. Project Preview Thumbnails"
                  subtitle="Upload 3 preview thumbnails shown on the right panel of the Home Works card. Drag to reorder."
                  images={draft.previewImages ?? []}
                  folder="projects/previews"
                  onChange={(next) => setDraft((d) => ({ ...d, previewImages: next }))}
                  aspectClass="aspect-[16/10]"
                />

                {/* C. Detailed Project Gallery */}
                <MultiImageManager
                  title="C. Detailed Project Gallery"
                  subtitle="Upload high-resolution slides for the individual project detail page. Drag to reorder."
                  images={draft.gallery ?? []}
                  folder="projects/gallery"
                  onChange={(next) => setDraft((d) => ({ ...d, gallery: next }))}
                  aspectClass="aspect-[4/3]"
                />

                {/* Live Preview */}
                <CmsLivePreview work={draft} projectNumber={editorProjectNum} />
              </div>
            )}

            {/* CATEGORIES */}
            {section === "categories" && (
              <div className="mx-auto max-w-3xl space-y-6">
                <div>
                  <h1 className="font-heading text-2xl font-semibold tracking-tight">Categories</h1>
                  <p className="mt-1 text-sm text-neutral-500">
                    Manage portfolio disciplines available in the project editor and archive filters.
                  </p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAddCategory(newCategoryName);
                  }}
                  className="flex gap-3 rounded-xl border border-neutral-200 bg-white p-4"
                >
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="New category name…"
                    className="flex-1 rounded-lg border border-neutral-200 px-3.5 py-2 text-sm outline-none focus:border-neutral-950"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800"
                  >
                    Add Category
                  </button>
                </form>

                <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white">
                  {meta.categories.map((cat) => {
                    const count = projects.filter((p) => p.category === cat).length;
                    return (
                      <div key={cat} className="flex items-center justify-between px-5 py-3.5">
                        <div>
                          <p className="text-sm font-medium text-neutral-950">{cat}</p>
                          <p className="text-xs text-neutral-500">
                            {count} {count === 1 ? "project" : "projects"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCategory(cat)}
                          disabled={count > 0}
                          title={count > 0 ? "Reassign projects before deleting" : "Delete category"}
                          className="rounded-lg border border-neutral-200 p-2 text-neutral-500 transition hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* SETTINGS */}
            {section === "settings" && (
              <div className="mx-auto max-w-3xl space-y-6">
                <div>
                  <h1 className="font-heading text-2xl font-semibold tracking-tight">Settings</h1>
                  <p className="mt-1 text-sm text-neutral-500">
                    Configure owner profile, defaults, numbering, and account details.
                  </p>
                </div>

                <form
                  onSubmit={handleSaveSettings}
                  className="space-y-5 rounded-xl border border-neutral-200 bg-white p-6"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs font-medium text-neutral-700">Owner Name</span>
                      <input
                        type="text"
                        value={meta.settings.ownerName}
                        onChange={(e) =>
                          setMeta({
                            ...meta,
                            settings: { ...meta.settings, ownerName: e.target.value },
                          })
                        }
                        className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-neutral-700">Role</span>
                      <input
                        type="text"
                        value={meta.settings.ownerRole}
                        onChange={(e) =>
                          setMeta({
                            ...meta,
                            settings: { ...meta.settings, ownerRole: e.target.value },
                          })
                        }
                        className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-neutral-700">Location</span>
                      <input
                        type="text"
                        value={meta.settings.location}
                        onChange={(e) =>
                          setMeta({
                            ...meta,
                            settings: { ...meta.settings, location: e.target.value },
                          })
                        }
                        className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-neutral-700">
                        Default Category
                      </span>
                      <select
                        value={meta.settings.defaultCategory}
                        onChange={(e) =>
                          setMeta({
                            ...meta,
                            settings: { ...meta.settings, defaultCategory: e.target.value },
                          })
                        }
                        className="mt-1.5 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-950"
                      >
                        {meta.categories.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="space-y-3 border-t border-neutral-200 pt-4">
                    <label className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-neutral-900">
                          Auto-generate Project Numbers
                        </p>
                        <p className="text-xs text-neutral-500">
                          Automatically renumber 01, 02, 03… when projects are reordered.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={meta.settings.autoNumbering}
                        onChange={(e) =>
                          setMeta({
                            ...meta,
                            settings: { ...meta.settings, autoNumbering: e.target.checked },
                          })
                        }
                        className="h-4 w-4 accent-neutral-950"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-neutral-900">
                          Featured Visibility Only
                        </p>
                        <p className="text-xs text-neutral-500">
                          Show only projects marked featured in the Home showcase.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={meta.settings.showFeaturedOnly}
                        onChange={(e) =>
                          setMeta({
                            ...meta,
                            settings: { ...meta.settings, showFeaturedOnly: e.target.checked },
                          })
                        }
                        className="h-4 w-4 accent-neutral-950"
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between border-t border-neutral-200 pt-4">
                    <p className="text-xs text-neutral-500">
                      Signed in ({session.mode === "supabase" ? session.email : "Local Studio"})
                    </p>
                    <button
                      type="submit"
                      className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800"
                    >
                      Save Settings
                    </button>
                  </div>
                </form>

                {session.mode === "supabase" && (
                  <div className="space-y-4 rounded-xl border border-neutral-200 bg-white p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-semibold text-neutral-950">
                          Local Portfolio Migration (works.json)
                        </h2>
                        <p className="mt-1 text-xs text-neutral-500">
                          Idempotently migrate any missing projects from local works.json and upload
                          their cover, preview, and gallery images to Supabase Storage.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={migrating}
                        onClick={() => {
                          setMigrating(true);
                          void migrateSeedWorksToSupabase()
                            .then(async (report) => {
                              setMigrationReport(report);
                              await loadCmsData();
                              await queryClient.invalidateQueries({ queryKey: ["works"] });
                              showToast(
                                report.errors.length > 0 ? "error" : "success",
                                `Migration complete: ${report.projectsMigrated} migrated, ${report.projectsSkipped} skipped.`,
                              );
                            })
                            .catch((err) => {
                              showToast(
                                "error",
                                err instanceof Error ? err.message : "Migration failed",
                              );
                            })
                            .finally(() => setMigrating(false));
                        }}
                        className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-900 hover:bg-neutral-50 disabled:opacity-50"
                      >
                        {migrating ? "Migrating…" : "Run Migration"}
                      </button>
                    </div>

                    {migrationReport && (
                      <div className="space-y-1.5 rounded-lg border border-neutral-200 bg-neutral-50 p-3.5 text-xs text-neutral-700">
                        <p>
                          Projects migrated: <strong>{migrationReport.projectsMigrated}</strong> /{" "}
                          {migrationReport.totalSeedProjects} (skipped:{" "}
                          {migrationReport.projectsSkipped})
                        </p>
                        <p>
                          Images uploaded — Covers:{" "}
                          <strong>{migrationReport.coverImagesUploaded}</strong>, Previews:{" "}
                          <strong>{migrationReport.previewImagesUploaded}</strong>, Gallery:{" "}
                          <strong>{migrationReport.galleryImagesUploaded}</strong>
                        </p>
                        {migrationReport.failedAssets.length > 0 && (
                          <p className="text-red-600">
                            Failed assets: {migrationReport.failedAssets.join("; ")}
                          </p>
                        )}
                        {migrationReport.errors.length > 0 && (
                          <p className="text-red-600">
                            Errors: {migrationReport.errors.join("; ")}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl">
            <h3 className="font-heading text-lg font-semibold text-neutral-950">
              Delete Project?
            </h3>
            <p className="mt-2 text-sm text-neutral-600">
              Are you sure you want to permanently delete{" "}
              <span className="font-medium text-neutral-950">{confirmDelete.title}</span>?
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Preview Modal */}
      {previewModalWork && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-4xl rounded-2xl bg-neutral-50 p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between px-1">
              <span className="text-xs font-medium text-neutral-600">
                Preview: {previewModalWork.title}
              </span>
              <button
                type="button"
                onClick={() => setPreviewModalWork(null)}
                className="rounded-lg border border-neutral-200 bg-white p-1.5 text-neutral-600 hover:text-neutral-950"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <CmsLivePreview
              work={previewModalWork}
              projectNumber={previewModalWork.projectNumber || "01"}
            />
          </div>
        </div>
      )}
    </div>
  );
}
