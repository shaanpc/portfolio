import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef, type CSSProperties } from "react";
import { Reveal } from "@/components/site/scroll-reveal";
import { ScrambleText } from "@/components/site/scramble-text";
import { WeightWave } from "@/components/site/weight-wave";
import seedWorks from "@/data/works.json";
import { siteSettingsQueryOptions, type Work } from "@/lib/works";

const ABOUT_BIO =
  "I'm Shan, a graphic designer from Kozhikode, India. I design logos, brand identities, packaging and posters for startups and creators. I give brands a strong visual identity that sets them apart.";

interface AboutSectionProps {
  works?: Work[];
}

const ROW_CONFIG = [
  { dir: "left" as const, duration: "42s", offsetClass: "pl-0" },
  { dir: "right" as const, duration: "48s", offsetClass: "pl-10 sm:pl-20" },
  { dir: "left" as const, duration: "44s", offsetClass: "pl-4 sm:pl-10" },
  { dir: "right" as const, duration: "50s", offsetClass: "pl-14 sm:pl-28" },
];

const TILE_TILTS = [
  "-rotate-[1.6deg]",
  "rotate-[1.3deg]",
  "rotate-0",
  "-rotate-[1.2deg]",
  "rotate-[1.5deg]",
  "-rotate-[1deg]",
];

export function AboutSection({ works }: AboutSectionProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const { data: settings } = useQuery(siteSettingsQueryOptions());

  const imageRows = useMemo(() => {
    const customPhotos = (settings?.aboutGalleryImages ?? []).filter((src) =>
      Boolean(src && src.trim()),
    );
    const sourceImages =
      customPhotos.length > 0
        ? customPhotos
        : (works && works.length > 0 ? works : (seedWorks as Partial<Work>[]))
            .map((w) => w.imageSrc)
            .filter((src): src is string => Boolean(src && src.trim()));

    const pool =
      sourceImages.length > 0
        ? sourceImages
        : ["/projects/covers/traces-illustration-story.jpg"];
    const padded: string[] = [];
    while (padded.length < 8) {
      padded.push(...pool);
    }

    return ROW_CONFIG.map((_, rowIdx) => {
      const offset = (rowIdx * 3) % padded.length;
      const rotated = [...padded.slice(offset), ...padded.slice(0, offset)].slice(0, 8);
      return [...rotated, ...rotated];
    });
  }, [settings?.aboutGalleryImages, works]);

  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="relative scroll-mt-20 overflow-hidden border-t border-rule bg-[var(--color-section-alt)] py-20 sm:py-24 md:py-32"
    >
      {/* Background Alternating Left/Right Collage Marquee */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 flex flex-col justify-center gap-6 overflow-hidden opacity-[0.42] select-none sm:gap-7 md:gap-8 dark:opacity-[0.46]"
      >
        {ROW_CONFIG.map((row, rowIdx) => (
          <div key={rowIdx} className={`w-full overflow-visible ${row.offsetClass}`}>
            <div
              style={{ "--marquee-duration": row.duration } as CSSProperties}
              className={`flex w-max items-center gap-5 sm:gap-6 md:gap-7 ${
                row.dir === "left" ? "about-marquee-left" : "about-marquee-right"
              }`}
            >
              {imageRows[rowIdx]?.map((src, imgIdx) => {
                const tiltClass = TILE_TILTS[(rowIdx * 3 + imgIdx) % TILE_TILTS.length];
                return (
                  <div
                    key={`${rowIdx}-${imgIdx}`}
                    className={`h-24 w-40 shrink-0 overflow-hidden rounded-[2px] bg-[#141413] shadow-md sm:h-32 sm:w-56 md:h-40 md:w-72 lg:h-44 lg:w-80 ${tiltClass}`}
                  >
                    <img
                      src={src}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Soft edge fade so top/bottom blend cleanly into adjacent sections */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-[var(--color-section-alt)] via-transparent to-[var(--color-section-alt)]"
      />

      <div className="relative z-10 mx-auto max-w-[1360px] px-4 sm:px-6 md:px-12 lg:px-16">
        <Reveal variant="up" className="mx-auto max-w-[1040px]">
          <div
            ref={cardRef}
            className="rounded-[24px] border border-[var(--color-section-card-border)] bg-[var(--color-section-card)]/92 px-7 py-10 shadow-[0_14px_38px_-6px_rgba(0,0,0,0.09),0_4px_14px_-2px_rgba(0,0,0,0.05)] backdrop-blur-md dark:shadow-[0_18px_44px_-8px_rgba(0,0,0,0.55)] sm:rounded-[28px] sm:px-12 sm:py-14 md:px-16 md:py-16 lg:px-20 lg:py-20"
          >
            {/* Subtle section label */}
            <Reveal variant="fade" delay={40}>
              <p className="font-label text-primary">02 / About</p>
            </Reveal>

            {/* Interactive Weight Wave Prominent Line */}
            <Reveal variant="up" delay={90} className="mt-4 overflow-x-clip">
              <div id="about-heading">
                <WeightWave
                  as="h2"
                  text="Design with purpose."
                  activeContainerRef={cardRef}
                  className="font-['Funnel_Display','Manrope',sans-serif] text-[clamp(1.6rem,3.8vw,3.15rem)] font-medium leading-[1.14] tracking-[-0.025em] text-foreground"
                />
              </div>
            </Reveal>

            {/* Primary Editorial About Statement */}
            <Reveal variant="fade" delay={160}>
              <ScrambleText
                text={ABOUT_BIO}
                className="mt-6 max-w-[44ch] font-heading text-[clamp(1.12rem,1.95vw,1.5rem)] font-normal leading-[1.6] tracking-[-0.015em] text-[#4a4a48] dark:text-foreground/80"
              />
            </Reveal>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
