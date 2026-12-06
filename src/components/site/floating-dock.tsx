import { ArrowUp, Mail, Moon, Sun } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type MouseEvent } from "react";
import { useIsDesktop } from "@/lib/use-is-desktop";
import {
  DEFAULT_SITE_SETTINGS,
  siteSettingsQueryOptions,
  triggerResumeViewAndDownload,
} from "@/lib/works";
import { cn } from "@/lib/utils";

type Theme = "light" | "dark";

const THEME_STORAGE_KEY = "shan_pc_theme";

function readInitialTheme(): Theme {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.dataset.theme;
    if (attr === "dark" || attr === "light") return attr;
  }
  if (typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "dark" || saved === "light") return saved;
    } catch {
      // Ignore storage errors
    }
  }
  return "dark";
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function LinkedInIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.37 8.22 13.48 9.2 13.02 9.93V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.02 13.05 12.69 13.15 12.45C13.42 11.78 14.03 11.09 15.07 11.09C16.41 11.09 17.06 12.11 17.06 13.6V19.5H20.44V13.02Z" />
    </svg>
  );
}

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

export function FloatingDock() {
  const isDesktop = useIsDesktop();
  const [theme, setTheme] = useState<Theme>(() => readInitialTheme());
  const [atTop, setAtTop] = useState(true);
  const { data: settings } = useQuery(siteSettingsQueryOptions());
  const activeSettings = settings ?? DEFAULT_SITE_SETTINGS;
  const links = activeSettings.links;
  const effectiveResumeUrl = links.resumeUrl.trim() || "/resume.pdf";

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    const onScroll = () => {
      setAtTop(window.scrollY < 48);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function toggleTheme() {
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
  }

  function handleBackToTop() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleResumeClick(e: MouseEvent<HTMLAnchorElement>) {
    if (triggerResumeViewAndDownload(effectiveResumeUrl, "Shan-Mohammed-PC-Resume.pdf")) {
      e.preventDefault();
    }
  }

  const iconButtonClass =
    "floating-dock-icon relative z-10 inline-flex h-8 w-8 max-[374px]:h-7 max-[374px]:w-7 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full transition-colors duration-200 active:scale-95 focus-visible:outline-2 focus-visible:outline-foreground";

  return (
    <div
      className="pointer-events-none fixed bottom-[calc(2rem+env(safe-area-inset-bottom,0px))] left-1/2 z-50 w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 md:bottom-6"
      role="region"
      aria-label="Quick links and appearance"
    >
      <div className="floating-dock-pill dock-enter pointer-events-auto flex items-center gap-0.5 rounded-full p-1.5 max-[374px]:gap-0 max-[374px]:p-1 sm:gap-1.5 sm:p-2">
        <span aria-hidden="true" className="dock-dark-surface" />

        {/* Black Resume pill button */}
        <a
          href={effectiveResumeUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleResumeClick}
          aria-label="View and download Resume PDF"
          className="floating-dock-resume relative z-10 mr-0.5 inline-flex h-8 shrink-0 items-center justify-center rounded-full px-3.5 text-xs font-medium tracking-[-0.01em] transition-colors duration-200 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground max-[374px]:h-7 max-[374px]:px-2.5 max-[374px]:text-[11px] sm:mr-1.5 sm:h-10 sm:px-6 sm:text-[13px]"
        >
          Resume
        </a>

        {/* Email icon */}
        {links.email.trim() && (
          <a
            href={
              isDesktop
                ? `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(links.email.trim())}`
                : `mailto:${links.email.trim()}`
            }
            target={isDesktop ? "_blank" : undefined}
            rel={isDesktop ? "noopener noreferrer" : undefined}
            aria-label="Send an email"
            title={links.email.trim()}
            className={cn(iconButtonClass, "cursor-pointer")}
          >
            <Mail className="h-4 w-4 sm:h-[18px] sm:w-[18px] stroke-[1.75]" aria-hidden="true" />
          </a>
        )}

        {/* X icon */}
        {links.x.trim() && (
          <a
            href={links.x.trim()}
            target="_blank"
            rel="noreferrer"
            aria-label={`${activeSettings.ownerName} on X`}
            title="X"
            className={iconButtonClass}
          >
            <XIcon className="h-[15px] w-[15px] sm:h-[17px] sm:w-[17px]" />
          </a>
        )}

        {/* LinkedIn icon */}
        {links.linkedin.trim() && (
          <a
            href={links.linkedin.trim()}
            target="_blank"
            rel="noreferrer"
            aria-label={`${activeSettings.ownerName} on LinkedIn`}
            title="LinkedIn"
            className={iconButtonClass}
          >
            <LinkedInIcon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
          </a>
        )}

        {/* Instagram icon */}
        {links.instagram.trim() && (
          <a
            href={links.instagram.trim()}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram"
            title="Instagram"
            className={iconButtonClass}
          >
            <InstagramIcon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
          </a>
        )}

        {/* Vertical divider */}
        <span
          aria-hidden="true"
          className="floating-dock-separator relative z-10 mx-0.5 h-4 w-px shrink-0 sm:mx-1.5"
        />

        {/* Dark/light mode toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
          title={theme === "light" ? "Dark mode" : "Light mode"}
          className={cn(iconButtonClass, "cursor-pointer")}
        >
          <span className="inline-flex transition-transform duration-300 ease-out">
            {theme === "light" ? (
              <Moon className="h-4 w-4 sm:h-[18px] sm:w-[18px] stroke-[1.75]" aria-hidden="true" />
            ) : (
              <Sun className="h-4 w-4 sm:h-[18px] sm:w-[18px] stroke-[1.75]" aria-hidden="true" />
            )}
          </span>
        </button>

        {/* Back-to-top arrow */}
        <button
          type="button"
          onClick={handleBackToTop}
          aria-label="Scroll back to top"
          title="Back to top"
          className={cn(
            iconButtonClass,
            "cursor-pointer",
            atTop && "opacity-90 hover:opacity-100",
          )}
        >
          <ArrowUp className="h-4 w-4 sm:h-[18px] sm:w-[18px] stroke-[1.85]" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
