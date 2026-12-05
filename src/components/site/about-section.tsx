import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import { Reveal } from "@/components/site/scroll-reveal";
import { ScrambleText } from "@/components/site/scramble-text";
import { WeightWave } from "@/components/site/weight-wave";
import seedWorks from "@/data/works.json";
import {
  DEFAULT_ABOUT_BACKGROUND_ANIMATION,
  siteSettingsQueryOptions,
  type Work,
} from "@/lib/works";

const ABOUT_BIO =
  "I'm Shan, a graphic designer from Kozhikode, India. I design logos, brand identities, packaging and posters for startups and creators. I give brands a strong visual identity that sets them apart.";

interface AboutSectionProps {
  works?: Work[];
}

const ROW_CONFIG = [
  { dir: -1, speed: 46, curveSign: -1, offsetRatio: 0 },
  { dir: 1, speed: 38, curveSign: -0.35, offsetRatio: 0.35 },
  { dir: -1, speed: 42, curveSign: 0.35, offsetRatio: 0.15 },
  { dir: 1, speed: 50, curveSign: 1, offsetRatio: 0.5 },
] as const;

export function AboutSection({ works }: AboutSectionProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const marqueeRef = useRef<HTMLDivElement | null>(null);
  const trackRefs = useRef<(HTMLDivElement | null)[]>([]);
  const tileRefs = useRef<(HTMLDivElement | null)[][]>([[], [], [], []]);
  const { data: settings } = useQuery(siteSettingsQueryOptions());
  const bgAnimation = settings?.aboutBackgroundAnimation ?? DEFAULT_ABOUT_BACKGROUND_ANIMATION;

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

  // 60fps curved or flat alternating marquee projection (zero overlap)
  useEffect(() => {
    if (!bgAnimation.enabled) return;
    const container = marqueeRef.current;
    if (!container) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let rafId = 0;
    let lastTime = performance.now();
    const offsets = ROW_CONFIG.map(() => 0);
    let initialized = false;
    const isCurved = bgAnimation.style !== "flat";

    const applyCurveFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const containerRect = container.getBoundingClientRect();
      const centerX = containerRect.left + containerRect.width / 2;
      const halfWidth = Math.max(180, containerRect.width / 2);

      for (let r = 0; r < ROW_CONFIG.length; r += 1) {
        const track = trackRefs.current[r];
        if (!track) continue;

        const loopWidth = track.scrollWidth / 2;
        if (loopWidth <= 0) continue;

        if (!initialized) {
          offsets[r] = -loopWidth * ROW_CONFIG[r].offsetRatio;
        }

        if (!motionQuery.matches) {
          offsets[r] += ROW_CONFIG[r].dir * ROW_CONFIG[r].speed * dt;
          if (offsets[r] <= -loopWidth) offsets[r] += loopWidth;
          if (offsets[r] >= 0) offsets[r] -= loopWidth;
        }

        track.style.transform = `translate3d(${offsets[r].toFixed(2)}px, 0, 0)`;

        const tiles = tileRefs.current[r];
        const curveSign = ROW_CONFIG[r].curveSign;

        for (let i = 0; i < tiles.length; i += 1) {
          const tile = tiles[i];
          if (!tile) continue;
          if (!isCurved) {
            tile.style.transform = "";
            continue;
          }
          const tileCenterX =
            containerRect.left + offsets[r] + tile.offsetLeft + tile.offsetWidth / 2;
          const nx = Math.max(-1.25, Math.min(1.25, (tileCenterX - centerX) / halfWidth));
          const nx2 = nx * nx;

          const scale = 0.88 + 0.12 * nx2;
          const rotateY = -nx * 24;
          const rotateZ = curveSign * nx * 1.4;
          const translateY = curveSign * nx2 * 10;

          tile.style.transform = `perspective(1050px) translate3d(0, ${translateY.toFixed(1)}px, 0) rotateY(${rotateY.toFixed(2)}deg) rotateZ(${rotateZ.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
        }
      }

      initialized = true;
      if (!motionQuery.matches) {
        rafId = window.requestAnimationFrame(applyCurveFrame);
      }
    };

    rafId = window.requestAnimationFrame(applyCurveFrame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [imageRows, bgAnimation.enabled, bgAnimation.style]);

  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="relative scroll-mt-20 overflow-hidden border-t border-rule bg-[var(--color-section-alt)] py-20 sm:py-24 md:py-32"
    >
      {/* Background Alternating Left/Right Curved Display Collage */}
      {bgAnimation.enabled && (
        <div
          ref={marqueeRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 flex flex-col justify-center gap-3 overflow-hidden opacity-[0.42] select-none sm:gap-3.5 md:gap-4 dark:opacity-[0.46]"
        >
          {ROW_CONFIG.map((_, rowIdx) => (
            <div key={rowIdx} className="w-full overflow-visible">
              <div
                ref={(el) => {
                  trackRefs.current[rowIdx] = el;
                }}
                className="flex w-max items-center gap-3 will-change-transform sm:gap-3.5 md:gap-4"
              >
                {imageRows[rowIdx]?.map((src, imgIdx) => (
                  <div
                    key={`${rowIdx}-${imgIdx}`}
                    ref={(el) => {
                      if (!tileRefs.current[rowIdx]) tileRefs.current[rowIdx] = [];
                      tileRefs.current[rowIdx][imgIdx] = el;
                    }}
                    className="h-24 w-40 shrink-0 overflow-hidden rounded-none bg-[#141413] shadow-md will-change-transform sm:h-32 sm:w-56 md:h-40 md:w-72 lg:h-44 lg:w-80"
                  >
                    <img
                      src={src}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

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
