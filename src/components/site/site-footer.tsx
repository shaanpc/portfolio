import { ArrowRight, ArrowUpRight } from "lucide-react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useIsDesktop } from "@/lib/use-is-desktop";
import { DEFAULT_SITE_SETTINGS, siteSettingsQueryOptions } from "@/lib/works";
import { Reveal } from "./scroll-reveal";

const MAGNETIC_RADIUS = 170;

function MagneticEmailCta({ email }: { email: string }) {
  const isDesktop = useIsDesktop();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const ref = useRef<HTMLAnchorElement | null>(null);
  const hoveredRef = useRef(false);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const textRawX = useMotionValue(0);
  const textRawY = useMotionValue(0);
  const arrowRawX = useMotionValue(0);
  const arrowRawY = useMotionValue(0);
  const rawScale = useMotionValue(1);

  const x = useSpring(rawX, { stiffness: 170, damping: 11 });
  const y = useSpring(rawY, { stiffness: 170, damping: 11 });
  const textX = useSpring(textRawX, { stiffness: 220, damping: 12 });
  const textY = useSpring(textRawY, { stiffness: 220, damping: 12 });
  const arrowX = useSpring(arrowRawX, { stiffness: 220, damping: 12 });
  const arrowY = useSpring(arrowRawY, { stiffness: 220, damping: 12 });
  const scale = useSpring(rawScale, { stiffness: 400, damping: 16 });

  const trimmedEmail = email.trim();

  useEffect(() => {
    if (prefersReducedMotion || !trimmedEmail) return;

    const reset = () => {
      hoveredRef.current = false;
      rawX.set(0);
      rawY.set(0);
      textRawX.set(0);
      textRawY.set(0);
      arrowRawX.set(0);
      arrowRawY.set(0);
      rawScale.set(1);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const dx = e.clientX - centerX;
      const dy = e.clientY - centerY;
      const distance = Math.hypot(dx, dy);

      if (distance > MAGNETIC_RADIUS) {
        if (hoveredRef.current || rawX.get() !== 0 || rawY.get() !== 0) {
          reset();
        }
        return;
      }

      const falloff = 1 - distance / MAGNETIC_RADIUS;
      const isInside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      hoveredRef.current = isInside;

      const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));
      rawX.set(clamp(dx * 0.34 * (0.55 + falloff * 0.45), 26));
      rawY.set(clamp(dy * 0.34 * (0.55 + falloff * 0.45), 18));

      textRawX.set(clamp(dx * 0.14 * (0.5 + falloff * 0.5), 11));
      textRawY.set(clamp(dy * 0.12 * (0.5 + falloff * 0.5), 7));

      arrowRawX.set(clamp(dx * 0.2 * (0.5 + falloff * 0.5) + falloff * 5, 16));
      arrowRawY.set(clamp(dy * 0.14 * (0.5 + falloff * 0.5), 8));

      rawScale.set(isInside ? 1.04 : 1 + falloff * 0.025);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", reset);
    };
  }, [prefersReducedMotion, trimmedEmail, rawX, rawY, textRawX, textRawY, arrowRawX, arrowRawY, rawScale]);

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

  const gmailHref = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(trimmedEmail)}&su=${encodeURIComponent("Let's work together!")}`;
  const mailtoHref = `mailto:${trimmedEmail}?subject=${encodeURIComponent("Let's work together!")}`;
  const ctaHref = isDesktop ? gmailHref : mailtoHref;

  return (
    <motion.a
      ref={ref}
      href={ctaHref}
      target={isDesktop ? "_blank" : undefined}
      rel={isDesktop ? "noopener noreferrer" : undefined}
      aria-label={`Send email to ${trimmedEmail}`}
      style={prefersReducedMotion ? undefined : { x, y, scale }}
      whileTap={prefersReducedMotion ? undefined : { scaleX: 0.96, scaleY: 0.93 }}
      className={`${baseClass} cursor-pointer hover:opacity-90`}
    >
      <motion.span
        style={prefersReducedMotion ? undefined : { x: textX, y: textY }}
        className="inline-block"
      >
        Let&apos;s work together.
      </motion.span>
      <motion.span
        style={prefersReducedMotion ? undefined : { x: arrowX, y: arrowY }}
        className="inline-flex items-center"
        aria-hidden="true"
      >
        <ArrowRight className="h-4 w-4" />
      </motion.span>
    </motion.a>
  );
}

export function SiteFooter() {
  const isDesktop = useIsDesktop();
  const year = new Date().getFullYear();
  const { data: settings } = useQuery(siteSettingsQueryOptions());
  const activeSettings = settings ?? DEFAULT_SITE_SETTINGS;
  const links = activeSettings.links;

  return (
    <footer
      id="contact"
      className="scroll-mt-16 border-t border-[var(--contact-rule)] bg-[var(--contact-bg)] transition-[background-color,color,border-color] duration-300 md:scroll-mt-4"
    >
      <div className="mx-auto max-w-[1380px] px-6 pb-34 pt-20 md:px-14 md:pb-36 md:pt-28 lg:px-16">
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
                    className="group inline-flex w-full items-center justify-between pb-2 text-sm font-medium text-[var(--contact-link)] transition-colors duration-300 hover:text-[var(--contact-accent)]"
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
          <div className="mt-8 pt-4 text-[10px] text-[var(--contact-footer)] transition-colors duration-300 min-[390px]:text-[11px] sm:text-xs md:mt-10 md:pt-5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 whitespace-nowrap sm:gap-x-4 md:justify-between">
              <span>
                © {year} {activeSettings.ownerName}
              </span>
              <span aria-hidden="true" className="md:hidden">
                ·
              </span>
              <a
                href={
                  isDesktop
                    ? "https://mail.google.com/mail/?view=cm&fs=1&to=connectshanpc%40gmail.com"
                    : "mailto:connectshanpc@gmail.com"
                }
                target={isDesktop ? "_blank" : undefined}
                rel={isDesktop ? "noopener noreferrer" : undefined}
                className="transition-colors duration-200 hover:text-[var(--contact-heading)]"
              >
                connectshanpc@gmail.com
              </a>
            </div>
          </div>
        </Reveal>
      </div>
    </footer>
  );
}
