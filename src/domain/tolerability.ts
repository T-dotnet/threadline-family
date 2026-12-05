export const provisionalTolerabilityDefinition={
  key:"threadline-structured-tolerability",
  version:"1.0.0",
  lifecycleStatus:"provisional_synthetic_evaluation",
  displayName:"Threadline structured tolerability observation",
  validatedInstrument:false,
  sourceAttribution:["Threadline Monitor Research Pack v1.1","ADMiRE functional benchmark"],
  observationTypes:["sleep","appetite","gastrointestinal","headache","chest_symptom","mood","other"],
  responseStates:["answered","not_collected","not_applicable","unknown"],
  severityResponses:["none","mild","moderate","marked","not_known"],
  impactResponses:["none","mild","moderate","marked","not_known"],
  boundaries:[
    "Missing responses are not assigned a numeric severity.",
    "The record does not infer medication causality.",
    "The record does not provide urgency, triage or treatment recommendations.",
    "Clinical suitability and release approval remain unresolved.",
  ],
} as const;

export type TolerabilityObservationType=typeof provisionalTolerabilityDefinition.observationTypes[number];
