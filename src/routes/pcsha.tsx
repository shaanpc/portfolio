import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderKanban,
  GripVertical,
  LayoutDashboard,
  Link2,
  Lock,
  LogOut,
  Menu,
  Pencil,
  Plus,
  Search,
  Settings,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CmsLivePreview } from "@/components/cms/cms-live-preview";
import { CoverImageEditor } from "@/components/cms/cover-image-editor";
import { MultiImageManager } from "@/components/cms/multi-image-manager";
import { ProjectContentBuilder } from "@/components/cms/project-content-builder";
import { parseToolsValue, ToolsMultiSelect } from "@/components/cms/tools-multi-select";
import { ProjectCard } from "@/components/site/project-card";
import {
  deleteProjectAdmin,
  deleteResumePdf,
  fetchAllProjectsAdmin,
  fetchCmsMeta,
  getActiveCmsAuthMode,
  getCmsSession,
  loginCms,
  logoutCms,
  migrateSeedWorksToSupabase,
  saveAllProjectsAdmin,
  saveCmsMeta,
  subscribeCmsAuthChange,
  uploadResumePdf,
  upsertProjectAdmin,
  type CmsMeta,
  type CmsSession,
  type MigrationReport,
} from "@/lib/cms";
import { configuredAdminEmail } from "@/lib/supabase";
import {
  createWorkSlug,
  DEFAULT_COVER_POSITION,
  DEFAULT_PROJECT_STYLES,
  DEFAULT_SITE_SETTINGS,
  extractGalleryFromBlocks,
  resolveEmbedTarget,
  triggerResumeViewAndDownload,
  type ContentBlock,
  type ProfileLinksSettings,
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

type NavSection = "overview" | "projects" | "editor" | "categories" | "links" | "settings";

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

  const authMode = getActiveCmsAuthMode();
  const [session, setSession] = useState<CmsSession | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [email, setEmail] = useState(() =>
    authMode === "firebase" ? configuredAdminEmail || "shanpc8303@gmail.com" : "",
  );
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

  // Google Docs-style Autosave state & refs
  const [autosaveStatus, setAutosaveStatus] = useState<
    "idle" | "unsaved" | "saving" | "saved" | "error"
  >("idle");
  const [autosaveError, setAutosaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  const draftRef = useRef<Work>(draft);
  const projectsRef = useRef<Work[]>(projects);
  const editingIdRef = useRef<string | null>(editingOriginalId);
  const sectionRef = useRef<NavSection>(section);
  const lastSavedSnapshotRef = useRef<string>("");
  const saveSeqRef = useRef<number>(0);
  const inFlightSaveRef = useRef<boolean>(false);
  const queuedSaveRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const retryCountRef = useRef<number>(0);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);

  useEffect(() => {
    editingIdRef.current = editingOriginalId;
  }, [editingOriginalId]);

  useEffect(() => {
    sectionRef.current = section;
  }, [section]);

  // Categories page state
  const [newCategoryName, setNewCategoryName] = useState("");

  // Migration state
  const [migrating, setMigrating] = useState(false);
  const [migrationReport, setMigrationReport] = useState<MigrationReport | null>(null);

  // Profile & Links / Resume state
  const [savingLinks, setSavingLinks] = useState(false);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [resumeUploadProgress, setResumeUploadProgress] = useState(0);
  const [resumeDragOver, setResumeDragOver] = useState(false);
  const [resumeStatus, setResumeStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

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
      .catch((err) => {
        if (!active) return;
        setLoginError(
          err instanceof Error ? err.message : "CMS authentication configuration error.",
        );
        setSession({ authenticated: false, mode: authMode });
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
        return { authenticated: false, mode: authMode };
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
    setSession({ authenticated: false, mode: authMode });
    setProjects([]);
  }

  function clearAutosaveTimers() {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }

  function startCreateNew() {
    clearAutosaveTimers();
    const blank = createBlankProject(
      projects,
      meta.settings.defaultCategory,
      meta.settings.defaultCoverPosition,
    );
    setEditingOriginalId(null);
    editingIdRef.current = null;
    setDraft(blank);
    draftRef.current = blank;
    lastSavedSnapshotRef.current = JSON.stringify(blank);
    setAutosaveStatus("idle");
    setAutosaveError(null);
    setLastSavedAt(null);
    retryCountRef.current = 0;
    setSection("editor");
    setMobileMenuOpen(false);
  }

  function startEditProject(work: Work) {
    clearAutosaveTimers();
    const hydratedBlocks: ContentBlock[] =
      work.contentBlocks && work.contentBlocks.length > 0
        ? work.contentBlocks
        : (work.gallery ?? []).map((url, idx) => ({
            id: `legacy-${idx}-${work.id}`,
            type: "image",
            order: idx,
            imageUrl: url,
          }));
    const nextDraft: Work = {
      ...work,
      coverPosition: work.coverPosition ?? { ...meta.settings.defaultCoverPosition },
      previewImages: work.previewImages ?? [],
      gallery: work.gallery ?? [],
      contentBlocks: hydratedBlocks,
      contentStyles: work.contentStyles ?? { ...DEFAULT_PROJECT_STYLES },
    };
    setEditingOriginalId(work.id);
    editingIdRef.current = work.id;
    setDraft(nextDraft);
    draftRef.current = nextDraft;
    lastSavedSnapshotRef.current = JSON.stringify(nextDraft);
    setAutosaveStatus("saved");
    setAutosaveError(null);
    setLastSavedAt(work.updatedAt ? new Date(work.updatedAt) : null);
    retryCountRef.current = 0;
    setSection("editor");
    setMobileMenuOpen(false);
  }

  async function performAutosave() {
    if (sectionRef.current !== "editor") return;
    const currentDraft = draftRef.current;
    const hasMeaningfulContent =
      Boolean(currentDraft.title.trim()) ||
      Boolean(currentDraft.imageSrc.trim()) ||
      Boolean(currentDraft.description?.trim()) ||
      (currentDraft.contentBlocks?.length ?? 0) > 0;
    if (!hasMeaningfulContent) return;

    // Skip autosave if an embed URL is invalid/incomplete
    for (const block of currentDraft.contentBlocks ?? []) {
      if (
        (block.type === "media" ||
          block.type === "embed" ||
          block.type === "prototype" ||
          block.type === "three_d") &&
        block.embedUrl?.trim()
      ) {
        const check = resolveEmbedTarget(block.embedUrl, block.type);
        if (check.kind === "invalid") return;
      }
    }

    if (inFlightSaveRef.current) {
      queuedSaveRef.current = true;
      return;
    }

    inFlightSaveRef.current = true;
    const seqAtStart = saveSeqRef.current;
    setAutosaveStatus("saving");
    setAutosaveError(null);

    try {
      const currentProjects = projectsRef.current;
      const currentEditingId = editingIdRef.current;
      const existingIds = new Set(
        currentProjects.filter((p) => p.id !== currentEditingId).map((p) => p.id),
      );
      const finalId =
        currentEditingId ||
        currentDraft.id.trim() ||
        createWorkSlug(currentDraft.title.trim() || "untitled-draft", existingIds);

      const toSave: Work = {
        ...currentDraft,
        id: finalId,
        title: currentDraft.title.trim() || "Untitled Draft",
        status: currentDraft.status === "published" ? "published" : "draft",
        projectNumber:
          currentDraft.projectNumber ||
          String(
            currentEditingId
              ? currentProjects.findIndex((p) => p.id === currentEditingId) + 1
              : currentProjects.length + 1,
          ).padStart(2, "0"),
      };

      const nextList = await upsertProjectAdmin(toSave, currentProjects);
      setProjects(nextList);
      projectsRef.current = nextList;

      if (!currentEditingId) {
        setEditingOriginalId(finalId);
        editingIdRef.current = finalId;
        setDraft((prev) => (prev.id ? prev : { ...prev, id: finalId }));
      }

      lastSavedSnapshotRef.current = JSON.stringify({
        ...currentDraft,
        id: currentDraft.id || finalId,
      });
      setLastSavedAt(new Date());
      retryCountRef.current = 0;

      if (toSave.status === "published") {
        await queryClient.invalidateQueries({ queryKey: ["works"] });
      }

      if (saveSeqRef.current === seqAtStart) {
        setAutosaveStatus("saved");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Autosave failed";
      setAutosaveStatus("error");
      setAutosaveError(msg);
      if (retryCountRef.current < 2 && sectionRef.current === "editor") {
        retryCountRef.current += 1;
        retryTimerRef.current = window.setTimeout(() => {
          void performAutosave();
        }, 5000);
      }
    } finally {
      inFlightSaveRef.current = false;
      if (queuedSaveRef.current) {
        queuedSaveRef.current = false;
        void performAutosave();
      }
    }
  }

  useEffect(() => {
    if (section !== "editor") {
      clearAutosaveTimers();
      return;
    }
    const snapshot = JSON.stringify(draft);
    if (snapshot === lastSavedSnapshotRef.current) return;

    saveSeqRef.current += 1;
    setAutosaveStatus("unsaved");
    clearAutosaveTimers();
    debounceTimerRef.current = window.setTimeout(() => {
      void performAutosave();
    }, 1800);

    return () => {
      clearAutosaveTimers();
    };
  }, [draft, section]);

  useEffect(() => {
    const hasUnsaved =
      section === "editor" &&
      (autosaveStatus === "unsaved" ||
        autosaveStatus === "saving" ||
        autosaveStatus === "error");
    if (!hasUnsaved) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [section, autosaveStatus]);

  async function handleSaveProject(targetStatus: "draft" | "published") {
    if (!draft.title.trim()) {
      showToast("error", "Project title is required.");
      return;
    }
    if (!draft.imageSrc.trim()) {
      showToast("error", "Please upload a main cover image.");
      return;
    }

    for (const block of draft.contentBlocks ?? []) {
      if (
        (block.type === "media" ||
          block.type === "embed" ||
          block.type === "prototype" ||
          block.type === "three_d") &&
        block.embedUrl?.trim()
      ) {
        const check = resolveEmbedTarget(block.embedUrl, block.type);
        if (check.kind === "invalid") {
          showToast("error", `Invalid URL in ${block.type} block: ${check.reason}`);
          return;
        }
      }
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

      clearAutosaveTimers();
      const nextList = await upsertProjectAdmin(toSave, projects);
      const savedItem = nextList.find((item) => item.id === finalId) ?? toSave;
      setProjects(nextList);
      projectsRef.current = nextList;
      setEditingOriginalId(finalId);
      editingIdRef.current = finalId;
      setDraft(savedItem);
      draftRef.current = savedItem;
      lastSavedSnapshotRef.current = JSON.stringify(savedItem);
      setAutosaveStatus("saved");
      setAutosaveError(null);
      setLastSavedAt(new Date());
      await queryClient.invalidateQueries({ queryKey: ["works"] });
      showToast(
        "success",
        targetStatus === "published"
          ? "Project published to live portfolio."
          : "Project saved as draft.",
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save project";
      setAutosaveStatus("error");
      setAutosaveError(msg);
      showToast("error", msg);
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

  function validateProfileLinks(links: ProfileLinksSettings): string | null {
    const email = links.email.trim();
    if (email && !/^\S+@\S+\.\S+$/.test(email)) {
      return "Please enter a valid email address.";
    }

    const urlFields: { label: string; value: string }[] = [
      { label: "Behance URL", value: links.behance },
      { label: "Instagram URL", value: links.instagram },
      { label: "LinkedIn URL", value: links.linkedin },
      { label: "X (Twitter) URL", value: links.x },
      { label: "Contra URL", value: links.contra },
    ];

    for (const field of urlFields) {
      const v = field.value.trim();
      if (!v) continue;
      try {
        const parsed = new URL(v);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          return `${field.label} must start with http:// or https://.`;
        }
      } catch {
        return `Please enter a valid ${field.label}.`;
      }
    }

    const resumeUrl = links.resumeUrl.trim();
    if (
      resumeUrl &&
      !resumeUrl.startsWith("/") &&
      !resumeUrl.startsWith("data:") &&
      !/^https?:\/\//i.test(resumeUrl)
    ) {
      return "Resume Download URL must be a valid https:// URL or relative path starting with /.";
    }

    return null;
  }

  async function handleSaveLinks(e: React.FormEvent) {
    e.preventDefault();
    const validationErr = validateProfileLinks(meta.settings.links);
    if (validationErr) {
      showToast("error", validationErr);
      return;
    }

    setSavingLinks(true);
    try {
      const saved = await saveCmsMeta(meta);
      setMeta(saved);
      await queryClient.invalidateQueries({ queryKey: ["site-settings"] });
      showToast("success", "Profile & social links saved.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to save links");
    } finally {
      setSavingLinks(false);
    }
  }

  async function handleResumeFileChange(file: File | null) {
    if (!file) return;
    setUploadingResume(true);
    setResumeUploadProgress(5);
    setResumeStatus(null);
    try {
      const prevUrl = meta.settings.links.resumeUrl;
      const uploaded = await uploadResumePdf(file, (pct) => setResumeUploadProgress(pct));
      const nextMeta: CmsMeta = {
        ...meta,
        settings: {
          ...meta.settings,
          links: {
            ...meta.settings.links,
            resumeUrl: uploaded.url,
            resumeFilename: uploaded.filename,
            resumeUpdatedAt: uploaded.updatedAt,
          },
        },
      };
      const saved = await saveCmsMeta(nextMeta);
      setMeta(saved);
      if (
        prevUrl &&
        prevUrl.split("?")[0] !== uploaded.url.split("?")[0]
      ) {
        await deleteResumePdf(prevUrl);
      }
      await queryClient.invalidateQueries({ queryKey: ["site-settings"] });
      const msg = `Uploaded resume "${uploaded.filename}".`;
      setResumeStatus({ type: "success", text: msg });
      showToast("success", msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Resume upload failed";
      setResumeStatus({ type: "error", text: msg });
      showToast("error", msg);
    } finally {
      setUploadingResume(false);
      setResumeUploadProgress(0);
    }
  }

  async function handleRemoveResume() {
    const prevUrl = meta.settings.links.resumeUrl;
    setUploadingResume(true);
    setResumeStatus(null);
    try {
      const nextMeta: CmsMeta = {
        ...meta,
        settings: {
          ...meta.settings,
          links: {
            ...meta.settings.links,
            resumeUrl: "/resume.pdf",
            resumeFilename: "Shan-Mohammed-PC-Resume.pdf",
            resumeUpdatedAt: null,
          },
        },
      };
      const saved = await saveCmsMeta(nextMeta);
      setMeta(saved);
      if (prevUrl) {
        await deleteResumePdf(prevUrl);
      }
      await queryClient.invalidateQueries({ queryKey: ["site-settings"] });
      const msg = "Uploaded resume removed. Reverted to default /resume.pdf fallback.";
      setResumeStatus({ type: "success", text: msg });
      showToast("success", msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to remove resume";
      setResumeStatus({ type: "error", text: msg });
      showToast("error", msg);
    } finally {
      setUploadingResume(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    try {
      const saved = await saveCmsMeta(meta);
      setMeta(saved);
      await queryClient.invalidateQueries({ queryKey: ["site-settings"] });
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
            {(authMode === "firebase" || authMode === "supabase") && (
              <label className="block">
                <span className="text-xs font-medium text-neutral-700">Admin Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="shanpc8303@gmail.com"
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
            {authMode === "firebase"
              ? "Protected by Firebase Authentication & Firestore Admin Allowlist."
              : authMode === "supabase"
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
    { id: "links", label: "Profile & Links", icon: Link2 },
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
    <div className="min-h-screen w-full overflow-x-clip bg-neutral-50 text-neutral-950 lg:flex">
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
        className={`fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col justify-between border-r border-neutral-200 bg-white p-6 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div>
          <div className="flex items-center gap-3 px-2 pb-7">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-950 text-sm font-semibold text-white">
              SP
            </div>
            <div>
              <p className="font-heading text-base font-semibold leading-tight">Shan pc CMS</p>
              <p className="text-xs text-neutral-500">
                {session.mode === "firebase"
                  ? "Firebase Live"
                  : session.mode === "supabase"
                    ? "Supabase Live"
                    : "Local Studio"}
              </p>
            </div>
          </div>

          <nav aria-label="Dashboard navigation" className="space-y-1.5">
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
                  className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-[15px] font-medium transition ${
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
      <main
        className={`min-w-0 flex-1 px-5 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-9 xl:px-12 ${
          section === "editor" ? "bg-white" : ""
        }`}
      >
        {loadingData ? (
          <div className="py-24 text-center text-base text-neutral-500">Loading workspace…</div>
        ) : (
          <>
            {/* OVERVIEW */}
            {section === "overview" && (
              <div className="w-full space-y-8">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="font-heading text-3xl font-semibold tracking-tight">
                      Overview
                    </h1>
                    <p className="mt-1.5 text-base text-neutral-500">
                      Manage projects, drafts, categories, and cover framing.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={startCreateNew}
                    className="inline-flex items-center gap-2 rounded-lg bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add New Project</span>
                  </button>
                </div>

                {/* Stats */}
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { label: "Total Projects", value: projects.length },
                    { label: "Published", value: publishedCount },
                    { label: "Drafts", value: draftCount },
                    { label: "Categories", value: meta.categories.length },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-xl border border-neutral-200 bg-white p-6 shadow-xs"
                    >
                      <p className="text-sm font-medium text-neutral-500">{stat.label}</p>
                      <p className="mt-2 font-heading text-4xl font-semibold text-neutral-950">
                        {stat.value}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Recent Projects */}
                <div className="rounded-xl border border-neutral-200 bg-white shadow-xs">
                  <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
                    <h2 className="text-base font-semibold text-neutral-950">Recent Projects</h2>
                    <button
                      type="button"
                      onClick={() => setSection("projects")}
                      className="text-sm font-medium text-neutral-600 hover:text-neutral-950"
                    >
                      View all →
                    </button>
                  </div>

                  <div className="divide-y divide-neutral-100">
                    {projects.slice(0, 6).map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                      >
                        <div className="flex min-w-0 items-center gap-4">
                          <img
                            src={p.imageSrc}
                            alt={p.title}
                            className="h-14 w-20 shrink-0 rounded-lg border border-neutral-200 object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-base font-medium text-neutral-950">
                              {p.title}
                            </p>
                            <p className="text-sm text-neutral-500">{p.category}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-medium ${
                              p.status === "draft"
                                ? "bg-amber-50 text-amber-800"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {p.status === "draft" ? "Draft" : "Published"}
                          </span>
                          <span className="hidden text-sm text-neutral-400 sm:inline">
                            {p.updatedAt ? new Date(p.updatedAt).toLocaleDateString() : p.year || "—"}
                          </span>
                          <button
                            type="button"
                            onClick={() => startEditProject(p)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3.5 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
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
              <div className="w-full space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="font-heading text-3xl font-semibold tracking-tight">
                      All Projects ({filteredProjects.length})
                    </h1>
                    <p className="mt-1.5 text-base text-neutral-500">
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
              <div className="w-full space-y-7">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="font-heading text-3xl font-semibold tracking-tight">
                      {editingOriginalId ? `Edit: ${draft.title || "Project"}` : "Add New Project"}
                    </h1>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-neutral-500">
                      <span>
                        Project #{editorProjectNum} ·{" "}
                        {draft.status === "published" ? "Published" : "Draft"}
                      </span>
                      {autosaveStatus !== "idle" && (
                        <span className="inline-flex items-center gap-1.5 text-xs">
                          <span aria-hidden="true">·</span>
                          {autosaveStatus === "saving" && (
                            <span className="font-medium text-neutral-700">Saving…</span>
                          )}
                          {autosaveStatus === "unsaved" && (
                            <span className="text-amber-700">Unsaved changes</span>
                          )}
                          {autosaveStatus === "saved" && (
                            <span className="text-emerald-700">
                              All changes saved
                              {lastSavedAt
                                ? ` · Last saved at ${lastSavedAt.toLocaleTimeString([], {
                                    hour: "numeric",
                                    minute: "2-digit",
                                  })}`
                                : ""}
                            </span>
                          )}
                          {autosaveStatus === "error" && (
                            <span className="inline-flex items-center gap-1.5 text-red-600">
                              <span>Save failed{autosaveError ? ` (${autosaveError})` : ""}</span>
                              <button
                                type="button"
                                onClick={() => void performAutosave()}
                                className="underline hover:text-red-800"
                              >
                                Retry
                              </button>
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setPreviewModalWork(draft)}
                      className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50"
                    >
                      <Eye className="h-4 w-4" />
                      <span>Preview Project</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingProject}
                      onClick={() => void handleSaveProject("draft")}
                      className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-50"
                    >
                      Save as Draft
                    </button>
                    <button
                      type="button"
                      disabled={savingProject}
                      onClick={() => void handleSaveProject("published")}
                      className="rounded-lg bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50"
                    >
                      {savingProject ? "Saving…" : "Publish Project"}
                    </button>
                  </div>
                </div>

                {/* Basic Information */}
                <div className="space-y-5 border-t border-neutral-200 pt-7">
                  <h2 className="text-base font-semibold text-neutral-950">Basic Information</h2>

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

                    <div className="block">
                      <span className="text-xs font-medium text-neutral-700">
                        Tools / Medium
                      </span>
                      <ToolsMultiSelect
                        value={draft.medium ?? ""}
                        onChange={(nextMedium) => setDraft({ ...draft, medium: nextMedium })}
                        savedCustomTools={projects.flatMap((p) => parseToolsValue(p.medium ?? ""))}
                      />
                    </div>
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

                  <div className="space-y-3 rounded-lg border border-neutral-200 bg-neutral-50/60 p-3.5">
                    <div>
                      <p className="text-xs font-semibold text-neutral-900">
                        SEO &amp; Social Sharing (Optional)
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        Leave blank to automatically generate from title, description, and cover image.
                      </p>
                    </div>
                    <label className="block">
                      <span className="text-xs font-medium text-neutral-700">SEO Title</span>
                      <input
                        type="text"
                        value={draft.seoTitle ?? ""}
                        onChange={(e) => setDraft({ ...draft, seoTitle: e.target.value })}
                        placeholder={`${draft.title || "Project Title"} — ${draft.category || "Design"} | Shan Mohammed PC`}
                        className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-neutral-950"
                      />
                    </label>
                    <label className="block">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-neutral-700">
                          SEO Meta Description
                        </span>
                        <span className="font-mono text-[10px] text-neutral-400">
                          {(draft.seoDescription ?? "").trim().length}/160
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        value={draft.seoDescription ?? ""}
                        onChange={(e) => setDraft({ ...draft, seoDescription: e.target.value })}
                        placeholder="Concise 140–160 character summary for search engines and link previews..."
                        className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-neutral-950"
                      />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block">
                        <span className="text-xs font-medium text-neutral-700">
                          Social Sharing Image (OG Image)
                        </span>
                        <input
                          type="text"
                          value={draft.seoImage ?? ""}
                          onChange={(e) => setDraft({ ...draft, seoImage: e.target.value })}
                          placeholder="Defaults to project cover image"
                          className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-neutral-950"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-medium text-neutral-700">
                          Cover Image Alt Text
                        </span>
                        <input
                          type="text"
                          value={draft.coverAlt ?? ""}
                          onChange={(e) => setDraft({ ...draft, coverAlt: e.target.value })}
                          placeholder={`${draft.title || "Project"} — ${draft.category || "Design"}`}
                          className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-neutral-950"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* A. Main Cover Image & Positioning */}
                <CoverImageEditor
                  work={draft}
                  imageSrc={draft.imageSrc}
                  position={draft.coverPosition ?? DEFAULT_COVER_POSITION}
                  onImageChange={(url) => setDraft((d) => ({ ...d, imageSrc: url }))}
                  onPositionChange={(pos) => setDraft((d) => ({ ...d, coverPosition: pos }))}
                  onTitleChange={(title) => setDraft((d) => ({ ...d, title }))}
                  onSubtitleChange={(subtitle) => setDraft((d) => ({ ...d, subtitle }))}
                />

                {session.mode !== "firebase" && (
                  <>
                    {/* B. Project Preview Images */}
                    <MultiImageManager
                      title="B. Project Preview Thumbnails"
                      subtitle="Upload 3 preview thumbnails shown on the right panel of the Home Works card. Drag to reorder."
                      images={draft.previewImages ?? []}
                      folder="projects/previews"
                      onChange={(next) => setDraft((d) => ({ ...d, previewImages: next }))}
                      aspectClass="aspect-[16/10]"
                    />

                    {/* C. Behance-style Project Content Builder */}
                    <ProjectContentBuilder
                      blocks={draft.contentBlocks ?? []}
                      onChange={(nextBlocks) =>
                        setDraft((d) => ({
                          ...d,
                          contentBlocks: nextBlocks,
                          gallery: extractGalleryFromBlocks(nextBlocks),
                        }))
                      }
                      styles={draft.contentStyles ?? DEFAULT_PROJECT_STYLES}
                      onStylesChange={(nextStyles) =>
                        setDraft((d) => ({ ...d, contentStyles: nextStyles }))
                      }
                      featured={Boolean(draft.featured)}
                      onFeaturedChange={(f) => setDraft((d) => ({ ...d, featured: f }))}
                      status={draft.status}
                    />
                  </>
                )}

                {/* Live Preview */}
                <CmsLivePreview work={draft} projectNumber={editorProjectNum} />
              </div>
            )}

            {/* CATEGORIES */}
            {section === "categories" && (
              <div className="w-full space-y-6">
                <div>
                  <h1 className="font-heading text-3xl font-semibold tracking-tight">Categories</h1>
                  <p className="mt-1.5 text-base text-neutral-500">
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

            {/* PROFILE & LINKS */}
            {section === "links" && (
              <div className="w-full space-y-7">
                <div>
                  <h1 className="font-heading text-3xl font-semibold tracking-tight">
                    Profile &amp; Links
                  </h1>
                  <p className="mt-1.5 text-base text-neutral-500">
                    Manage your public contact links, social profiles, and downloadable resume PDF.
                  </p>
                </div>

                {/* A. Social & Contact Links */}
                <form
                  onSubmit={handleSaveLinks}
                  className="space-y-5 rounded-xl border border-neutral-200 bg-white p-6"
                >
                  <div>
                    <h2 className="text-sm font-semibold text-neutral-950">
                      A. Social &amp; Contact Links
                    </h2>
                    <p className="mt-0.5 text-xs text-neutral-500">
                      Leave any optional field blank to hide that icon or link on the public website.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    {(
                      [
                        {
                          key: "email",
                          label: "Email Address",
                          type: "email",
                          placeholder: "connectshanpc@gmail.com",
                          testHref: meta.settings.links.email.trim()
                            ? `mailto:${meta.settings.links.email.trim()}`
                            : null,
                        },
                        {
                          key: "behance",
                          label: "Behance URL",
                          type: "url",
                          placeholder: "https://www.behance.net/...",
                          testHref: meta.settings.links.behance.trim() || null,
                        },
                        {
                          key: "instagram",
                          label: "Instagram URL",
                          type: "url",
                          placeholder: "https://www.instagram.com/...",
                          testHref: meta.settings.links.instagram.trim() || null,
                        },
                        {
                          key: "linkedin",
                          label: "LinkedIn URL",
                          type: "url",
                          placeholder: "https://www.linkedin.com/in/...",
                          testHref: meta.settings.links.linkedin.trim() || null,
                        },
                        {
                          key: "x",
                          label: "X (Twitter) URL",
                          type: "url",
                          placeholder: "https://x.com/...",
                          testHref: meta.settings.links.x.trim() || null,
                        },
                        {
                          key: "contra",
                          label: "Contra URL",
                          type: "url",
                          placeholder: "https://contra.com/...",
                          testHref: meta.settings.links.contra.trim() || null,
                        },
                      ] as const
                    ).map((field) => (
                      <div key={field.key} className="block">
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor={`profile-link-${field.key}`}
                            className="text-xs font-medium text-neutral-700"
                          >
                            {field.label}
                          </label>
                          {field.testHref && (
                            <a
                              href={field.testHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-500 hover:text-neutral-950"
                            >
                              <span>Test</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                        <input
                          id={`profile-link-${field.key}`}
                          type={field.type}
                          value={meta.settings.links[field.key]}
                          onChange={(e) =>
                            setMeta({
                              ...meta,
                              settings: {
                                ...meta.settings,
                                links: {
                                  ...meta.settings.links,
                                  [field.key]: e.target.value,
                                },
                              },
                            })
                          }
                          placeholder={field.placeholder}
                          className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-end border-t border-neutral-200 pt-4">
                    <button
                      type="submit"
                      disabled={savingLinks}
                      className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
                    >
                      {savingLinks ? "Saving…" : "Save Links"}
                    </button>
                  </div>
                </form>

                {/* B. Resume PDF Upload */}
                <div className="space-y-5 rounded-xl border border-neutral-200 bg-white p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-neutral-950">
                        B. Resume PDF Upload
                      </h2>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        Upload or replace your resume PDF (PDF only, max 10 MB). Stored in Supabase
                        Storage and served automatically on the public Resume button.
                      </p>
                    </div>

                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800">
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {uploadingResume
                          ? "Uploading…"
                          : meta.settings.links.resumeUpdatedAt
                            ? "Replace Resume PDF"
                            : "Upload Resume PDF"}
                      </span>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        disabled={uploadingResume}
                        onChange={(e) => {
                          const file = e.target.files?.[0] ?? null;
                          e.target.value = "";
                          void handleResumeFileChange(file);
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {/* Drag and drop zone */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!uploadingResume) setResumeDragOver(true);
                    }}
                    onDragLeave={() => setResumeDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setResumeDragOver(false);
                      if (uploadingResume) return;
                      const file = e.dataTransfer.files?.[0] ?? null;
                      void handleResumeFileChange(file);
                    }}
                    className={`rounded-lg border border-dashed px-4 py-6 text-center transition ${
                      resumeDragOver
                        ? "border-neutral-950 bg-neutral-100"
                        : "border-neutral-300 bg-neutral-50/70"
                    }`}
                  >
                    <p className="text-xs font-medium text-neutral-700">
                      Drag and drop your resume PDF here, or click{" "}
                      <span className="underline">Upload / Replace Resume PDF</span> above.
                    </p>
                    <p className="mt-1 text-[11px] text-neutral-400">
                      Accepted format: PDF · Max size: 10 MB
                    </p>
                  </div>

                  {uploadingResume && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-neutral-600">
                        <span>Uploading resume PDF…</span>
                        <span>{resumeUploadProgress}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
                        <div
                          className="h-full bg-neutral-950 transition-all duration-200"
                          style={{ width: `${resumeUploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {resumeStatus && (
                    <div
                      className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                        resumeStatus.type === "error"
                          ? "border-red-200 bg-red-50 text-red-700"
                          : "border-emerald-200 bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {resumeStatus.text}
                    </div>
                  )}

                  <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700">
                          <FileText className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-neutral-950">
                            {meta.settings.links.resumeFilename || "Shan-Mohammed-PC-Resume.pdf"}
                          </p>
                          <p className="text-xs text-neutral-500">
                            {meta.settings.links.resumeUpdatedAt
                              ? `Uploaded ${new Date(meta.settings.links.resumeUpdatedAt).toLocaleString()}`
                              : "Using default fallback (/resume.pdf)"}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={meta.settings.links.resumeUrl || "/resume.pdf"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Preview / Test</span>
                        </a>

                        <button
                          type="button"
                          onClick={() =>
                            triggerResumeViewAndDownload(
                              meta.settings.links.resumeUrl || "/resume.pdf",
                              "Shan-Mohammed-PC-Resume.pdf",
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download</span>
                        </button>

                        {meta.settings.links.resumeUpdatedAt && (
                          <button
                            type="button"
                            disabled={uploadingResume}
                            onClick={() => void handleRemoveResume()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:border-red-200 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SETTINGS */}
            {section === "settings" && (
              <div className="w-full space-y-7">
                <div>
                  <h1 className="font-heading text-3xl font-semibold tracking-tight">Settings</h1>
                  <p className="mt-1.5 text-base text-neutral-500">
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

                  {/* About Section Background Animation & Collage Photos */}
                  <div className="space-y-5 border-t border-neutral-200 pt-5">
                    <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-50/70 p-4">
                      <label className="flex items-center justify-between gap-4">
                        <div>
                          <span className="text-xs font-semibold text-neutral-900">
                            About Background Animation
                          </span>
                          <p className="text-xs text-neutral-500">
                            Enable or disable the moving photo collage behind the About section.
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={meta.settings.aboutBackgroundAnimation?.enabled ?? true}
                          onChange={(e) =>
                            setMeta((prev) => ({
                              ...prev,
                              settings: {
                                ...prev.settings,
                                aboutBackgroundAnimation: {
                                  ...(prev.settings.aboutBackgroundAnimation ?? {
                                    enabled: true,
                                    style: "curved",
                                  }),
                                  enabled: e.target.checked,
                                },
                              },
                            }))
                          }
                          className="h-4 w-4 accent-neutral-950"
                        />
                      </label>

                      {(meta.settings.aboutBackgroundAnimation?.enabled ?? true) && (
                        <div className="border-t border-neutral-200 pt-3">
                          <span className="text-xs font-medium text-neutral-700">
                            Animation Style
                          </span>
                          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {(
                              [
                                {
                                  value: "curved",
                                  label: "Curved Panoramic",
                                  hint: "3D curved cinema wall moving left & right",
                                },
                                {
                                  value: "flat",
                                  label: "Flat Marquee",
                                  hint: "Clean horizontal rows moving left & right",
                                },
                              ] as const
                            ).map((opt) => {
                              const currentStyle =
                                meta.settings.aboutBackgroundAnimation?.style ?? "curved";
                              const active = currentStyle === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() =>
                                    setMeta((prev) => ({
                                      ...prev,
                                      settings: {
                                        ...prev.settings,
                                        aboutBackgroundAnimation: {
                                          enabled:
                                            prev.settings.aboutBackgroundAnimation?.enabled ?? true,
                                          style: opt.value,
                                        },
                                      },
                                    }))
                                  }
                                  className={`rounded-lg border px-3 py-2 text-left transition ${
                                    active
                                      ? "border-neutral-950 bg-neutral-950 text-white"
                                      : "border-neutral-200 bg-white text-neutral-800 hover:border-neutral-400"
                                  }`}
                                >
                                  <p className="text-xs font-medium">{opt.label}</p>
                                  <p
                                    className={`mt-0.5 text-[11px] ${
                                      active ? "text-white/75" : "text-neutral-500"
                                    }`}
                                  >
                                    {opt.hint}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    <MultiImageManager
                      title="About Section Background Photos"
                      subtitle="Upload photos for the moving left/right collage background behind the About card. Drag to reorder, then click Save Settings."
                      images={meta.settings.aboutGalleryImages ?? []}
                      folder="projects/gallery"
                      onChange={(nextImages) =>
                        setMeta((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, aboutGalleryImages: nextImages },
                        }))
                      }
                      aspectClass="aspect-[16/10]"
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-neutral-200 pt-4">
                    <p className="text-xs text-neutral-500">
                      Signed in (
                      {session.mode === "firebase" || session.mode === "supabase"
                        ? session.email
                        : "Local Studio"}
                      )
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
                          <div className="space-y-1 text-red-600">
                            <p className="font-medium">
                              Failed assets ({migrationReport.failedAssets.length}):
                            </p>
                            <ul className="list-disc space-y-0.5 pl-4">
                              {migrationReport.failedAssets.map((item) => (
                                <li key={item}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {migrationReport.errors.length > 0 && (
                          <div className="space-y-1 text-red-600">
                            <p className="font-medium">
                              Project errors ({migrationReport.errors.length}):
                            </p>
                            <ul className="list-disc space-y-0.5 pl-4">
                              {migrationReport.errors.map((item) => (
                                <li key={item}>{item}</li>
                              ))}
                            </ul>
                          </div>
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

      {/* Full Project Detail Preview Modal */}
      {previewModalWork && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="my-4 w-full max-w-6xl overflow-hidden rounded-2xl bg-background shadow-2xl">
            <div className="sticky top-0 z-20 flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-3">
              <span className="text-xs font-medium text-neutral-700">
                Project Detail Preview: {previewModalWork.title || "Untitled"}
              </span>
              <button
                type="button"
                onClick={() => setPreviewModalWork(null)}
                className="rounded-lg border border-neutral-200 bg-white p-1.5 text-neutral-600 hover:text-neutral-950"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[82vh] overflow-y-auto bg-background p-6">
              <div className="mx-auto max-w-lg">
                <ProjectCard work={previewModalWork} index={0} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
