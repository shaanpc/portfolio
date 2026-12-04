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
import { useRef, useState } from "react";
import { getCoverImageStyle, toggleProjectLike, type Work } from "@/lib/works";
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

interface ProjectCardContentProps {
  work: Work;
  eager?: boolean;
}

function ProjectCardContent({ work, eager }: ProjectCardContentProps) {
  const [liked, setLiked] = useState<boolean>(() => readLikedSet().has(work.id));
  const [likeCount, setLikeCount] = useState<number>(() => work.likesCount ?? 0);
  const [pendingLike, setPendingLike] = useState(false);

  async function handleLikeClick(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (pendingLike) return;

    const nextLiked = !liked;
    const delta: 1 | -1 = nextLiked ? 1 : -1;
    const optimisticCount = Math.max(0, likeCount + delta);

    setLiked(nextLiked);
    setLikeCount(optimisticCount);

    const nextSet = readLikedSet();
    if (nextLiked) {
      nextSet.add(work.id);
    } else {
      nextSet.delete(work.id);
    }
    writeLikedSet(nextSet);

    setPendingLike(true);
    try {
      const serverCount = await toggleProjectLike(work.id, delta);
      if (typeof serverCount === "number") {
        setLikeCount(serverCount);
      }
    } finally {
      setPendingLike(false);
    }
  }

  return (
    <article className="group relative mx-auto w-full max-w-[1040px] overflow-hidden rounded-[20px] bg-[#141413] shadow-[0_28px_70px_-24px_rgba(0,0,0,0.45),0_8px_24px_-6px_rgba(0,0,0,0.2)] sm:rounded-[24px]">
      <Link
        to="/work/$projectSlug"
        params={{ projectSlug: work.id }}
        aria-label={`Open project: ${work.title}`}
        className="relative block h-[320px] w-full overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4492b] sm:h-[440px] md:h-[520px] lg:h-[560px]"
      >
        <img
          src={work.imageSrc}
          alt={`${work.title}${work.subtitle ? ` — ${work.subtitle}` : ""}`}
          loading={eager ? "eager" : "lazy"}
          style={getCoverImageStyle(work.coverPosition)}
          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]"
        />

        {/* Bottom footer shadow gradient */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-black/85 via-black/40 to-transparent"
        />

        {/* Bottom overlay: Title + Subtitle (left) & Like + Count (right) */}
        <div className="absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-4 px-6 pb-5 pt-10 sm:px-8 sm:pb-7">
          <div className="min-w-0">
            <h3 className="truncate font-heading text-xl font-semibold leading-tight tracking-[-0.02em] text-white sm:text-2xl md:text-[1.85rem]">
              {work.title}
            </h3>
            <p className="mt-1 truncate text-xs text-white/80 sm:text-sm">
              {work.subtitle || work.category}
            </p>
          </div>

          <button
            type="button"
            onClick={handleLikeClick}
            aria-pressed={liked}
            aria-label={liked ? `Unlike ${work.title}` : `Like ${work.title}`}
            className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold transition active:scale-95 ${
              liked
                ? "bg-white/20 text-white backdrop-blur-xs"
                : "text-white/95 hover:bg-white/15 hover:text-white"
            }`}
          >
            <ThumbsUp
              className={`h-4 w-4 transition-transform duration-200 sm:h-[18px] sm:w-[18px] ${
                liked ? "fill-white scale-110" : ""
              }`}
              aria-hidden="true"
            />
            <span className="tabular-nums">{likeCount}</span>
          </button>
        </div>
      </Link>
    </article>
  );
}

interface ScrollStageCardProps {
  work: Work;
  pos: number;
  total: number;
  scrollYProgress: MotionValue<number>;
}

function ScrollStageCard({
  work,
  pos,
  total,
  scrollYProgress,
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
      className="absolute inset-x-0 mx-auto w-full max-w-[1360px] px-6 md:px-12 lg:px-16"
    >
      <ProjectCardContent work={work} eager={pos < 2} />
    </motion.div>
  );
}

export function SelectedWork({ works, archiveCount }: SelectedWorkProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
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
    <section
      id="work"
      aria-labelledby="selected-works-heading"
      className="scroll-mt-20 border-t border-rule bg-[var(--color-section-alt)]"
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
      ) : prefersReducedMotion ? (
        <div className="mx-auto max-w-[1360px] space-y-8 px-6 pb-0 md:px-12 lg:px-16">
          {works.map((work, pos) => (
            <ProjectCardContent key={work.id} work={work} eager={pos < 2} />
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
              />
            ))}
          </div>
        </div>
      )}

      {/* Centered Archive Continuation Pill Button */}
      <div
        className={`mx-auto flex max-w-[1360px] justify-center px-6 md:px-12 lg:px-16 ${prefersReducedMotion || works.length === 0
          ? "py-20 md:py-28"
          : "pb-24 pt-0 md:pb-32 md:pt-0"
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
