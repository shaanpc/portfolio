import { createFileRoute } from "@tanstack/react-router";
import { StackingCards } from "@/components/site/stacking-cards";

export const Route = createFileRoute("/stacking-cards")({
  head: () => ({
    meta: [{ title: "What we ship — Stacking Cards Showcase" }],
  }),
  component: StackingCardsPage,
});

function StackingCardsPage() {
  return (
    <main>
      <StackingCards />
    </main>
  );
}
