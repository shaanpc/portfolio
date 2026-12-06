import { useEffect, useRef } from "react";

const STORAGE_KEY = "shan_pc_listing_origin";

export interface ListingOrigin {
  from: "/" | "/work";
  scrollY: number;
  ts: number;
}

export function saveListingScrollOrigin(from: "/" | "/work", scrollY?: number): void {
  if (typeof window === "undefined") return;
  try {
    const payload: ListingOrigin = {
      from,
      scrollY: typeof scrollY === "number" ? scrollY : window.scrollY,
      ts: Date.now(),
    };
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function readListingOrigin(): ListingOrigin | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ListingOrigin>;
    if (
      (parsed.from === "/" || parsed.from === "/work") &&
      typeof parsed.scrollY === "number" &&
      typeof parsed.ts === "number" &&
      Date.now() - parsed.ts < 30 * 60 * 1000
    ) {
      return parsed as ListingOrigin;
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

/**
 * Tracks scroll position while on "/" or "/work" and persists it synchronously
 * when navigating to a project detail route (/work/<slug>).
 */
export function useListingScrollTracker(pathname: string): void {
  const prevPathRef = useRef<string>(pathname);
  const lastListingScrollRef = useRef<{ from: "/" | "/work"; scrollY: number } | null>(null);

  // Synchronously capture origin before child ProjectDetail renders
  if (prevPathRef.current !== pathname) {
    const prev = prevPathRef.current;
    prevPathRef.current = pathname;
    if (
      (prev === "/" || prev === "/work") &&
      pathname.startsWith("/work/") &&
      pathname !== "/work/"
    ) {
      const savedY =
        lastListingScrollRef.current?.from === prev
          ? lastListingScrollRef.current.scrollY
          : typeof window !== "undefined"
            ? window.scrollY
            : 0;
      saveListingScrollOrigin(prev, savedY);
    }
  }

  useEffect(() => {
    if (pathname !== "/" && pathname !== "/work") return;
    const currentFrom = pathname as "/" | "/work";
    lastListingScrollRef.current = { from: currentFrom, scrollY: window.scrollY };

    const onScroll = () => {
      lastListingScrollRef.current = { from: currentFrom, scrollY: window.scrollY };
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname]);
}

export function useRestoreListingScroll(currentPath: "/" | "/work"): void {
  useEffect(() => {
    const normalizedNow = window.location.pathname.replace(/\/$/, "") || "/";
    if (normalizedNow !== currentPath) return;

    const origin = readListingOrigin();
    if (!origin || origin.from !== currentPath) return;

    const targetY = origin.scrollY;
    const restore = () => {
      if ((window.location.pathname.replace(/\/$/, "") || "/") !== currentPath) return;
      window.scrollTo({ top: targetY, behavior: "instant" as ScrollBehavior });
    };
    const raf1 = window.requestAnimationFrame(() => {
      restore();
      window.requestAnimationFrame(restore);
    });
    const t1 = window.setTimeout(restore, 60);
    const t2 = window.setTimeout(() => {
      restore();
      try {
        window.sessionStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore
      }
    }, 160);
    return () => {
      window.cancelAnimationFrame(raf1);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [currentPath]);
}
