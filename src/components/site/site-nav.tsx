import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { DESIGNER_PROFILE } from "@/data/profile";
import { cn } from "@/lib/utils";

export interface NavItem {
  id: "overview" | "about" | "work" | "skills" | "contact";
  label: string;
  href: string;
}

export const SITE_NAV_ITEMS: NavItem[] = [
  { id: "overview", label: "Home", href: "/#overview" },
  { id: "about", label: "About", href: "/#about" },
  { id: "work", label: "Works", href: "/#work" },
  { id: "skills", label: "Services", href: "/#skills" },
  { id: "contact", label: "Contact", href: "/#contact" },
];

const DOT_SIZE = 5;

export function SiteNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();

  const isHome = pathname === "/";
  const isWorkRoute = pathname.startsWith("/work");

  const [activeId, setActiveId] = useState<NavItem["id"]>(() =>
    isWorkRoute ? "work" : "overview",
  );
  const [scrolled, setScrolled] = useState(false);
  const [dotX, setDotX] = useState<number | null>(null);
  const [mobileDotX, setMobileDotX] = useState<number | null>(null);

  const navRef = useRef<HTMLElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);
  const itemRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const mobileItemRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const clickLockUntilRef = useRef<number>(0);

  // Sync default active section on route change
  useEffect(() => {
    if (isWorkRoute) {
      setActiveId("work");
    } else if (isHome) {
      const hash = window.location.hash.replace("#", "");
      if (hash === "about") {
        setActiveId("about");
      } else if (hash === "work" || hash === "works") {
        setActiveId("work");
      } else if (hash === "skills" || hash === "services" || hash === "service") {
        setActiveId("skills");
      } else if (hash === "contact") {
        setActiveId("contact");
      } else if (window.scrollY < 48) {
        setActiveId("overview");
      }
    }
  }, [isHome, isWorkRoute, pathname]);

  // Measure active item center X horizontally inside desktop & mobile <nav>
  const updateDotPosition = useCallback(() => {
    const navEl = navRef.current;
    const activeEl = itemRefs.current[activeId];
    if (navEl && activeEl && activeEl.offsetWidth > 0) {
      const nextX = activeEl.offsetLeft + activeEl.offsetWidth / 2 - DOT_SIZE / 2;
      setDotX((prev) => (prev !== null && Math.abs(prev - nextX) < 0.25 ? prev : nextX));
    }

    const mobileNavEl = mobileNavRef.current;
    const mobileActiveEl = mobileItemRefs.current[activeId];
    if (mobileNavEl && mobileActiveEl && mobileActiveEl.offsetWidth > 0) {
      const nextMobileX =
        mobileActiveEl.offsetLeft + mobileActiveEl.offsetWidth / 2 - DOT_SIZE / 2;
      setMobileDotX((prev) =>
        prev !== null && Math.abs(prev - nextMobileX) < 0.25 ? prev : nextMobileX,
      );
    }
  }, [activeId]);

  useLayoutEffect(() => {
    updateDotPosition();
  }, [updateDotPosition]);

  useEffect(() => {
    const onResize = () => updateDotPosition();
    window.addEventListener("resize", onResize);
    if (document.fonts?.ready) {
      void document.fonts.ready.then(onResize);
    }
    return () => window.removeEventListener("resize", onResize);
  }, [updateDotPosition]);

  // Subtle header separation once page scrolls & scroll-based active section detection
  useEffect(() => {
    const onScrollHeader = () => {
      setScrolled(window.scrollY > 12);
    };
    onScrollHeader();
    window.addEventListener("scroll", onScrollHeader, { passive: true });
    return () => window.removeEventListener("scroll", onScrollHeader);
  }, []);

  useEffect(() => {
    if (!isHome) return;

    const watchedIds: NavItem["id"][] = ["overview", "about", "work", "skills", "contact"];
    const sectionEls = watchedIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (sectionEls.length === 0) return;

    const visibleSet = new Set<string>();

    const pickActiveSection = () => {
      if (performance.now() < clickLockUntilRef.current) return;

      const scrollY = window.scrollY;
      const viewportH = window.innerHeight;
      const docH = document.documentElement.scrollHeight;

      if (scrollY < 48) {
        setActiveId("overview");
        return;
      }

      if (scrollY + viewportH >= docH - 32) {
        setActiveId("contact");
        return;
      }

      // Account for sticky navbar (~76-84px) plus comfortable viewport reading offset
      const headerEl = navRef.current?.closest("header");
      const navHeight = headerEl ? headerEl.getBoundingClientRect().height : 80;
      const anchor = Math.max(navHeight + 56, Math.min(260, viewportH * 0.34));

      // Sort by current document top so section detection is always accurate
      const ordered = [...sectionEls].sort(
        (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top,
      );

      let current: NavItem["id"] = "overview";
      for (const el of ordered) {
        const rect = el.getBoundingClientRect();
        if (rect.top <= anchor && rect.bottom > navHeight + 16) {
          current = el.id as NavItem["id"];
        }
      }

      if (visibleSet.size > 0 && current === "overview" && scrollY > 120) {
        const firstVisible = ordered.find((el) => visibleSet.has(el.id));
        if (firstVisible) current = firstVisible.id as NavItem["id"];
      }

      setActiveId(current);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visibleSet.add(entry.target.id);
          } else {
            visibleSet.delete(entry.target.id);
          }
        }
        pickActiveSection();
      },
      {
        rootMargin: "-18% 0px -55% 0px",
        threshold: [0, 0.15, 0.4],
      },
    );

    for (const el of sectionEls) {
      observer.observe(el);
    }

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        pickActiveSection();
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    pickActiveSection();

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isHome]);

  function handleSectionLink(e: React.MouseEvent<HTMLAnchorElement>, id: NavItem["id"]) {
    e.preventDefault();
    setActiveId(id);

    if (isHome) {
      clickLockUntilRef.current = performance.now() + 900;
      if (id === "overview") {
        window.scrollTo({ top: 0, behavior: "smooth" });
        window.history.replaceState(null, "", "/");
        return;
      }
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        window.history.replaceState(null, "", `#${id}`);
      }
      return;
    }

    void navigate({ to: "/", hash: id === "overview" ? undefined : id }).then(() => {
      window.requestAnimationFrame(() => {
        clickLockUntilRef.current = performance.now() + 900;
        if (id === "overview") {
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  return (
    <header
      className={cn(
        "pointer-events-none sticky top-0 z-40 transition-colors duration-200 md:pointer-events-auto",
        scrolled ? "md:bg-background/95 md:backdrop-blur-sm" : "bg-transparent",
      )}
    >
      {/* Mobile Floating Pill Navbar with Sliding Active Dot */}
      <div className="flex justify-center px-3 pt-3 pb-1 md:hidden">
        <nav
          ref={mobileNavRef}
          aria-label="Mobile navigation"
          className="animate-soft-enter pointer-events-auto relative flex max-w-full items-center gap-4 rounded-full border border-white/10 bg-[#0a0a0a] px-5 pt-2.5 pb-3.5 shadow-[0_12px_28px_rgba(0,0,0,0.28)] min-[390px]:gap-5 min-[390px]:px-6"
        >
          {SITE_NAV_ITEMS.map((item) => {
            const isActive = activeId === item.id;
            return (
              <a
                key={item.id}
                ref={(el) => {
                  mobileItemRefs.current[item.id] = el;
                }}
                href={item.href}
                aria-current={isActive ? "location" : undefined}
                onClick={(e) => handleSectionLink(e, item.id)}
                className={cn(
                  "text-[12px] leading-none tracking-[-0.01em] transition-[color,opacity] duration-250 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white",
                  isActive
                    ? "font-medium text-white opacity-100"
                    : "font-normal text-white/75 hover:text-white hover:opacity-100",
                )}
              >
                {item.label}
              </a>
            );
          })}

          {/* Single continuous horizontally sliding indicator dot (matches desktop) */}
          <span
            aria-hidden="true"
            className={cn(
              "nav-active-dot pointer-events-none absolute bottom-[5px] left-0 h-[5px] w-[5px] rounded-full bg-white",
              mobileDotX !== null ? "opacity-100" : "opacity-0",
            )}
            style={
              mobileDotX !== null
                ? { transform: `translate3d(${mobileDotX}px, 0, 0)` }
                : undefined
            }
          />
        </nav>
      </div>

      {/* Desktop Header */}
      <div className="mx-auto hidden h-20 max-w-[1360px] items-center justify-between px-4 sm:px-6 md:flex md:px-12 lg:px-16">
        {/* Top-left Location Signature */}
        <Link
          to="/"
          onClick={(e) => handleSectionLink(e as unknown as React.MouseEvent<HTMLAnchorElement>, "overview")}
          className="animate-soft-enter text-sm font-normal tracking-[-0.01em] text-foreground transition-opacity duration-200 hover:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
        >
          {DESIGNER_PROFILE.location}
        </Link>

        {/* Top-right Minimal Desktop Navbar with Smooth Sliding Active Dot */}
        <nav
          ref={navRef}
          aria-label="Primary"
          className="animate-soft-enter relative flex items-center gap-7 pb-2 pt-1 lg:gap-9"
          style={{ animationDelay: "60ms" }}
        >
          {SITE_NAV_ITEMS.map((item) => {
            const isActive = activeId === item.id;
            return (
              <a
                key={item.id}
                ref={(el) => {
                  itemRefs.current[item.id] = el;
                }}
                href={item.href}
                aria-current={isActive ? "location" : undefined}
                onClick={(e) => handleSectionLink(e, item.id)}
                className={cn(
                  "text-sm tracking-[-0.01em] transition-[color,opacity] duration-250 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground",
                  isActive
                    ? "font-medium text-foreground opacity-100"
                    : "font-normal text-foreground/60 hover:text-foreground hover:opacity-100",
                )}
              >
                {item.label}
              </a>
            );
          })}

          {/* Single continuous horizontally sliding indicator dot */}
          <span
            aria-hidden="true"
            className={cn(
              "nav-active-dot pointer-events-none absolute bottom-0 left-0 h-[5px] w-[5px] rounded-full bg-foreground",
              dotX !== null ? "opacity-100" : "opacity-0",
            )}
            style={dotX !== null ? { transform: `translate3d(${dotX}px, 0, 0)` } : undefined}
          />
        </nav>
      </div>
    </header>
  );
}
