import type { QueryClient } from "@tanstack/react-query";
import type { AnyRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { preloadAndDecodeImage, preloadImages } from "@/lib/preload";
import {
  homepageWorksQueryOptions,
  siteSettingsQueryOptions,
  worksQueryOptions,
  type Work,
} from "@/lib/works";

type PreloaderPhase = "loading" | "holding" | "fading" | "done";

const HOLD_DURATION_MS = 320;
const FADE_DURATION_MS = 420;

interface InitialPreloaderProps {
  queryClient: QueryClient;
  router: AnyRouter;
}

/**
 * Full-screen initial preloader that waits for Firebase data, fonts,
 * and browser decoding of all required homepage/project cover images
 * before revealing the completed portfolio.
 */
export function InitialPreloader({ queryClient, router }: InitialPreloaderProps) {
  const [phase, setPhase] = useState<PreloaderPhase>("loading");
  const [displayProgress, setDisplayProgress] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const targetProgressRef = useRef(0);
  const displayProgressRef = useRef(0);
  const phaseRef = useRef<PreloaderPhase>("loading");

  useEffect(() => {
    let cancelled = false;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setPrefersReducedMotion(reducedMotion);

    const milestones = {
      logoAndDom: 0, // up to 10
      fonts: 0, // up to 15
      firebaseData: 0, // up to 20
      images: 0, // up to 50
      layoutAndLoad: 0, // up to 5
    };

    const recomputeTarget = () => {
      const sum =
        milestones.logoAndDom +
        milestones.fonts +
        milestones.firebaseData +
        milestones.images +
        milestones.layoutAndLoad;
      targetProgressRef.current = Math.min(100, Math.round(sum * 100) / 100);
    };

    const timers: number[] = [];
    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timers.push(id);
      return id;
    };

    const startFadeOut = () => {
      if (cancelled || phaseRef.current === "fading" || phaseRef.current === "done") return;
      phaseRef.current = "fading";
      setPhase("fading");
      schedule(() => {
        if (cancelled) return;
        phaseRef.current = "done";
        setPhase("done");
      }, reducedMotion ? 160 : FADE_DURATION_MS + 40);
    };

    const startHoldThenFade = () => {
      if (cancelled || phaseRef.current !== "loading") return;
      phaseRef.current = "holding";
      setPhase("holding");
      schedule(startFadeOut, reducedMotion ? 160 : HOLD_DURATION_MS);
    };

    // Run real readiness pipeline
    (async () => {
      // 1. Logo asset + DOM readiness (10%)
      const domReadyPromise =
        document.readyState !== "loading"
          ? Promise.resolve()
          : new Promise<void>((res) =>
              document.addEventListener("DOMContentLoaded", () => res(), { once: true }),
            );

      await Promise.all([
        preloadAndDecodeImage("/shan-logo.png", { retries: 2, timeoutMs: 8000 }),
        domReadyPromise,
      ]);
      if (cancelled) return;
      milestones.logoAndDom = 10;
      recomputeTarget();

      // 2. Fonts readiness (15%) — runs alongside Firebase fetch
      const fontsPromise = (
        document.fonts?.ready
          ? document.fonts.ready.catch(() => undefined)
          : Promise.resolve()
      ).then(() => {
        if (cancelled) return;
        milestones.fonts = 15;
        recomputeTarget();
      });

      // 3. Firebase data readiness via deduplicated TanStack Query cache (20%)
      const [worksResult, , settingsResult] = await Promise.allSettled([
        queryClient.ensureQueryData(worksQueryOptions()),
        queryClient.ensureQueryData(homepageWorksQueryOptions()),
        queryClient.ensureQueryData(siteSettingsQueryOptions()),
      ]);
      if (cancelled) return;
      milestones.firebaseData = 20;
      recomputeTarget();

      const works: Work[] = worksResult.status === "fulfilled" ? worksResult.value : [];
      const settings =
        settingsResult.status === "fulfilled" ? settingsResult.value : null;

      // 4. Collect all critical initial homepage & section images (50%)
      const requiredUrls: string[] = [];

      // Hero portrait cutouts (mounted on >= 768px)
      if (window.innerWidth >= 768) {
        requiredUrls.push("/shan-portrait.png", "/shan-portraitblack.png");
      }

      // All published project cover images (currently 13)
      for (const work of works) {
        if (work.imageSrc) requiredUrls.push(work.imageSrc);
      }

      // About section gallery background images
      for (const src of settings?.aboutGalleryImages ?? []) {
        if (src) requiredUrls.push(src);
      }

      await preloadImages(
        requiredUrls,
        (completed, total) => {
          if (cancelled) return;
          milestones.images = total === 0 ? 50 : (completed / total) * 50;
          recomputeTarget();
        },
        { retries: 2, retryDelayMs: 400, timeoutMs: 15000 },
      );

      await fontsPromise;
      if (cancelled) return;

      // 5. Window load + router settle + initial layout paint (5%)
      const windowLoadPromise =
        document.readyState === "complete"
          ? Promise.resolve()
          : new Promise<void>((res) => {
              const onDone = () => res();
              window.addEventListener("load", onDone, { once: true });
              schedule(onDone, 5000);
            });

      const routerSettlePromise =
        router.state.status === "idle" && !router.state.isLoading
          ? Promise.resolve()
          : new Promise<void>((res) => {
              const unsub = router.subscribe("onResolved", () => {
                unsub();
                res();
              });
              schedule(() => {
                unsub();
                res();
              }, 2000);
            });

      await Promise.all([windowLoadPromise, routerSettlePromise]);
      if (cancelled) return;

      await new Promise<void>((res) => window.requestAnimationFrame(() => res()));
      if (cancelled) return;

      milestones.layoutAndLoad = 5;
      recomputeTarget();
    })();

    // Smoothly interpolate displayed percentage & clip-path toward actual readiness target
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(48, Math.max(8, now - lastTs));
      lastTs = now;

      const target = targetProgressRef.current;
      const current = displayProgressRef.current;

      if (reducedMotion) {
        displayProgressRef.current = target;
        setDisplayProgress(target);
        if (target >= 100) {
          startHoldThenFade();
          return;
        }
      } else if (current < target) {
        const step = Math.max((target - current) * (dt / 110), dt * 0.045);
        const next = Math.min(target, current + step);
        displayProgressRef.current = next;
        setDisplayProgress(next);

        if (next >= 99.8 && target >= 100) {
          displayProgressRef.current = 100;
          setDisplayProgress(100);
          startHoldThenFade();
          return;
        }
      } else if (target >= 100 && current >= 100) {
        startHoldThenFade();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      timers.forEach((id) => window.clearTimeout(id));
      phaseRef.current = "loading";
      displayProgressRef.current = 0;
      targetProgressRef.current = 0;
    };
  }, [queryClient, router]);

  if (phase === "done") {
    return null;
  }

  const isFading = phase === "fading";
  const pct = Math.min(100, Math.max(0, Math.round(displayProgress)));
  const insetTop = Math.max(0, Math.min(100, 100 - displayProgress));

  return (
    <div
      role="status"
      aria-label={`Loading portfolio ${pct}%`}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center gap-6 bg-black px-6 select-none transition-opacity ease-out ${
        isFading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      style={{
        transitionDuration: `${prefersReducedMotion ? 150 : FADE_DURATION_MS}ms`,
      }}
    >
      <div className="relative w-[220px] sm:w-[290px] md:w-[340px] aspect-[496/321]">
        {/* Base dark burgundy/black logo layer preserving black outlines & yellow/olive shadow */}
        <img
          src="/shan-logo.png"
          alt="SHAN"
          width={496}
          height={321}
          decoding="sync"
          fetchPriority="high"
          draggable={false}
          className="block h-full w-full object-contain"
          style={{
            filter: "brightness(0.28) contrast(1.18) saturate(0.95)",
          }}
        />

        {/* Vivid pink reveal layer synchronized 1:1 with actual readiness percentage */}
        <img
          src="/shan-logo.png"
          alt=""
          aria-hidden="true"
          width={496}
          height={321}
          decoding="sync"
          draggable={false}
          className="pointer-events-none absolute inset-0 block h-full w-full object-contain"
          style={{
            clipPath: `inset(${insetTop}% 0 0 0)`,
            willChange: "clip-path",
            transform: "translateZ(0)",
          }}
        />
      </div>

      {/* Live numerical percentage styled to match the SHAN graffiti logo */}
      <div
        aria-live="polite"
        className="font-hero text-4xl font-extrabold tracking-tight tabular-nums sm:text-5xl md:text-6xl"
        style={{
          color: "#ef4b6c",
          textShadow:
            "2px 2px 0 #7b1121, 4px 4px 0 #000000, -1px -1px 0 #000000, 1px -1px 0 #000000, -1px 1px 0 #000000, 0 0 14px rgba(232, 230, 77, 0.22)",
        }}
      >
        {pct}%
      </div>
    </div>
  );
}
