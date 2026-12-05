import { Disclosure } from "../ui/disclosure";
import { ArrowDownToLine, ArrowUpFromLine, Cable, LockKeyhole } from "lucide-react";
import { Badge } from "../ui/badge";
import { Section, SectionContent, SectionHeader, SectionHeading } from "../ui/section";

const capabilities = [
  { level: "Connected ecosystem", title: "Threadline evidence continuity", status: "Executable synthetic contracts", detail: "Evidence Package 1.0 and Measurement Exchange 1.0 now have reference producers, receiver validation, exact identity matching, duplicate protection, corrections and withdrawal controls.", icon: ArrowDownToLine },
  { level: "Inform", title: "Secure report messaging", status: "Synthetic lifecycle complete", detail: "Approved clinician reports can be prepared as REF^I12-shaped messages with encoded PDFs, correlated acknowledgements, controlled retry and amended-report lineage.", icon: ArrowUpFromLine },
  { level: "Contribute", title: "Structured review return", status: "Provider-independent foundation", detail: "A versioned structured review return preserves clinician identity, authority, factual fields, source attribution, duplicate handling and correction lineage. SmartForms provider validation remains external.", icon: Cable },
  { level: "Interact", title: "SMART on FHIR launch", status: "Local standards foundation", detail: "FHIR R4 internal mappings and SMART discovery, PKCE, scoped launch, patient matching, lifecycle and revocation tests are implemented. No clinical software compatibility is claimed.", icon: LockKeyhole },
];

export function IntegrationReadinessPanel() {
  return <Section>
    <SectionHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><SectionHeading>Integration readiness</SectionHeading><p className="mt-1 max-w-3xl text-sm text-text-secondary">Technical controls for administrators. Ordinary clinical workflows remain provider-independent and standalone.</p></div><Badge tone="info">Synthetic only</Badge></div></SectionHeader>
    <SectionContent>
      <div className="grid gap-3 md:grid-cols-2">{capabilities.map(({ level, title, status, detail, icon: Icon }) => <Disclosure key={level} className="py-4"><summary><div className="flex items-start gap-3"><Icon className="mt-0.5 h-5 w-5 text-primary" /><div><Badge tone="info">{level}</Badge><h3 className="mt-1 font-semibold text-heading">{title}</h3><p className="mt-1 text-sm text-text-secondary">{status}</p></div></div></summary><p className="mt-3 border-t border-divider pt-3 text-sm leading-6 text-text-secondary">{detail}</p></Disclosure>)}</div>
      <p className="mt-4 rounded-xl bg-warning-light p-3 text-xs leading-5 text-warning">No public partner API, live HealthLink connection, SmartForms integration or clinical software connection is enabled. Partner agreements, target profiles, security review, conformance testing and release approval remain mandatory.</p>
    </SectionContent>
  </Section>;
}
