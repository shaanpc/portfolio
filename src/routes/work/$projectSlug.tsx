import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ProjectDetail } from "@/components/site/project-detail";
import { buildProjectSeo } from "@/lib/seo";
import { ensureWorksData, worksQueryOptions } from "@/lib/works";

export const Route = createFileRoute("/work/$projectSlug")({
  loader: ({ context }) => ensureWorksData(context.queryClient),
  head: ({ loaderData, params }) => {
    const work = Array.isArray(loaderData)
      ? loaderData.find((w) => w.id === params.projectSlug)
      : undefined;
    const seo = buildProjectSeo(work, params.projectSlug);
    return {
      meta: seo.meta,
      links: seo.links,
    };
  },
  component: ProjectSlugPage,
});

function ProjectSlugPage() {
  const { projectSlug } = Route.useParams();
  const { data: works } = useSuspenseQuery(worksQueryOptions());
  return <ProjectDetail works={works} projectSlug={projectSlug} />;
}
