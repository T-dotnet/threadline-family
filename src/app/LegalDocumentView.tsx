import { ArrowLeft } from "lucide-react";
import { legalPolicies, policyContent } from "../legal/policies";
import { ThreadlineLogo } from "../ui/brand";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Section, SectionContent, SectionHeader, PageContainer, PageHeader, SectionHeading } from "../ui/section";

export function LegalDocumentView({ policyKey, onBack, embedded = false, withinSettings = false, inline = false }: { policyKey?: string; onBack?(): void; embedded?: boolean; withinSettings?: boolean; inline?: boolean }) {
  const selected = policyKey ? policyContent(policyKey) : undefined;
  const policies = selected ? [selected] : legalPolicies;
  const content = <>
      {inline ? <SectionHeader variant="embedded" heading={selected?.title ?? "Legal and privacy"} actions={<Badge tone="warning">Working draft</Badge>} description="These documents are demonstration working drafts pending specialist legal, privacy, clinical, and product owner review. They are shown transparently and are not represented as final production terms." /> : embedded ? <><Button className="-ml-3 mb-4" variant="ghost" onClick={onBack}><ArrowLeft className="h-4 w-4" aria-hidden="true" />{withinSettings ? "Back to legal and policies" : "Back to settings"}</Button><PageHeader title={selected?.title ?? "Legal and privacy"} context={withinSettings ? "Legal and policies" : "Legal and privacy"} actions={<Badge tone="warning">Working draft</Badge>} description="These documents are demonstration working drafts pending specialist legal, privacy, clinical, and product owner review. They are shown transparently and are not represented as final production terms." /></> : <>
      <div className="flex items-center justify-between gap-4"><ThreadlineLogo className="h-8 w-auto" /><Badge tone="warning">Working draft</Badge></div>
      {onBack ? <Button className="mt-7" variant="ghost" onClick={onBack}><ArrowLeft className="h-4 w-4" />Back</Button> : <a className="mt-7 inline-block text-sm font-semibold text-primary" href="/">Back to Threadline</a>}
      <PageHeader className="mt-6" title="Legal and privacy" description="These documents are demonstration working drafts pending specialist legal, privacy, clinical, and product owner review. They are shown transparently and are not represented as final production terms." />
      </>}
      <div className="mt-7 space-y-5">{policies.map((policy) => <Section id={policy.key} key={policy.key}><SectionContent className="">{!embedded || !selected ? <SectionHeading>{policy.title}</SectionHeading> : null}<p className="mt-3 rounded-xl bg-warning-light p-3 text-sm text-warning">{policy.summary}</p><div className="mt-6 space-y-6">{policy.sections.map((section) => <section key={section.heading}><SectionHeading level={embedded && selected && !inline ? 2 : 3}>{section.heading}</SectionHeading>{section.paragraphs.map((paragraph) => <p className="mt-2 text-sm leading-6 text-text-secondary" key={paragraph}>{paragraph}</p>)}</section>)}</div></SectionContent></Section>)}</div>
  </>;
  return withinSettings ? <div>{content}</div> : embedded ? <PageContainer>{content}</PageContainer> : <main className="min-h-screen bg-workspace-bg px-5 py-8 md:px-10"><div className="mx-auto max-w-4xl">{content}</div></main>;
}
