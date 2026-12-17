import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { AboutSection } from "@/components/site/about-section";
import { JsonLd } from "@/components/site/json-ld";
import { Reveal } from "@/components/site/scroll-reveal";
import { SelectedWork } from "@/components/site/selected-work";
import { DESIGNER_PROFILE } from "@/data/profile";
import { buildHomeJsonLd, DEFAULT_OG_IMAGE, SITE_NAME, SITE_URL } from "@/lib/seo";
import { useIsDesktop } from "@/lib/use-is-desktop";
import { useRestoreListingScroll } from "@/lib/scroll-restore";
import {
  ensureHomepageWorksData,
  ensureWorksData,
  homepageWorksQueryOptions,
  worksQueryOptions,
} from "@/lib/works";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: `${SITE_NAME} — Graphic Designer & Visual Storyteller` },
      {
        name: "description",
        content:
          "Portfolio of Shan Mohammed PC — independent graphic designer in Kozhikode, India working across brand identity, packaging design, illustration, ad campaigns, and photo manipulation.",
      },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:title", content: `${SITE_NAME} — Graphic Designer & Visual Storyteller` },
      {
        property: "og:description",
        content:
          "Brand identity, packaging design, illustrated storytelling, social media campaigns, and photo manipulation by Shan Mohammed PC.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE_URL}/` },
      { property: "og:image", content: DEFAULT_OG_IMAGE },
      {
        property: "og:image:alt",
        content: "Shan Mohammed PC — Graphic Designer & Visual Storyteller",
      },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: `${SITE_NAME} — Graphic Designer & Visual Storyteller` },
      {
        name: "twitter:description",
        content:
          "Brand identity, packaging design, illustrated storytelling, social media campaigns, and photo manipulation by Shan Mohammed PC.",
      },
      { name: "twitter:image", content: DEFAULT_OG_IMAGE },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/` }],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      ensureHomepageWorksData(context.queryClient),
      ensureWorksData(context.queryClient),
    ]);
  },
  component: Index,
});

function Index() {
  useRestoreListingScroll("/");
  const { data: featuredWorks } = useSuspenseQuery(homepageWorksQueryOptions());
  const { data: allWorks } = useSuspenseQuery(worksQueryOptions());
  const isDesktop = useIsDesktop();
  const [loopTransitioning, setLoopTransitioning] = useState(false);

  useEffect(() => {
    const BOTTOM_TOLERANCE_PX = 24;
    const REQUIRED_SCROLLS = 3;
    const WHEEL_GESTURE_GAP_MS = 65;
    const WHEEL_DELTA_FALLBACK = 260;
    const TOUCH_THRESHOLD = 40;
    const SETTLE_MS = 280;
    const RESET_IDLE_MS = 3000;
    const COOLDOWN_MS = 1000;

    let wasAtBottom = false;
    let reachedBottomAt = 0;
    let scrollAttempts = 0;
    let wheelDeltaAccum = 0;
    let lastAttemptAt = 0;
    let lastWheelEventAt = 0;
    let lastWrapAt = 0;
    let touchStartY: number | null = null;
    let touchStartedAtBottom = false;
    const timers: number[] = [];

    const isAtBottom = () => {
      const docHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight,
      );
      return docHeight - (window.scrollY + window.innerHeight) <= BOTTOM_TOLERANCE_PX;
    };

    const resetAttempts = () => {
      scrollAttempts = 0;
      wheelDeltaAccum = 0;
      lastAttemptAt = 0;
    };

    const jumpToTopInstant = () => {
      const htmlEl = document.documentElement;
      const bodyEl = document.body;
      const prevBehavior = htmlEl.style.scrollBehavior;
      htmlEl.style.scrollBehavior = "auto";
      bodyEl.style.scrollBehavior = "auto";
      // Force style flush so CSS `html { scroll-behavior: smooth }` cannot animate backward
      void htmlEl.offsetHeight;
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
      htmlEl.scrollTop = 0;
      bodyEl.scrollTop = 0;
      window.setTimeout(() => {
        htmlEl.style.scrollBehavior = prevBehavior;
        bodyEl.style.scrollBehavior = "";
      }, 120);
    };

    const wrapToHome = () => {
      const now = Date.now();
      if (now - lastWrapAt < COOLDOWN_MS) return;
      lastWrapAt = now;
      resetAttempts();

      const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (prefersReduced) {
        jumpToTopInstant();
        return;
      }

      // Direct forward loop transition: dissolve briefly, jump directly to top (no backward scroll), then reveal Home
      setLoopTransitioning(true);
      const t1 = window.setTimeout(() => {
        jumpToTopInstant();
        const t2 = window.setTimeout(() => {
          setLoopTransitioning(false);
        }, 60);
        timers.push(t2);
      }, 160);
      timers.push(t1);
    };

    const recordAttempt = () => {
      const now = Date.now();
      if (now - lastAttemptAt > RESET_IDLE_MS) {
        scrollAttempts = 0;
      }
      lastAttemptAt = now;
      scrollAttempts += 1;
      if (scrollAttempts >= REQUIRED_SCROLLS) {
        wrapToHome();
      }
    };

    const onScroll = () => {
      const atBottom = isAtBottom();
      if (atBottom && !wasAtBottom) {
        reachedBottomAt = Date.now();
        resetAttempts();
      }
      if (!atBottom) {
        resetAttempts();
      }
      wasAtBottom = atBottom;
    };

    const onWheel = (e: WheelEvent) => {
      if (e.deltaY <= 0 || !isAtBottom()) {
        if (e.deltaY < 0) resetAttempts();
        return;
      }
      const now = Date.now();
      if (now - reachedBottomAt < SETTLE_MS) return;

      wheelDeltaAccum += e.deltaY;
      const isNewGesture = now - lastWheelEventAt > WHEEL_GESTURE_GAP_MS;
      lastWheelEventAt = now;

      if (wheelDeltaAccum >= WHEEL_DELTA_FALLBACK) {
        wrapToHome();
        return;
      }
      if (isNewGesture && e.deltaY >= 4) {
        recordAttempt();
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0]?.clientY ?? null;
      touchStartedAtBottom = isAtBottom();
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!touchStartedAtBottom || touchStartY === null || !isAtBottom()) return;
      const currentY = e.touches[0]?.clientY;
      if (typeof currentY !== "number") return;
      if (touchStartY - currentY >= TOUCH_THRESHOLD) {
        touchStartY = null;
        touchStartedAtBottom = false;
        if (Date.now() - reachedBottomAt >= SETTLE_MS) {
          recordAttempt();
        }
      }
    };

    const onTouchEnd = () => {
      touchStartY = null;
      touchStartedAtBottom = false;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, []);

  return (
    <main>
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-50 bg-background transition-opacity duration-200 ease-out ${
          loopTransitioning ? "opacity-100" : "opacity-0"
        }`}
      />
      <JsonLd data={buildHomeJsonLd()} />
      {/* Hero — Minimalist Monochrome Studio Composition matching Reference */}
      <section
        id="overview"
        className="relative mx-auto flex min-h-0 max-w-[1360px] flex-col justify-center overflow-x-clip px-6 pb-14 pt-12 md:min-h-[min(calc(100vh-5rem),760px)] md:justify-between md:px-12 md:pb-0 md:pt-6 lg:min-h-[calc(100vh-5rem)] lg:px-16"
      >
        {/* Subtle grid background on phone (< 768px) only */}
        <div
          aria-hidden="true"
          className="mobile-hero-grid pointer-events-none absolute inset-0 z-0 md:hidden"
        />

        <div className="relative z-10 grid flex-1 items-stretch gap-6 sm:gap-8 md:min-h-[min(calc(100vh-5.5rem),740px)] md:grid-cols-12 md:gap-8 lg:min-h-[calc(100vh-5.5rem)]">
          {/* Left Typographic Identity (Vertically Balanced) + Bottom-Left Description */}
          <div className="flex flex-col justify-start gap-7 pb-0 pt-2 md:col-span-6 md:justify-between md:gap-8 md:pb-[96px] md:pt-[110px] lg:pb-[180px] lg:pt-[200px] xl:pb-[196px] xl:pt-[215px]">
            <div className="space-y-2.5 md:space-y-0">
              <p className="animate-soft-enter text-[15px] font-normal tracking-[0.02em] text-[#9b9b9b] md:hidden">
                I&rsquo;M !!
              </p>
              <h1 className="font-hero text-[clamp(1.85rem,7.2vw,2.45rem)] font-medium uppercase leading-[1.06] tracking-[-0.015em] text-foreground sm:text-[clamp(2.1rem,5vw,4.45rem)]">
                <span className="block overflow-hidden">
                  <span className="animate-hero-line block">SHAN</span>
                </span>
                <span className="mt-2 block overflow-hidden text-[#767676] sm:mt-3.5">
                  <span
                    className="animate-hero-line block"
                    style={{ animationDelay: "90ms" }}
                  >
                    MOHAMMED PC
                  </span>
                </span>
              </h1>
            </div>

            <div className="animate-soft-enter" style={{ animationDelay: "200ms" }}>
              <p className="max-w-[290px] text-[15px] font-normal leading-[1.55] text-foreground/65 md:max-w-[260px] md:leading-[1.6] md:text-foreground/85">
                Graphic design, visual
                <br className="hidden md:inline" />{" "}
                identities and creative
                <br className="hidden md:inline" />{" "}
                concepts
              </p>
            </div>
          </div>

          {/* Right Portrait Cutout (only mounted on tablet/laptop/desktop >= 768px to avoid eager mobile downloads) */}
          {isDesktop && (
            <div
              className="hidden min-w-0 w-full items-end justify-end self-end md:col-span-6 md:mt-0 md:flex md:justify-end md:pb-0 md:pr-0 animate-soft-enter"
              style={{ animationDelay: "140ms" }}
            >
              <div className="relative flex h-[480px] w-full min-w-0 items-end justify-end md:h-[clamp(480px,68vw,720px)] md:-translate-y-[32px] md:translate-x-[56px] lg:h-[clamp(600px,90vh,860px)] lg:-translate-y-[80px] lg:translate-x-[112px] xl:-translate-y-[85px] xl:translate-x-[150px]">
                {/* Light theme portrait */}
                <img
                  src="/shan-portrait.png"
                  alt="Shan Mohammed pc — Graphic Designer"
                  width={905}
                  height={1076}
                  loading="eager"
                  decoding="sync"
                  fetchPriority="high"
                  className="hero-portrait-mask hero-portrait-light pointer-events-none relative z-[1] block h-full w-auto max-w-none object-contain object-bottom"
                />
                {/* Dark theme portrait — preloaded and crossfaded via data-theme="dark" */}
                <img
                  src="/shan-portraitblack.png"
                  alt=""
                  aria-hidden="true"
                  width={1111}
                  height={1416}
                  loading="eager"
                  decoding="async"
                  className="hero-portrait-mask hero-portrait-dark pointer-events-none absolute bottom-0 right-0 z-[1] block h-full w-auto max-w-none object-contain object-bottom"
                />
                {/* Bottom mist — dissolves lower waist into active page background */}
                <div
                  aria-hidden="true"
                  className="hero-portrait-mist pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-[14%]"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Editorial About Card Section */}
      <AboutSection works={allWorks} />

      {/* Selected Work Gallery */}
      <SelectedWork works={featuredWorks} archiveCount={allWorks.length} />

      {/* Skills & Expertise Section */}
      <section id="skills" className="scroll-mt-20 border-t border-rule">
        <div className="mx-auto max-w-[1360px] px-6 py-20 md:px-12 md:py-28 lg:px-16">
          <div className="grid gap-12 md:grid-cols-12">
            <div className="md:col-span-4">
              <Reveal>
                <p className="font-label normal-case text-primary">Skills &amp; Expertise</p>
              </Reveal>
              <Reveal delay={60}>
                <h2 className="mt-3 font-heading text-3xl font-medium text-foreground sm:text-4xl">
                  Services
                </h2>
              </Reveal>
              <Reveal delay={120}>
                <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
                  Helping startups, brands and creators look the way they deserve to look.
                </p>
              </Reveal>
            </div>

            <div className="md:col-span-8">
              <ul className="divide-y divide-rule border-y border-rule">
                {DESIGNER_PROFILE.capabilities.map((cap, idx) => (
                  <li key={cap.title}>
                    <Reveal delay={Math.min(idx * 50, 250)}>
                      <div className="grid gap-3 py-6 sm:grid-cols-12 sm:items-center sm:gap-6">
                        <span className="font-label text-[11px] text-muted-foreground sm:col-span-1">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <div className="sm:col-span-5">
                          <h3 className="font-heading text-xl font-medium text-foreground">
                            {cap.title}
                          </h3>
                        </div>
                        <p className="text-sm leading-relaxed text-muted-foreground sm:col-span-6">
                          {cap.shortDetail}
                        </p>
                      </div>
                    </Reveal>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
