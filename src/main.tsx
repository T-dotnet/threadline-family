import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { DemoProvider } from "./app/use-demo";
import "./styles.css";

const familyUrl = new URL(window.location.href);
familyUrl.searchParams.set("view", "family");
if (!familyUrl.hash || familyUrl.hash === "#/home") familyUrl.hash = "#/family/ux-client-anika/overview";
window.history.replaceState(null, "", familyUrl);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DemoProvider>
      <App />
    </DemoProvider>
  </StrictMode>,
);
