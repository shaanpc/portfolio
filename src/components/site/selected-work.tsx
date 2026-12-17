import { Link } from "@tanstack/react-router";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { memo, useMemo, useRef, type CSSProperties } from "react";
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

/**
 * Preserved card preview component used by the /pcsha CMS cover preview.
 */
export function WorksCoverCard({
  work,
  eager,
  previewOnly = false,
  onImageClick,
}: WorksCoverCardProps) {
  const behanceHref = previewOnly ? null : getValidBehanceProjectUrl(work.behanceUrl);

  const imageFrame = (
    <div className="relative aspect-[16/11] w-full overflow-hidden rounded-[18px] bg-[#141413] shadow-[0_18px_45px_-22px_rgba(0,0,0,0.22)]">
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
    </div>
  );

  const metaBar = (
    <div className="mt-3.5 flex items-center justify-between gap-3 px-0.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex shrink-0 items-center justify-center rounded-full border border-neutral-300 bg-neutral-100 px-2.5 py-0.5 font-label text-[10px] font-medium tracking-[0.08em] text-neutral-700">
            01
          </span>
          <h3 className="truncate font-heading text-lg font-medium tracking-[-0.02em] text-neutral-900">
            {work.title || "Untitled Project"}
          </h3>
        </div>
        <p className="mt-1 truncate pl-[42px] text-[13px] text-neutral-500">
          {work.subtitle || work.category}
        </p>
      </div>

      {behanceHref && (
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-neutral-300 bg-neutral-100 text-neutral-800">
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </span>
      )}
    </div>
  );

  return (
    <article className="group relative mx-auto w-full max-w-[540px]">
      {previewOnly ? (
        <div
          onClick={onImageClick}
          className={onImageClick ? "cursor-pointer" : undefined}
        >
          {imageFrame}
          {metaBar}
        </div>
      ) : behanceHref ? (
        <a
          href={behanceHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`View ${work.title} on Behance`}
          className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4492b]"
        >
          {imageFrame}
          {metaBar}
        </a>
      ) : (
        <div>
          {imageFrame}
          {metaBar}
        </div>
      )}
    </article>
  );
}

interface CardPresentation {
  aspectClass: string;
  tiltClass: string;
  floatVariant: "a" | "b" | "c";
  floatDuration: string;
  floatDelay: string;
}

const CARD_PRESENTATIONS: CardPresentation[] = [
  {
    aspectClass: "aspect-[16/11]",
    tiltClass: "lg:-rotate-[1.3deg]",
    floatVariant: "a",
    floatDuration: "7.8s",
    floatDelay: "0s",
  },
  {
    aspectClass: "aspect-[16/11]",
    tiltClass: "lg:rotate-[1.3deg]",
    floatVariant: "b",
    floatDuration: "8.8s",
    floatDelay: "-2.1s",
  },
  {
    aspectClass: "aspect-[16/11]",
    tiltClass: "lg:-rotate-[0.9deg]",
    floatVariant: "c",
    floatDuration: "9.3s",
    floatDelay: "-4.0s",
  },
  {
    aspectClass: "aspect-[16/11]",
    tiltClass: "lg:rotate-[1.1deg]",
    floatVariant: "a",
    floatDuration: "8.2s",
    floatDelay: "-1.4s",
  },
  {
    aspectClass: "aspect-[16/11]",
    tiltClass: "lg:-rotate-[1.1deg]",
    floatVariant: "b",
    floatDuration: "9.1s",
    floatDelay: "-3.3s",
  },
  {
    aspectClass: "aspect-[16/11]",
    tiltClass: "lg:rotate-[0.9deg]",
    floatVariant: "c",
    floatDuration: "7.5s",
    floatDelay: "-5.1s",
  },
];

interface GalleryCardProps {
  work: Work;
  index: number;
  presentation: CardPresentation;
  isDesktop: boolean;
  prefersReducedMotion: boolean;
}

const ReferenceGalleryCard = memo(function ReferenceGalleryCard({
  work,
  index,
  presentation,
  isDesktop,
  prefersReducedMotion,
}: GalleryCardProps) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const behanceHref = getValidBehanceProjectUrl(work.behanceUrl);
  const num = String(index + 1).padStart(2, "0");
  const colPos = index % 3;
  const startAt = colPos * 0.14;
  const endAt = Math.min(1, startAt + 0.64);
  const entryTilt = index % 2 === 0 ? -5.5 : 5.5;

  // Scroll-linked one-by-one arrival from below with tilt (measured on untransformed outerRef)
  const { scrollYProgress } = useScroll({
    target: outerRef,
    offset: ["start 99%", "start 58%"],
  });
  const rawY = useTransform(scrollYProgress, [startAt, endAt], [130, 0]);
  const rawOpacity = useTransform(
    scrollYProgress,
    [startAt, startAt + 0.18, endAt],
    [0, 0.85, 1],
  );
  const rawScale = useTransform(scrollYProgress, [startAt, endAt], [0.92, 1]);
  const rawRotate = useTransform(scrollYProgress, [startAt, endAt], [entryTilt, 0]);

  const smoothY = useSpring(rawY, { stiffness: 170, damping: 22, mass: 0.5 });
  const smoothScale = useSpring(rawScale, { stiffness: 170, damping: 22, mass: 0.5 });
  const smoothRotate = useSpring(rawRotate, { stiffness: 170, damping: 22, mass: 0.5 });

  const floatStyle = prefersReducedMotion
    ? undefined
    : ({
        "--float-duration": presentation.floatDuration,
        "--float-delay": presentation.floatDelay,
      } as CSSProperties);

  const cardInner = (
    <div
      className={`flex flex-col transition-transform duration-500 ease-out group-hover:-translate-y-1.5 group-hover:rotate-0 ${presentation.tiltClass}`}
    >
      {/* Clean rounded artwork frame (no text overlaid on image) */}
      <div
        className={`relative w-full overflow-hidden rounded-[18px] bg-surface shadow-[0_18px_45px_-22px_rgba(0,0,0,0.16)] transition-shadow duration-500 group-hover:shadow-[0_28px_60px_-22px_rgba(0,0,0,0.24)] dark:bg-[#121211] dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)] dark:group-hover:shadow-[0_32px_70px_-22px_rgba(0,0,0,0.95)] ${presentation.aspectClass}`}
      >
        {work.imageSrc ? (
          <img
            src={work.imageSrc}
            {...getResponsiveCoverProps(
              work.imageSrc,
              "(max-width: 767px) 94vw, (max-width: 1023px) 47vw, 32vw",
            )}
            alt={getProjectCoverAlt(work)}
            loading="eager"
            decoding="async"
            style={getCoverImageStyle(work.coverPosition)}
            className="block h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-surface text-xs text-muted-foreground">
            No cover image
          </div>
        )}
      </div>

      {/* Metadata bar below image: [01] pill + Title + Subtitle/Category (left) & circular ↗ button (right) */}
      <div className="mt-4 flex items-center justify-between gap-3 px-0.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex shrink-0 items-center justify-center rounded-full border border-foreground/20 bg-foreground/[0.06] px-2.5 py-0.5 font-label text-[10px] font-medium tracking-[0.08em] text-foreground transition-colors duration-300 group-hover:border-foreground group-hover:bg-foreground group-hover:text-background">
              {num}
            </span>
            <h3 className="truncate font-heading text-lg font-medium tracking-[-0.02em] text-foreground transition-colors duration-300 sm:text-[1.2rem]">
              {work.title || "Untitled Project"}
            </h3>
          </div>
          <p className="mt-1 truncate pl-[42px] text-[13px] text-muted-foreground">
            {work.subtitle || work.category}
          </p>
        </div>

        {behanceHref && (
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-foreground/20 bg-foreground/[0.05] text-foreground transition-all duration-300 group-hover:scale-105 group-hover:border-foreground group-hover:bg-foreground group-hover:text-background">
            <ArrowUpRight
              className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div ref={outerRef}>
      <motion.div
        style={
          isDesktop && !prefersReducedMotion
            ? { y: smoothY, opacity: rawOpacity, scale: smoothScale, rotate: smoothRotate }
            : undefined
        }
        initial={
          !isDesktop && !prefersReducedMotion
            ? { opacity: 0, y: 48, rotate: entryTilt * 0.7 }
            : false
        }
        whileInView={
          !isDesktop && !prefersReducedMotion
            ? { opacity: 1, y: 0, rotate: 0 }
            : undefined
        }
        viewport={{ once: true, amount: 0.12 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { duration: 0.6, delay: (index % 3) * 0.1, ease: [0.22, 1, 0.36, 1] }
        }
      >
      <div
        data-float={prefersReducedMotion ? undefined : presentation.floatVariant}
        style={floatStyle}
        className="works-float-card"
      >
        <article className="group">
          {behanceHref ? (
            <a
              href={behanceHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`View ${work.title} on Behance`}
              className="block cursor-pointer rounded-[18px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e05a39]"
            >
              {cardInner}
            </a>
          ) : (
            <div className="block rounded-[18px]">{cardInner}</div>
          )}
        </article>
      </div>
      </motion.div>
    </div>
  );
});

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
            loading="eager"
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

function MobileWorksFeed({ works, prefersReducedMotion }: MobileWorksFeedProps) {
  const feedRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: feedRef,
    offset: ["start 0.72", "end 0.28"],
  });
  const glowY = useTransform(scrollYProgress, [0, 1], ["-6%", "94%"]);
  const glowOpacity = useTransform(scrollYProgress, [0, 0.06, 0.94, 1], [0, 1, 1, 0]);

  return (
    <div ref={feedRef} className="relative mx-auto max-w-[540px] px-4 pb-8 pt-2 md:hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-4 left-1/2 z-0 w-px -translate-x-1/2 bg-gradient-to-b from-transparent via-foreground/15 to-transparent"
      />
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
              <span
                style={{
                  background:
                    "radial-gradient(ellipse 65% 50% at 50% 50%, rgba(255, 106, 0, 0.36) 0%, rgba(255, 106, 0, 0.14) 52%, transparent 100%)",
                }}
                className="absolute inset-y-0 left-1/2 w-3 -translate-x-1/2"
              />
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

export function SelectedWork({ works, archiveCount }: SelectedWorkProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isDesktop = useIsDesktop();
  const galleryRef = useRef<HTMLDivElement | null>(null);

  // Split works into 3 staggered columns on desktop while preserving index order
  const desktopColumns = useMemo(() => {
    const cols: Array<Array<{ work: Work; index: number }>> = [[], [], []];
    works.forEach((work, index) => {
      cols[index % 3]!.push({ work, index });
    });
    return cols;
  }, [works]);

  return (
    <section
      id="work"
      aria-labelledby="selected-works-heading"
      className="relative scroll-mt-20 border-t border-rule bg-[var(--color-section-alt)] text-foreground"
    >
      {/* Section Header */}
      <div className="w-full px-5 pb-10 pt-20 sm:px-8 md:px-10 md:pb-14 md:pt-28 lg:px-12 xl:px-16">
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
              className="group inline-flex items-center gap-2.5 rounded-full border border-foreground/25 bg-transparent px-7 py-2.5 text-[15px] font-medium tracking-[-0.01em] text-foreground transition-all duration-300 ease-out hover:border-foreground/60 hover:bg-surface"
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

      {/* Gallery Body */}
      <div
        ref={galleryRef}
        className="w-full px-5 pb-8 sm:px-8 md:px-10 lg:px-12 xl:px-16"
      >
        {works.length === 0 ? (
          <p className="py-20 text-center text-lg text-muted-foreground">
            No featured projects selected for homepage yet.
          </p>
        ) : (
          <>
            {/* Desktop (>= 1024px): 3-column staggered asymmetric editorial gallery */}
            <div className="hidden lg:grid lg:grid-cols-3 lg:items-start lg:gap-8 xl:gap-10">
              {desktopColumns.map((colItems, colIdx) => (
                <div
                  key={colIdx}
                  className={`flex flex-col gap-8 xl:gap-10 ${
                    colIdx === 1 ? "pt-36 xl:pt-40" : colIdx === 2 ? "pt-16 xl:pt-20" : "pt-0"
                  }`}
                >
                  {colItems.map(({ work, index }) => (
                    <ReferenceGalleryCard
                      key={work.id}
                      work={work}
                      index={index}
                      presentation={CARD_PRESENTATIONS[index % CARD_PRESENTATIONS.length]!}
                      isDesktop={isDesktop}
                      prefersReducedMotion={prefersReducedMotion}
                    />
                  ))}
                </div>
              ))}
            </div>

            {/* Mobile (< 768px): Preserved Vertical Scroll-Tilt Feed with Traveling Rope Glow */}
            <MobileWorksFeed
              works={works}
              prefersReducedMotion={prefersReducedMotion}
            />

            {/* Tablet (768px–1023px): clean 2-column grid */}
            <div className="hidden md:grid md:grid-cols-2 md:gap-8 lg:hidden">
              {works.map((work, index) => (
                <ReferenceGalleryCard
                  key={work.id}
                  work={work}
                  index={index}
                  presentation={CARD_PRESENTATIONS[index % CARD_PRESENTATIONS.length]!}
                  isDesktop={isDesktop}
                  prefersReducedMotion={prefersReducedMotion}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Centered Archive Continuation Pill Button */}
      <div className="flex w-full justify-center px-5 pb-24 pt-12 sm:px-8 md:px-10 md:pb-32 md:pt-20 lg:px-12 xl:px-16">
        <Link
          to="/work"
          className="group inline-flex items-center gap-2.5 rounded-full border border-foreground/25 bg-background px-7 py-2.5 text-[15px] font-medium tracking-[-0.01em] text-foreground transition-all duration-300 ease-out hover:border-foreground/60 hover:bg-surface"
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
