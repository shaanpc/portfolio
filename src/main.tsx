import { StrictMode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";
import { InitialPreloader } from "./components/site/initial-preloader";
import { createAppRouter } from "./router";
import "./index.css";

const { queryClient, router } = createAppRouter();
const isPrivateCms = typeof window !== "undefined" && window.location.pathname.startsWith("/pcsha");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {!isPrivateCms && <InitialPreloader queryClient={queryClient} router={router} />}
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
