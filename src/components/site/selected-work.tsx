import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { ArrowRight, ThumbsUp } from "lucide-react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { saveListingScrollOrigin } from "@/lib/scroll-restore";
import { useIsDesktop } from "@/lib/use-is-desktop";
import {
  fetchProjectLikeCounts,
  fetchVisitorLikedProjects,
  getCoverImageStyle,
  subscribeToProjectLikes,
  toggleProjectLike,
  type Work,
} from "@/lib/works";
import { Reveal } from "./scroll-reveal";

interface SelectedWorkProps {
  works: Work[];
  archiveCount?: number;
}

const LIKED_STORAGE_KEY = "shan_pc_liked_works";

function readLikedSet(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(LIKED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function writeLikedSet(next: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(Array.from(next)));
  } catch {
    // Ignore storage errors
  }
}

interface WorksCoverCardProps {
  work: Work;
  eager?: boolean;
  previewOnly?: boolean;
  initialLiked?: boolean;
  onImageClick?: () => void;
  onLikeSynced?: (slug: string, liked: boolean, likesCount: number) => void;
}

function useProjectLike(
  work: Work,
  previewOnly = false,
  initialLiked?: boolean,
  onLikeSynced?: (slug: string, liked: boolean, likesCount: number) => void,
) {
  const [liked, setLiked] = useState<boolean>(() => {
    if (previewOnly) return false;
    if (typeof initialLiked === "boolean") return initialLiked;
    return readLikedSet().has(work.id);
  });
  const [likeCount, setLikeCount] = useState<number>(() => work.likesCount ?? 0);
  const [pendingLike, setPendingLike] = useState(false);
  const [animatePop, setAnimatePop] = useState(false);

  // Sync authoritative server-side liked state when hydrated from Supabase
  useEffect(() => {
    if (!previewOnly && typeof initialLiked === "boolean" && !pendingLike) {
      setLiked(initialLiked);
    }
  }, [initialLiked, previewOnly, pendingLike]);

  // Sync live count when work.likesCount updates via Realtime or query refetch
  useEffect(() => {
    if (!pendingLike && typeof work.likesCount === "number") {
      setLikeCount(work.likesCount);
    }
  }, [work.likesCount, pendingLike]);

  const displayCount = previewOnly ? (work.likesCount ?? 0) : likeCount;

  function triggerPopAnimation() {
    setAnimatePop(true);
    window.setTimeout(() => setAnimatePop(false), 320);
  }

  async function handleLikeClick(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (previewOnly || pendingLike) return;

    const prevLiked = liked;
    const prevCount = likeCount;
    const nextLiked = !prevLiked;
    const optimisticCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

    setLiked(nextLiked);
    setLikeCount(optimisticCount);
    triggerPopAnimation();

    const nextSet = readLikedSet();
    if (nextLiked) {
      nextSet.add(work.id);
    } else {
      nextSet.delete(work.id);
    }
    writeLikedSet(nextSet);

    setPendingLike(true);
    try {
      const result = await toggleProjectLike(work.id);
      if (result) {
        setLiked(result.liked);
        setLikeCount(result.likesCount);

        const syncedSet = readLikedSet();
        if (result.liked) {
          syncedSet.add(work.id);
        } else {
          syncedSet.delete(work.id);
        }
        writeLikedSet(syncedSet);
        onLikeSynced?.(work.id, result.liked, result.likesCount);
      } else {
        setLiked(prevLiked);
        setLikeCount(prevCount);
        const rollbackSet = readLikedSet();
        if (prevLiked) {
          rollbackSet.add(work.id);
        } else {
          rollbackSet.delete(work.id);
        }
        writeLikedSet(rollbackSet);
      }
    } finally {
      setPendingLike(false);
    }
  }

  return {
    liked,
    displayCount,
    pendingLike,
    animatePop,
    handleLikeClick,
  };
}

export function WorksCoverCard({
  work,
  eager,
  previewOnly = false,
  initialLiked,
  onImageClick,
  onLikeSynced,
}: WorksCoverCardProps) {
  const {
    liked,
    displayCount,
    pendingLike,
    animatePop,
    handleLikeClick,
  } = useProjectLike(work, previewOnly, initialLiked, onLikeSynced);

  const innerContent = (
    <>
      {work.imageSrc ? (
        <img
          src={work.imageSrc}
          alt={`${work.title || "Project"}${work.subtitle ? ` — ${work.subtitle}` : ""}`}
          loading={eager ? "eager" : "lazy"}
          style={getCoverImageStyle(work.coverPosition)}
          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[#242421] text-sm text-neutral-400">
          Upload a cover image to preview card
        </div>
      )}

      {/* Bottom footer shadow gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-black/85 via-black/40 to-transparent"
      />

      {/* Bottom overlay: Title + Subtitle (left) & Like + Count (right) */}
      <div className="absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-3 px-4 pb-3.5 pt-8 sm:gap-4 sm:px-8 sm:pb-7 sm:pt-10">
        <div className="min-w-0">
          <h3 className="truncate font-heading text-lg font-semibold leading-tight tracking-[-0.02em] text-white sm:text-2xl md:text-[1.85rem]">
            {work.title || "Untitled Project"}
          </h3>
          <p className="mt-0.5 truncate text-[11px] text-white/80 sm:mt-1 sm:text-sm">
            {work.subtitle || work.category}
          </p>
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={handleLikeClick}
          disabled={previewOnly || pendingLike}
          aria-pressed={liked}
          aria-busy={pendingLike}
          aria-label={liked ? `Unlike ${work.title}` : `Like ${work.title}`}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-all duration-200 sm:gap-2 sm:px-3 sm:py-1.5 sm:text-sm ${
            previewOnly
              ? "cursor-default text-white/95"
              : liked
                ? "cursor-pointer bg-white/25 text-white ring-1 ring-white/40 backdrop-blur-xs active:scale-95"
                : "cursor-pointer text-white/90 hover:bg-white/15 hover:text-white active:scale-95"
          }`}
        >
          <ThumbsUp
            className={`h-4 w-4 transition-transform duration-200 sm:h-[18px] sm:w-[18px] ${
              animatePop ? "scale-125 -rotate-6" : liked ? "scale-110" : "scale-100"
            } ${liked ? "fill-white text-white" : ""}`}
            aria-hidden="true"
          />
          <span className="tabular-nums">{displayCount}</span>
        </button>
      </div>
    </>
  );

  return (
    <article className="group relative mx-auto w-full max-w-[1040px] overflow-hidden rounded-[16px] bg-[#141413] shadow-[0_28px_70px_-24px_rgba(0,0,0,0.45),0_8px_24px_-6px_rgba(0,0,0,0.2)] sm:rounded-[24px]">
      {previewOnly ? (
        <div
          onClick={onImageClick}
          className={`relative block aspect-[16/10] w-full overflow-hidden sm:aspect-[19/10] ${
            onImageClick ? "cursor-pointer" : ""
          }`}
        >
          {innerContent}
        </div>
      ) : (
        <Link
          to="/work/$projectSlug"
          params={{ projectSlug: work.id }}
          aria-label={`Open project: ${work.title}`}
          className="relative block aspect-[16/10] w-full overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4492b] sm:aspect-[19/10]"
        >
          {innerContent}
        </Link>
      )}
    </article>
  );
}

interface ScrollStageCardProps {
  work: Work;
  pos: number;
  total: number;
  scrollYProgress: MotionValue<number>;
  initialLiked?: boolean;
  onLikeSynced?: (slug: string, liked: boolean, likesCount: number) => void;
}

function ScrollStageCard({
  work,
  pos,
  total,
  scrollYProgress,
  initialLiked,
  onLikeSynced,
}: ScrollStageCardProps) {
  const isFirst = pos === 0;
  const isLast = pos === total - 1;
  const step = 1 / total;

  // Each project dwells at y=0 during [pos * step, (pos + 0.42) * step],
  // then transitions upward [0% -> -115%] while the next project enters from [115% -> 0%].
  const enterStart = Math.max(0, (pos - 0.58) * step);
  const settleAt = pos * step;
  const exitStart = (pos + 0.42) * step;
  const exitEnd = Math.min(1, (pos + 1) * step);

  const y = useTransform(
    scrollYProgress,
    isFirst
      ? [0, exitStart, exitEnd]
      : isLast
        ? [enterStart, settleAt, 1]
        : [enterStart, settleAt, exitStart, exitEnd],
    isFirst
      ? ["0%", "0%", "-62%"]
      : isLast
        ? ["110%", "0%", "0%"]
        : ["110%", "0%", "0%", "-62%"],
  );

  // Subtle 3D backward tilt only while exiting upward; flat (0deg) while settled or entering
  const rotateX = useTransform(
    scrollYProgress,
    isFirst
      ? [0, exitStart, exitEnd]
      : isLast
        ? [enterStart, settleAt, 1]
        : [enterStart, settleAt, exitStart, exitEnd],
    isFirst
      ? [0, 0, 14]
      : isLast
        ? [0, 0, 0]
        : [0, 0, 0, 14],
  );

  const scale = useTransform(
    scrollYProgress,
    isFirst
      ? [0, exitStart, exitEnd]
      : isLast
        ? [enterStart, settleAt, 1]
        : [enterStart, settleAt, exitStart, exitEnd],
    isFirst
      ? [1, 1, 0.92]
      : isLast
        ? [0.97, 1, 1]
        : [0.97, 1, 1, 0.92],
  );

  const opacity = useTransform(
    scrollYProgress,
    isFirst
      ? [0, exitStart, exitEnd - step * 0.14, exitEnd]
      : isLast
        ? [enterStart, enterStart + step * 0.08, settleAt, 1]
        : [enterStart, enterStart + step * 0.08, settleAt, exitStart, exitEnd - step * 0.14, exitEnd],
    isFirst
      ? [1, 1, 0.55, 0]
      : isLast
        ? [0, 1, 1, 1]
        : [0, 1, 1, 1, 0.55, 0],
  );

  const [isInteractive, setIsInteractive] = useState(isFirst);

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    const activeStart = isFirst ? -0.1 : enterStart + step * 0.15;
    const activeEnd = isLast ? 1.1 : exitEnd - step * 0.15;
    const next = latest >= activeStart && latest <= activeEnd;
    setIsInteractive((prev) => (prev === next ? prev : next));
  });

  return (
    <motion.div
      style={{
        y,
        rotateX,
        scale,
        opacity,
        transformOrigin: "top center",
        zIndex: pos + 1,
        willChange: "transform, opacity",
        pointerEvents: isInteractive ? "auto" : "none",
      }}
      className="absolute inset-x-0 mx-auto w-full max-w-[1360px] px-4 sm:px-6 md:px-12 lg:px-16"
    >
      <WorksCoverCard
        work={work}
        eager={pos < 2}
        initialLiked={initialLiked}
        onLikeSynced={onLikeSynced}
      />
    </motion.div>
  );
}

interface MobileMotionWorkCardProps {
  work: Work;
  pos: number;
  prefersReducedMotion: boolean;
  initialLiked?: boolean;
  onLikeSynced?: (slug: string, liked: boolean, likesCount: number) => void;
}

const MobileMotionWorkCard = memo(function MobileMotionWorkCard({
  work,
  pos,
  prefersReducedMotion,
  initialLiked,
  onLikeSynced,
}: MobileMotionWorkCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState<boolean>(() => {
    if (prefersReducedMotion || typeof window === "undefined") return true;
    return !("IntersectionObserver" in window);
  });

  const {
    liked,
    displayCount,
    pendingLike,
    animatePop,
    handleLikeClick,
  } = useProjectLike(work, false, initialLiked, onLikeSynced);

  useEffect(() => {
    if (prefersReducedMotion) {
      setVisible(true);
      return;
    }
    const el = cardRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setVisible(entry.isIntersecting);
      },
      { threshold: 0.04, rootMargin: "40px 0px 40px 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [prefersReducedMotion]);

  const num = work.projectNumber || String(pos + 1).padStart(2, "0");

  return (
    <div
      ref={cardRef}
      className={`relative z-10 ${
        prefersReducedMotion
          ? ""
          : `transition-[opacity,transform] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              visible ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
            }`
      }`}
    >
      <article className="group">
        <Link
          to="/work/$projectSlug"
          params={{ projectSlug: work.id }}
          onClick={() => saveListingScrollOrigin("/")}
          aria-label={`Open project: ${work.title}`}
          className="block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
        >
          {/* Opaque backing without drop shadow ensures the vertical rope stays strictly behind the card */}
          <div className="relative aspect-[4/4.2] w-full overflow-hidden rounded-[22px] bg-[var(--color-section-alt)]">
            <div className="h-full w-full bg-[#141413]">
              {work.imageSrc ? (
                <img
                  src={work.imageSrc}
                  alt={`${work.title || "Project"}${work.subtitle ? ` — ${work.subtitle}` : ""}`}
                  loading={pos < 2 ? "eager" : "lazy"}
                  decoding="async"
                  style={getCoverImageStyle(work.coverPosition)}
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-active:scale-[1.01]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#242421] text-sm text-neutral-400">
                  No cover image
                </div>
              )}
            </div>
          </div>
        </Link>

        {/* Editorial metadata underneath card (transparent so rope & travelling glow stay visible in the gap) */}
        <div className="mt-3.5 px-1">
          <div className="flex items-start justify-between gap-3">
            <Link
              to="/work/$projectSlug"
              params={{ projectSlug: work.id }}
              onClick={() => saveListingScrollOrigin("/")}
              className="min-w-0 flex-1 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <div className="flex items-baseline gap-3">
                <span className="font-label text-xs text-muted-foreground">{num}</span>
                <h3 className="truncate font-heading text-[1.45rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">
                  {work.title || "Untitled Project"}
                </h3>
              </div>
            </Link>

            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={handleLikeClick}
              disabled={pendingLike}
              aria-pressed={liked}
              aria-busy={pendingLike}
              aria-label={liked ? `Unlike ${work.title}` : `Like ${work.title}`}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all duration-200 active:scale-95 ${
                liked
                  ? "border-foreground/30 bg-foreground text-background"
                  : "border-rule bg-surface text-foreground/85 hover:border-foreground/35 hover:text-foreground"
              }`}
            >
              <ThumbsUp
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  animatePop ? "scale-125 -rotate-6" : liked ? "scale-110 fill-current" : "scale-100"
                }`}
                aria-hidden="true"
              />
              <span className="tabular-nums">{displayCount}</span>
            </button>
          </div>

          <p className="mt-1 pl-[calc(1.5rem+0.75rem)] font-label text-[10px] tracking-[0.09em] text-muted-foreground">
            {work.subtitle || work.category}
          </p>
        </div>
      </article>
    </div>
  );
});

interface MobileWorksFeedProps {
  works: Work[];
  prefersReducedMotion: boolean;
  likedSlugs: Set<string>;
  onLikeSynced: (slug: string, liked: boolean, likesCount: number) => void;
}

function MobileWorksFeed({
  works,
  prefersReducedMotion,
  likedSlugs,
  onLikeSynced,
}: MobileWorksFeedProps) {
  const feedRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: feedRef,
    offset: ["start 0.72", "end 0.28"],
  });
  // Pure % transform (y on full-height track) runs on the GPU compositor with zero layout/paint
  const glowY = useTransform(scrollYProgress, [0, 1], ["-6%", "94%"]);
  const glowOpacity = useTransform(scrollYProgress, [0, 0.06, 0.94, 1], [0, 1, 1, 0]);

  return (
    <div ref={feedRef} className="relative mx-auto max-w-[540px] px-4 pb-8 pt-2 md:hidden">
      {/* Base vertical connecting path behind all cards (z-0) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-4 left-1/2 z-0 w-px -translate-x-1/2 bg-gradient-to-b from-transparent via-foreground/15 to-transparent"
      />
      {/* Single continuous scroll-driven travelling glow along the connecting path */}
      {!prefersReducedMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-4 left-1/2 z-0 w-5 -translate-x-1/2 overflow-hidden"
        >
          <motion.div
            style={{ y: glowY, opacity: glowOpacity, willChange: "transform, opacity" }}
            className="absolute inset-0"
          >
            <div className="relative mx-auto h-48 w-4">
              {/* Softly diffused orange aura using layered gradient (no runtime filter blur) */}
              <span
                style={{
                  background:
                    "radial-gradient(ellipse 65% 50% at 50% 50%, rgba(255, 106, 0, 0.36) 0%, rgba(255, 106, 0, 0.14) 52%, transparent 100%)",
                }}
                className="absolute inset-y-0 left-1/2 w-3 -translate-x-1/2"
              />
              {/* Seamless 1px core integrated right into the rope */}
              <span
                style={{
                  background:
                    "linear-gradient(to bottom, transparent 0%, rgba(224, 90, 57, 0.45) 25%, rgba(255, 120, 40, 0.95) 50%, rgba(224, 90, 57, 0.45) 75%, transparent 100%)",
                }}
                className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2"
              />
            </div>
          </motion.div>
        </div>
      )}
      <div className="space-y-14">
        {works.map((work, pos) => (
          <MobileMotionWorkCard
            key={work.id}
            work={work}
            pos={pos}
            prefersReducedMotion={prefersReducedMotion}
            initialLiked={likedSlugs.has(work.id)}
            onLikeSynced={onLikeSynced}
          />
        ))}
      </div>
    </div>
  );
}

interface DesktopSelectedWorkStageProps {
  works: Work[];
  prefersReducedMotion: boolean;
  likedSlugs: Set<string>;
  onLikeSynced: (slug: string, liked: boolean, likesCount: number) => void;
}

function DesktopSelectedWorkStage({
  works,
  prefersReducedMotion,
  likedSlugs,
  onLikeSynced,
}: DesktopSelectedWorkStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    if (works.length === 0) return;
    const step = 1 / works.length;
    const idx = Math.min(works.length - 1, Math.max(0, Math.floor((latest + step * 0.28) / step)));
    setActiveIndex(idx);
  });

  return (
    <div className="hidden md:block">
      {prefersReducedMotion ? (
        <div className="mx-auto max-w-[1360px] space-y-8 px-6 pb-0 md:px-12 lg:px-16">
          {works.map((work, pos) => (
            <WorksCoverCard
              key={work.id}
              work={work}
              eager={pos < 2}
              initialLiked={likedSlugs.has(work.id)}
              onLikeSynced={onLikeSynced}
            />
          ))}
        </div>
      ) : (
        <div
          ref={stageRef}
          className="relative"
          style={{ height: `${works.length * 85 + 35}vh` }}
        >
          {/* Sticky Viewport Stage — clips incoming/outgoing cards cleanly with 3D perspective */}
          <div
            style={{ perspective: "1200px" }}
            className="sticky top-0 flex h-screen w-full items-center overflow-hidden pb-20 pt-16"
          >
            {/* Subtle Stage Counter */}
            <div className="pointer-events-none absolute right-6 top-20 z-20 hidden font-label text-[11px] tracking-[0.12em] text-muted-foreground md:right-12 md:block lg:right-16">
              {String(activeIndex + 1).padStart(2, "0")} / {String(works.length).padStart(2, "0")}
            </div>

            {works.map((work, pos) => (
              <ScrollStageCard
                key={work.id}
                work={work}
                pos={pos}
                total={works.length}
                scrollYProgress={scrollYProgress}
                initialLiked={likedSlugs.has(work.id)}
                onLikeSynced={onLikeSynced}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function SelectedWork({ works, archiveCount }: SelectedWorkProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isDesktop = useIsDesktop();
  const queryClient = useQueryClient();
  const [likedSlugs, setLikedSlugs] = useState<Set<string>>(() => readLikedSet());

  // Hydrate this visitor's liked projects from Supabase on mount
  useEffect(() => {
    let active = true;
    void fetchVisitorLikedProjects().then((slugs) => {
      if (!active || !slugs) return;
      const next = new Set(slugs);
      setLikedSlugs(next);
      writeLikedSet(next);
    });
    return () => {
      active = false;
    };
  }, []);

  // Subscribe to real-time like count updates across all visitors/browsers + resync on focus
  useEffect(() => {
    const syncCounts = () => {
      void fetchProjectLikeCounts().then((counts) => {
        if (!counts) return;
        const patch = (list?: Work[]) =>
          list?.map((item) =>
            typeof counts[item.id] === "number"
              ? { ...item, likesCount: counts[item.id] }
              : item,
          );
        queryClient.setQueryData<Work[]>(["works", "homepage"], patch);
        queryClient.setQueryData<Work[]>(["works"], patch);
      });
    };

    syncCounts();

    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        syncCounts();
      }
    };

    window.addEventListener("focus", syncCounts);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    const unsubscribe = subscribeToProjectLikes(({ slug, likesCount }) => {
      const patch = (list?: Work[]) =>
        list?.map((item) => (item.id === slug ? { ...item, likesCount } : item));
      queryClient.setQueryData<Work[]>(["works", "homepage"], patch);
      queryClient.setQueryData<Work[]>(["works"], patch);
    });

    return () => {
      window.removeEventListener("focus", syncCounts);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      unsubscribe();
    };
  }, [queryClient]);

  const handleLikeSynced = useCallback(
    (slug: string, liked: boolean, likesCount: number) => {
      setLikedSlugs((prev) => {
        const next = new Set(prev);
        if (liked) {
          next.add(slug);
        } else {
          next.delete(slug);
        }
        return next;
      });
      const patch = (list?: Work[]) =>
        list?.map((item) => (item.id === slug ? { ...item, likesCount } : item));
      queryClient.setQueryData<Work[]>(["works", "homepage"], patch);
      queryClient.setQueryData<Work[]>(["works"], patch);
    },
    [queryClient],
  );

  return (
    <section
      id="work"
      aria-labelledby="selected-works-heading"
      className="scroll-mt-20 bg-[var(--color-section-alt)]"
    >
      {/* Section Header */}
      <div className="mx-auto max-w-[1360px] px-6 pb-8 pt-20 md:px-12 md:pb-10 md:pt-28 lg:px-16">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <Reveal variant="fade">
              <p className="font-label text-primary">SELECTED WORKS</p>
            </Reveal>
            <Reveal variant="up" delay={70}>
              <h2
                id="selected-works-heading"
                className="mt-3 font-heading text-3xl font-medium tracking-[-0.025em] text-foreground sm:text-4xl md:text-5xl"
              >
                Things I&apos;ve Created.
              </h2>
            </Reveal>
            <Reveal variant="fade" delay={130}>
              <p className="mt-4 max-w-xl text-[15px] leading-[1.65] text-muted-foreground">
                Selected identity systems, packaging concepts, editorial illustrations, and visual
                campaigns crafted across independent commissions and studio explorations.
              </p>
            </Reveal>
          </div>

          <Reveal variant="fade" delay={160}>
            <Link
              to="/work"
              className="group inline-flex items-center gap-2.5 rounded-full border border-foreground/30 bg-transparent px-7 py-2.5 text-[15px] font-medium tracking-[-0.01em] text-foreground transition-all duration-300 ease-out hover:border-foreground/65 hover:bg-surface"
            >
              <span>Complete Archive ({String(archiveCount ?? works.length).padStart(2, "0")})</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-300 ease-out group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </Reveal>
        </div>
      </div>

      {works.length === 0 ? (
        <p className="py-20 text-center text-lg text-[#66645e]">
          No featured projects selected for homepage yet.
        </p>
      ) : !isDesktop ? (
        /* Mobile Vertical Scroll-Tilt Feed with Traveling Rope Glow (< 768px only) */
        <MobileWorksFeed
          works={works}
          prefersReducedMotion={prefersReducedMotion}
          likedSlugs={likedSlugs}
          onLikeSynced={handleLikeSynced}
        />
      ) : (
        /* Desktop & Tablet Sticky 3D Stage (unchanged >= 768px) */
        <DesktopSelectedWorkStage
          works={works}
          prefersReducedMotion={prefersReducedMotion}
          likedSlugs={likedSlugs}
          onLikeSynced={handleLikeSynced}
        />
      )}

      {/* Centered Archive Continuation Pill Button */}
      <div
        className={`mx-auto flex max-w-[1360px] justify-center px-6 md:px-12 lg:px-16 ${
          prefersReducedMotion || works.length === 0
            ? "py-20 md:py-28"
            : "pb-24 pt-10 md:pb-32 md:pt-0"
        }`}
      >
        <Link
          to="/work"
          className="group inline-flex items-center gap-2.5 rounded-full border border-foreground/30 bg-background px-7 py-2.5 text-[15px] font-medium tracking-[-0.01em] text-foreground transition-all duration-300 ease-out hover:border-foreground/65 hover:bg-surface"
        >
          <span>Explore All Projects</span>
          <ArrowRight
            className="h-4 w-4 transition-transform duration-300 ease-out group-hover:translate-x-1"
            aria-hidden="true"
          />
        </Link>
      </div>
    </section>
  );
}
