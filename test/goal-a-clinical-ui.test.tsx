import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";

let currentUser:any;
let currentState:any;
const actions={
  recordMedicationEvent:vi.fn(),recordInterventionEvent:vi.fn(),recordTolerability:vi.fn(),recordPhysicalHealth:vi.fn(),
  recordClinicalInformation:vi.fn(),recordCareActivity:vi.fn(),configurePhysicalMonitoring:vi.fn(),
};
vi.mock("../src/app/use-demo",()=>({useDemo:()=>({state:currentState,user:currentUser,...actions})}));
import { LongitudinalCare } from "../src/app/LongitudinalPanels";
import { ConsolidatedMeasurementTrajectories } from "../src/app/ConsolidatedMeasurements";

describe("Goal A clinical interface",()=>{
  beforeEach(()=>{
    currentUser={id:"clinician-maya",role:"clinician",status:"approved"};
    currentState={...initialDemoState,clinicalInformationRecords:[{
      id:"goal-a-record",patientId:"patient-priya",recordType:"diagnosis_history",status:"confirmed",title:"Existing diagnosis confirmed",detail:"Synthetic source reviewed.",observedOn:"2026-11-27",setting:"",structuredData:{interpretation:"none"},clinicianId:"clinician-maya",sourceKind:"clinician_record",sourceRecordKey:"goal-a-record",createdAt:"2026-11-27",
    }],tolerabilityObservations:[{
      id:"goal-a-missing",patientId:"patient-priya",symptom:"Appetite observation",observationKey:"appetite",responseState:"not_collected",severity:"not_known",impact:"not_known",notes:"No response collected.",observedOn:"2026-11-27",informant:"parent",treatmentContext:"",isBaseline:false,originalResponse:{},sourceKind:"threadline_structured_tolerability_v1",sourceRecordKey:"goal-a-missing",
    }]};
  });

  it("keeps new clinician functions inside the existing care view with progressive disclosure",()=>{
    render(<LongitudinalCare patientId="patient-priya"/>);
    expect(screen.getByRole("heading", { name: "Clinical information" })).toBeInTheDocument();
    fireEvent.click(screen.getByText("Recorded information types"));
    const diagnosis = screen.getByText("Diagnosis history", { selector: "dt" }).parentElement!;
    expect(within(diagnosis).getByRole("definition")).toHaveTextContent(/^Recorded$/);
    const cooccurring = screen.getByText("Co-occurring condition", { selector: "dt" }).parentElement!;
    expect(within(cooccurring).getByRole("definition")).toHaveTextContent(/^Not recorded$/);
    expect(screen.getByRole("button", { name: "Add clinical information" })).toBeInTheDocument();
    expect(screen.getByText(/Threadline structured tolerability observation version 1.0.0/)).toBeInTheDocument();
    expect(screen.getAllByText("not collected").length).toBeGreaterThan(0);
  });

  it("does not expose clinician-only entry controls to a family user",()=>{
    currentUser={id:"family-1",role:"family",status:"active"};
    currentState={...currentState,clinicalInformationRecords:[]};
    render(<LongitudinalCare patientId="patient-priya"/>);
    expect(screen.queryByRole("heading", { name: "Clinical information" })).not.toBeInTheDocument();
    expect(screen.queryByText("Add structured observation")).not.toBeInTheDocument();
    expect(screen.getByText("Appetite observation")).toBeInTheDocument();
  });

  it("presents calculation provenance and tolerability without raw fixture keys",()=>{
    currentState={...currentState,physicalHealthMeasurements:[{
      id:"physical-1",patientId:"patient-priya",observedOn:"2026-07-01",heightCm:134,weightKg:30.2,systolicBp:102,diastolicBp:62,heartRate:84,bmi:16.82,ageMonths:112,heightZ:null,heightPercentile:null,weightZ:null,weightPercentile:null,bmiZ:null,bmiPercentile:null,
      calculationProvenance:{formula:"weight_kg / height_m^2",syntheticOnly:true,fixtureRecordId:"goal-e-v1.1:C5:physical:2026-07-01"},growthReference:{},context:"",sourceKind:"fixture",sourceRecordKey:"physical-1",recordStatus:"active",
    }],tolerabilityObservations:[{
      id:"tolerability-1",patientId:"patient-priya",symptom:"appetite reduced",observationKey:"other",responseState:"answered",severity:"mild",impact:"not_known",notes:"",observedOn:"2026-09-23",informant:"parent",treatmentContext:"Synthetic dose level 2; observation only, no causal attribution.",isBaseline:false,originalResponse:{},sourceKind:"fixture",sourceRecordKey:"tolerability-1",
    }]};
    render(<LongitudinalCare patientId="patient-priya"/>);
    expect(screen.getByText("Appetite reduced")).toBeInTheDocument();
    expect(screen.getByText("23 Sept 2026 · Other · Parent")).toBeInTheDocument();
    expect(screen.getByText(/Impact not known/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Calculation provenance for physical health record/ }));
    expect(screen.getByText("BMI 16.82 was calculated from the recorded height and weight.")).toBeVisible();
    expect(screen.queryByText(/goal-e-v1.1/)).not.toBeInTheDocument();
  });

  it("moves latest trajectory values into a readable legend without internal versions",()=>{
    const base={patientId:"patient-priya",instrumentKey:"cgi-i",instrumentVersion:"guy-1976",informant:"clinician",scoringKey:"clinician_entered_rating",scoringVersion:"guy-1976-v1",answeredCounts:{},calculationProvenance:{},sourceKind:"collected",raterKey:"clinician-1",raterLabel:"Clinician"};
    currentState={...currentState,measurementResults:[
      {...base,id:"cgi-1",sessionId:"cgi-session-1",observedOn:"2026-07-01",values:{cgi_i:3}},
      {...base,id:"cgi-2",sessionId:"cgi-session-2",observedOn:"2026-10-21",values:{cgi_i:2}},
    ]};
    const { container }=render(<ConsolidatedMeasurementTrajectories patientId="patient-priya"/>);
    expect(screen.getByText("Clinician: 2.00")).toBeInTheDocument();
    expect(screen.queryByText("Clinician, guy-1976")).not.toBeInTheDocument();
    const chartText=[...container.querySelectorAll("svg text")].map((node)=>node.textContent);
    expect(chartText).not.toContain("2.00");
  });
});
