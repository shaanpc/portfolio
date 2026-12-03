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
import { useMemo, useRef, useState } from "react";
import { getCoverImageStyle, type Work } from "@/lib/works";
import { Reveal } from "./scroll-reveal";

interface SelectedWorkProps {
  works: Work[];
  archiveCount?: number;
}

function getWorkTags(work: Work): string[] {
  const tags: string[] = [work.category];
  if (work.medium) {
    for (const part of work.medium.split("·")) {
      const cleaned = part.trim();
      if (cleaned && !tags.includes(cleaned)) {
        tags.push(cleaned);
      }
    }
  }
  return tags.slice(0, 3);
}

function getPreviewThumbs(work: Work, pos: number): string[] {
  if (Array.isArray(work.previewImages) && work.previewImages.length > 0) {
    return work.previewImages.slice(0, 3);
  }
  const thumbs: string[] = [];
  for (const src of work.gallery ?? []) {
    if (src && src !== work.imageSrc && !thumbs.includes(src)) {
      thumbs.push(src);
    }
    if (thumbs.length >= 3) break;
  }
  // Projects 06 onwards: fall back to the project's own available cover image if gallery has none
  if (pos >= 5 && thumbs.length === 0 && work.imageSrc) {
    thumbs.push(work.imageSrc);
  }
  return thumbs;
}

interface ProjectCardContentProps {
  work: Work;
  num: string;
  tags: string[];
  thumbs: string[];
  eager?: boolean;
}

function ProjectCardContent({ work, num, tags, thumbs, eager }: ProjectCardContentProps) {
  return (
    <article className="group grid w-full overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#191917] shadow-[0_28px_70px_-24px_rgba(17,17,17,0.34),0_8px_24px_-6px_rgba(17,17,17,0.16)] sm:rounded-[26px] md:h-[clamp(500px,70vh,650px)] md:grid-cols-12">
      {/* Left Project Preview Image */}
      <div className="md:col-span-6 md:h-full md:min-h-0">
        <Link
          to="/work/$projectSlug"
          params={{ projectSlug: work.id }}
          aria-label={`Open project: ${work.title}`}
          className="relative block h-full min-h-[210px] max-h-[260px] overflow-hidden bg-[#242421] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4492b] sm:min-h-[260px] sm:max-h-[300px] md:h-full md:min-h-0 md:max-h-none"
        >
          <img
            src={work.imageSrc}
            alt={`${work.title}${work.subtitle ? ` — ${work.subtitle}` : ""}`}
            loading={eager ? "eager" : "lazy"}
            style={getCoverImageStyle(work.coverPosition)}
            className="h-full w-full object-cover"
          />
        </Link>
      </div>

      {/* Right Dark Charcoal Information Panel */}
      <div className="flex flex-col justify-between bg-[#191917] p-6 sm:p-8 md:col-span-6 md:h-full md:min-h-0 md:p-10 lg:p-12">
        <div>
          {/* Number + Category */}
          <div className="flex flex-wrap items-center gap-2 font-label text-[11px] tracking-[0.09em]">
            <span className="text-[#d96243]">{num}</span>
            <span aria-hidden="true" className="text-white/25">
              /
            </span>
            <span className="text-[#a4a29a]">{work.category}</span>
            {work.year && (
              <>
                <span aria-hidden="true" className="text-white/25">
                  ·
                </span>
                <span className="text-[#7f7d76]">{work.year}</span>
              </>
            )}
          </div>

          {/* Title + Subtitle */}
          <Link
            to="/work/$projectSlug"
            params={{ projectSlug: work.id }}
            className="mt-2.5 block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c4492b] md:mt-3"
          >
            <h3 className="font-heading text-xl font-medium leading-[1.16] tracking-[-0.02em] text-[#f7f5f0] transition-colors duration-200 hover:text-white sm:text-2xl lg:text-[1.9rem]">
              {work.title}
            </h3>
            {work.subtitle && (
              <p className="mt-1 text-xs text-[#a4a29a] sm:text-sm">{work.subtitle}</p>
            )}
          </Link>

          {/* Description */}
          {work.description && (
            <p className="mt-3 line-clamp-2 text-[13px] leading-[1.58] text-[#c7c5be] sm:line-clamp-3 sm:text-[14px] md:mt-3.5">
              {work.description}
            </p>
          )}

          {/* Multiple Visual Previews Strip */}
          {thumbs.length > 0 && (
            <div className="mt-3.5 grid grid-cols-3 gap-2 md:mt-4">
              {thumbs.map((src, thumbIdx) => (
                <Link
                  key={src}
                  to="/work/$projectSlug"
                  params={{ projectSlug: work.id }}
                  aria-label={`${work.title} preview ${thumbIdx + 1}`}
                  className="block aspect-[16/10] overflow-hidden rounded-lg border border-white/10 bg-[#242421]"
                >
                  <img
                    src={src}
                    alt={`${work.title} preview ${thumbIdx + 1}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 ease-out hover:scale-105"
                  />
                </Link>
              ))}
            </div>
          )}

          {/* Discipline Tags */}
          {tags.length > 0 && (
            <ul
              aria-label="Project services and disciplines"
              className="mt-3.5 hidden flex-wrap gap-1.5 sm:flex md:mt-4"
            >
              {tags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-label text-[10px] tracking-[0.06em] text-[#b5b3ac]"
                >
                  {tag}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Card Footer Links */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-3.5 md:mt-5 md:pt-4">
          <Link
            to="/work/$projectSlug"
            params={{ projectSlug: work.id }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#e06a4b] transition-colors duration-200 hover:text-[#f1886b] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c4492b]"
          >
            <span>View Project</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>

          {work.behanceUrl && (
            <a
              href={work.behanceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-[#9b9991] transition-colors hover:text-[#f7f5f0]"
            >
              <span>Behance</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

interface ScrollStageCardProps {
  work: Work;
  pos: number;
  total: number;
  num: string;
  tags: string[];
  thumbs: string[];
  scrollYProgress: MotionValue<number>;
}

function ScrollStageCard({
  work,
  pos,
  total,
  num,
  tags,
  thumbs,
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
      <ProjectCardContent
        work={work}
        num={num}
        tags={tags}
        thumbs={thumbs}
        eager={pos < 2}
      />
    </motion.div>
  );
}

export function SelectedWork({ works, archiveCount }: SelectedWorkProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const indexById = useMemo(() => new Map(works.map((w, i) => [w.id, i])), [works]);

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
          {works.map((work, pos) => {
            const displayIndex = (indexById.get(work.id) ?? pos) + 1;
            const num = String(displayIndex).padStart(2, "0");
            return (
              <ProjectCardContent
                key={work.id}
                work={work}
                num={num}
                tags={getWorkTags(work)}
                thumbs={getPreviewThumbs(work, pos)}
                eager={pos < 2}
              />
            );
          })}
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

            {works.map((work, pos) => {
              const displayIndex = (indexById.get(work.id) ?? pos) + 1;
              const num = String(displayIndex).padStart(2, "0");
              return (
                <ScrollStageCard
                  key={work.id}
                  work={work}
                  pos={pos}
                  total={works.length}
                  num={num}
                  tags={getWorkTags(work)}
                  thumbs={getPreviewThumbs(work, pos)}
                  scrollYProgress={scrollYProgress}
                />
              );
            })}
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
