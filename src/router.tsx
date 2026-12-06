import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { saveListingScrollOrigin } from "./lib/scroll-restore";
import { routeTree } from "./routeTree.gen";

export function createAppRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    scrollRestoration: true,
  });

  if (typeof window !== "undefined") {
    router.subscribe("onBeforeNavigate", ({ fromLocation, toLocation }) => {
      const fromPath = (fromLocation?.pathname ?? "").replace(/\/$/, "") || "/";
      const toPath = (toLocation?.pathname ?? "").replace(/\/$/, "") || "/";
      if ((fromPath === "/" || fromPath === "/work") && toPath.startsWith("/work/")) {
        saveListingScrollOrigin(fromPath, window.scrollY);
      }
    });
  }

  return {
    queryClient,
    router,
  };
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>["router"];
  }
}
