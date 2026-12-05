import { ArrowRight, Info } from "lucide-react";
import { useDemo } from "../app/use-demo";
import { useEvidenceNavigation } from "../app/evidence-navigation";
import { Badge } from "./badge";
import { Button } from "./button";
import { Disclosure } from "./disclosure";

export function EvidenceInfo({ explanationKey, explanationKeys, label = "Why this matters" }: { explanationKey?: string; explanationKeys?: string[]; label?: string }) {
  const { state, user } = useDemo();
  const openEvidence = useEvidenceNavigation();
  const keys = explanationKeys ?? (explanationKey ? [explanationKey] : []);
  const explanations = keys.map((key) => state.contextualExplanations.find((item) => item.key === key)).filter((item) => Boolean(item));
  if (!explanations.length) return null;
  return <Disclosure className="group mt-3">
    <summary className="flex items-center gap-2 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"><Info className="h-4 w-4" aria-hidden="true" />{label}</summary>
    <div className="mt-3 space-y-4 pl-6">{explanations.map((explanation) => explanation ? <div key={explanation.key}>
      {explanations.length > 1 ? <p className="text-sm font-semibold text-heading">{explanation.title}</p> : null}
      <div className="mt-1 flex flex-wrap items-center gap-2"><Badge tone="warning">Expert review pending</Badge>{explanation.evidenceStatus.slice(0, 2).map((status) => <span key={status} className="text-xs capitalize text-text-secondary">{status}</span>)}</div>
      <p className="mt-2 text-sm leading-6 text-text-secondary">{user?.role === "family" && explanation.plainLanguageRationale ? explanation.plainLanguageRationale : explanation.rationale}</p>
      <Button className="mt-2" variant="ghost" onClick={() => openEvidence(explanation.key)}>Explore the evidence <ArrowRight className="h-4 w-4" aria-hidden="true" /></Button>
    </div> : null)}</div>
  </Disclosure>;
}
