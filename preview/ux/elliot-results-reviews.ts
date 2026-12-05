import type { DemoState, MeasurementSession, ReviewInstance, ReviewSection } from '../../src/domain/model';
import { scoreResponses } from '../../src/domain/instrument';
import { exampleReport, exampleReviewConfiguration } from './review-examples';
import { longitudinalPatientId } from './longitudinal-patient';

/** Scenario v1: invented responses and review discussions. Existing private-demo
 * SWAN definition/scoring are unchanged. No diagnosis or treatment effect inferred.
 * Approval statuses represent fictional completed workflow events only.
 */
export function seedElliotResultsAndReviews(state: DemoState, reviewerId: string): void {
 const patientId = longitudinalPatientId;
 const stored = state.instrumentDefinitions.find(d=>d.key==='swan' && d.id==='ux-evidence-existing-swan');
 if (!stored) throw new Error('Elliot fixture requires the existing synthetic SWAN definition.');
 const definition = stored.definition;
 const rounds = [
  {date:'2025-09-11',review:'2025-09-18',next:'2025-12-11',parent:[2,2,1,2,2,1,2,1,2,1,0,1,1,1,0,1,1,1],teacher:[2,1,1,2,1,2,1,2,1,0,1,0,1,0,1,1,0,1],summary:'Sam described rushed mornings and difficult homework evenings after late sport. Elliot’s science model was a highlight. Elliot asked for quiet time after school. Parent and teacher questionnaires provide separate perspectives; neither replaces Elliot’s account.',actions:'Family: bring an example of a manageable morning and one that felt rushed.\nClinician: retain Elliot’s own words alongside the family observations.'},
  {date:'2025-12-04',review:'2025-12-11',next:'2026-03-19',parent:[1,2,1,1,2,1,1,1,2,1,0,1,0,1,0,1,1,0],teacher:[1,1,1,2,1,1,1,2,1,0,1,0,1,0,1,0,0,1],summary:'The family marked the school-bag goal achieved after two weeks of their chosen routine. Elliot was proud of his class model. Sam wanted to focus on mornings next term. Holiday weeks will be left out of school-morning counts; homework difficulties were not described as resolved.',actions:'Family: keep holiday weeks separate from school-morning counts.\nClinician: retain the achieved bag goal and its history; revisit priorities next term.'},
  {date:'2026-03-12',review:'2026-03-19',next:'2026-06-18',parent:[2,1,1,2,2,1,2,1,1,1,1,0,1,1,0,1,0,1],teacher:[1,2,1,1,2,1,1,1,2,0,1,1,0,1,0,1,1,0],summary:'A new classroom and longer walk changed the morning context. Elliot described enjoying a shared drawing activity and also choosing quiet time alone. The family wanted his goals to support choice. Questionnaire variation across home and school was retained without a diagnostic conclusion.',actions:'Family: ask Elliot which examples he wants recorded in his own words.\nClinician: keep the school and home perspectives separate and revisit the family’s chosen priorities.'},
  {date:'2026-06-11',review:'2026-06-18',next:'2026-09-17',parent:[1,1,1,2,1,1,2,1,1,0,1,0,1,0,0,1,1,0],teacher:[1,1,0,1,1,2,1,1,1,0,0,1,0,1,0,0,1,0],summary:'The family described an interrupted period with missing observations during illness, followed by a return to usual routines. Reading remains paused. Elliot values his quiet break after school and enjoys drawing club. Missing weeks were not treated as zero counts or as evidence of improvement.',actions:'Family: bring examples of busy and quieter days if they wish.\nClinician: retain the reading pause and missing observations; review the morning goal with both perspectives.'},
  {date:'2026-09-10',review:'2026-09-17',next:'2026-11-26',parent:[1,1,0,1,2,1,1,1,1,0,0,1,0,1,0,1,0,0],teacher:[1,1,1,1,1,1,1,2,1,0,1,0,0,1,0,0,1,0],summary:'Sam felt some mornings were more settled, while Elliot still described feeling rushed when breakfast was late. Swimming day needed extra preparation. Both views were recorded. The questionnaires are descriptive snapshots from different settings and do not establish why individual weeks differed.',actions:'Family: keep the swimming-day example alongside the morning count.\nClinician: preserve both accounts and ask Elliot where he wants his checklist kept.'},
  {date:'2026-11-19',review:'2026-11-26',next:'2026-12-10',parent:[1,1,1,1,1,1,2,1,0,0,1,0,1,0,0,1,0,0],teacher:[1,0,1,1,1,1,1,1,1,0,0,0,1,0,1,0,0,1],summary:'Elliot wants to bring his comic and ask about a quiet drawing space in next year’s classroom. Sam reported four school mornings with one reminder, with swimming day still harder. The family wants reading to stay paused. Results and reported counts remain separate, without attributing either to a treatment or support.',actions:'Family: bring Elliot’s comic, transition questions and recent morning notes.\nClinician: discuss his transition priorities, morning goal and whether the paused reading goal still matters on 10 December.'},
 ] as const;
 let previousReviewId: string|null = null;
 for (const [index,round] of rounds.entries()) {
  const resultIds: string[] = [];
  for (const informant of ['parent','teacher'] as const) {
   const key=`elliot-swan-${index+1}-${informant}`,sessionId=key+'-session',requestId=key+'-request',at=round.date+'T08:00:00Z';
   const raterKey=informant==='parent'?'ux-family-elliot':'elliot-teacher-2025-2026';
   const label=informant==='parent'?'Sam Parker (parent)':'Alex Morgan (teacher, fictional)';
   const responses: MeasurementSession['responses']=definition.items.map((item,i)=>({itemKey:item.key,state:'answered',rawValue:round[informant][i],savedAt:at}));
   const scored=scoreResponses(definition,stored.contentHash,responses);
   state.measurementRequests.push({id:requestId,patientId,instrumentKey:definition.key,instrumentVersion:definition.version,instrumentDefinitionId:stored.id,displayName:definition.displayName,respondent:informant,status:'completed',requestKind:'review',planVersionId:null,dueDate:round.date,dueLabel:'Completed '+round.date,issuedAt:round.date+'T07:00:00Z',completedAt:at});
   state.measurementSessions.push({id:sessionId,patientId,requestId,instrumentKey:definition.key,instrumentVersion:definition.version,definitionHash:stored.contentHash,informant,status:'submitted',context:{purpose:'Fictional longitudinal review questionnaire',source:'local_ui_fixture',observedOn:round.date},startedAt:round.date+'T07:45:00Z',savedAt:at,submittedAt:at,contributorId:raterKey,contributorLabel:label,invitationId:null,assistance:{},responses});
   state.measurementResults.push({id:key+'-result',patientId,sessionId,instrumentKey:definition.key,instrumentVersion:definition.version,informant,observedOn:round.date,scoringKey:definition.scoring.key,scoringVersion:definition.scoring.version,values:scored.values,answeredCounts:scored.answeredCounts,calculationProvenance:{...scored.provenance,syntheticInterfaceExample:true,scenarioVersion:1},sourceKind:'collected',raterKey,raterLabel:label});
   resultIds.push(key+'-result');
  }
  const id='elliot-completed-review-'+(index+1),approvedAt=round.review+'T10:00:00Z';
  const review: ReviewInstance={id,patientId,reviewerId,reviewType:'continuing_care',status:'approved',configurationKey:exampleReviewConfiguration.key,configurationVersion:exampleReviewConfiguration.version,scheduledOn:round.review,startedAt:round.review+'T09:00:00Z',approvedAt,previousReviewId,preparationSnapshot:{syntheticExample:true,fixtureVersion:1,resultIds,asOf:round.review},createdAt:round.review+'T09:00:00Z'};
  state.reviewInstances.push(review); previousReviewId=id;
  const content: Record<string,Record<string,unknown>>={
   preparation:{summary:'Fictional completed care discussion. Reviewed the dated family observations and parent/teacher SWAN responses available at this date.'},
   symptoms:{progress:round.summary,perspectives:'Sam’s and the teacher’s questionnaire responses are kept as distinct rater series. Elliot’s perspective is recorded through his quoted preferences, not a child questionnaire.'},
   treatment:{treatmentDiscussion:'No medication decision or treatment recommendation is supplied in this synthetic scenario.',sleepDiscussion:'No sleep questionnaire or quantified sleep conclusion is available.'},
   physical:{physicalDiscussion:'No physical examination findings or measurements were collected in this mock review.',referenceDiscussion:'No growth reference or automated interpretation supplied.'},
   goals:{goalsDiscussion:round.summary},
   findings:{findings:round.summary,decisions:'Retain the family’s chosen priorities and differing perspectives. No diagnosis, threshold interpretation or causal treatment claim supplied.',familyDiscussion:round.summary},
   actions:{actions:round.actions,supportStrategies:'Family-selected routines are recorded descriptively; no treatment advice is generated.',responsibilities:'Sam and Elliot: choose examples to bring. Reviewing clinician: document and discuss their priorities.',familyNextSteps:round.actions,nextReviewDate:round.next},
   report:{summary:'Fictional review completed; clinician and family reports preserved locally. Not shared outside this preview.'},
  };
  for(const [sectionKey,value] of Object.entries(content)) {
   const section:ReviewSection={id:id+'-'+sectionKey,reviewId:id,patientId,sectionKey,status:'reviewed',content:value,sourceReferences:resultIds.map(resultId=>({type:'measurement_result',id:resultId,label:'Synthetic SWAN result'})),statusReason:'Completed fictional review scenario v1.',updatedAt:approvedAt};
   state.reviewSections.push(section);
  }
  const measurements=structuredClone(state.measurementResults.filter(r=>r.patientId===patientId && r.observedOn<=round.review)).map(r=>({...r,raterName:r.raterLabel}));
  const reportData={reviewDate:round.review,nextReviewDate:round.next,measurements,medicationHistory:[],physicalHealth:[],roles:{reviewingClinician:{name:'Local UX reviewer'},author:{name:'Local UX reviewer'},approver:{name:'Local UX reviewer'}}};
  const carePlan={agreedActions:round.actions,responsibilities:'Family and reviewing clinician',nextReviewDate:round.next};
  const clinical=exampleReport(review,'clinician',{summary:round.summary,reviewDate:round.review,sections:content,carePlan,reportData},'approved');
  const family=exampleReport(review,'family',{whatWasDiscussed:round.summary,familyNarrative:round.summary,actions:round.actions,familyNextSteps:round.actions,nextReviewDate:round.next,reportData:{...reportData,measurements:measurements.filter(r=>r.informant==='parent')}},'approved');
  for(const report of [clinical,family]) {
   report.sourceSnapshot={syntheticExample:true,fixtureVersion:1,asOf:round.review,resultIds:report.audience==='family'?resultIds.filter(key=>key.includes('-parent-')):resultIds};
   state.reviewReports.push(report);
  }
  state.carePlanVersions.push({id:id+'-plan',patientId,reviewId:id,version:index+1,status:index===rounds.length-1?'approved':'superseded',content:carePlan,sourceSnapshot:{syntheticExample:true,asOf:round.review},approvedAt,supersedesId:index?'elliot-completed-review-'+index+'-plan':null});
 }
}
