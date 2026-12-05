import { InlineDisclosure } from "../ui/inline-disclosure";
import { LabelValue, LabelValueList } from "../ui/label-value";
import { Disclosure } from "../ui/disclosure";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { Activity, HeartPulse, Pill, Sparkles } from "lucide-react";
import { bloodPressureSeries, compatibleBaselinePoint, displayDate, livingThread, medicationContextOn, measurementSeries, tolerabilitySeries, trajectoryPointPositions, trajectoryScale, verifiedGrowthCentiles, type MeasurementSeries } from "../domain/longitudinal";
import { physicalMonitoringChecks } from "../domain/monitoring";
import { provisionalTolerabilityDefinition } from "../domain/tolerability";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { EmptyState, Section, SectionContent, SectionHeader, DividerList, SectionHeading } from "../ui/section";
import { RecordTimeline, RecordTimelineEntry } from "../ui/record-timeline";
import { EvidenceInfo } from "../ui/evidence-info";
import { Input, Select, Textarea, Checkbox } from "../ui/input";
import { useDemo } from "./use-demo";
import { threadContributions, threadSummary } from "../domain/thread-experience";
import { medicationUnit, sentenceLabel } from "../domain/story";
import { ThreadLine } from "../ui/thread-line";
import { instrumentName, roleName, scoreMethodName } from "../domain/presentation";

const today = () => new Date().toISOString().slice(0, 10);
const labelDate = displayDate;

export function MeasurementTrajectories({ patientId }: { patientId: string }) {
  const { state } = useDemo();
  const allSeries = measurementSeries(state.measurementResults.filter((item) => item.patientId === patientId));
  const series = allSeries.filter((item) => item.points.length >= 2);
  const singleObservationCount = allSeries.length - series.length;
  const medicationEvents = state.medicationEvents.filter((item) => item.patientId === patientId).sort((a, b) => a.occurredOn.localeCompare(b.occurredOn));
  return <Section><SectionHeader><div className="flex items-start justify-between gap-3"><div><SectionHeading>Measurement trajectories</SectionHeading><p className="mt-1 text-sm text-text-secondary">Compatible versions and informants are shown as separate series.</p></div><Activity className="h-5 w-5 text-primary" /></div><EvidenceInfo explanationKey="uc-11-medication-history-and-outcome-charts" /></SectionHeader><SectionContent>
    {!series.length ? <EmptyState compact className="border-t-0" icon={Activity} title="No trajectory to show yet" description="Two or more compatible submitted measurements will form a trajectory. Missing responses are not plotted." /> : <div className="space-y-5">{series.map((item) => <MeasurementSeriesCard key={item.key} series={item} state={state} medicationEvents={medicationEvents} />)}</div>}
    {singleObservationCount ? <p className="mt-4 text-xs text-text-secondary">{singleObservationCount} single-observation series remain available in measurement history and are not drawn as trends.</p> : null}
    <p className="mt-4 text-xs text-text-secondary">Recorded changes are descriptive and are not presented as proven treatment effects.</p>
  </SectionContent></Section>;
}

function MeasurementSeriesCard({ series, state, medicationEvents }: { series: MeasurementSeries; state: ReturnType<typeof useDemo>["state"]; medicationEvents: ReturnType<typeof useDemo>["state"]["medicationEvents"] }) {
  const domain = series.key.split("|")[4] ?? "";
  const baseline = compatibleBaselinePoint(state, series.points.at(-1)!.result, domain);
  const baselineValue = baseline && typeof baseline.values[domain] === "number" ? baseline.values[domain] : null;
  const latestValue = series.points.at(-1)!.value;
  return <Section className="py-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{series.label}</p><div className="flex gap-2"><Badge tone="info">{roleName(series.informant)}</Badge>{baseline ? <Badge tone="success">Compatible baseline</Badge> : null}</div></div>
    <TrajectoryChart series={series}/>
    {baselineValue !== null ? <p className="mt-2 text-sm text-text-secondary">Latest {latestValue.toFixed(2)} compared with treatment baseline {baselineValue.toFixed(2)} on {labelDate(baseline!.observedOn)}. Difference {(latestValue-baselineValue).toFixed(2)}.</p> : <p className="mt-2 text-xs text-text-secondary">No compatible treatment baseline is available for this exact instrument, version, score, informant and individual rater.</p>}
    {medicationEvents.length ? <InlineDisclosure label="Source" accessibleLabel={`Medication context and source details for ${series.label}`} className="mt-3"><div className="mt-2 space-y-2 text-xs text-text-secondary">{series.points.map((point) => <p key={point.id}>{labelDate(point.date)}: {point.value.toFixed(2)} · {medicationContextOn(medicationEvents,point.date)} · {instrumentName(point.result.instrumentKey)} version {point.result.instrumentVersion}, {scoreMethodName(point.result.scoringKey)} version {point.result.scoringVersion}</p>)}</div></InlineDisclosure> : null}
    <p className="mt-3 text-xs text-text-secondary">Medication markers provide recorded context only. The chart does not attribute change to treatment.</p>
  </Section>;
}

function TrajectoryChart({ series }: { series: MeasurementSeries }) {
  const positions = trajectoryPointPositions(series);
  const scale = trajectoryScale(series);
  const toX = (value: number) => 48 + value * 5.12;
  const toY = (value: number) => 12 + value * 1.08;
  return <div className="mt-4 overflow-x-auto" role="img" aria-label={`${series.label} ${series.informant} trajectory. Scale ${scale.minimum} to ${scale.maximum}. Dates use elapsed-time spacing.`}>
    <svg viewBox="0 0 600 160" className="min-w-[34rem]" aria-hidden="true">
      {[0,25,50,75,100].map((position) => { const value = scale.maximum - ((scale.maximum-scale.minimum)*position/100); return <g key={position}><line x1="48" x2="560" y1={toY(position)} y2={toY(position)} stroke="var(--color-divider)" strokeWidth="1"/><text x="40" y={toY(position)+3} textAnchor="end" className="fill-text-secondary text-[9px]">{value.toFixed(1)}</text></g>; })}
      {positions.length > 1 ? <polyline points={positions.map((point)=>`${toX(point.x)},${toY(point.y)}`).join(" ")} fill="none" stroke="var(--color-primary)" strokeWidth="2"/> : null}
      {positions.map((point)=><g key={point.id}><circle cx={toX(point.x)} cy={toY(point.y)} r="4" fill="var(--color-primary)"/><text x={toX(point.x)} y={toY(point.y)-8} textAnchor="middle" className="fill-heading text-[9px] font-semibold">{point.value.toFixed(2)}</text></g>)}
      <text x="48" y="150" className="fill-text-secondary text-[9px]">{labelDate(series.points[0].date)}</text><text x="560" y="150" textAnchor="end" className="fill-text-secondary text-[9px]">{labelDate(series.points.at(-1)!.date)}</text>
    </svg>
  </div>;
}

export type CareRecordSection = "all" | "treatment" | "interventions" | "clinical" | "physical" | "tolerability";

export function LongitudinalCare({ patientId, section = "all", initialClinicalEntry = false, readOnly = false, embedded = false }: { patientId: string; section?: CareRecordSection; initialClinicalEntry?: boolean; readOnly?: boolean; embedded?: boolean }) {
  const demo = useDemo(); const { state, user } = demo;
  const [notice, setNotice] = useState("");
  const meds = state.medicationEvents.filter((item) => item.patientId === patientId);
  const firstMedicationStart = meds.filter((item) => item.eventType === "started").sort((a,b)=>a.occurredOn.localeCompare(b.occurredOn))[0]?.occurredOn ?? null;
  const physical = state.physicalHealthMeasurements.filter((item) => item.patientId === patientId && (item.recordStatus ?? "active") === "active");
  const physicalCorrections = state.physicalHealthMeasurements.filter((item) => item.patientId === patientId && item.recordStatus === "entered_in_error");
  const tolerability = state.tolerabilityObservations.filter((item) => item.patientId === patientId && item.observationKey !== "sleep");
  const clinicalInformation = (state.clinicalInformationRecords ?? []).filter((item) => item.patientId === patientId);
  const interventions = state.interventionEvents.filter((item) => item.patientId === patientId);
  const careActivities = state.careActivityRecords.filter((item) => item.patientId === patientId);
  const configuredMonitoring = state.physicalMonitoringRequirements.filter((item) => item.patientId === patientId);
  const patient = state.patients.find((item) => item.id === patientId);
  const monitoringChecks = physicalMonitoringChecks({ medicationEvents: meds, measurements: physical });
  const bloodPressure = bloodPressureSeries(physical);
  const tolerabilityHistory = tolerabilitySeries(tolerability);
  async function submitMedication(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); try { await demo.recordMedicationEvent({ patientId, eventType: String(data.get("eventType")), medicationName: String(data.get("name")), formulation: String(data.get("formulation")), doseValue: data.get("dose") ? Number(data.get("dose")) : null, doseUnit: String(data.get("unit")), schedule: String(data.get("schedule")), adherence: String(data.get("adherence")) || null, reason: String(data.get("reason")), occurredOn: String(data.get("date")) }); setNotice("Medication event recorded with source provenance."); form.reset(); } catch (error) { setNotice(message(error)); } }
  async function submitPhysical(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); try { const observedOn=String(data.get("date")); const heightCm=num(data,"height"); const weightKg=num(data,"weight"); await demo.recordPhysicalHealth({ patientId, observedOn, heightCm, weightKg, systolicBp: num(data,"systolic"), diastolicBp: num(data,"diastolic"), heartRate: num(data,"heartRate"), context: String(data.get("context")), growth: {} }); setNotice("Physical health record saved. Age and BMI were calculated at the database boundary. Valid raw measurements remain available when a growth reference cannot be calculated."); form.reset(); } catch (error) { setNotice(message(error)); } }
  async function submitTolerability(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); try { await demo.recordTolerability({ patientId, observationKey: String(data.get("observationKey")), symptom: String(data.get("symptom")), responseState: String(data.get("responseState")), severity: String(data.get("severity")), impact: String(data.get("impact")), observedOn: String(data.get("date")), informant: String(data.get("informant")), treatmentContext: String(data.get("context")), isBaseline: data.get("baseline") === "on", notes: String(data.get("notes")) }); setNotice("Tolerability observation saved as a Threadline-authored structured observation."); form.reset(); } catch (error) { setNotice(message(error)); } }
  async function submitClinicalInformation(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); const recordType=String(data.get("recordType")); try { await demo.recordClinicalInformation({ patientId, recordType, status: String(data.get("status")), title: String(data.get("title")), detail: String(data.get("detail")), observedOn: String(data.get("date")), setting: String(data.get("setting")), structuredData: { provisionalConfiguration: true, interpretation: "none", externalConsentRecordOnly: recordType === "medication_consent" } }); setNotice("Clinician-confirmed information recorded without automated interpretation."); form.reset(); } catch (error) { setNotice(message(error)); } }
  async function submitIntervention(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); try { await demo.recordInterventionEvent({ patientId, interventionType: String(data.get("type")), title: String(data.get("title")), detail: String(data.get("detail")), occurredOn: String(data.get("date")) }); setNotice("Intervention event recorded with source provenance."); form.reset(); } catch (error) { setNotice(message(error)); } }
  async function submitReview(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); try { await demo.recordClinicalReview({ patientId, reviewedOn: String(data.get("date")), summary: String(data.get("summary")) }); setNotice("Clinical review marker recorded. Changes since review will use this date."); form.reset(); } catch (error) { setNotice(message(error)); } }
  async function submitCareActivity(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); try { await demo.recordCareActivity({ patientId, activityType: String(data.get("activityType")), title: String(data.get("title")), status: String(data.get("status")), occurredOn: String(data.get("date")), reportedBy: user?.role === "family" ? "parent" : String(data.get("reportedBy")), detail: String(data.get("detail")) }); setNotice("Care activity recorded with its reporter, status and source."); form.reset(); } catch (error) { setNotice(message(error)); } }
  async function submitMonitoringRequirement(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); const scheduleStatus=String(data.get("scheduleStatus")) as "scheduled"|"not_scheduled"; try { await demo.configurePhysicalMonitoring({ patientId, measurementKey: String(data.get("measurementKey")), scheduleStatus, dueOn: scheduleStatus === "scheduled" ? String(data.get("dueOn")) : null, rationale: String(data.get("rationale")) }); setNotice("Physical health monitoring requirement configured."); form.reset(); } catch (error) { setNotice(message(error)); } }
  const visible = (target: CareRecordSection) => section === "all" || section === target;
  return <div className="space-y-6">{notice ? <div role="status" className="rounded-xl bg-info-light p-4 text-sm text-info">{notice}</div> : null}
    {visible("treatment") ? <Section><SectionHeader><div className="flex gap-3"><Pill className="mt-1 h-5 w-5 text-primary"/><div><SectionHeading>Medication and treatment</SectionHeading><p className="mt-1 text-sm text-text-secondary">A factual event history, not prescribing guidance.</p></div></div></SectionHeader><SectionContent><div className="space-y-3">{!meds.length && (section === "treatment" || !interventions.length) ? <EmptyState compact className="border-t-0" icon={Pill} title="No treatment events recorded" description="Medication and treatment events will appear here with their original dates, sources and context." /> : [...meds.map((item) => ({ id:item.id,date:item.occurredOn,title:`${item.medicationName}: ${item.eventType.replaceAll("_"," ")}`,detail:[item.doseValue === null ? "" : `${item.doseValue} ${medicationUnit(item.doseUnit)}`,item.schedule,item.reason].filter(Boolean).join(" · "),source:item.sourceRecordKey })),...(section === "treatment" ? [] : interventions).map((item)=>({id:item.id,date:item.occurredOn,title:item.title,detail:item.detail,source:item.sourceRecordKey}))].sort((a,b)=>b.date.localeCompare(a.date)).map((item)=><Section key={item.id} className="py-4"><p className="text-xs font-semibold text-primary">{labelDate(item.date)}</p><p className="mt-1 font-semibold capitalize">{item.title}</p><p className="mt-1 text-sm text-text-secondary">{item.detail || "No additional detail"}</p><p className="mt-2 text-xs text-text-secondary">Source record: {item.source.slice(0,12)}</p></Section>)}</div>
      {!readOnly && user?.role === "clinician" ? <Disclosure className="mt-5 py-4"><summary>Record medication event</summary><form onSubmit={submitMedication} className="mt-4 grid gap-3 sm:grid-cols-2"><Field name="name" label="Medication name" required/><Field name="formulation" label="Formulation"/><LabeledSelect name="eventType" label="Event" options={["started","dose_changed","stopped","adherence_report"]}/><Field name="date" label="Date" type="date" defaultValue={today()} required/><Field name="dose" label="Dose" type="number"/><Field name="unit" label="Unit"/><Field name="schedule" label="Schedule"/><Field name="adherence" label="Reported adherence"/><Field name="reason" label="Reason or note"/><Button type="submit" className="sm:col-span-2">Save event</Button></form></Disclosure> : null}
      {section === "all" ? <>
      {!readOnly && user?.role === "clinician" ? <Disclosure className="mt-3 py-4"><summary>Record intervention or review</summary><div className="mt-4 grid gap-6 md:grid-cols-2"><form onSubmit={submitIntervention} className="space-y-3"><LabeledSelect name="type" label="Intervention type" options={["school_adjustment","psychological_support","parent_support","occupational_therapy","environmental","other"]}/><Field name="title" label="Title" required/><Field name="detail" label="Detail"/><Field name="date" label="Date" type="date" defaultValue={today()} required/><Button type="submit">Save intervention</Button></form><form onSubmit={submitReview} className="space-y-3"><Field name="date" label="Clinical review date" type="date" defaultValue={today()} required/><Field name="summary" label="Factual review note"/><Button type="submit">Record review</Button></form></div></Disclosure> : null}
      {careActivities.length ? <Disclosure className="mt-3 py-4"><summary>Services, learning context and support activities</summary><div className="mt-3 space-y-2">{careActivities.map((item)=><div key={item.id} className="rounded-lg bg-surface-muted p-3"><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{item.title}</p><Badge tone={item.status==="completed"?"success":["declined","not_applicable"].includes(item.status)?"neutral":item.status==="offered"?"warning":"info"}>{item.status.replaceAll("_"," ")}</Badge></div><p className="mt-1 text-xs capitalize text-text-secondary">{labelDate(item.occurredOn)} · {item.activityType.replaceAll("_"," ")} · reported by {item.reportedBy}</p>{item.detail?<p className="mt-2 text-sm text-text-secondary">{item.detail}</p>:null}</div>)}</div></Disclosure>:null}
      {!readOnly ? <Disclosure className="mt-3 py-4"><summary>Record service, learning context or support activity</summary><form onSubmit={submitCareActivity} className="mt-4 grid gap-3 sm:grid-cols-2"><LabeledSelect name="activityType" label="Activity" options={["other_service","school_holiday","literacy_support","psychoeducation","parent_training"]}/><Field name="title" label="Title" required/><LabeledSelect name="status" label="Status" options={["planned","offered","in_progress","completed","declined","not_applicable"]}/><Field name="date" label="Date" type="date" defaultValue={today()} required/>{user?.role!=="family"?<LabeledSelect name="reportedBy" label="Reported by" options={["parent","clinician"]}/>:null}<Field name="detail" label="Factual detail"/><Button type="submit" className="sm:col-span-2">Save activity</Button></form><p className="mt-3 text-xs text-text-secondary">This records a reported activity. It does not generate a treatment recommendation.</p></Disclosure> : null}
      </> : null}
    </SectionContent></Section> : null}
    {section === "interventions" ? <Section><SectionHeader heading="Interventions and services" description="Recorded supports, activities and review markers."></SectionHeader><SectionContent>
      <div className="space-y-3">{interventions.length ? [...interventions].sort((a, b) => b.occurredOn.localeCompare(a.occurredOn)).map((item) => <article key={item.id} className="border-b border-divider pb-4"><p className="font-semibold text-heading">{item.title}</p><p className="mt-1 text-sm text-text-secondary">{labelDate(item.occurredOn)} · {item.interventionType.replaceAll("_", " ")}</p>{item.detail ? <p className="mt-2 text-sm text-text-secondary">{item.detail}</p> : null}<p className="mt-2 text-xs text-text-secondary">Source record: {item.sourceRecordKey.slice(0, 12)}</p></article>) : <EmptyState compact className="border-t-0" icon={Activity} title="No interventions recorded yet" description="Interventions and services will appear here with their dates, details and sources." />}</div>
      {!readOnly && user?.role === "clinician" ? <Disclosure className="mt-3 py-4"><summary>Record intervention or review</summary><div className="mt-4 grid gap-6 md:grid-cols-2"><form onSubmit={submitIntervention} className="space-y-3"><LabeledSelect name="type" label="Intervention type" options={["school_adjustment","psychological_support","parent_support","occupational_therapy","environmental","other"]}/><Field name="title" label="Title" required/><Field name="detail" label="Detail"/><Field name="date" label="Date" type="date" defaultValue={today()} required/><Button type="submit">Save intervention</Button></form><form onSubmit={submitReview} className="space-y-3"><Field name="date" label="Clinical review date" type="date" defaultValue={today()} required/><Field name="summary" label="Factual review note"/><Button type="submit">Record review</Button></form></div></Disclosure> : null}
      {careActivities.length ? <Disclosure className="mt-3 py-4"><summary>Services, learning context and support activities</summary><div className="mt-3 space-y-2">{careActivities.map((item)=><div key={item.id} className="rounded-lg bg-surface-muted p-3"><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{item.title}</p><Badge tone={item.status==="completed"?"success":["declined","not_applicable"].includes(item.status)?"neutral":item.status==="offered"?"warning":"info"}>{item.status.replaceAll("_"," ")}</Badge></div><p className="mt-1 text-xs capitalize text-text-secondary">{labelDate(item.occurredOn)} · {item.activityType.replaceAll("_"," ")} · reported by {item.reportedBy}</p>{item.detail?<p className="mt-2 text-sm text-text-secondary">{item.detail}</p>:null}</div>)}</div></Disclosure>:null}
      {!readOnly ? <Disclosure className="mt-3 py-4"><summary>Record service, learning context or support activity</summary><form onSubmit={submitCareActivity} className="mt-4 grid gap-3 sm:grid-cols-2"><LabeledSelect name="activityType" label="Activity" options={["other_service","school_holiday","literacy_support","psychoeducation","parent_training"]}/><Field name="title" label="Title" required/><LabeledSelect name="status" label="Status" options={["planned","offered","in_progress","completed","declined","not_applicable"]}/><Field name="date" label="Date" type="date" defaultValue={today()} required/>{user?.role!=="family"?<LabeledSelect name="reportedBy" label="Reported by" options={["parent","clinician"]}/>:null}<Field name="detail" label="Factual detail"/><Button type="submit" className="sm:col-span-2">Save activity</Button></form><p className="mt-3 text-xs text-text-secondary">This records a reported activity. It does not generate a treatment recommendation.</p></Disclosure> : null}
    </SectionContent></Section> : null}
    {user?.role === "clinician" && visible("clinical") ? <ClinicalInformationPanel records={clinicalInformation} onSubmit={submitClinicalInformation} entryOpen={initialClinicalEntry} readOnly={readOnly}/> : null}
    <div className={section === "all" ? "grid gap-6 lg:grid-cols-2" : "space-y-6"}>{visible("physical") ? <Section className={embedded ? "border-t-0" : undefined}>{embedded ? <EvidenceInfo label="Why these measurements matter" explanationKeys={["uc-01-weight-tracking","uc-02-height-and-growth-charts","uc-03-blood-pressure-and-heart-rate"]} /> : <SectionHeader><div className="flex gap-3"><HeartPulse className="h-5 w-5 text-primary"/><SectionHeading>Physical health</SectionHeading></div><EvidenceInfo label="Why these measurements matter" explanationKeys={["uc-01-weight-tracking","uc-02-height-and-growth-charts","uc-03-blood-pressure-and-heart-rate"]} /></SectionHeader>}<SectionContent variant={embedded ? "embedded" : "section"}>
      {monitoringChecks.length||configuredMonitoring.length ? <div className="mb-4 rounded-xl bg-surface-muted p-3"><p className="text-sm font-semibold">Monitoring completeness</p><div className="mt-2 flex flex-wrap gap-2">{configuredMonitoring.map((item)=><Badge key={item.id} tone={item.scheduleStatus==="not_scheduled"?"info":hasMeasurement(item.measurementKey,physical,item.dueOn)?"success":"warning"}>{item.measurementKey.replaceAll("_"," ")}: {item.scheduleStatus==="not_scheduled"?"not scheduled":hasMeasurement(item.measurementKey,physical,item.dueOn)?"recorded":"outstanding"}</Badge>)}{!configuredMonitoring.length?monitoringChecks.slice(0,4).map((item)=><Badge key={`${item.key}-${item.dueOn}-${item.label}`} tone={item.status==="complete"?"success":item.status==="due"?"warning":"info"}>{item.label}: {item.status}</Badge>):null}</div><Disclosure className="mt-2"><summary>Schedule details</summary>{configuredMonitoring.map((item)=><p key={item.id} className="mt-1 text-xs text-text-secondary">{item.measurementKey.replaceAll("_"," ")}: {item.scheduleStatus==="scheduled"&&item.dueOn?labelDate(item.dueOn):"not scheduled"}{item.rationale?` · ${item.rationale}`:""}</p>)}{!configuredMonitoring.length?monitoringChecks.map((item)=><p key={`${item.key}-${item.dueOn}-${item.label}`} className="mt-1 text-xs text-text-secondary">{item.label}: {labelDate(item.dueOn)} · {item.basis} · {item.status}</p>):null}</Disclosure></div> : null}
      {!physical.length ? <EmptyState compact className="border-t-0" icon={HeartPulse} title="No physical measurements yet" description="Recorded height, weight, blood pressure and heart rate will appear here with their dates and sources." /> : null}<div className="space-y-3">{physical.map((item)=><Section key={item.id} className="py-3"><div className="flex flex-wrap items-center gap-2"><p className="text-xs font-semibold text-primary">{labelDate(item.observedOn)}</p>{firstMedicationStart&&item.observedOn<=firstMedicationStart?<Badge tone="info">Pre-treatment physical record</Badge>:null}</div><p className="mt-1 text-sm">{[item.heightCm===null?"":`${item.heightCm} cm`,item.weightKg===null?"":`${item.weightKg} kg`,item.systolicBp===null||item.diastolicBp===null?"":`${item.systolicBp}/${item.diastolicBp} mmHg`,item.heartRate===null?"":`${item.heartRate} bpm`,item.bmi===null?"":`BMI ${item.bmi}`].filter(Boolean).join(" · ")}</p><GrowthCentileSummary item={item}/><PhysicalReferenceSummary item={item}/><InlineDisclosure label="Source" accessibleLabel={`Calculation provenance for physical health record on ${labelDate(item.observedOn)}`}><ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-text-secondary">{physicalCalculationProvenance(item).map((line)=><li key={line}>{line}</li>)}</ul></InlineDisclosure></Section>)}</div>
      {physicalCorrections.length ? <Disclosure className="mt-4 py-4"><summary>Correction history</summary><div className="mt-3 space-y-3">{physicalCorrections.map((item)=><div key={item.id} className="rounded-xl bg-workspace-bg p-3"><div className="flex flex-wrap items-center gap-2"><p className="text-xs font-semibold text-text-secondary">{labelDate(item.observedOn)}</p><Badge tone="error">Entered in error</Badge></div><p className="mt-2 text-sm text-text-secondary">{item.correctionReason || "This entry was excluded from active summaries and charts."}</p><p className="mt-1 text-xs text-text-secondary">The original values remain retained for audit. They are not used in current calculations.</p></div>)}</div></Disclosure> : null}
      {bloodPressure.length>=2?<BloodPressureChart points={bloodPressure}/>:null}
      {!readOnly && user?.role === "clinician"?<><Disclosure className="mt-4 py-4"><summary>Add physical health record</summary><form onSubmit={submitPhysical} className="mt-4 grid gap-3 sm:grid-cols-2"><Field name="date" label="Date" type="date" defaultValue={today()} required/><Field name="context" label="Context"/><Field name="height" label="Height (cm)" type="number"/><Field name="weight" label="Weight (kg)" type="number"/><Field name="systolic" label="Systolic BP" type="number"/><Field name="diastolic" label="Diastolic BP" type="number"/><Field name="heartRate" label="Heart rate" type="number"/><Button type="submit">Save record</Button></form></Disclosure><Disclosure className="mt-3 py-4"><summary>Configure monitoring requirement</summary><form onSubmit={submitMonitoringRequirement} className="mt-4 grid gap-3 sm:grid-cols-2"><LabeledSelect name="measurementKey" label="Measurement" options={["height","weight","blood_pressure","heart_rate"]}/><LabeledSelect name="scheduleStatus" label="Schedule" options={["scheduled","not_scheduled"]}/><Field name="dueOn" label="Due date when scheduled" type="date"/><Field name="rationale" label="Clinician rationale"/><Button type="submit" className="sm:col-span-2">Save requirement</Button></form></Disclosure></>:null}<p className="mt-4 text-xs text-text-secondary">Age and BMI are calculated at the database boundary. Historical browser-calculated centiles are withheld. Centiles appear only with verified server-controlled provenance. Raw measurements remain available. No thresholds or clinical interpretation are applied.</p></SectionContent></Section> : null}
    {visible("tolerability") ? <Section><SectionHeader heading="Tolerability"><EvidenceInfo label="Why context matters" explanationKeys={["uc-08-treatment-tolerability","uc-09-baseline-measurements"]} /></SectionHeader><SectionContent>{tolerabilityHistory.map((series)=><TolerabilityHistory key={series.key} series={series}/>)}{!tolerability.length ? <EmptyState compact className="border-t-0" icon={Activity} title="No tolerability observations yet" description="Recorded observations will appear here with the person reporting, date and treatment context." /> : null}<div className="space-y-3">{tolerability.map((item)=><Section key={item.id} className="py-3"><div className="flex justify-between gap-2"><p className="font-semibold">{sentenceLabel(item.symptom)}</p><Badge tone={(item.responseState??"answered")!=="answered"?"info":item.severity === "none" ? "success" : "warning"}>{sentenceLabel((item.responseState??"answered")!=="answered"?(item.responseState??"unknown"):item.severity)}</Badge></div><p className="mt-1 text-xs text-text-secondary">{labelDate(item.observedOn)} · {sentenceLabel(item.observationKey??"other")} · {sentenceLabel(item.informant)}</p><p className="mt-1 text-xs text-text-secondary">Impact {sentenceLabel(item.impact??"not_known").toLowerCase()}{item.isBaseline?" · Pre-treatment observation":""}{item.treatmentContext?` · ${item.treatmentContext}`:""}</p>{item.notes?<p className="mt-2 text-sm text-text-secondary">{item.notes}</p>:null}</Section>)}</div>{!readOnly && user?.role === "clinician"?<Disclosure className="mt-4 py-4"><summary>Add structured observation</summary><form onSubmit={submitTolerability} className="mt-4 grid gap-3 sm:grid-cols-2"><LabeledSelect name="observationKey" label="Observation" options={provisionalTolerabilityDefinition.observationTypes.filter((item)=>item!=="sleep")}/><Field name="symptom" label="Reported symptom or observation" required/><LabeledSelect name="responseState" label="Response state" options={[...provisionalTolerabilityDefinition.responseStates]}/><LabeledSelect name="severity" label="Severity when answered" options={[...provisionalTolerabilityDefinition.severityResponses]}/><LabeledSelect name="impact" label="Reported impact" options={[...provisionalTolerabilityDefinition.impactResponses]}/><LabeledSelect name="informant" label="Informant" options={["parent","teacher","child","clinician"]}/><Field name="date" label="Date" type="date" defaultValue={today()} required/><Field name="context" label="Treatment context"/><Field name="notes" label="Factual notes"/><label className="flex items-center gap-2 text-sm"><Checkbox name="baseline" /> Pre-treatment observation</label><Button type="submit" className="sm:col-span-2">Save observation</Button></form></Disclosure>:null}<p className="mt-4 text-xs text-text-secondary">Use the dedicated Sleep record for sleep observations; they are not entered again here. {provisionalTolerabilityDefinition.displayName} version {provisionalTolerabilityDefinition.version} is not a validated side-effect scale. Missing responses remain explicit, and no medication causality, urgency or treatment recommendation is inferred.</p></SectionContent></Section> : null}</div>
  </div>;
}

export function LivingThreadPanel({ patientId }: { patientId: string }) {
  const demo = useDemo(); const { state, user } = demo; const [notice,setNotice]=useState(""); const [filter,setFilter]=useState("all");
  const all = useMemo(()=>livingThread(state,patientId),[state,patientId]); const items = filter === "all" ? all : all.filter((item)=>item.type===filter);
  const goals = state.personalisedGoals.filter((item)=>item.patientId===patientId);
  const contributions = useMemo(()=>threadContributions(state,patientId),[state,patientId]);
  const patient = state.patients.find((item)=>item.id===patientId);
  async function observation(event:FormEvent<HTMLFormElement>){event.preventDefault(); const data=new FormData(event.currentTarget); try{await demo.recordObservation({patientId,category:String(data.get("category")),observationDate:String(data.get("date")),observation:String(data.get("observation")),informant:user?.role==="family"?"parent":String(data.get("informant"))});setNotice("Observation added to the Living Thread.");event.currentTarget.reset();}catch(error){setNotice(message(error));}}
  async function strength(event:FormEvent<HTMLFormElement>){event.preventDefault(); const data=new FormData(event.currentTarget); try{await demo.recordStrength({patientId,category:String(data.get("category")),reflection:String(data.get("reflection")),observedOn:String(data.get("date")),informant:user?.role==="family"?"parent":String(data.get("informant"))});setNotice("Strength reflection added.");event.currentTarget.reset();}catch(error){setNotice(message(error));}}
  async function goal(event:FormEvent<HTMLFormElement>){event.preventDefault();const data=new FormData(event.currentTarget);try{await demo.createPersonalisedGoal({patientId,title:String(data.get("title")),description:String(data.get("description")),measurementType:String(data.get("measurementType")),unit:String(data.get("unit")),targetDate:String(data.get("targetDate"))||null});setNotice("Goal created with its author and source recorded.");event.currentTarget.reset();}catch(error){setNotice(message(error));}}
  return <div className="space-y-6">{notice?<div role="status" className="rounded-xl bg-info-light p-4 text-sm text-info">{notice}</div>:null}<Section><SectionHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><SectionHeading>{patient?.givenName ?? "This child"}'s Thread</SectionHeading><p className="mt-1 text-sm text-text-secondary">A source-linked chronology of what happened and when.</p></div><Select aria-label="Filter Thread" value={filter} onChange={(event)=>setFilter(event.target.value)} ><option value="all">All records</option>{[...new Set(all.map((item)=>item.type))].map((type)=><option key={type}>{type}</option>)}</Select></div><ThreadLine contributions={contributions} size="strip" className="mt-3" /><p className="mt-2 text-sm font-semibold text-heading">{threadSummary(contributions)}</p><EvidenceInfo explanationKey="uc-13-child-s-own-perspective" /></SectionHeader><SectionContent><RecordTimeline label="Thread records">{items.map((item)=><RecordTimelineEntry key={`${item.type}-${item.id}`} title={item.title} date={item.date} kind={item.type} source={item.source} sourceRecordKey={item.sourceRecordKey}><p>{item.detail}</p></RecordTimelineEntry>)}</RecordTimeline></SectionContent></Section>
    <div className="grid gap-6 lg:grid-cols-3"><EntryCard title="Everyday observation"><form onSubmit={observation} className="space-y-3"><Field name="category" label="Context" defaultValue="everyday" required/><Field name="date" label="Date" type="date" defaultValue={today()} required/><label className="block text-sm font-semibold">What happened<Textarea name="observation" required className="mt-2"/></label>{user?.role!=="family"?<LabeledSelect name="informant" label="Informant" options={["parent","teacher","child","clinician"]}/>:null}<Button type="submit">Add observation</Button></form></EntryCard>
    <EntryCard title="Strength or what helps"><form onSubmit={strength} className="space-y-3"><LabeledSelect name="category" label="Type" options={["strength","interest","positive_experience","relationship","what_helps","support_strategy","child_priority"]}/><Field name="date" label="Date" type="date" defaultValue={today()} required/><label className="block text-sm font-semibold">Reflection<Textarea name="reflection" required className="mt-2"/></label>{user?.role!=="family"?<LabeledSelect name="informant" label="Informant" options={["parent","teacher","child","clinician"]}/>:null}<Button type="submit"><Sparkles className="h-4 w-4"/> Add reflection</Button></form></EntryCard>
    <EntryCard title="Personal goal"><EvidenceInfo explanationKey="uc-12-personalised-goals" /><div className="mb-4 mt-4 space-y-2">{goals.map((item)=><div key={item.id} className="rounded-lg bg-primary-light p-3"><p className="font-semibold">{item.title}</p><p className="text-xs capitalize text-text-secondary">{item.ownerType.replaceAll("_"," ")} · {item.status}</p><GoalUpdate goalId={item.id}/></div>)}</div><Disclosure><summary>Create a goal</summary><form onSubmit={goal} className="mt-3 space-y-3"><Field name="title" label="Goal" required/><Field name="description" label="What matters"/><LabeledSelect name="measurementType" label="How progress is described" options={["qualitative","count","duration","frequency","numeric","rating","milestone"]}/><Field name="unit" label="Optional unit"/><Field name="targetDate" label="Optional target date" type="date"/><Button type="submit">Create goal</Button></form></Disclosure></EntryCard></div>
  </div>;
}

export const clinicalRecordLabels: Record<string,string> = {
  assessment_coverage:"Assessment coverage",diagnosis_history:"Diagnosis history",symptom_summary:"Symptom summary",
  impairment_setting:"Impairment across a setting",cooccurring_condition:"Co-occurring condition",
  medication_initiation:"Medication initiation review",medication_response_review:"Medication response review",
  cardiac_history_review:"Cardiac history review",cardiovascular_exam:"Cardiovascular examination",
  medication_consent:"External medication consent confirmation",misuse_diversion_review:"Misuse or diversion review",
  poor_response_review:"Poor-response considerations",school_performance:"School performance",
  peer_relationships:"Peer relationships",mood_anxiety:"Mood and anxiety",daily_functioning:"Daily functioning",
};
export const clinicalRecordStatuses = ["confirmed", "reported", "unknown", "completed", "not_completed", "not_applicable", "planned", "in_progress", "reviewed"] as const;
const coverageTypes=["diagnosis_history","symptom_summary","impairment_setting","cooccurring_condition","medication_initiation","medication_response_review","cardiac_history_review","cardiovascular_exam","medication_consent","school_performance","peer_relationships","mood_anxiety","daily_functioning"];

function ClinicalInformationPanel({ records, onSubmit, entryOpen = false, readOnly = false }: {
  records: NonNullable<ReturnType<typeof useDemo>["state"]["clinicalInformationRecords"]>;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  entryOpen?: boolean;
  readOnly?: boolean;
}) {
  const [editing, setEditing] = useState(entryOpen);
  const editorId = useId();
  const recordType = useRef<HTMLSelectElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const recorded = new Set<string>(records.map((item) => item.recordType));
  const ordered = [...records].sort((a, b) => b.observedOn.localeCompare(a.observedOn) || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
  const recent = ordered.slice(0, 5);
  const earlier = ordered.slice(5);
  useEffect(() => { if (entryOpen) setEditing(true); }, [entryOpen]);
  useEffect(() => { if (editing) recordType.current?.focus(); }, [editing]);

  return <Section>
    <SectionHeader>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-prose">
          <SectionHeading>Clinical information</SectionHeading>
          <p className="mt-2 text-sm text-text-secondary">Clinician-recorded facts and completion states.</p>
        </div>
        {!readOnly ? <Button ref={trigger} variant={editing ? "secondary" : "brand"} aria-expanded={editing} aria-controls={editorId} onClick={() => setEditing((open) => !open)}>{editing ? "Hide entry" : "Add clinical information"}</Button> : null}
      </div>
    </SectionHeader>
    <SectionContent>
      <section aria-label="Recorded clinical information">
        {recent.length ? <>
          <DividerList className="">{recent.map((item) => <ClinicalInformationEntry key={item.id} item={item} />)}</DividerList>
          {earlier.length ? <Disclosure className="mt-4 border-t border-divider pt-4"><summary>Earlier information ({earlier.length})</summary><DividerList className="mt-2">{earlier.map((item) => <ClinicalInformationEntry key={item.id} item={item} />)}</DividerList></Disclosure> : null}
        </> : <EmptyState compact className="border-t-0" icon={Activity} title="No clinical information recorded" description="Factual records will appear here with their date, information type and recorded status." action={!readOnly && !editing ? <Button onClick={() => setEditing(true)}>Add first clinical record</Button> : undefined} />}
      </section>

      {!readOnly ? <section id={editorId} hidden={!editing} className="mt-6 border-t border-divider pt-5" aria-label="Add clinical information">
        <h3 className="font-semibold text-heading">Add clinical information</h3>
        <p className="mt-2 text-sm text-text-secondary">Choose the information type and status explicitly. Fields marked Required must be completed.</p>
        <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-heading">Record type <span className="text-xs font-normal text-text-secondary">Required</span>
              <Select ref={recordType} name="recordType" defaultValue="" required className="mt-2">
                <option value="" disabled>Choose a record type</option>
                {Object.entries(clinicalRecordLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </Select>
            </label>
            <label className="block text-sm font-semibold text-heading">Recorded status <span className="text-xs font-normal text-text-secondary">Required</span>
              <Select name="status" defaultValue="" required className="mt-2">
                <option value="" disabled>Choose a recorded status</option>
                {clinicalRecordStatuses.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}
              </Select>
            </label>
          </div>
          <label className="block text-sm font-semibold text-heading">Concise record title <span className="text-xs font-normal text-text-secondary">Required</span><Input name="title" className="mt-2" required /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-heading">Date <span className="text-xs font-normal text-text-secondary">Required</span><Input name="date" type="date" defaultValue={today()} className="mt-2" required /></label>
            <label className="block text-sm font-semibold text-heading">Setting <span className="text-xs font-normal text-text-secondary">Optional</span><Input name="setting" className="mt-2" /></label>
          </div>
          <label className="block text-sm font-semibold text-heading">Factual detail <span className="text-xs font-normal text-text-secondary">Optional</span><Textarea name="detail" className="mt-2 min-h-32" /></label>
          <p className="max-w-prose text-xs text-text-secondary">Medication consent records confirm an external consent process only. Review checks record completion or clinician judgement without creating an automated recommendation.</p>
          <div className="flex flex-wrap gap-3"><Button type="submit">Save clinical record</Button><Button variant="ghost" onClick={() => { setEditing(false); trigger.current?.focus(); }}>Hide entry</Button></div>
          <p className="text-xs text-text-secondary">Hiding this entry keeps your text while you remain in this section. Save it before navigating away.</p>
        </form>
      </section> : null}

      <Disclosure className="mt-6 border-t border-divider pt-4">
        <summary>Recorded information types</summary>
        <p className="mt-2 max-w-prose text-xs text-text-secondary">This shows recorded inputs, not diagnostic-criteria coverage.</p>
        <LabelValueList className="mt-4">{coverageTypes.map((key) => <LabelValue key={key} className="border-b border-divider py-3" label={clinicalRecordLabels[key]}>{recorded.has(key) ? "Recorded" : "Not recorded"}</LabelValue>)}</LabelValueList>
      </Disclosure>
      <p className="mt-5 max-w-prose text-xs text-text-secondary">Threadline does not diagnose, prescribe, recommend treatment or apply safety-routing rules.</p>
    </SectionContent>
  </Section>;
}

function ClinicalInformationEntry({ item }: { item: NonNullable<ReturnType<typeof useDemo>["state"]["clinicalInformationRecords"]>[number] }) {
  return <article className="py-4 first:pt-3">
    <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-semibold text-heading">{item.title}</h3><Badge tone={item.status === "confirmed" || item.status === "completed" || item.status === "reviewed" ? "success" : "info"}>{item.status.replaceAll("_", " ")}</Badge></div>
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2"><Badge tone="info" className="whitespace-normal break-words">{clinicalRecordLabels[item.recordType]}</Badge><span className="text-xs text-text-secondary">{labelDate(item.observedOn)}{item.setting ? ` · ${item.setting}` : ""}</span></div>
    {item.detail ? <p className="mt-3 max-w-prose whitespace-pre-wrap text-sm leading-6 text-text-primary">{item.detail}</p> : null}
  </article>;
}

function GrowthCentileSummary({item}:{item:ReturnType<typeof useDemo>["state"]["physicalHealthMeasurements"][number]}) {
  const values=verifiedGrowthCentiles(item);
  if(!values) return <p className="mt-1 text-xs text-text-secondary">Raw measurements retained. No verified server-controlled growth centile is available.</p>;
  const labels=[values.height===null?"":`Height ${centile(values.height)}`,values.weight===null?"":`Weight ${centile(values.weight)}`,values.bmi===null?"":`BMI ${centile(values.bmi)}`].filter(Boolean);
  return labels.length?<p className="mt-1 text-xs text-text-secondary">{labels.join(" · ")}</p>:null;
}

function PhysicalReferenceSummary({item}:{item:ReturnType<typeof useDemo>["state"]["physicalHealthMeasurements"][number]}) {
  const growth=item.growthReference as {physicalReferences?:{status?:string;clinicalApproval?:string;bloodPressure?:{systolicThreshold:number;diastolicThreshold:number;atOrAboveScreeningThreshold:boolean;limitation:string};heartRate?:{ageGroup:string;comparison:string;limitation:string}}}|null;
  const refs=growth?.physicalReferences;
  if(refs?.status!=="server_calculated")return null;
  return <div className="mt-2 space-y-1 rounded-lg bg-surface-muted p-3 text-xs text-text-secondary">{refs.bloodPressure?<p><strong>AAP simplified screening comparison:</strong> recorded value {refs.bloodPressure.atOrAboveScreeningThreshold?"meets or exceeds":"is below"} {refs.bloodPressure.systolicThreshold}/{refs.bloodPressure.diastolicThreshold} mmHg. {refs.bloodPressure.limitation}</p>:null}{refs.heartRate?<p><strong>NHANES resting pulse comparison:</strong> for the {refs.heartRate.ageGroup} year reference group, the recorded value is {refs.heartRate.comparison}. {refs.heartRate.limitation}</p>:null}<p>Provisional engineering implementation. Not clinically approved and not a diagnosis, warning or treatment recommendation.</p></div>;
}

export function physicalCalculationProvenance(item: ReturnType<typeof useDemo>["state"]["physicalHealthMeasurements"][number]): string[] {
  const lines: string[] = [];
  if (item.bmi !== null && item.heightCm !== null && item.weightKg !== null) lines.push(`BMI ${item.bmi} was calculated from the recorded height and weight.`);
  const serverControlled = item.calculationProvenance.serverControlled === true || item.calculationProvenance.server_controlled === true;
  if (serverControlled) lines.push("The calculation was completed by the controlled Threadline service.");
  const method = String(item.calculationProvenance.methodVersion ?? item.calculationProvenance.method_version ?? "").trim();
  if (method) lines.push(`Calculation method version: ${sentenceLabel(method)}.`);
  const growthStatus = String(item.growthReference.status ?? "");
  lines.push(growthStatus === "verified" ? "Verified reference centiles are retained with this result." : "No verified reference centile was calculated for this record.");
  return lines;
}

function BloodPressureChart({points}:{points:ReturnType<typeof bloodPressureSeries>}) {
  const width=520,height=150,pad=32;
  const values=points.flatMap((point)=>[point.systolic,point.diastolic]);
  const minimum=Math.floor((Math.min(...values)-5)/10)*10,maximum=Math.ceil((Math.max(...values)+5)/10)*10;
  const x=(index:number)=>pad+(index/Math.max(1,points.length-1))*(width-pad*2);
  const y=(value:number)=>height-pad-((value-minimum)/Math.max(1,maximum-minimum))*(height-pad*2);
  return <div className="mt-4 rounded-xl bg-surface-muted p-3"><p className="text-sm font-semibold">Blood pressure history</p><div className="overflow-x-auto" role="img" aria-label="Recorded systolic and diastolic blood pressure history. No clinical thresholds are applied."><svg viewBox={`0 0 ${width} ${height + 18}`} className="mt-2 min-w-[30rem]" aria-hidden="true"><line x1={pad} x2={width-pad} y1={height-pad} y2={height-pad} stroke="var(--color-divider)"/>{["systolic","diastolic"].map((key,index)=><polyline key={key} points={points.map((point,pointIndex)=>`${x(pointIndex)},${y(point[key as "systolic"|"diastolic"])}`).join(" ")} fill="none" stroke={index===0?"var(--color-primary)":"var(--color-info)"} strokeWidth="2"/>)}{points.map((point,index)=><g key={point.id}><circle cx={x(index)} cy={y(point.systolic)} r="3" fill="var(--color-primary)"/><circle cx={x(index)} cy={y(point.diastolic)} r="3" fill="var(--color-info)"/><text x={x(index)} y={height-7} textAnchor="end" transform={`rotate(-35 ${x(index)} ${height-7})`} className="fill-text-secondary text-[8px]">{point.date.slice(5)}</text></g>)}</svg></div><p className="text-xs text-text-secondary">Green: systolic. Blue: diastolic. Values are recorded measurements only.</p></div>;
}

function TolerabilityHistory({series}:{series:ReturnType<typeof tolerabilitySeries>[number]}) {
  if(series.points.length<2) return null;
  const plottable=series.points.filter((point)=>point.value!==null);
  return <div className="mb-4 rounded-xl bg-surface-muted p-3"><div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-semibold">{sentenceLabel(series.symptom)}</p><Badge tone="info">{roleName(series.informant)}</Badge></div><div className="mt-3 flex items-end gap-2" role="img" aria-label={`${series.symptom} reported tolerability history for ${roleName(series.informant)}.`} >{series.points.map((point)=><div key={point.id} className="min-w-12 flex-1 text-center"><div className="mx-auto flex h-16 items-end justify-center"><span className="w-4 rounded-t bg-primary" style={{height:point.value===null?2:`${Math.max(8,(point.value/3)*64)}px`,opacity:point.value===null?0.25:1}}/></div><p className="mt-1 text-[10px] text-text-secondary">{sentenceLabel(point.severity)}</p><p className="text-[9px] text-text-secondary">{displayDate(point.date)}</p></div>)}</div>{plottable.length!==series.points.length?<p className="mt-2 text-xs text-text-secondary">Not-known observations remain listed but are not assigned a numeric value.</p>:null}</div>;
}

function hasMeasurement(key:string,measurements:ReturnType<typeof useDemo>["state"]["physicalHealthMeasurements"],dueOn:string|null){
  if(!dueOn)return false;
  return measurements.some((item)=>item.observedOn<=dueOn&&(key==="height"?item.heightCm!==null:key==="weight"?item.weightKg!==null:key==="blood_pressure"?item.systolicBp!==null&&item.diastolicBp!==null:item.heartRate!==null));
}

function EntryCard({title,children}:{title:string;children:React.ReactNode}){return <Section><SectionHeader heading={title}></SectionHeader><SectionContent>{children}</SectionContent></Section>}
function GoalUpdate({goalId}:{goalId:string}){const {recordGoalProgress}=useDemo();const [note,setNote]=useState("");async function submit(event:FormEvent){event.preventDefault();if(!note.trim())return;await recordGoalProgress({goalId,observedOn:today(),value:{kind:"qualitative",text:note.trim()},note:note.trim()});setNote("");}return <form onSubmit={submit} className="mt-2 flex gap-2"><Input aria-label="Goal progress note" value={note} onChange={(event)=>setNote(event.target.value)} placeholder="Add progress"/><Button type="submit" variant="secondary">Add</Button></form>}
function Field({name,label,type="text",defaultValue,required}:{name:string;label:string;type?:string;defaultValue?:string;required?:boolean}){return <label className="block text-sm font-semibold">{label}<Input className="mt-2" name={name} type={type} defaultValue={defaultValue} required={required}/></label>}
function LabeledSelect({name,label,options}:{name:string;label:string;options:string[]}){return <label className="block text-sm font-semibold">{label}<Select name={name} className="mt-2">{options.map((option)=><option key={option} value={option}>{option.replaceAll("_"," ")}</option>)}</Select></label>}
function num(data:FormData,key:string){const value=data.get(key);return value === null || value === "" ? null : Number(value)}
function centile(value:number){const rounded=Math.round(value);const remainder=rounded%100;const suffix=remainder>=11&&remainder<=13?"th":rounded%10===1?"st":rounded%10===2?"nd":rounded%10===3?"rd":"th";return `${rounded}${suffix} centile`;}
function message(error:unknown){return error instanceof Error?error.message:"The operation could not be completed."}
