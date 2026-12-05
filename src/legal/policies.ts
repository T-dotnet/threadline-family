export interface LegalPolicyContent {
  key: string;
  title: string;
  shortTitle: string;
  summary: string;
  sections: Array<{ heading: string; paragraphs: string[] }>;
}

export const legalPolicies: LegalPolicyContent[] = [
  {
    key: "terms_of_use",
    title: "Threadline Monitor terms of use",
    shortTitle: "Terms of use",
    summary: "Working draft for the private synthetic demonstrator. This is not final legal advice or a production agreement.",
    sections: [
      { heading: "Demonstration service", paragraphs: ["Monitor is a private synthetic-data demonstrator. It is not clinically approved, is not suitable for patient care, and must not be used for diagnosis, treatment decisions, emergencies, or the storage of real patient information."] },
      { heading: "Account responsibilities", paragraphs: ["Use only your own account, protect your credentials, follow role and patient access boundaries, and notify Threadline if access may have been compromised."] },
      { heading: "Clinical responsibility", paragraphs: ["Monitor presents measurements, source information, and clinician-authored records. It does not replace professional judgement, independent verification, or appropriate clinical care."] },
      { heading: "Changes and access", paragraphs: ["Threadline may update, suspend, or withdraw the demonstrator. Material policy changes require a new recorded acceptance before continued access."] },
    ],
  },
  {
    key: "privacy_notice",
    title: "Threadline Monitor privacy policy",
    shortTitle: "Privacy policy",
    summary: "Working draft describing the demonstrator's collection, use, security, access, correction, retention, and complaint approach.",
    sections: [
      { heading: "What is collected", paragraphs: ["The demonstrator uses account information, role and access records, synthetic patient records, questionnaire responses, reports, communications metadata, consent events, and audit records."] },
      { heading: "Why information is handled", paragraphs: ["Information is handled to provide authorised functionality, protect accounts, maintain provenance, test workflows, investigate problems, and meet applicable legal and governance obligations."] },
      { heading: "Storage and processing", paragraphs: ["The primary database is configured in Sydney. Cloudflare and communications providers may process routing, security, or delivery metadata outside Australia. Australian database hosting alone does not establish end-to-end Australian data residency."] },
      { heading: "Choices and rights", paragraphs: ["Account holders can review recorded policy acceptances, notification choices, purpose-specific consent events, and request access, correction, or account closure through the available controls and support process."] },
    ],
  },
  {
    key: "clinician_collection_notice",
    title: "Clinician collection notice",
    shortTitle: "Clinician notice",
    summary: "Explains clinician account collection and the difference between access approval and professional verification.",
    sections: [
      { heading: "Account review", paragraphs: ["Threadline collects contact, role, practice, and claimed professional registration details to assess demonstrator access. Administrative approval does not verify professional registration."] },
      { heading: "Patient access", paragraphs: ["Practice membership never grants access to all practice patients. Each patient requires an explicit active relationship enforced by application permissions."] },
    ],
  },
  {
    key: "family_collection_notice",
    title: "Family collection notice",
    shortTitle: "Family notice",
    summary: "Explains family account collection, authority declarations, and independent monitoring boundaries.",
    sections: [
      { heading: "Authority", paragraphs: ["A family user must have an appropriate basis to create or accept access to a child's record. Authority and consent are purpose-specific and can be withdrawn where the workflow allows."] },
      { heading: "Independent monitoring", paragraphs: ["Independent family monitoring is not clinician-directed care, is not monitored for urgent concerns, and does not establish a treating relationship."] },
    ],
  },
  {
    key: "acceptable_use",
    title: "Acceptable use policy",
    shortTitle: "Acceptable use",
    summary: "Defines the safe and lawful boundaries of the private demonstrator.",
    sections: [
      { heading: "Permitted use", paragraphs: ["Use Monitor only for authorised evaluation with synthetic identities and synthetic clinical information."] },
      { heading: "Prohibited use", paragraphs: ["Do not enter real patient data, share credentials, bypass access controls, test against third-party systems without approval, upload unlicensed instrument content, or represent outputs as clinically approved."] },
    ],
  },
];

export function policyContent(key: string): LegalPolicyContent | undefined {
  return legalPolicies.find((policy) => policy.key === key);
}
