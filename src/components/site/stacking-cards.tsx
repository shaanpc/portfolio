import { Link } from "@tanstack/react-router";
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import Lenis from "lenis";
import { ArrowUpRight, Maximize2, Pause, Play, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export interface StackingCardItem {
  id: string;
  index: string;
  title: string;
  description: string;
  color: string;
  authorName: string;
  authorRole: string;
  authorInitials: string;
  ctaLabel: string;
  ctaHref: string;
  thumbnails: { src: string; alt: string }[];
}

export const STACKING_CARDS: StackingCardItem[] = [
  {
    id: "branding",
    index: "(01)",
    title: "Branding that drives conversion & funding.",
    description:
      "Strategic identity systems, distinctive typography, and cohesive visual languages built to earn trust from day one.",
    color: "#3B2FC9",
    authorName: "Shan pc",
    authorRole: "Brand & Identity Lead",
    authorInitials: "SP",
    ctaLabel: "SEE OUR CASE STUDIES",
    ctaHref: "/work",
    thumbnails: [
      {
        src: "/projects/covers/dot-to-dot-event-branding.png",
        alt: "Dot To Dot Event Branding preview",
      },
      {
        src: "/projects/covers/max-builders-branding.jpg",
        alt: "Max Builders Branding preview",
      },
      {
        src: "/projects/covers/art-portfolio.jpg",
        alt: "Art Portfolio preview",
      },
    ],
  },
  {
    id: "product",
    index: "(02)",
    title: "Product experiences users adopt & keep using.",
    description:
      "Packaging, tactile visual systems, and digital storytelling crafted to turn complex ideas into intuitive moments.",
    color: "#FF6A1A",
    authorName: "Shan pc",
    authorRole: "Visual Systems Designer",
    authorInitials: "SP",
    ctaLabel: "SEE OUR CASE STUDIES",
    ctaHref: "/work",
    thumbnails: [
      {
        src: "/projects/covers/plug-packaging-design.jpg",
        alt: "Plug Packaging Design preview",
      },
      {
        src: "/projects/covers/philips-social-media-carousel.png",
        alt: "Philips Carousel preview",
      },
      {
        src: "/projects/covers/dyson-social-media-campaign.jpg",
        alt: "Dyson Campaign preview",
      },
    ],
  },
  {
    id: "web",
    index: "(03)",
    title: "Web design for growing teams & business.",
    description:
      "High-clarity campaign visuals, editorial layouts, and conversion-focused brand touchpoints across every screen.",
    color: "#F03A3A",
    authorName: "Shan pc",
    authorRole: "Creative Director",
    authorInitials: "SP",
    ctaLabel: "SEE OUR CASE STUDIES",
    ctaHref: "/work",
    thumbnails: [
      {
        src: "/projects/covers/traces-illustration-story.png",
        alt: "Traces Illustration Story preview",
      },
      {
        src: "/projects/covers/traditional-keralam-sweet-campaign.jpg",
        alt: "Keralam Sweet Campaign preview",
      },
      {
        src: "/projects/covers/fevicol-social-media-ad.jpg",
        alt: "Fevicol Social Ad preview",
      },
    ],
  },
  {
    id: "decks",
    index: "(04)",
    title: "Investor-proof decks that raise faster.",
    description:
      "Sharp narrative pacing, bespoke visual direction, and memorable campaign art that commands attention.",
    color: "#6B4A32",
    authorName: "Shan pc",
    authorRole: "Visual Storyteller",
    authorInitials: "SP",
    ctaLabel: "SEE OUR CASE STUDIES",
    ctaHref: "/work",
    thumbnails: [
      {
        src: "/projects/covers/aladin-manipulation.jpg",
        alt: "Aladin Manipulation preview",
      },
      {
        src: "/projects/covers/ratatouille-manipulation.png",
        alt: "Ratatouille Manipulation preview",
      },
      {
        src: "/projects/covers/happydent-ad.jpg",
        alt: "Happydent Ad preview",
      },
    ],
  },
];

interface BookFlipCardProps {
  card: StackingCardItem;
  index: number;
  total: number;
  isMobile: boolean;
  prefersReducedMotion: boolean;
  scrollYProgress: MotionValue<number>;
}

function BookFlipCard({
  card,
  index,
  total,
  isMobile,
  prefersReducedMotion,
  scrollYProgress,
}: BookFlipCardProps) {
  const isLast = index === total - 1;
  const segments = Math.max(total - 1, 1);
  const segStart = index / segments;
  const segEnd = (index + 1) / segments;
  const prevStart = Math.max(0, (index - 1) / segments);

  // Incoming reveal while the card above flips open; then flips upward like a book page
  const maxTilt = isMobile ? 55 : 78;
  const maxLift = isMobile ? -180 : -260;

  const rotateX = useTransform(
    scrollYProgress,
    [segStart, segEnd],
    isLast || prefersReducedMotion ? [0, 0] : [0, maxTilt],
  );

  const y = useTransform(
    scrollYProgress,
    index === 0 ? [0, segEnd] : [prevStart, segStart, segEnd],
    prefersReducedMotion
      ? index === 0
        ? [0, 0]
        : [0, 0, 0]
      : index === 0
        ? [0, maxLift]
        : isLast
          ? [22, 0, 0]
          : [22, 0, maxLift],
  );

  const scale = useTransform(
    scrollYProgress,
    index === 0 ? [0, segEnd] : [prevStart, segStart, segEnd],
    prefersReducedMotion
      ? index === 0
        ? [1, 1]
        : [1, 1, 1]
      : index === 0
        ? [1, 0.94]
        : isLast
          ? [0.95, 1, 1]
          : [0.95, 1, 0.94],
  );

  const opacity = useTransform(
    scrollYProgress,
    [segStart, segStart + (segEnd - segStart) * 0.6, segEnd],
    isLast || prefersReducedMotion ? [1, 1, 1] : [1, 0.92, 0],
  );

  const [isDoneFlipping, setIsDoneFlipping] = useState(false);

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    if (!isLast) {
      setIsDoneFlipping(latest >= segEnd - 0.04);
    }
  });

  return (
    <motion.article
      style={{
        backgroundColor: card.color,
        zIndex: total - index,
        rotateX,
        y,
        scale,
        opacity,
        transformOrigin: "top center",
        willChange: "transform, opacity",
        pointerEvents: isDoneFlipping ? "none" : "auto",
      }}
      className="absolute inset-x-0 top-[5vh] mx-auto flex min-h-[66vh] w-[90%] flex-col justify-between rounded-2xl p-6 text-white shadow-[0_28px_70px_-20px_rgba(20,18,14,0.28)] sm:p-9 md:top-[10vh] md:h-[70vh] md:w-[86%] md:max-w-[1220px] md:p-12 lg:p-14"
    >
      {/* Top Row: Bold Title + Short Paragraph (Left) & Index Number (Right) */}
      <div className="flex items-start justify-between gap-6">
        <div className="max-w-2xl">
          <h2 className="font-heading text-2xl font-semibold leading-[1.12] tracking-[-0.025em] text-white sm:text-3xl md:text-4xl lg:text-[2.75rem]">
            {card.title}
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-[1.6] text-white/85 sm:text-base">
            {card.description}
          </p>
        </div>

        <span className="shrink-0 font-label text-xs tracking-[0.08em] text-white/80 sm:text-sm">
          {card.index}
        </span>
      </div>

      {/* Bottom Row: Author + Pill CTA (Left) & Preview Thumbnails (Right) */}
      <div className="mt-8 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col items-start gap-5">
          {/* Author Row */}
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/15 text-xs font-semibold tracking-wide text-white">
              {card.authorInitials}
            </div>
            <div>
              <p className="text-sm font-medium leading-tight text-white">{card.authorName}</p>
              <p className="text-xs text-white/75">{card.authorRole}</p>
            </div>
          </div>

          {/* Pill CTA */}
          <Link
            to={card.ctaHref}
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.09em] text-[#141413] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5"
          >
            <span>{card.ctaLabel}</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Project Preview Thumbnails (Bottom-Right) */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 md:w-[46%] lg:w-[44%]">
          {card.thumbnails.map((thumb) => (
            <div
              key={thumb.src}
              className="aspect-[16/11] overflow-hidden rounded-xl border border-white/20 bg-black/20 shadow-md"
            >
              <img
                src={thumb.src}
                alt={thumb.alt}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>
          ))}
        </div>
      </div>
    </motion.article>
  );
}

export function StackingCards({ cards = STACKING_CARDS }: { cards?: StackingCardItem[] }) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const [isPlayingBar, setIsPlayingBar] = useState(true);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const lenisRef = useRef<Lenis | null>(null);

  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    const segments = Math.max(cards.length - 1, 1);
    const next = Math.min(cards.length - 1, Math.round(latest * segments));
    setActiveIndex(next);
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Initialize Lenis smooth scrolling when motion is allowed
  useEffect(() => {
    if (typeof window === "undefined" || prefersReducedMotion) return;

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [prefersReducedMotion]);

  const scrollToCard = (idx: number) => {
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const segments = Math.max(cards.length - 1, 1);
    const stageTop = stageEl.getBoundingClientRect().top + window.scrollY;
    const maxScroll = Math.max(stageEl.offsetHeight - window.innerHeight, 0);
    const targetY = stageTop + (idx / segments) * maxScroll;
    setActiveIndex(idx);
    if (lenisRef.current) {
      lenisRef.current.scrollTo(targetY);
    } else {
      window.scrollTo({ top: targetY, behavior: prefersReducedMotion ? "auto" : "smooth" });
    }
  };

  return (
    <section
      aria-label="What we ship stacking cards"
      className="relative bg-[#FAF6EE] pb-24 pt-12 text-[#141413] md:pt-16"
    >
      {/* Top Pill Nav + Heading */}
      <div className="mx-auto w-[90%] md:w-[86%] md:max-w-[1220px]">
        <nav
          aria-label="Capabilities"
          className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[#141413]/12 bg-white/80 p-1.5 backdrop-blur-sm"
        >
          {cards.map((c, idx) => (
            <button
              key={c.id}
              type="button"
              onClick={() => scrollToCard(idx)}
              className={[
                "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                activeIndex === idx
                  ? "bg-[#141413] text-[#FAF6EE]"
                  : "text-[#141413]/70 hover:text-[#141413]",
              ].join(" ")}
            >
              {c.index}
            </button>
          ))}
        </nav>

        <h1 className="mt-6 max-w-3xl font-heading text-3xl font-semibold leading-[1.1] tracking-[-0.03em] text-[#141413] sm:text-5xl md:text-[3.5rem]">
          What we ship. Our ways to move fast
        </h1>
      </div>

      {/* Left-Side Vertical Dot Nav */}
      <aside
        aria-label="Card progress"
        className="fixed left-3 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-2.5 rounded-full border border-[#141413]/10 bg-white/75 p-2 backdrop-blur-md lg:left-6 lg:flex"
      >
        {cards.map((c, idx) => (
          <button
            key={c.id}
            type="button"
            onClick={() => scrollToCard(idx)}
            aria-label={`Jump to card ${c.index}`}
            className="group flex h-5 w-5 items-center justify-center"
          >
            <span
              className={[
                "block rounded-full transition-all duration-300",
                activeIndex === idx
                  ? "h-3 w-3 bg-[#141413]"
                  : "h-2 w-2 bg-[#141413]/25 group-hover:bg-[#141413]/60",
              ].join(" ")}
            />
          </button>
        ))}
      </aside>

      {/* Tall Scroll Runway (100vh x number of cards, no overflow-hidden) */}
      <div
        ref={stageRef}
        className="relative mt-10 md:mt-12"
        style={{ height: `${cards.length * 100}vh` }}
      >
        <div
          style={{ perspective: "1400px" }}
          className="sticky top-0 h-[85vh] w-full md:h-screen"
        >
          {prefersReducedMotion ? (
            <div className="space-y-6 pt-6">
              {cards.map((card) => (
                <article
                  key={card.id}
                  style={{ backgroundColor: card.color }}
                  className="mx-auto flex min-h-[60vh] w-[90%] flex-col justify-between rounded-2xl p-6 text-white shadow-[0_28px_70px_-20px_rgba(20,18,14,0.28)] sm:p-9 md:w-[86%] md:max-w-[1220px] md:p-12"
                >
                  <div className="flex items-start justify-between gap-6">
                    <div className="max-w-2xl">
                      <h2 className="font-heading text-2xl font-semibold leading-[1.12] tracking-[-0.025em] text-white sm:text-3xl md:text-4xl">
                        {card.title}
                      </h2>
                      <p className="mt-4 max-w-xl text-sm leading-[1.6] text-white/85 sm:text-base">
                        {card.description}
                      </p>
                    </div>
                    <span className="shrink-0 font-label text-xs text-white/80">
                      {card.index}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            cards.map((card, idx) => (
              <BookFlipCard
                key={card.id}
                card={card}
                index={idx}
                total={cards.length}
                isMobile={isMobile}
                prefersReducedMotion={prefersReducedMotion}
                scrollYProgress={scrollYProgress}
              />
            ))
          )}
        </div>
      </div>

      {/* Decorative Bottom Video-Style Control Bar */}
      <div className="sticky bottom-6 z-20 mx-auto mt-6 flex w-fit items-center gap-3 rounded-full border border-[#141413]/12 bg-white/85 px-4 py-2 text-xs text-[#141413] shadow-lg backdrop-blur-md">
        <button
          type="button"
          onClick={() => setIsPlayingBar((p) => !p)}
          aria-label={isPlayingBar ? "Pause preview indicator" : "Play preview indicator"}
          className="flex h-6 w-6 items-center justify-center rounded-full bg-[#141413] text-[#FAF6EE]"
        >
          {isPlayingBar ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
        </button>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-medium">
            0{activeIndex + 1} / 0{cards.length}
          </span>
          <div className="h-1 w-24 overflow-hidden rounded-full bg-[#141413]/15 sm:w-32">
            <div
              className="h-full rounded-full bg-[#141413] transition-all duration-300"
              style={{ width: `${((activeIndex + 1) / cards.length) * 100}%` }}
            />
          </div>
        </div>

        <Volume2 className="h-3.5 w-3.5 text-[#141413]/60" aria-hidden="true" />
        <Maximize2 className="h-3.5 w-3.5 text-[#141413]/60" aria-hidden="true" />
      </div>
    </section>
  );
}
