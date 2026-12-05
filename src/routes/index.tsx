import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { AboutSection } from "@/components/site/about-section";
import { Reveal } from "@/components/site/scroll-reveal";
import { SelectedWork } from "@/components/site/selected-work";
import { DESIGNER_PROFILE } from "@/data/profile";
import {
  ensureHomepageWorksData,
  ensureWorksData,
  homepageWorksQueryOptions,
  worksQueryOptions,
} from "@/lib/works";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Shan pc — Graphic Designer & Visual Storyteller" },
      {
        name: "description",
        content:
          "Portfolio of Shan pc — independent graphic designer in Kozhikode, India working across brand identity, packaging, illustration, ad campaigns, and photo manipulation.",
      },
      { property: "og:title", content: "Shan pc — Graphic Designer & Visual Storyteller" },
      {
        property: "og:description",
        content:
          "Brand identity, packaging design, illustrated storytelling, social media campaigns, and photo manipulation by Shan pc.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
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
  const { data: featuredWorks } = useSuspenseQuery(homepageWorksQueryOptions());
  const { data: allWorks } = useSuspenseQuery(worksQueryOptions());

  return (
    <main>
      {/* Hero — Minimalist Monochrome Studio Composition matching Reference */}
      <section
        id="overview"
        className="mx-auto flex max-w-[1360px] flex-col justify-start overflow-x-clip px-4 pb-0 pt-2 sm:px-6 md:px-12 md:pt-6 lg:min-h-[calc(100vh-5rem)] lg:justify-between lg:px-16"
      >
        <div className="grid content-start gap-5 sm:gap-6 lg:min-h-[calc(100vh-5.5rem)] lg:flex-1 lg:grid-cols-12 lg:items-stretch lg:gap-8">
          {/* Left Typographic Identity (Vertically Balanced) + Bottom-Left Description */}
          <div className="flex flex-col justify-start gap-4 pb-0 pt-2 sm:gap-6 sm:pt-6 lg:col-span-6 lg:justify-between lg:gap-8 lg:pb-[180px] lg:pt-[200px] xl:pb-[196px] xl:pt-[215px]">
            <h1 className="font-hero text-[clamp(1.75rem,7.2vw,2.35rem)] font-medium uppercase leading-[1.06] tracking-[-0.015em] text-foreground sm:text-[clamp(2.1rem,5vw,4.45rem)]">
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

            <div className="animate-soft-enter" style={{ animationDelay: "200ms" }}>
              <p className="max-w-[260px] text-[15px] font-normal leading-[1.6] text-foreground/85">
                Graphic design, visual
                <br />
                identities and creative
                <br />
                concepts
              </p>
            </div>
          </div>

          {/* Right Portrait Cutout (object-contain) with Smooth Bottom White Gradient Fade */}
          <div
            className="-mt-14 flex min-w-0 w-full items-end justify-end self-end min-[400px]:-mt-20 sm:-mt-28 md:-mt-36 lg:col-span-6 lg:mt-0 lg:justify-end lg:pb-0 lg:pr-0 animate-soft-enter"
            style={{ animationDelay: "140ms" }}
          >
            <div className="relative flex h-[270px] w-full min-w-0 translate-x-3 items-end justify-end min-[400px]:h-[310px] sm:h-[420px] sm:translate-x-4 md:h-[480px] lg:h-[clamp(600px,90vh,860px)] lg:justify-end lg:-translate-y-[80px] lg:translate-x-[112px] xl:-translate-y-[85px] xl:translate-x-[150px]">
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
                <p className="font-label text-primary">03 / Skills &amp; Expertise</p>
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
                          {cap.detail}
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
