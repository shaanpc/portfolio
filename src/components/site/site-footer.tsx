import { ArrowRight, ArrowUpRight } from "lucide-react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { DEFAULT_SITE_SETTINGS, siteSettingsQueryOptions } from "@/lib/works";
import { Reveal } from "./scroll-reveal";

function MagneticEmailCta({ email }: { email: string }) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const ref = useRef<HTMLAnchorElement | null>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 260, damping: 20, mass: 0.4 });
  const y = useSpring(rawY, { stiffness: 260, damping: 20, mass: 0.4 });

  const trimmedEmail = email.trim();
  const baseClass =
    "group inline-flex items-center gap-2.5 rounded-full border border-[var(--contact-link)] bg-[var(--contact-link)] px-7 py-3 text-[15px] font-medium tracking-[-0.01em] text-[var(--contact-bg)] transition-colors duration-300";

  if (!trimmedEmail) {
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        className={`${baseClass} cursor-not-allowed opacity-45`}
      >
        <span>Let&apos;s work together.</span>
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    );
  }

  const mailtoHref = `mailto:${trimmedEmail}?subject=${encodeURIComponent("Let's work together!")}`;

  return (
    <motion.a
      ref={ref}
      href={mailtoHref}
      aria-label={`Send email to ${trimmedEmail}`}
      style={prefersReducedMotion ? undefined : { x, y }}
      onPointerMove={(e) => {
        if (prefersReducedMotion || e.pointerType !== "mouse" || !ref.current) return;
        const rect = ref.current.getBoundingClientRect();
        const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
        const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
        rawX.set(relX * 8);
        rawY.set(relY * 5);
      }}
      onPointerLeave={() => {
        rawX.set(0);
        rawY.set(0);
      }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
      className={`${baseClass} cursor-pointer hover:opacity-90`}
    >
      <span>Let&apos;s work together.</span>
      <ArrowRight
        className="h-4 w-4 transition-transform duration-300 ease-out group-hover:translate-x-1"
        aria-hidden="true"
      />
    </motion.a>
  );
}

export function SiteFooter() {
  const year = new Date().getFullYear();
  const { data: settings } = useQuery(siteSettingsQueryOptions());
  const activeSettings = settings ?? DEFAULT_SITE_SETTINGS;
  const links = activeSettings.links;

  return (
    <footer
      id="contact"
      className="scroll-mt-16 border-t border-[var(--contact-rule)] bg-[var(--contact-bg)] transition-[background-color,color,border-color] duration-300 md:scroll-mt-4"
    >
      <div className="mx-auto max-w-[1380px] px-6 pb-28 pt-20 md:px-14 md:pb-32 md:pt-28 lg:px-16">
        <div className="grid gap-10 md:grid-cols-12 md:items-start">
          <div className="md:col-span-7">
            <Reveal delay={0}>
              <p className="font-label text-[var(--contact-accent)] transition-colors duration-300">
                Contact
              </p>
            </Reveal>
            <h2 className="mt-4 font-heading text-4xl font-medium leading-[1.06] text-[var(--contact-heading)] transition-colors duration-300 sm:text-5xl md:text-6xl">
              <Reveal delay={80}>
                What shall we{" "}
                <span className="text-[var(--contact-muted)] transition-colors duration-300">
                  create
                </span>{" "}
                next?
              </Reveal>
            </h2>
            <Reveal delay={160}>
              <p className="mt-5 max-w-lg text-base leading-relaxed text-[var(--contact-muted)] transition-colors duration-300">
                {activeSettings.availability} for brand identity, packaging concepts, illustrated
                storytelling, and creative campaign direction.
              </p>
            </Reveal>
          </div>

          <div className="flex flex-col items-start gap-6 md:col-span-5 md:items-end md:pt-8">
            <Reveal delay={120}>
              <MagneticEmailCta email={links.email} />
            </Reveal>

            <div className="flex w-full flex-col gap-2.5 md:max-w-[260px]">
              {links.behance.trim() && (
                <Reveal delay={160} className="w-full">
                  <a
                    href={links.behance.trim()}
                    target="_blank"
                    rel="noreferrer"
                    className="group inline-flex w-full items-center justify-between border-b border-[var(--contact-rule)] pb-2 text-sm font-medium text-[var(--contact-link)] transition-colors duration-300 hover:border-[var(--contact-accent)] hover:text-[var(--contact-accent)]"
                  >
                    <span>Behance Portfolio</span>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </a>
                </Reveal>
              )}
              {links.contra.trim() && (
                <Reveal delay={220} className="w-full">
                  <a
                    href={links.contra.trim()}
                    target="_blank"
                    rel="noreferrer"
                    className="group inline-flex w-full items-center justify-between border-b border-[var(--contact-rule)] pb-2 text-sm font-medium text-[var(--contact-link)] transition-colors duration-300 hover:border-[var(--contact-accent)] hover:text-[var(--contact-accent)]"
                  >
                    <span>Hire / Message on Contra</span>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </a>
                </Reveal>
              )}
            </div>
          </div>
        </div>

        <Reveal delay={200}>
          <div className="mt-16 border-t border-[var(--contact-rule)] pt-8 text-xs text-[var(--contact-footer)] transition-colors duration-300">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                © {year} {activeSettings.ownerName}
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeSettings.location}</span>
            </div>
          </div>
        </Reveal>
      </div>
    </footer>
  );
}
