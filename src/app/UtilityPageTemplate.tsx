import type { ReactNode } from "react";
import { PageContainer, PageHeader } from "../ui/section";

/** Account and policy pages share one main heading above their navigation. */
export function UtilityPageTemplate({ title, description, showHeader = true, children }: {
  title: string;
  description?: string;
  showHeader?: boolean;
  children: ReactNode;
}) {
  return <PageContainer data-page-template="utility">
    {showHeader ? <PageHeader title={title} description={description} /> : null}
    {children}
  </PageContainer>;
}
