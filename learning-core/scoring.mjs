import {validateLesson,validateAssessment,validatePractice} from "../validators/content-contracts.mjs";
import {validateProgress,validateCatalog,reassessmentNeeds} from "./domain.mjs";

const copy=x=>JSON.parse(JSON.stringify(x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const allowedKinds=["choice","short_answer","match","ordering","open_speaking","open_writing"];
const fail=m=>{throw Error(m)};
const isOpen=q=>q.type==="open_speaking"||q.type==="open_writing";
const unique=a=>new Set(a).size===a.length;
const clean=s=>typeof s==="string"&&s.length<=2000?s.trim():fail("Invalid answer");
function validResponse(q,response){
 if(response===undefined||response===null)return false;
 if(isOpen(q)){if(response!==true&&response!==false)fail("Open acknowledgement must be boolean");return response===true;} // explicit acknowledgement only; never an evaluated response
 if(q.type==="match"||q.type==="ordering"){
  if(!Array.isArray(response)||response.length>q.choices.length||!unique(response)||response.some(x=>!q.choices.includes(x)))fail("Invalid permutation");
  return response.length===q.choices.length;
 }
 const v=clean(response);if(!v)return false;
 if(q.type==="choice"&&!q.choices.includes(response))fail("Choice outside options");
 return true;
}
export function evaluateItem(q,response){
 if(!allowedKinds.includes(q.type))fail("Unsupported question type");
 if(!validResponse(q,response))return {outcome:"unanswered",correct:null};
 if(isOpen(q))return {outcome:"needs_evaluation",correct:null};
 const correct=q.type==="match"||q.type==="ordering"?same(response,q.answer):q.answer.includes(q.type==="choice"?response:clean(response));
 return {outcome:"scored",correct};
}
export function scoreAssessment(lesson,assessment,plan,responses,{previousAttempts=[],kind="assessment",practice}={}){
 validateLesson(lesson,plan);validateAssessment(assessment,lesson,plan,practice);
 if(!["assessment","delayed_review"].includes(kind)||!responses||typeof responses!=="object"||Array.isArray(responses)||!Array.isArray(previousAttempts))fail("Invalid assessment input");
 const ids=new Set(assessment.items.map(q=>q.item_id));if(Object.keys(responses).some(k=>!ids.has(k)))fail("Unknown answer item");
 // Same bank/version cannot be independent evidence twice. A changed content version alone is not a new bank.
 const repeated=previousAttempts.some(a=>a.lesson_id===lesson.lesson_id&&a.course_id===lesson.course_id&&a.assessment_version===lesson.assessment_version&&["assessment","delayed_review"].includes(a.kind)&&["deterministic","human"].includes(a.source));
 const groups=new Map();let total=0,earned=0,complete=true,open=false;
 const items=assessment.items.map(q=>{
  const e=evaluateItem(q,Object.hasOwn(responses,q.item_id)?responses[q.item_id]:undefined);
  let g=groups.get(q.objective_id);if(!g){g={objective_id:q.objective_id,objective_version:q.objective_version,possible:0,earned:0,open:false,unanswered:false,errors:new Set};groups.set(q.objective_id,g)}
  if(e.outcome==="unanswered"){complete=false;g.unanswered=true}
  if(isOpen(q)){open=true;g.open=true}
  else{total+=q.weight;g.possible+=q.weight;if(e.correct===true){earned+=q.weight;g.earned+=q.weight}else if(e.correct===false)for(const c of q.error_codes)g.errors.add(c)}
  return {item_id:q.item_id,objective_id:q.objective_id,outcome:e.outcome,correct:e.correct,feedback:null};
 });
 // All assessed objectives are essential; a high aggregate cannot hide a weak review objective.
 const objectives=[...groups.values()].map(g=>({objective_id:g.objective_id,objective_version:g.objective_version,outcome:g.open||g.unanswered?"needs_evaluation":repeated?"practice_only":"scored",score:g.open||g.unanswered||repeated?null:100*g.earned/g.possible,error_codes:[...g.errors].sort(),meets_threshold:!g.open&&!g.unanswered&&g.possible>0&&g.earned*100>=assessment.essential_percent*g.possible}));
 const score=total?100*earned/total:null;
 const qualifies=complete&&!open&&!repeated&&total>0&&earned*100>=assessment.pass_percent*total&&objectives.every(o=>o.meets_threshold);
 const status=!complete?"incomplete":repeated?"practice_only":open?"needs_evaluation":qualifies?"assessed_pass":"needs_review";
 return {status,complete,qualifies,score:complete&&!open?score:null,closed_score:complete?score:null,items:items.map((e,i)=>({...e,correct:complete?e.correct:null,feedback:complete?assessment.items[i].feedback:null})),objectives:complete?objectives.map(({meets_threshold,...o})=>o):[]};
}
// This transition recomputes evidence from trusted lesson data, never accepts a caller-supplied score.
export function recordAssessment(progress,catalog,lesson,assessment,plan,responses,options){
 validateProgress(progress,catalog);
 const {lessons,objectives}=validateCatalog(catalog),l=lessons.get(lesson.lesson_id);
 if(!l||l.course_id!==lesson.course_id||l.content_version!==lesson.content_version||l.assessment_version!==lesson.assessment_version||l.primary_objective_id!==lesson.primary_objective_id||!same(l.reuses,lesson.reuses)||!same(l.prerequisites,lesson.prerequisites))fail("Catalog mismatch");
 for(const q of assessment.items)if(objectives.get(q.objective_id)?.version!==q.objective_version)fail("Catalog objective version mismatch");
 const {attempt_id,completed_at,kind="assessment",practice}=options||{};
 if(typeof attempt_id!=="string"||progress.attempts.some(a=>a.attempt_id===attempt_id))fail("Duplicate or invalid attempt");
 if(typeof completed_at!=="string"||!Number.isFinite(Date.parse(completed_at))||new Date(completed_at).toISOString()!==completed_at)fail("Invalid time");
 if(progress.attempts.some(a=>a.completed_at>completed_at))fail("Out of order attempt");
 if(!practice)fail("Canonical practice bundle required");
 if(kind==="delayed_review")fail("Delayed review scheduling and independent bank verification belong to P10-T02");
 const result=scoreAssessment(lesson,assessment,plan,responses,{previousAttempts:progress.attempts,kind,practice});
 if(!result.complete)fail("Incomplete attempt");
 const p=copy(progress);
 const attempt={attempt_id,course_id:l.course_id,lesson_id:l.lesson_id,content_version:l.content_version,assessment_version:l.assessment_version,kind:result.status==="practice_only"?"practice":kind,source:"deterministic",completed_at,results:result.objectives};
 p.attempts.push(attempt);
 if(result.status!=="practice_only"){
  // A lesson-wide pass requires all essential targets and independent evidence; no practice or open-skill pass.
  for(const r of attempt.results){
   const m={course_id:l.course_id,objective_id:r.objective_id,objective_version:r.objective_version,status:result.qualifies?"assessed_pass":"needs_review",evidence_attempt_id:attempt_id,updated_at:completed_at};
   const index=p.mastery.findIndex(x=>x.course_id===m.course_id&&x.objective_id===m.objective_id&&x.objective_version===m.objective_version);
   if(index<0)p.mastery.push(m);else if(!(p.mastery[index].status==="assessed_pass"&&!result.qualifies&&r.outcome==="scored"&&r.score>=assessment.essential_percent))p.mastery[index]=m;
  }
 }
 validateProgress(p,catalog);return {progress:p,result};
}
export function prerequisiteStatus(progress,catalog,lessonId){
 validateProgress(progress,catalog);const {lessons,objectives}=validateCatalog(catalog),l=lessons.get(lessonId);if(!l)fail("Unknown lesson");
 const stale=new Set(reassessmentNeeds(progress,catalog).map(x=>x.objective_id));
 const missing=l.prerequisites.filter(id=>stale.has(id)||!progress.mastery.some(m=>m.course_id===l.course_id&&m.objective_id===id&&m.objective_version===objectives.get(id)?.version&&m.status==="assessed_pass"));
 return {ready:missing.length===0,missing}; // readiness only, not a restriction on studying
}
export function guidedFeedback(item,response){
 const e=evaluateItem(item,response);return {...e,feedback:e.outcome==="unanswered"?null:item.feedback,mastery:false};
}
