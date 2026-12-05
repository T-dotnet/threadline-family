import { ArrowRight, BookOpen } from "lucide-react";
import { Button } from "../ui/button";
import { FamilySectionLabel, FamilySurface } from "../ui/family/surface";
import { SectionHeading } from "../ui/section";
import { useDemo } from "./use-demo";

const images = ["strength-creativity.jpg", "strength-rhythm.jpeg", "strength-flow.jpeg"];

export function FamilyUnderstandingResources({ patientId, onOpenResources }: { patientId: string; onOpenResources(): void }) {
  const { state } = useDemo();
  const shares = state.resourceShares.filter((share) => share.patientId === patientId && share.status === "shared" && !share.withdrawnAt);
  const resources = state.clinicalResources.filter((resource) => shares.some((share) => share.resourceId === resource.id)).slice(0, 3);

  return <section className="family-editorial-section family-understanding-resources" aria-labelledby="family-resources-title">
    <FamilySectionLabel>From resources</FamilySectionLabel>
    <SectionHeading id="family-resources-title">Resources shared with your family.</SectionHeading>
    <div className="family-understanding-resources-header">
      <p className="family-section-description">General information shared by your care team, with its original source and content review status.</p>
      <Button variant="ghost" onClick={onOpenResources}>See all resources<ArrowRight className="size-4" aria-hidden="true" /></Button>
    </div>
    {resources.length ? <div className="family-strength-grid">{resources.map((resource, index) => <FamilySurface as="article" padding="inherit" className="family-strength-card family-resource-card" key={resource.id}>
      <img src={`/images/family/${images[index]}`} alt="" loading="lazy" />
      <div>
        <h3>{resource.title}</h3>
        <FamilySectionLabel>{resource.authoritativeSource}</FamilySectionLabel>
        <p className="family-resource-description">{resource.description}</p>
        <p className="family-record-source">Content review: {resource.reviewStatus.replaceAll("_", " ")} · Version {resource.version}{resource.provisional ? " · Provisional" : ""}</p>
        <Button variant="ghost" onClick={onOpenResources} aria-label={`Open ${resource.title} in resources`}>Open in resources<ArrowRight className="size-4" aria-hidden="true" /></Button>
      </div>
    </FamilySurface>)}</div> : <FamilySurface className="family-resource-empty" padding="regular">
      <BookOpen className="size-5" aria-hidden="true" />
      <SectionHeading level={3}>No resources shared yet.</SectionHeading>
      <p className="family-section-description">Resources shared by your care team will appear here. You can ask about a resource in Messages.</p>
    </FamilySurface>}
  </section>;
}
