import { Link } from "@tanstack/react-router";
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { memo, useRef, useState } from "react";
import { getProjectCoverAlt } from "@/lib/seo";
import { useIsDesktop } from "@/lib/use-is-desktop";
import {
  getCoverImageStyle,
  getResponsiveCoverProps,
  getValidBehanceProjectUrl,
  type Work,
} from "@/lib/works";
import { Reveal } from "./scroll-reveal";

interface SelectedWorkProps {
  works: Work[];
  archiveCount?: number;
}

interface WorksCoverCardProps {
  work: Work;
  eager?: boolean;
  previewOnly?: boolean;
  onImageClick?: () => void;
}

export function WorksCoverCard({
  work,
  eager,
  previewOnly = false,
  onImageClick,
}: WorksCoverCardProps) {
  const behanceHref = previewOnly ? null : getValidBehanceProjectUrl(work.behanceUrl);

  const innerContent = (
    <>
      {work.imageSrc ? (
        <img
          src={work.imageSrc}
          alt={getProjectCoverAlt(work)}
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

      {/* Bottom overlay: Title + Subtitle (left) & Behance indicator (right) */}
      <div className="absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-3 px-4 pb-3.5 pt-8 sm:gap-4 sm:px-8 sm:pb-7 sm:pt-10">
        <div className="min-w-0">
          <h3 className="truncate font-heading text-lg font-semibold leading-tight tracking-[-0.02em] text-white sm:text-2xl md:text-[1.85rem]">
            {work.title || "Untitled Project"}
          </h3>
          <p className="mt-0.5 truncate text-[11px] text-white/80 sm:mt-1 sm:text-sm">
            {work.subtitle || work.category}
          </p>
        </div>

        {behanceHref && (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-white/85 sm:px-3 sm:py-1.5 sm:text-sm">
            <span className="hidden sm:inline">Behance</span>
            <ArrowUpRight className="h-4 w-4 sm:h-[18px] sm:w-[18px]" aria-hidden="true" />
          </span>
        )}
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
      ) : behanceHref ? (
        <a
          href={behanceHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`View ${work.title} on Behance`}
          className="relative block aspect-[16/10] w-full overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4492b] sm:aspect-[19/10]"
        >
          {innerContent}
        </a>
      ) : (
        <div className="relative block aspect-[16/10] w-full overflow-hidden sm:aspect-[19/10]">
          {innerContent}
        </div>
      )}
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
      className="absolute inset-x-0 mx-auto w-full max-w-[1360px] px-4 sm:px-6 md:px-12 lg:px-16"
    >
      <WorksCoverCard work={work} eager={pos < 2} />
    </motion.div>
  );
}

interface MobileMotionWorkCardProps {
  work: Work;
  pos: number;
  prefersReducedMotion: boolean;
}

const MobileMotionWorkCard = memo(function MobileMotionWorkCard({
  work,
  pos,
  prefersReducedMotion,
}: MobileMotionWorkCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const behanceHref = getValidBehanceProjectUrl(work.behanceUrl);

  const { scrollYProgress } = useScroll({
    target: cardRef,
    offset: ["start end", "end start"],
  });

  const rotateX = useTransform(scrollYProgress, [0, 0.4, 0.6, 1], [16, 0, 0, -12]);
  const rotateZ = useTransform(scrollYProgress, [0, 0.4, 0.6, 1], [-6, 0, 0, 5]);
  const scale = useTransform(scrollYProgress, [0, 0.4, 0.6, 1], [0.92, 1, 1, 0.94]);

  const num = work.projectNumber || String(pos + 1).padStart(2, "0");

  const cardMedia = (
    <div className="relative aspect-[4/4.2] w-full overflow-hidden rounded-[22px] bg-[var(--color-section-alt)]">
      <div className="h-full w-full bg-[#141413]">
        {work.imageSrc ? (
          <img
            src={work.imageSrc}
            {...getResponsiveCoverProps(work.imageSrc, "(max-width: 767px) 92vw, 720px")}
            alt={getProjectCoverAlt(work)}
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
  );

  const cardTitle = (
    <div className="flex items-baseline gap-3">
      <span className="font-label text-xs text-muted-foreground">{num}</span>
      <h3 className="truncate font-heading text-[1.45rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">
        {work.title || "Untitled Project"}
      </h3>
    </div>
  );

  return (
    <div ref={cardRef} style={{ perspective: "820px" }} className="relative z-10">
      <motion.article
        style={
          prefersReducedMotion
            ? undefined
            : {
                rotateX,
                rotateZ,
                scale,
                transformOrigin: "center center",
              }
        }
        className="group"
      >
        {behanceHref ? (
          <a
            href={behanceHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`View ${work.title} on Behance`}
            className="block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
          >
            {cardMedia}
          </a>
        ) : (
          <div className="block">{cardMedia}</div>
        )}

        {/* Editorial metadata underneath card (transparent so rope & travelling glow stay visible in the gap) */}
        <div className="mt-3.5 px-1">
          <div className="flex items-start justify-between gap-3">
            {behanceHref ? (
              <a
                href={behanceHref}
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 flex-1 focus-visible:outline-2 focus-visible:outline-primary"
              >
                {cardTitle}
              </a>
            ) : (
              <div className="min-w-0 flex-1">{cardTitle}</div>
            )}

            {behanceHref && (
              <a
                href={behanceHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`View ${work.title} on Behance`}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rule bg-surface px-2.5 py-1 text-xs font-medium text-foreground/85 transition-colors hover:border-foreground/35 hover:text-foreground"
              >
                <span>Behance</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>

          <p className="mt-1 pl-[calc(1.5rem+0.75rem)] font-label text-[10px] tracking-[0.09em] text-muted-foreground">
            {work.subtitle || work.category}
          </p>
        </div>
      </motion.article>
    </div>
  );
});

interface MobileWorksFeedProps {
  works: Work[];
  prefersReducedMotion: boolean;
}

function MobileWorksFeed({
  works,
  prefersReducedMotion,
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
          />
        ))}
      </div>
    </div>
  );
}

interface DesktopSelectedWorkStageProps {
  works: Work[];
  prefersReducedMotion: boolean;
}

function DesktopSelectedWorkStage({
  works,
  prefersReducedMotion,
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
              <p className="font-label normal-case text-primary">Selected Works</p>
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
        />
      ) : (
        /* Desktop & Tablet Sticky 3D Stage (unchanged >= 768px) */
        <DesktopSelectedWorkStage
          works={works}
          prefersReducedMotion={prefersReducedMotion}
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
