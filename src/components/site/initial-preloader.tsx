import type { QueryClient } from "@tanstack/react-query";
import type { AnyRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

type PreloaderPhase = "loading" | "holding" | "fading" | "done";

const HOLD_DURATION_MS = 280;
const FADE_DURATION_MS = 420;
const MAX_STUCK_SAFETY_MS = 4500;

interface InitialPreloaderProps {
  queryClient: QueryClient;
  router: AnyRouter;
}

/**
 * Full-screen initial preloader that tracks real application readiness
 * and reveals the SHAN graffiti logo bottom-to-top in lockstep with a live percentage.
 */
export function InitialPreloader({ queryClient, router }: InitialPreloaderProps) {
  const [phase, setPhase] = useState<PreloaderPhase>("loading");
  const [displayProgress, setDisplayProgress] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const targetProgressRef = useRef(0);
  const displayProgressRef = useRef(0);
  const phaseRef = useRef<PreloaderPhase>("loading");

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setPrefersReducedMotion(reducedMotion);

    const checks = {
      logo: false,
      dom: false,
      fonts: false,
      data: false,
      windowLoad: false,
    };

    const weights = {
      logo: 20,
      dom: 15,
      fonts: 15,
      data: 35,
      windowLoad: 15,
    };

    const recomputeTarget = () => {
      let total = 0;
      if (checks.logo) total += weights.logo;
      if (checks.dom) total += weights.dom;
      if (checks.fonts) total += weights.fonts;
      if (checks.data) total += weights.data;
      if (checks.windowLoad) total += weights.windowLoad;
      targetProgressRef.current = Math.min(100, total);
    };

    const timers: number[] = [];
    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timers.push(id);
      return id;
    };

    const startFadeOut = () => {
      if (phaseRef.current === "fading" || phaseRef.current === "done") return;
      phaseRef.current = "fading";
      setPhase("fading");
      schedule(() => {
        phaseRef.current = "done";
        setPhase("done");
      }, reducedMotion ? 160 : FADE_DURATION_MS + 40);
    };

    const startHoldThenFade = () => {
      if (phaseRef.current !== "loading") return;
      phaseRef.current = "holding";
      setPhase("holding");
      schedule(startFadeOut, reducedMotion ? 160 : HOLD_DURATION_MS);
    };

    // 1. Logo asset readiness
    const preloadImg = new Image();
    preloadImg.src = "/shan-logo.png";
    const markLogoReady = () => {
      if (checks.logo) return;
      checks.logo = true;
      recomputeTarget();
    };
    if (preloadImg.complete) {
      markLogoReady();
    } else {
      preloadImg.onload = () => {
        if (typeof preloadImg.decode === "function") {
          preloadImg.decode().catch(() => {}).finally(markLogoReady);
        } else {
          markLogoReady();
        }
      };
      preloadImg.onerror = markLogoReady;
    }

    // 2. DOM readiness
    const markDomReady = () => {
      if (checks.dom) return;
      checks.dom = true;
      recomputeTarget();
    };
    if (document.readyState !== "loading") {
      markDomReady();
    } else {
      document.addEventListener("DOMContentLoaded", markDomReady, { once: true });
    }

    // 3. Web fonts readiness
    const markFontsReady = () => {
      if (checks.fonts) return;
      checks.fonts = true;
      recomputeTarget();
    };
    if (document.fonts?.ready) {
      document.fonts.ready.then(markFontsReady).catch(markFontsReady);
    } else {
      markFontsReady();
    }

    // 4. Router & critical portfolio query readiness
    const checkDataReady = () => {
      if (checks.data) return;
      const routerIdle = router.state.status === "idle" && !router.state.isLoading;
      const noActiveFetches = queryClient.isFetching() === 0;
      const hasAnyQuerySettled = queryClient.getQueryCache().getAll().some(
        (q) => q.state.status === "success" || q.state.status === "error",
      );
      if (routerIdle && noActiveFetches && hasAnyQuerySettled) {
        checks.data = true;
        recomputeTarget();
      }
    };
    checkDataReady();
    const unsubQuery = queryClient.getQueryCache().subscribe(checkDataReady);
    const unsubRouter = router.subscribe("onResolved", checkDataReady);

    // 5. Window load readiness
    const markWindowLoad = () => {
      if (checks.windowLoad) return;
      checks.windowLoad = true;
      recomputeTarget();
    };
    if (document.readyState === "complete") {
      markWindowLoad();
    } else {
      window.addEventListener("load", markWindowLoad, { once: true });
    }

    // Hard safety guard so initialization/network errors can never trap the user
    schedule(() => {
      checks.logo = true;
      checks.dom = true;
      checks.fonts = true;
      checks.data = true;
      checks.windowLoad = true;
      recomputeTarget();
    }, MAX_STUCK_SAFETY_MS);

    // Smoothly interpolate displayed percentage & clip-path toward actual readiness target
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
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
        const step = Math.max((target - current) * (dt / 120), dt * 0.045);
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
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("DOMContentLoaded", markDomReady);
      window.removeEventListener("load", markWindowLoad);
      unsubQuery();
      unsubRouter();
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
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black px-6 select-none transition-opacity ease-out ${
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

        {/* Vivid pink reveal layer synchronized 1:1 with live readiness percentage */}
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
    </div>
  );
}
