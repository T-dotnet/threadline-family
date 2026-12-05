import type { DemoState } from '../../src/domain/model';

/** Fictional longitudinal scenario v1, 5 Dec 2026. UI demonstration only.
 * All people, events and reported counts are invented. No diagnostic,
 * instrument, scoring or treatment content is supplied by this fixture.
 */
export const longitudinalPatientId = 'ux-client-elliot';
export function seedLongitudinalPatient(state: DemoState, clinicianId: string): void {
 const patientId = longitudinalPatientId;
 const clinicalInformationRecords = state.clinicalInformationRecords ??= [];
 state.goalStatusEvents ??= [];
 const source = (id: string) => ({id, patientId, sourceKind:'local_fixture', sourceRecordKey:id});
 state.patients.push({id:patientId,givenName:'Elliot',age:11,dateOfBirth:'2015-03-18',growthReferenceSex:null,label:'Synthetic patient',mode:'clinician_connected',nextReviewDate:'2026-12-10',createdAt:'2025-06-12T00:00:00Z'});
 state.users.push({id:'ux-family-elliot',displayName:'Sam Parker',role:'family',subtitle:'Fictional parent of Elliot'});
 state.relationships.push(
  {id:'elliot-clinician',patientId,userId:clinicianId,displayName:'Your clinician',role:'lead_clinician',status:'active',createdAt:'2025-06-12T00:00:00Z'},
  {id:'elliot-parent',patientId,userId:'ux-family-elliot',displayName:'Sam Parker',role:'guardian',status:'active',createdAt:'2025-06-12T00:00:00Z'}
 );
 const chapters = [
 ['2025-06-12','Getting to know Elliot','Elliot enjoys drawing maps, building Lego towns and explaining how trains work. Sam describes rushed mornings and forgotten belongings. Elliot wants adults to ask what happened before assuming he was not listening. The family would like conversations to include what goes well.'],
 ['2025-07-17','Finding a starting point','During the holidays Elliot made a map for a family outing and checked the route himself. Sam noticed that getting ready was easier when there was no school deadline. They want to understand which parts of school mornings feel hardest.'],
 ['2025-08-21','First routine update','Sam counted two school mornings when Elliot packed his bag with one reminder. On other days the water bottle or library book was missing. Elliot said a long spoken list was difficult to remember while looking for his shoes.'],
 ['2025-09-18','A mixed end of term','Elliot joined a group science activity and enjoyed making the model. The family also described two difficult homework evenings after late sport. Elliot said he needed a quiet break before talking about the day.'],
 ['2025-10-16','Trying a family checklist','The family chose a short picture checklist together. Sam reported three mornings with one reminder, while Elliot said he liked moving the cards himself. They have only tried it for one week and do not know whether it will remain useful.'],
 ['2025-11-20','School and home perspectives','Sam relayed that Elliot shared an idea in class and helped another pupil organise materials. At home there were still disagreements about starting homework. The school account is parent-reported and has not been independently confirmed.'],
 ['2025-12-11','End of year reflections','Elliot was proud of finishing his class model and reading a short explanation aloud. The family achieved their bag-packing goal for the final two weeks of term. They expect the holiday routine to look different and do not want to count holiday mornings as school days.'],
 ['2026-01-22','Holiday interests','Elliot spent several afternoons making a comic with a cousin. Bedtimes and waking times varied during a trip. Sam did not keep a daily log, so no sleep duration or trend is inferred from this update.'],
 ['2026-02-12','A new school year','A different classroom and a longer walk to school have changed the morning routine. Elliot likes his new teacher but worries about finding his group at lunchtime. The family wants to hear his own account before setting a new goal.'],
 ['2026-03-19','A goal Elliot chose','Elliot chose to ask one classmate to join an activity. He described one lunchtime that went well and another when he preferred drawing alone. Sam wants the goal to support choice rather than require social activity every day.'],
 ['2026-04-16','An interrupted month','A family illness disrupted routines and there were fewer recorded updates. Sam asked to pause the reading goal because the evenings were busy. The gap in entries represents missing observations, rather than improvement or deterioration.'],
 ['2026-05-21','Restarting gently','Elliot returned to the drawing club and showed the family a new comic character. Sam reported three school mornings with one reminder. The family has kept the same bag checklist but is still deciding where to put the library reminder.'],
 ['2026-06-18','Reviewing what matters','Elliot said the quiet break after school was still important to him. Sam reported fewer arguments on some evenings, with busy days remaining difficult. The accounts vary by day and are retained as family observations without a causal explanation.'],
 ['2026-07-23','Winter holiday update','A visit from cousins meant more shared play and less predictable evenings. Elliot enjoyed planning a small treasure hunt. The family did not count goal mornings during the holidays and would like those weeks left out of comparisons.'],
 ['2026-08-20','Returning to familiar routines','Sam counted four school mornings with one reminder in the last week. Elliot said he still needed help on swimming day because there were extra things to pack. The family wants to add a separate card for that day.'],
 ['2026-09-17','Different views of progress','Sam felt mornings were more settled. Elliot said they still felt rushed when breakfast was late and would prefer the checklist to stay by the door. Both accounts were recorded so the next discussion can include the difference.'],
 ['2026-10-22','Preparing for changes','Elliot visited next year’s classroom and liked the art area. He has questions about the timetable and who will be in his group. Sam wants the next care discussion to include the transition and the strengths Elliot would like his teacher to know.'],
 ['2026-11-26','Current chapter','Elliot remains enthusiastic about drawing and building. Sam counted four mornings with one reminder last week, but swimming day is still harder. Elliot would like more say in the transition plan and wants to bring his comic to the December conversation. The family is keeping the reading goal paused and wants to discuss whether it still matters.'],
 ] as const;
 chapters.forEach(([date,title,detail],i)=>{
  const observed=source(`elliot-observation-${i+1}`);
  state.everydayObservations.push({...observed,category:'everyday',observationDate:date,observation:detail,informant:'parent',version:1,supersedesId:null,correctionReason:'',submittedAt:date+'T08:00:00Z'});
  clinicalInformationRecords.push({...source(`elliot-care-${i+1}`),recordType:i%3===0?'school_performance':'daily_functioning',status:'reported',title,detail:'Fictional care conversation: '+detail,observedOn:date,setting:i%3===0?'School and home':'Home',structuredData:{syntheticOnly:true,scenarioVersion:1,interpretation:'none',informant:'parent'},clinicianId,createdAt:date+'T09:00:00Z'});
 });
 const strengths = [
 ['2025-06-12','Curiosity','Asks detailed questions about how things work and enjoys sharing discoveries.'],
 ['2025-09-18','Creativity','Built the moving parts of a class science model and explained his design.'],
 ['2025-12-11','Persistence','Kept working on his class model after the first version fell apart.'],
 ['2026-03-19','Self advocacy','Explained that some lunchtimes he enjoys company and other days he wants quiet drawing time.'],
 ['2026-07-23','Planning','Made a treasure hunt with clues that younger cousins could follow.'],
 ['2026-11-26','Storytelling','Uses comic characters to explain ideas and wants to bring his latest comic to the review.'],
 ];
 strengths.forEach(([date,category,reflection],i)=>state.strengthReflections.push({...source(`elliot-strength-${i}`),observedOn:date,category,reflection,informant:'parent'}));
 const goals = [
 ['morning','Get ready with one reminder','Count school mornings when Elliot completes his chosen checklist with no more than one reminder. Family-defined count, not a clinical scale.','numeric','school mornings / week','active'],
 ['voice','Have a say in the school transition','Elliot chooses one question or idea to bring to a transition conversation. Record his words and whether he wanted to share them.','qualitative','','active'],
 ['bag','Pack my school bag','Prepare the school bag together on school nights. Family recorded this as achieved at the end of 2025.','qualitative','','achieved'],
 ['reading','Read together after dinner','An earlier family goal, paused during a busy period. Check with Elliot before deciding whether to resume.','qualitative','','paused'],
 ['homework','Find a homework starting routine','Earlier goal closed after the family chose to focus on mornings. Closure does not indicate that all homework difficulties resolved.','qualitative','','closed'],
 ] as const;
 goals.forEach(([key,title,description,measurementType,unit,status])=>state.personalisedGoals.push({...source('elliot-goal-'+key),title,description,ownerType:'family_defined',measurementType,unit,status,targetDate:status==='active'?'2026-12-10':null}));
 const progress = [ ['2025-08-21',2],['2025-10-16',3],['2025-11-20',2],['2026-02-12',2],['2026-05-21',3],['2026-06-18',3],['2026-08-20',4],['2026-09-17',3],['2026-10-22',4],['2026-11-26',4] ] as const;
 progress.forEach(([date,value],i)=>state.goalProgress.push({...source(`elliot-progress-${i}`),goalId:'elliot-goal-morning',observedOn:date,value:{kind:'numeric',value},note:'Sam’s fictional count for the preceding school week. Five school mornings; holidays and unrecorded weeks excluded.'}));
 [ ['bag','2025-12-11','The family recorded two weeks of packing the bag together before school.'],['voice','2026-10-22','Elliot asked to see the new classroom timetable.'],['voice','2026-11-26','I want to show my comic and ask where I can draw at lunchtime.'],['reading','2026-03-19','We read together on one evening; Elliot chose the book.'],['homework','2025-09-18','Elliot wanted a quiet break before discussing homework.'] ].forEach(([key,date,text],i)=>state.goalProgress.push({...source(`elliot-qualitative-${i}`),goalId:'elliot-goal-'+key,observedOn:date,value:{kind:'qualitative',text},note:text}));
 state.goalStatusEvents.push(
  {id:'elliot-bag-achieved',patientId,goalId:'elliot-goal-bag',fromStatus:'active',toStatus:'achieved',reason:'Family recorded their chosen bag-packing goal as achieved.',actorId:clinicianId,createdAt:'2025-12-11T09:00:00Z'},
  {id:'elliot-reading-paused',patientId,goalId:'elliot-goal-reading',fromStatus:'active',toStatus:'paused',reason:'Family requested a pause while evenings were disrupted.',actorId:clinicianId,createdAt:'2026-04-16T09:00:00Z'},
  {id:'elliot-homework-closed',patientId,goalId:'elliot-goal-homework',fromStatus:'active',toStatus:'closed',reason:'Family chose to focus on mornings; earlier history retained.',actorId:clinicianId,createdAt:'2025-12-11T09:10:00Z'}
 );
 [0,3,6,9,12,15,17].forEach(i=>{const [date,title,detail]=chapters[i];state.clinicalReviews.push({...source('elliot-review-'+i),reviewedOn:date,summary:title+'. '+detail+' Fictional discussion record only; no diagnostic or treatment conclusion.'});});
 [ ['2025-08-21','Family and school discussion','completed','Sam shared which school-day transitions felt difficult. School comments are relayed by the parent.'],['2025-10-16','Family checklist discussion','completed','Family described a checklist they had chosen. Their observations were recorded without attributing changes to it.'],['2026-04-16','Reading support conversation','offered','Family asked to revisit this after the busy period. No attendance or outcome is recorded.'],['2026-10-22','School transition conversation','in_progress','Family is gathering Elliot’s questions about the next classroom.'],['2026-12-10','December family conversation','planned','Bring Elliot’s comic, review the morning goal and discuss whether the paused goal is still relevant.'] ].forEach(([date,title,status,detail],i)=>state.careActivityRecords.push({...source('elliot-activity-'+i),activityType:'other_service',title,status:status as 'completed'|'offered'|'in_progress'|'planned',occurredOn:date,endedOn:null,reportedBy:'parent',detail}));
 const threadId='elliot-long-conversation';
 const messages = [
 ['2025-06-12','family','Hello, I’m Sam, Elliot’s parent. He is ten and loves maps and Lego. We are finding school mornings difficult, but I would like his record to show his interests too. Can we start with what he says is hard?'],
 ['2025-06-13','clinician','Thank you, Sam. I have recorded his interests alongside your concerns. At our first conversation we can hear Elliot’s perspective and agree what your family wants to keep track of. Please distinguish his words from your observations where you can.'],
 ['2025-07-17','family','The holiday outing went well. Elliot planned the train route and was ready before us. School-day mornings are different because everyone has a deadline. I don’t want to describe every morning as difficult.'],
 ['2025-07-18','clinician','I have retained that difference between holiday and school-day routines. What would Elliot most like adults to understand about getting ready? We can bring that question to the next discussion.'],
 ['2025-08-21','family','He said, “I forget the list when I’m looking for shoes.” We counted two mornings this week with one reminder. The other mornings needed more help. Could that be a family goal rather than a test score?'],
 ['2025-08-22','clinician','Yes, the record can keep your own count as a family-defined goal, with the wording and context visible. It will not be presented as a clinical scale. We have recorded the week as five school mornings.'],
 ['2025-09-18','family','Homework was hard after late sport, but the science model was a highlight. Elliot asked for quiet time after school. I would like that kept in his own words.'],
 ['2025-09-19','clinician','I have included both accounts. Please bring the example from Elliot and the days you noticed to our discussion, so we can understand the context without treating one difficult evening as the whole month.'],
 ['2025-10-16','family','We chose picture cards together and put them near the door. Three mornings needed only one reminder this week. It has only been a week, so we are not sure whether that will last.'],
 ['2025-10-17','clinician','The family’s choice and the short observation period are recorded. We can look back at later entries together; this update alone does not establish why the week was different.'],
 ['2025-11-20','family','His teacher told me he helped a classmate organise the model materials. I’m passing that on rather than attaching a teacher report. We still have some tense homework evenings.'],
 ['2025-11-21','clinician','I have labelled that school account as reported by you, and kept the homework account alongside it. No direct teacher response has been collected in this record.'],
 ['2025-12-11','family','Bag packing has gone well for two weeks and Elliot wants to call that goal done. He would rather focus on the morning checklist next term. Holiday mornings won’t be comparable.'],
 ['2025-12-12','clinician','The bag goal is marked achieved with its earlier updates retained. We have kept the morning goal and noted that holiday weeks should be excluded from the family’s school-morning counts.'],
 ['2026-01-22','family','The trip changed everyone’s bedtime. We did not keep a log. Elliot made a comic with his cousin and was very proud of it. I can bring a copy to the next conversation.'],
 ['2026-02-12','family','New classroom this year. Elliot likes his teacher but is unsure who to sit with at lunch. He wants us to ask him before choosing a friendship goal.'],
 ['2026-02-13','clinician','His preference to choose is recorded. We can discuss what would matter to him, including when he wants company and when he prefers drawing by himself.'],
 ['2026-03-19','family','Elliot invited one classmate to draw with him. Another day he wanted to be alone. He says both days were okay. I don’t want the goal to imply he must play with others every day.'],
 ['2026-03-20','clinician','That distinction is retained in the observation. The family’s goals can reflect Elliot’s choice and his own description, rather than counting every quiet lunchtime as a problem.'],
 ['2026-04-16','family','A family illness has made evenings unpredictable. Can we pause the reading goal? We have not logged mornings for a few weeks, so the empty weeks should not look like zero.'],
 ['2026-04-17','clinician','The reading goal is paused with your reason retained. Missing weeks remain unrecorded, and no count has been entered for them. We can revisit the goal when you and Elliot want to.'],
 ['2026-05-21','family','We are back to more usual routines. Three mornings needed one reminder last week. Elliot is back at drawing club and has a new comic character he wants to share.'],
 ['2026-06-18','clinician','For the next conversation, would you and Elliot like to bring one example of a morning that felt manageable and one that felt rushed? We can keep both accounts in the record.'],
 ['2026-06-19','family','Yes. The quiet break after school still matters to him. Some evenings are easier, but busy days are still hard. I don’t know what accounts for the difference.'],
 ['2026-07-23','family','No school-morning counts during the holidays. Elliot organised a treasure hunt for his cousins. He liked making clues that everyone could read.'],
 ['2026-08-20','family','Four mornings with one reminder last week. Swimming day needed more help because of the extra bag. Elliot suggested a different card for that day.'],
 ['2026-08-21','clinician','The count and the swimming-day context are saved together. Elliot’s suggestion is recorded as his idea, so it can be included in the next conversation.'],
 ['2026-09-17','family','I think mornings are more settled, but Elliot still says they feel rushed. He wants the cards by the door rather than in the kitchen. Please keep his view as well as mine.'],
 ['2026-09-18','clinician','Both perspectives are retained. We can explore what “settled” and “rushed” mean to each of you rather than assuming you are describing the same thing.'],
 ['2026-10-22','family','We visited next year’s classroom. Elliot liked the art area and asked about the timetable. Can the December conversation include his questions about the move?'],
 ['2026-10-23','clinician','I have recorded the transition as a topic for the December conversation and added the goal about Elliot having a say. Please bring the questions he wants to share, in his own words if possible.'],
 ['2026-11-26','family','Four mornings with one reminder last week, though swimming day is still harder. Elliot wants to bring his comic and ask where he can draw at lunch next year. We would like to keep reading paused for now.'],
 ['2026-11-27','clinician','Those points are recorded for 10 December: Elliot’s comic and transition questions, the school-morning goal, and whether the paused reading goal still matters to him. We can review the history together without assuming every month followed the same pattern.'],
 ['2026-12-03','family','Thanks. Elliot picked two comic pages to bring. His main question is whether there will be a quiet place to draw. I will bring the recent morning notes, including swimming day.'],
 ] as const;
 state.careCommunicationThreads.push({id:threadId,patientId,subject:'Elliot’s family conversation: routines, strengths and school transition',communicationType:'care_coordination',status:'open',createdBy:'ux-family-elliot',closedBy:null,closedAt:null,createdAt:messages[0][0]+'T08:00:00Z',updatedAt:'2026-12-03T08:00:00Z'});
 messages.forEach(([date,role,body],i)=>state.careCommunicationEntries.push({id:'elliot-message-'+i,threadId,patientId,authorId:role==='family'?'ux-family-elliot':clinicianId,authorRole:role,body,createdAt:date+'T08:00:00Z'}));
 state.actions.push({id:'elliot-next-discussion',patientId,title:'Prepare Elliot’s December conversation',detail:'Review Elliot’s transition questions, morning observations and the paused reading goal. Fictional demonstration task.',dueLabel:'10 Dec',status:'open',audience:'clinician'});
}
