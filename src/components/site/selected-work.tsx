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
        className={`relative w-full overflow-hidden rounded-[18px] border border-white/10 bg-[#121211] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)] transition-[border-color,box-shadow] duration-500 group-hover:border-white/25 group-hover:shadow-[0_32px_70px_-22px_rgba(0,0,0,0.95)] ${presentation.aspectClass}`}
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
          <div className="flex h-full w-full items-center justify-center bg-[#161615] text-xs text-white/40">
            No cover image
          </div>
        )}
      </div>

      {/* Metadata bar below image: [01] pill + Title + Subtitle/Category (left) & circular ↗ button (right) */}
      <div className="mt-4 flex items-center justify-between gap-3 px-0.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/[0.08] px-2.5 py-0.5 font-label text-[10px] font-medium tracking-[0.08em] text-white transition-colors duration-300 group-hover:border-white group-hover:bg-white group-hover:text-black">
              {num}
            </span>
            <h3 className="truncate font-heading text-lg font-medium tracking-[-0.02em] text-white transition-colors duration-300 group-hover:text-white sm:text-[1.2rem]">
              {work.title || "Untitled Project"}
            </h3>
          </div>
          <p className="mt-1 truncate pl-[42px] text-[13px] text-white/55">
            {work.subtitle || work.category}
          </p>
        </div>

        {behanceHref && (
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/[0.07] text-white transition-all duration-300 group-hover:scale-105 group-hover:border-white group-hover:bg-white group-hover:text-black">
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
      className="relative scroll-mt-20 border-t border-white/10 bg-[#0b0b0b] text-[#f1efe9]"
    >
      {/* Section Header */}
      <div className="w-full px-5 pb-10 pt-20 sm:px-8 md:px-10 md:pb-14 md:pt-28 lg:px-12 xl:px-16">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <Reveal variant="fade">
              <p className="font-label normal-case text-[#e05a39]">Selected Works</p>
            </Reveal>
            <Reveal variant="up" delay={70}>
              <h2
                id="selected-works-heading"
                className="mt-3 font-heading text-3xl font-medium tracking-[-0.025em] text-white sm:text-4xl md:text-5xl"
              >
                Things I&apos;ve Created.
              </h2>
            </Reveal>
            <Reveal variant="fade" delay={130}>
              <p className="mt-4 max-w-xl text-[15px] leading-[1.65] text-white/65">
                Selected identity systems, packaging concepts, editorial illustrations, and visual
                campaigns crafted across independent commissions and studio explorations.
              </p>
            </Reveal>
          </div>

          <Reveal variant="fade" delay={160}>
            <Link
              to="/work"
              className="group inline-flex items-center gap-2.5 rounded-full border border-white/25 bg-transparent px-7 py-2.5 text-[15px] font-medium tracking-[-0.01em] text-white transition-all duration-300 ease-out hover:border-white/60 hover:bg-white/10"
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
          <p className="py-20 text-center text-lg text-white/55">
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

            {/* Mobile & Tablet (< 1024px): clean 1-col mobile / 2-col tablet */}
            <div className="grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-8 lg:hidden">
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
          className="group inline-flex items-center gap-2.5 rounded-full border border-white/25 bg-black px-7 py-2.5 text-[15px] font-medium tracking-[-0.01em] text-white transition-all duration-300 ease-out hover:border-white/60 hover:bg-white/10"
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
