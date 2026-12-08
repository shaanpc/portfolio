import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Reveal } from "@/components/site/scroll-reveal";
import { ScrambleText } from "@/components/site/scramble-text";
import { WeightWave } from "@/components/site/weight-wave";
import seedWorks from "@/data/works.json";
import { useIsDesktop } from "@/lib/use-is-desktop";
import {
  DEFAULT_ABOUT_BACKGROUND_ANIMATION,
  getResponsiveCoverProps,
  siteSettingsQueryOptions,
  type Work,
} from "@/lib/works";

const CurvedPanoramicGallery = lazy(() =>
  import("@/components/site/curved-panoramic-gallery").then((m) => ({
    default: m.CurvedPanoramicGallery,
  })),
);

const ABOUT_BIO =
  "I'm Shan, a graphic designer from Kozhikode, India. I design logos, brand identities, packaging and posters for startups and creators. I give brands a strong visual identity that sets them apart.";

interface AboutSectionProps {
  works?: Work[];
}

// Mobile (< 768px): Row 1 & 3 move right, Row 2 & 4 move left
const MOBILE_MARQUEE_ROWS = [
  { dir: "right" as const, duration: "36s" },
  { dir: "left" as const, duration: "40s" },
  { dir: "right" as const, duration: "38s" },
  { dir: "left" as const, duration: "42s" },
];

export function AboutSection({ works }: AboutSectionProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const isDesktop = useIsDesktop();
  const [isAboutInView, setIsAboutInView] = useState(false);
  const { data: settings } = useQuery(siteSettingsQueryOptions());
  const bgAnimation = settings?.aboutBackgroundAnimation ?? DEFAULT_ABOUT_BACKGROUND_ANIMATION;

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || isDesktop || !("IntersectionObserver" in window)) {
      setIsAboutInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsAboutInView(entry.isIntersecting);
      },
      { rootMargin: "160px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isDesktop]);

  const poolImages = useMemo(() => {
    const customPhotos = (settings?.aboutGalleryImages ?? []).filter((src) =>
      Boolean(src && src.trim()),
    );
    const sourceImages =
      customPhotos.length > 0
        ? customPhotos
        : (works && works.length > 0 ? works : (seedWorks as Partial<Work>[]))
            .map((w) => w.imageSrc)
            .filter((src): src is string => Boolean(src && src.trim()));

    return sourceImages.length > 0
      ? sourceImages
      : ["/projects/covers/traces-illustration-story.jpg"];
  }, [settings?.aboutGalleryImages, works]);

  const mobileRows = useMemo(() => {
    // Cap unique marquee images on mobile to 6 to minimize image decode & memory overhead
    const mobilePool = poolImages.slice(0, 6);
    const padded: string[] = [];
    while (padded.length < 6) {
      padded.push(...mobilePool);
    }
    return MOBILE_MARQUEE_ROWS.map((_, rowIdx) => {
      const offset = (rowIdx * 2) % padded.length;
      const slice = [...padded.slice(offset), ...padded.slice(0, offset)].slice(0, 6);
      return [...slice, ...slice];
    });
  }, [poolImages]);

  return (
    <section
      ref={sectionRef}
      id="about"
      aria-labelledby="about-heading"
      data-marquee-paused={!isAboutInView ? "true" : "false"}
      className="relative scroll-mt-20 overflow-hidden bg-[var(--color-section-alt)] py-16 sm:py-24 md:py-32"
    >
      {/* Mobile (< 768px): 4-row horizontal alternating gallery (Rows 1 & 3 right, Rows 2 & 4 left) */}
      {bgAnimation.enabled && !isDesktop && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 flex flex-col justify-center gap-3 overflow-hidden opacity-[0.4] select-none md:hidden dark:opacity-[0.44]"
        >
          {MOBILE_MARQUEE_ROWS.map((row, rowIdx) => (
            <div key={rowIdx} className="w-full overflow-hidden">
              <div
                style={{ "--marquee-duration": row.duration } as CSSProperties}
                className={`flex w-max items-center gap-3 ${
                  row.dir === "right" ? "about-marquee-right" : "about-marquee-left"
                }`}
              >
                {mobileRows[rowIdx]?.map((src, imgIdx) => (
                  <div
                    key={`${rowIdx}-${imgIdx}`}
                    className="h-20 w-32 shrink-0 overflow-hidden rounded-[2px] bg-[#141413]"
                  >
                    <img
                      src={src}
                      {...getResponsiveCoverProps(src, "128px")}
                      alt=""
                      width={128}
                      height={80}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Desktop & Tablet (>= 768px): Preserved 3D Curved Panoramic Gallery (never mounted on mobile) */}
      {bgAnimation.enabled && isDesktop && (
        <div className="hidden md:block">
          <Suspense fallback={null}>
            <CurvedPanoramicGallery images={poolImages} styleMode={bgAnimation.style} />
          </Suspense>
        </div>
      )}

      {/* Mobile vertical top/bottom opacity fade (< 768px) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-[var(--color-section-alt)] via-transparent to-[var(--color-section-alt)] md:hidden"
      />

      {/* Desktop subtle top/bottom edge blend (>= 768px, unchanged) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-[1] hidden h-10 bg-gradient-to-b from-[var(--color-section-alt)] to-transparent md:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] hidden h-10 bg-gradient-to-t from-[var(--color-section-alt)] to-transparent md:block"
      />

      <div className="relative z-10 mx-auto max-w-[1360px] px-4 sm:px-6 md:px-12 lg:px-16">
        <Reveal variant="up" className="mx-auto max-w-[305px] sm:max-w-[1040px]">
          <div
            ref={cardRef}
            className="rounded-[18px] border border-[var(--color-section-card-border)] bg-[var(--color-section-card)]/[0.97] px-4 py-5 shadow-[0_14px_38px_-6px_rgba(0,0,0,0.09),0_4px_14px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_18px_44px_-8px_rgba(0,0,0,0.55)] sm:rounded-[28px] sm:px-12 sm:py-14 md:bg-[var(--color-section-card)]/92 md:px-16 md:py-16 md:backdrop-blur-md lg:px-20 lg:py-20"
          >
            {/* Subtle section label */}
            <Reveal variant="fade" delay={40}>
              <p className="font-label normal-case text-[10px] text-primary sm:text-xs">About</p>
            </Reveal>

            {/* Interactive Weight Wave Prominent Line */}
            <Reveal variant="up" delay={90} className="mt-2.5 overflow-x-clip sm:mt-4">
              <div id="about-heading">
                <WeightWave
                  as="h2"
                  text="Design with purpose."
                  activeContainerRef={cardRef}
                  className="font-['Funnel_Display','Manrope',sans-serif] text-[1.25rem] font-medium leading-[1.14] tracking-[-0.025em] text-foreground sm:text-[clamp(1.6rem,3.8vw,3.15rem)]"
                />
              </div>
            </Reveal>

            {/* Primary Editorial About Statement */}
            <Reveal variant="fade" delay={160}>
              <ScrambleText
                text={ABOUT_BIO}
                className="mt-3 max-w-[44ch] font-heading text-[12.5px] font-normal leading-[1.55] tracking-[-0.015em] text-[#4a4a48] dark:text-foreground/80 sm:mt-6 sm:text-[clamp(1.12rem,1.95vw,1.5rem)] sm:leading-[1.6]"
              />
            </Reveal>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
