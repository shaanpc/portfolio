import { memo } from "react";
import { ArrowUpRight } from "lucide-react";
import { getProjectCoverAlt } from "@/lib/seo";
import {
  getCoverImageStyle,
  getResponsiveCoverProps,
  getValidBehanceProjectUrl,
  type Work,
} from "@/lib/works";
import { Reveal } from "./scroll-reveal";

interface ProjectCardProps {
  work: Work;
  index: number;
  className?: string;
  delay?: number;
}

export const ProjectCard = memo(function ProjectCard({
  work,
  index,
  className,
  delay = 0,
}: ProjectCardProps) {
  const num = String((index >= 0 ? index : 0) + 1).padStart(2, "0");
  const behanceHref = getValidBehanceProjectUrl(work.behanceUrl);

  const mediaContent = (
    <img
      src={work.imageSrc}
      {...getResponsiveCoverProps(work.imageSrc, "(max-width: 639px) 46vw, (max-width: 1023px) 45vw, 30vw")}
      alt={getProjectCoverAlt(work)}
      loading={index < 4 ? "eager" : "lazy"}
      decoding="async"
      style={getCoverImageStyle(work.coverPosition)}
      className="block h-full w-full object-cover"
    />
  );

  const metaContent = (
    <>
      <p className="truncate font-label text-[9px] text-muted-foreground sm:text-[11px]">
        <span className="text-primary">{num}</span> · {work.category}
        {work.year ? ` · ${work.year}` : ""}
      </p>
      <h3
        className={`mt-0.5 truncate font-heading text-sm font-medium leading-snug text-foreground sm:mt-1 sm:text-xl ${
          behanceHref ? "transition-colors duration-200 group-hover:text-primary" : ""
        }`}
      >
        {work.title}
      </h3>
    </>
  );

  return (
    <Reveal delay={delay} className={className}>
      <article className="work-figure group flex h-full flex-col">
        {behanceHref ? (
          <a
            href={behanceHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`View ${work.title} on Behance`}
            className="work-figure-media block aspect-[4/3] w-full overflow-hidden rounded-xl border border-rule bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {mediaContent}
          </a>
        ) : (
          <div className="work-figure-media block aspect-[4/3] w-full overflow-hidden rounded-xl border border-rule bg-surface">
            {mediaContent}
          </div>
        )}

        <div className="mt-2.5 flex items-baseline justify-between gap-2 border-t border-rule pt-2 sm:mt-4 sm:gap-4 sm:pt-3">
          {behanceHref ? (
            <a
              href={behanceHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 flex-1 focus-visible:outline-2 focus-visible:outline-primary"
            >
              {metaContent}
            </a>
          ) : (
            <div className="min-w-0 flex-1">{metaContent}</div>
          )}

          {behanceHref && (
            <a
              href={behanceHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`View ${work.title} on Behance`}
              className="inline-flex shrink-0 items-center gap-1 font-label text-[10px] text-muted-foreground transition-colors hover:text-primary sm:text-[11px]"
            >
              <span className="hidden sm:inline">Behance</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </article>
    </Reveal>
  );
});
