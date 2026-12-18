import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/app";
import { Toaster } from "@/components/ui/sonner";
import "./index.css";

const root = document.getElementById("root");

if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <App />
      <Toaster position="bottom-right" />
    </StrictMode>,
  );
}
