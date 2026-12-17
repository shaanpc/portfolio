import { useEffect, useRef, useState } from "react";

type PreloaderPhase = "waiting" | "revealing" | "fading" | "done";

const REVEAL_DURATION_MS = 1200;
const HOLD_DURATION_MS = 280;
const FADE_DURATION_MS = 420;
const IMAGE_FALLBACK_MS = 900;
const MAX_STUCK_SAFETY_MS = 3200;

let hasPlayedInitialPreloader = false;

/**
 * Full-screen initial preloader that reveals the SHAN graffiti logo
 * from dark burgundy/black to vivid pink via a bottom-to-top wipe.
 */
export function InitialPreloader() {
  const [shouldRender] = useState(() => {
    if (hasPlayedInitialPreloader) return false;
    hasPlayedInitialPreloader = true;
    return true;
  });

  const [phase, setPhase] = useState<PreloaderPhase>("waiting");
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const logoReadyRef = useRef(false);
  const pageReadyRef = useRef(typeof document !== "undefined" && document.readyState === "complete");
  const startedRevealRef = useRef(false);
  const startedFadeRef = useRef(false);

  useEffect(() => {
    if (!shouldRender) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setPrefersReducedMotion(reducedMotion);

    const timers: number[] = [];
    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timers.push(id);
      return id;
    };

    const startFadeOut = () => {
      if (startedFadeRef.current) return;
      startedFadeRef.current = true;
      setPhase("fading");
      schedule(() => setPhase("done"), reducedMotion ? 160 : FADE_DURATION_MS + 40);
    };

    const startReveal = () => {
      if (startedRevealRef.current) return;
      startedRevealRef.current = true;

      if (reducedMotion) {
        setPhase("revealing");
        schedule(() => startFadeOut(), 220);
        return;
      }

      setPhase("revealing");
      schedule(() => {
        if (pageReadyRef.current) {
          startFadeOut();
        } else {
          const onReady = () => {
            pageReadyRef.current = true;
            startFadeOut();
          };
          window.addEventListener("load", onReady, { once: true });
          schedule(onReady, 800);
        }
      }, REVEAL_DURATION_MS + HOLD_DURATION_MS);
    };

    const onPageLoad = () => {
      pageReadyRef.current = true;
    };
    if (!pageReadyRef.current) {
      window.addEventListener("load", onPageLoad, { once: true });
    }

    // Fallback if the logo image takes too long or fails to decode
    schedule(() => {
      if (!logoReadyRef.current) {
        logoReadyRef.current = true;
        startReveal();
      }
    }, IMAGE_FALLBACK_MS);

    // Hard safety guard so the preloader can never stay stuck on initialization errors
    schedule(() => {
      startFadeOut();
    }, MAX_STUCK_SAFETY_MS);

    // Kick off via ref-less preload check as well in case image is cached before mount
    const preloadImg = new Image();
    preloadImg.src = "/shan-logo.png";
    if (preloadImg.complete) {
      logoReadyRef.current = true;
      startReveal();
    } else {
      preloadImg.onload = () => {
        logoReadyRef.current = true;
        startReveal();
      };
      preloadImg.onerror = () => {
        logoReadyRef.current = true;
        startReveal();
      };
    }

    return () => {
      window.removeEventListener("load", onPageLoad);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [shouldRender]);

  if (!shouldRender || phase === "done") {
    return null;
  }

  const isFading = phase === "fading";
  const isRevealing = phase === "revealing" || isFading;

  return (
    <div
      role="status"
      aria-label="Loading Shan Mohammed PC portfolio"
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black select-none transition-opacity ease-out ${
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

        {/* Vivid pink reveal layer wiping cleanly from bottom to top */}
        <img
          src="/shan-logo.png"
          alt=""
          aria-hidden="true"
          width={496}
          height={321}
          decoding="sync"
          draggable={false}
          className={`pointer-events-none absolute inset-0 block h-full w-full object-contain ${
            isRevealing && !prefersReducedMotion ? "preloader-logo-wipe" : ""
          }`}
          style={{
            clipPath: prefersReducedMotion
              ? "inset(0% 0 0 0)"
              : isRevealing
                ? undefined
                : "inset(100% 0 0 0)",
          }}
        />
      </div>
    </div>
  );
}
