import { useLayoutEffect, useState, type ReactNode } from "react";
import App from "../App";
import { PageContainer } from "../ui/section";

/** Mount the real router after setting this isolated iframe's route. */
export function PagePreview({ route = "#/home" }: { route?: string }) {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${route}`);
    setReady(true);
  }, [route]);
  return ready ? <App key={route} /> : <p className="p-6">Loading page preview</p>;
}

export function PageFrame({ children }: { children: ReactNode }) {
  return <PageContainer>{children}</PageContainer>;
}
