import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { JsonLd } from "@/components/site/json-ld";
import { ProjectArchive } from "@/components/site/project-archive";
import { buildArchiveJsonLd, DEFAULT_OG_IMAGE, SITE_NAME, SITE_URL } from "@/lib/seo";
import { useRestoreListingScroll } from "@/lib/scroll-restore";
import { ensureWorksData, worksQueryOptions } from "@/lib/works";

interface WorkArchiveSearch {
  category?: string;
}

export const Route = createFileRoute("/work/")({
  validateSearch: (search: Record<string, unknown>): WorkArchiveSearch => ({
    category: typeof search.category === "string" && search.category.trim() ? search.category : undefined,
  }),
  head: () => {
    const title = `All Projects — ${SITE_NAME}`;
    const description =
      "Complete project archive by Shan Mohammed PC — illustration, branding & identity, packaging design, social media campaigns, and photo manipulation.";
    const canonicalUrl = `${SITE_URL}/work`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:site_name", content: SITE_NAME },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: canonicalUrl },
        { property: "og:image", content: DEFAULT_OG_IMAGE },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: DEFAULT_OG_IMAGE },
      ],
      links: [{ rel: "canonical", href: canonicalUrl }],
    };
  },
  loader: ({ context }) => ensureWorksData(context.queryClient),
  component: AllProjectsPage,
});

function AllProjectsPage() {
  useRestoreListingScroll("/work");
  const { category } = Route.useSearch();
  const { data: works } = useSuspenseQuery(worksQueryOptions());
  return (
    <>
      <JsonLd data={buildArchiveJsonLd(works)} />
      <ProjectArchive works={works} initialCategory={category} />
    </>
  );
}
