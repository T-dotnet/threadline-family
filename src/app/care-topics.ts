export const careRecordTopics = [
  { key: "records", label: "All care records", title: "Care history" },
  { key: "clinical", label: "Clinical information", title: "Clinical information" },
  { key: "treatment", label: "Medication and treatment", title: "Medication and treatment" },
  { key: "interventions", label: "Interventions and services", title: "Interventions and services" },
  { key: "physical", label: "Physical health", title: "Physical health" },
  { key: "tolerability", label: "Tolerability", title: "Tolerability" },
  { key: "sleep", label: "Sleep", title: "Sleep" },
  { key: "goals", label: "Goals and updates", title: "Goals" },
  { key: "child", label: "Child's perspective", title: "Child's perspective" },
] as const;

export type CareRecordTopic = typeof careRecordTopics[number]["key"];
