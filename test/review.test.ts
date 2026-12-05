import { describe, expect, it } from "vitest";
import { buildReviewOutputs, prepareReview } from "../src/domain/review";
import { initialDemoState } from "../src/data/fixtures";
import type { DemoState, ReviewInstance, ReviewSection } from "../src/domain/model";

describe("clinical review synthesis", () => {
  it("keeps informants and source references explicit", () => {
    const state = { ...initialDemoState, measurementResults: [
      { id:"p1",sessionId:"s1",patientId:"patient-priya",instrumentKey:"swan",instrumentVersion:"v1",informant:"parent" as const,observedOn:"2026-01-01",scoringKey:"mean",scoringVersion:"1",values:{inattention:1,hyperactivity_impulsivity:0},answeredCounts:{},calculationProvenance:{},sourceKind:"collected" as const },
      { id:"t1",sessionId:"s2",patientId:"patient-priya",instrumentKey:"swan",instrumentVersion:"v1",informant:"teacher" as const,observedOn:"2026-01-02",scoringKey:"mean",scoringVersion:"1",values:{inattention:2,hyperactivity_impulsivity:1},answeredCounts:{},calculationProvenance:{},sourceKind:"collected" as const },
    ] };
    const prepared = prepareReview(state, "patient-priya");
    expect(prepared.facts.some((fact) => fact.statement.startsWith("Parent"))).toBe(true);
    expect(prepared.facts.some((fact) => fact.statement.startsWith("Teacher"))).toBe(true);
    expect(prepared.facts.every((fact) => Boolean(fact.sourceId))).toBe(true);
    const visibleStatements = prepared.facts.map((fact) => fact.statement).join(" ");
    expect(visibleStatements).not.toContain("swan v1");
    expect(visibleStatements).not.toContain("mean 1");
    expect(visibleStatements).toContain("using SWAN:");
  });

  it("keeps an unknown tolerability response labelled when no symptom was supplied", () => {
    const state: DemoState = { ...initialDemoState, tolerabilityObservations: [{
      id: "unknown-appetite", patientId: "patient-priya", symptom: "", observationKey: "appetite", responseState: "unknown", severity: "not_known", impact: "not_known", observedOn: "2026-12-01", informant: "parent", treatmentContext: "", isBaseline: false, originalResponse: {}, sourceKind: "threadline_structured_tolerability_v1", sourceRecordKey: "unknown-appetite",
    }] };
    const fact = prepareReview(state, "patient-priya").facts.find((item) => item.id === "tolerability-unknown-appetite");
    expect(fact?.statement).toBe("Parent unknown for appetite on 1 Dec 2026.");
    expect(fact?.attention).toBe(false);
  });

  it("never compares incompatible instruments or different individual raters", () => {
    const common = { patientId:"patient-priya", instrumentVersion:"v1", informant:"teacher" as const, scoringKey:"mean", scoringVersion:"1", answeredCounts:{}, calculationProvenance:{}, sourceKind:"collected" as const };
    const results: DemoState["measurementResults"] = [
      { ...common, id:"swan-a",sessionId:"session-a",instrumentKey:"swan",raterKey:"teacher-a",raterLabel:"Teacher A",observedOn:"2026-01-01",values:{inattention:1} },
      { ...common, id:"wfirs-a",sessionId:"session-b",instrumentKey:"wfirs-p",raterKey:"teacher-a",raterLabel:"Teacher A",observedOn:"2026-02-01",values:{school:2} },
      { ...common, id:"swan-b",sessionId:"session-c",instrumentKey:"swan",raterKey:"teacher-b",raterLabel:"Teacher B",observedOn:"2026-03-01",values:{inattention:3} },
    ];
    const state = { ...initialDemoState, measurementResults: results };
    const prepared = prepareReview(state, "patient-priya");
    expect(prepared.facts.filter((fact) => fact.sourceType === "measurement_comparison")).toHaveLength(0);
    expect(prepared.facts.filter((fact) => fact.sourceType === "measurement_result")).toHaveLength(3);
  });

  it("builds different clinician and family outputs", () => {
    const review: ReviewInstance = { id:"r",patientId:"patient-priya",reviewerId:"clinician-maya",reviewType:"continuing_care",status:"in_progress",configurationKey:"demo",configurationVersion:1,scheduledOn:null,startedAt:null,approvedAt:null,previousReviewId:null,preparationSnapshot:{},createdAt:"2026-11-26" };
    const sections: ReviewSection[] = [
      { id:"s1",reviewId:"r",patientId:"patient-priya",sectionKey:"findings",status:"reviewed",content:{findings:"Clinician finding",decisions:"Clinician decision",familyDiscussion:"Discussion summary"},sourceReferences:[],statusReason:"",updatedAt:"2026-11-26" },
      { id:"s2",reviewId:"r",patientId:"patient-priya",sectionKey:"actions",status:"reviewed",content:{actions:"Agreed action",familyNextSteps:"Family next step"},sourceReferences:[],statusReason:"",updatedAt:"2026-11-26" },
    ];
    const outputs = buildReviewOutputs(initialDemoState, review, sections, "2027-02-20");
    expect(outputs.clinicianReport.summary).toContain("Clinician finding");
    expect(outputs.familySummary.whatWasDiscussed).toBe("Discussion summary");
    expect(outputs.familySummary).not.toHaveProperty("clinicalNotes");
  });

  it("includes caregiver RCADS-25 results in family reporting while keeping youth self-report clinician-only", () => {
    const review: ReviewInstance = { id:"r-rcads",patientId:"patient-priya",reviewerId:"clinician-maya",reviewType:"continuing_care",status:"in_progress",configurationKey:"demo",configurationVersion:1,scheduledOn:"2026-12-01",startedAt:null,approvedAt:null,previousReviewId:null,preparationSnapshot:{},createdAt:"2026-12-01" };
    const common = { patientId:"patient-priya",instrumentVersion:"ucla-v1",observedOn:"2026-11-30",scoringVersion:"1",answeredCounts:{depression_raw:10,anxiety_raw:15,total_raw:25},calculationProvenance:{missing_as_zero:false},sourceKind:"collected" as const };
    const state: DemoState = { ...initialDemoState, measurementResults: [
      { ...common,id:"rcads-y",sessionId:"session-y",instrumentKey:"rcads-25-youth",informant:"child",scoringKey:"rcads25_youth",raterKey:"youth-self",raterLabel:"Youth self-report",values:{depression_raw:10,anxiety_raw:12,total_raw:22,depression_t:55,anxiety_t:57,total_t:56} },
      { ...common,id:"rcads-cg",sessionId:"session-cg",instrumentKey:"rcads-25-caregiver",informant:"parent",scoringKey:"rcads25_caregiver",raterKey:"caregiver-1",raterLabel:"Caregiver",values:{depression_raw:12,anxiety_raw:15,total_raw:27,depression_t:59,anxiety_t:60,total_t:61} },
    ] };
    const outputs = buildReviewOutputs(state, review, [], "2027-03-01");
    expect(JSON.stringify(outputs.clinicianReport)).toContain("Depression T-score 55");
    expect(JSON.stringify(outputs.familySummary)).toContain("Depression T-score 59");
    expect(JSON.stringify(outputs.familySummary)).not.toContain("Depression T-score 55");
    expect(outputs.familySummary.reportData.measurements).toHaveLength(1);
    expect(outputs.familySummary.reportData.measurements[0].informant).toBe("parent");
  });

  it("places sleep and child sources in the clinician snapshot but keeps child contributions out of the family snapshot", () => {
    const review: ReviewInstance = { id:"r-goal-d2",patientId:"patient-priya",reviewerId:"clinician-maya",reviewType:"continuing_care",status:"in_progress",configurationKey:"demo",configurationVersion:1,scheduledOn:"2026-11-27",startedAt:null,approvedAt:null,previousReviewId:null,preparationSnapshot:{},createdAt:"2026-11-27" };
    const state: DemoState = { ...initialDemoState,
      sleepObservations: [{ id:"sleep-1",sleepRecordId:"sleep-record",patientId:"patient-priya",observedOn:"2026-11-26",informant:"parent",responseState:"answered",sleepLatencyBand:"31_to_60_minutes",bedtime:"20:30",wakeTime:"07:00",context:"Synthetic",stageKey:"stable_care",linkedMedicationEventId:null,baselineStatus:"not_baseline",sourceKind:"structured_observation",sourceRecordKey:"sleep-1",createdAt:"2026-11-26" }],
      sleepDiaryEntries: [{ id:"diary-1",activationId:"activation-1",patientId:"patient-priya",diaryDate:"2026-11-26",responseState:"not_sure",bedtime:null,sleepOnsetTime:null,wakeTime:null,nightWakings:null,daytimeImpact:"",informant:"parent",createdAt:"2026-11-26" }],
      childStructuredContributions: [{ id:"child-1",patientId:"patient-priya",profileId:"profile-1",observedOn:"2026-11-26",category:"daily_life",responseKind:"bounded_choice",responseValue:{ text:"A little easier" },ageAtContribution:9,createdAt:"2026-11-26" }],
    };
    const outputs = buildReviewOutputs(state, review, [], "2027-02-20");
    expect(outputs.clinicianReport.reportData.sleepObservations).toHaveLength(1);
    expect(outputs.clinicianReport.reportData.sleepDiary).toHaveLength(1);
    expect(outputs.clinicianReport.reportData.childContributions).toHaveLength(1);
    expect(outputs.familySummary.reportData.sleepObservations).toHaveLength(1);
    expect(outputs.familySummary.reportData.childContributions).toEqual([]);
  });

  it("snapshots report evidence and excludes teacher measurement details from the family report", () => {
    const review: ReviewInstance = { id:"r2",patientId:"patient-priya",reviewerId:"clinician-maya",reviewType:"continuing_care",status:"in_progress",configurationKey:"demo",configurationVersion:1,scheduledOn:"2026-11-26",startedAt:null,approvedAt:null,previousReviewId:null,preparationSnapshot:{},createdAt:"2026-11-26" };
    const state = { ...initialDemoState,
      measurementResults: [{ id:"teacher",sessionId:"teacher-session",patientId:"patient-priya",instrumentKey:"swan",instrumentVersion:"v1",informant:"teacher" as const,observedOn:"2026-11-20",scoringKey:"mean",scoringVersion:"1",values:{inattention:2},answeredCounts:{},calculationProvenance:{},sourceKind:"collected" as const }],
      tolerabilityObservations: [
        { id:"parent-tolerability",patientId:"patient-priya",symptom:"Appetite",severity:"mild" as const,observedOn:"2026-11-20",informant:"parent" as const,treatmentContext:"",isBaseline:false,originalResponse:{},sourceKind:"structured_observation",sourceRecordKey:"parent-tolerability" },
        { id:"teacher-tolerability",patientId:"patient-priya",symptom:"Sleep",severity:"moderate" as const,observedOn:"2026-11-20",informant:"teacher" as const,treatmentContext:"",isBaseline:false,originalResponse:{},sourceKind:"structured_observation",sourceRecordKey:"teacher-tolerability" },
      ],
      evidenceReferences: [{ id:"swan-source",fullCitation:"Authoritative SWAN source",publicationTitle:"SWAN",authors:[],publicationDate:null,doi:null,authoritativeUrl:null,evidenceCategory:"instrument_methodology" as const,clinicalTopics:[],relevantFindings:"",evidenceSummary:"",productRationale:"",applicabilityLimitations:"",sourceVersion:"v1",reviewStatus:"reviewed" as const,reviewedOn:"2026-11-26",provenance:{},relatedPublicationIds:[],isActive:true,updatedAt:"2026-11-26" }],
      evidenceMappings: [{ referenceId:"swan-source",featureKey:"swan-adhd-measurement",relationshipType:"instrument_source",rationale:"Source",status:"reviewed",reviewedOn:"2026-11-26" }],
    };
    const outputs = buildReviewOutputs(state, review, [], "2027-02-20");
    expect((outputs.clinicianReport.evidenceSnapshot as unknown[])).toHaveLength(1);
    expect((outputs.familySummary.reportData.measurements as unknown[])).toHaveLength(0);
    expect(outputs.familySummary.reportData.tolerability).toHaveLength(1);
    expect(outputs.familySummary.reportData.tolerability[0].informant).toBe("parent");
    expect(outputs.familySummary.reportData.clinicalInformation).toEqual([]);
    expect(JSON.stringify(outputs.familySummary.sourceReferences)).not.toContain("Teacher contribution");
    expect(JSON.stringify(outputs.familySummary)).not.toContain("Sleep");
  });

  it("does not present the ADMiRE functional benchmark as a scientific report reference", () => {
    const review: ReviewInstance = { id:"r3",patientId:"patient-priya",reviewerId:"clinician-maya",reviewType:"continuing_care",status:"in_progress",configurationKey:"demo",configurationVersion:1,scheduledOn:"2026-11-27",startedAt:null,approvedAt:null,previousReviewId:null,preparationSnapshot:{},createdAt:"2026-11-27" };
    const reference = (id: string) => ({ id,fullCitation:id,publicationTitle:id,authors:[],publicationDate:null,doi:null,authoritativeUrl:null,evidenceCategory:"published_evidence" as const,clinicalTopics:[],relevantFindings:"",evidenceSummary:"",productRationale:"",applicabilityLimitations:"",sourceVersion:"v1",reviewStatus:"reviewed" as const,reviewedOn:"2026-11-27",provenance:{},relatedPublicationIds:[],isActive:true,updatedAt:"2026-11-27" });
    const state = { ...initialDemoState,
      evidenceReferences: [reference("admire-2026"), reference("clinical-source")],
      evidenceMappings: [
        { referenceId:"admire-2026",featureKey:"clinical-reporting",relationshipType:"benchmark",rationale:"Functional benchmark",status:"reviewed",reviewedOn:"2026-11-27" },
        { referenceId:"clinical-source",featureKey:"clinical-reporting",relationshipType:"supports_rationale",rationale:"Scientific source",status:"reviewed",reviewedOn:"2026-11-27" },
      ],
    };
    const outputs = buildReviewOutputs(state, review, [], "2027-02-20");
    expect(outputs.clinicianReport.evidenceSnapshot.map((item) => item.id)).toEqual(["clinical-source"]);
  });
});
