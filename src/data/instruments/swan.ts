import type { InstrumentDefinition } from "../../domain/instrument";

const prompts = [
  "Give close attention to detail and avoid careless mistakes",
  "Sustain attention on tasks or play activities",
  "Listen when spoken to directly",
  "Follow through on instructions & finish school work/chores",
  "Organize tasks and activities",
  "Engage in tasks that require sustained mental effort",
  "Keep track of things necessary for activities",
  "Ignore extraneous stimuli",
  "Remember daily activities",
  "Sit still (control movement of hands/feet or control squirming)",
  "Stay seated (when required by class rules/social conventions)",
  "Modulate motor activity (inhibit inappropriate running/climbing)",
  "Play quietly (keep noise level reasonable)",
  "Settle down and rest (control constant activity)",
  "Modulate verbal activity (control excess talking)",
  "Reflect on questions (control blurting out answers)",
  "Await turn (stand in line and take turns)",
  "Enter into conversation & games (control interrupting/intruding)",
] as const;

const options = [
  { key: "far_below", label: "Far below average", value: 3 },
  { key: "below", label: "Below average", value: 2 },
  { key: "slightly_below", label: "Slightly below average", value: 1 },
  { key: "average", label: "Average for age", value: 0 },
  { key: "slightly_above", label: "Slightly above average", value: -1 },
  { key: "above", label: "Above average", value: -2 },
  { key: "far_above", label: "Far above average", value: -3 },
] as const;

export const interimSwanDefinition: InstrumentDefinition = {
  schemaVersion: "1.0",
  key: "swan",
  version: "phenx-px121502",
  status: "interim",
  displayName: "SWAN Rating Scale",
  description: "Interim parent or teacher questionnaire for the private synthetic demonstrator.",
  sourceCitation: "SWAN Rating Scale, © Dr. James Swanson. Source: PhenX Toolkit protocol 121502.",
  rightsStatus: "private_demo_authorised",
  eligibleInformants: ["parent", "teacher"],
  instructions: [
    "For each item, compare this child with other children of the same age.",
    "Select the best rating based on your observations over the past month.",
  ],
  domains: [
    { key: "inattention", label: "Inattention" },
    { key: "hyperactivity_impulsivity", label: "Hyperactivity-impulsivity" },
  ],
  items: prompts.map((prompt, index) => ({
    key: `swan_${String(index + 1).padStart(2, "0")}`,
    domainKey: index < 9 ? "inattention" : "hyperactivity_impulsivity",
    prompt,
    responseType: "single_choice" as const,
    required: true,
    options: [...options],
  })),
  scoring: {
    key: "swan_domain_mean",
    version: "phenx-px121502-domain-mean-v1",
    method: "domain_mean",
    decimals: 2,
    minimumAnsweredPerDomain: 9,
  },
};
