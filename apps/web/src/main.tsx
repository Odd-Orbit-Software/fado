// This import must stay first: it has an effect on each schema that a later import makes.
import "@app/shared/no-eval";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { queryClient } from "./api.ts";
// The site must hear the browser early, when it offers to put the site on the device.
import "./lib/install.ts";
import "./styles/base.css";

const root = document.getElementById("root");
if (root === null) {
  throw new Error("The page has no #root element.");
}

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
