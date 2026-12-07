import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ProjectDetail } from "@/components/site/project-detail";
import { buildProjectSeo } from "@/lib/seo";
import { ensureWorksData, worksQueryOptions } from "@/lib/works";

export const Route = createFileRoute("/works/$workId")({
  loader: ({ context }) => ensureWorksData(context.queryClient),
  head: ({ loaderData, params }) => {
    const work = Array.isArray(loaderData)
      ? loaderData.find((w) => w.id === params.workId)
      : undefined;
    const seo = buildProjectSeo(work, params.workId);
    const hasRobots = seo.meta.some((m) => "name" in m && m.name === "robots");
    return {
      meta: hasRobots ? seo.meta : [...seo.meta, { name: "robots", content: "noindex, follow" }],
      links: seo.links,
    };
  },
  component: WorkDetailPage,
});

function WorkDetailPage() {
  const { workId } = Route.useParams();
  const { data: works } = useSuspenseQuery(worksQueryOptions());
  return <ProjectDetail works={works} projectSlug={workId} />;
}
