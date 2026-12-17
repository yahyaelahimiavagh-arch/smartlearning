import {emptyProgress,validateProgress,validateCatalog} from "./domain.mjs";
import {recordAssessment} from "./scoring.mjs";
import {validateLesson,validateSession,validateAIReport} from "../validators/content-contracts.mjs";

// Local-first learner memory. Only normalized evidence; no transcripts or raw answers.
const DAY=86400000,MAX_REPORTS=5000,MAX_SESSIONS=10;
const clone=x=>JSON.parse(JSON.stringify(x));
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const exact=(o,keys)=>assert(o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k)),"Invalid memory fields");
const stamp=x=>{assert(typeof x==="string"&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x,"Invalid UTC time");return Date.parse(x)};
const sessionId=x=>assert(typeof x==="string"&&/^[a-f0-9]{32}$/.test(x),"Invalid session ID");
const key=(id,v)=>id+":"+v;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const uniq=a=>new Set(a).size===a.length;
const arr=(a,max)=>assert(Array.isArray(a)&&a.length<=max,"Invalid memory list");
export function emptyMemory(){return {schema_version:1,progress:emptyProgress(),taught:[],sessions:[],reports:[]}}
export function validateMemory(m,catalog,plan){
 exact(m,["schema_version","progress","taught","sessions","reports"]);assert(m.schema_version===1,"Unsupported memory schema");validateProgress(m.progress,catalog);
 const {course,objectives,lessons}=validateCatalog(catalog);
 const planned=new Map(plan.objectives.map(o=>[o.objective_id,o]));
 arr(m.taught,10000);arr(m.sessions,MAX_SESSIONS);arr(m.reports,MAX_REPORTS);
 assert(uniq(m.taught.map(x=>key(x.objective_id,x.objective_version)))&&uniq(m.sessions.map(x=>x.session_id))&&uniq(m.reports.map(x=>x.session_id)),"Duplicate memory record");
 for(const t of m.taught){exact(t,["objective_id","objective_version","first_seen"]);const o=objectives.get(t.objective_id);assert(o&&Number.isSafeInteger(t.objective_version)&&t.objective_version>0&&t.objective_version<=o.version,"Unknown taught objective");stamp(t.first_seen)}
 const taught=new Map(m.taught.map(t=>[key(t.objective_id,t.objective_version),t]));
 const consumed=new Set(m.reports.map(r=>r.session_id));
 for(const r of m.reports){
  exact(r,["source","trust","session_id","course_id","lesson_id","content_version","practice_mode","practice_completed","observations","imported_at"]);sessionId(r.session_id);const imported=stamp(r.imported_at),l=lessons.get(r.lesson_id);
  assert(l&&r.course_id===course.course_id&&r.source==="external_ai"&&r.trust==="supplementary_unverified"&&Number.isSafeInteger(r.content_version)&&r.content_version>=1&&r.content_version<=l.content_version&&["practice","summary"].includes(r.practice_mode)&&typeof r.practice_completed==="boolean","Invalid normalized report");
  arr(r.observations,7);assert(r.observations.length>0&&uniq(r.observations.map(o=>o.objective_id)),"Invalid report observations");
  let total=0;
  for(const x of r.observations){
   exact(x,["objective_id","objective_version","independent_correct","independent_incorrect","assisted","error_codes","recommended_review"]);
   const o=objectives.get(x.objective_id),p=planned.get(x.objective_id),seen=taught.get(key(x.objective_id,x.objective_version));
   assert(o&&p&&seen&&stamp(seen.first_seen)<=imported&&Number.isSafeInteger(x.objective_version)&&x.objective_version>0&&x.objective_version<=o.version,"Unbound report observation");
   assert(x.objective_id===l.primary_objective_id||lessons.get(o.first_lesson_id).sequence<l.sequence,"Future report target");
   let count=0;for(const k of ["independent_correct","independent_incorrect","assisted"]){assert(Number.isSafeInteger(x[k])&&x[k]>=0&&x[k]<=100,"Invalid observation count");count+=x[k]}
   assert(count>0,"Empty observation");total+=count;arr(x.error_codes,20);assert(uniq(x.error_codes)&&x.error_codes.every(e=>typeof e==="string"&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(e)),"Invalid error codes");
   if(x.objective_version===o.version)assert(x.error_codes.every(e=>p.error_codes.includes(e)),"Unmapped error code");
   assert((!x.error_codes.length||x.independent_incorrect+x.assisted>0)&&typeof x.recommended_review==="boolean","Invalid observation");
  }
  assert(total<=100&&(!r.practice_completed||r.observations.some(x=>x.objective_id===l.primary_objective_id)),"Invalid report total/completion");
 }
 for(const s of m.sessions){
  exact(s,["schema_version","course_id","lesson_id","content_version","session_id","practice_mode","created_at","targets","adaptive_text"]);sessionId(s.session_id);stamp(s.created_at);
  const l=lessons.get(s.lesson_id);assert(l&&s.schema_version===1&&s.course_id===course.course_id&&Number.isSafeInteger(s.content_version)&&s.content_version>0&&s.content_version<=l.content_version&&!consumed.has(s.session_id)&&["practice","summary"].includes(s.practice_mode)&&typeof s.adaptive_text==="string"&&s.adaptive_text.length<=1200,"Invalid stored session");
  arr(s.targets,7);assert(s.targets.length>0&&uniq(s.targets.map(x=>x.objective_id)),"Duplicate target");
  for(const t of s.targets){exact(t,["objective_id","objective_version","role"]);const o=objectives.get(t.objective_id),seen=taught.get(key(t.objective_id,t.objective_version));assert(o&&seen&&stamp(seen.first_seen)<=stamp(s.created_at)&&Number.isSafeInteger(t.objective_version)&&t.objective_version>=1&&t.objective_version<=o.version&&["primary","weak","prior"].includes(t.role),"Unbound stored target");assert(t.role==="primary"?t.objective_id===l.primary_objective_id:lessons.get(o.first_lesson_id).sequence<l.sequence,"Stored target scope")}
  assert(s.targets.filter(t=>t.role==="primary").length===1&&s.targets.filter(t=>t.role==="weak").length<=3&&s.targets.filter(t=>t.role==="prior").length<=3,"Stored target limits");
 }
 return true;
}
function activeSessions(m,catalog,now){
 const {lessons,objectives}=validateCatalog(catalog),time=stamp(now);
 return m.sessions.filter(s=>stamp(s.created_at)<=time&&time-stamp(s.created_at)<=30*DAY&&lessons.get(s.lesson_id)?.content_version===s.content_version&&s.targets.every(t=>objectives.get(t.objective_id)?.version===t.objective_version));
}
export function markStudied(memory,catalog,plan,lesson,now){
 validateMemory(memory,catalog,plan);validateLesson(lesson,plan);stamp(now);const {lessons,objectives}=validateCatalog(catalog),l=lessons.get(lesson.lesson_id),o=objectives.get(lesson.primary_objective_id);
 assert(l&&o&&l.content_version===lesson.content_version&&l.assessment_version===lesson.assessment_version&&l.primary_objective_id===o.objective_id&&plan.objectives.find(p=>p.objective_id===o.objective_id)?.version===o.version,"Catalog mismatch");
 const m=clone(memory);if(!m.taught.some(t=>t.objective_id===o.objective_id&&t.objective_version===o.version))m.taught.push({objective_id:o.objective_id,objective_version:o.version,first_seen:now});
 m.sessions=activeSessions(m,catalog,now);validateMemory(m,catalog,plan);return m;
}
export function recordLocalAssessment(memory,catalog,plan,lesson,assessment,responses,options){
 const m=markStudied(memory,catalog,plan,lesson,options.completed_at);
 const {progress,result}=recordAssessment(m.progress,catalog,lesson,assessment,plan,responses,options);m.progress=progress;
 const attempt=progress.attempts.at(-1);
 if(attempt.kind==="assessment"){
  // Immediate evidence only. A fresh assessment schedules a retrieval, never proves retention.
  for(const r of attempt.results){
   const i=m.progress.reviews.findIndex(x=>x.course_id===attempt.course_id&&x.objective_id===r.objective_id&&x.objective_version===r.objective_version);
   const old=i<0?null:m.progress.reviews[i],previous=old&&progress.attempts.find(a=>a.attempt_id===old.last_attempt_id);
   const time=stamp(attempt.completed_at),success=r.outcome==="scored"&&r.score>=assessment.essential_percent;
   // A due objective independently retrieved in another lesson can extend its interval.
   // Earlier success preserves its existing due date; same-bank practice never reaches here.
   if(success&&old&&stamp(old.due_at)>time)continue;
   const intervals=[1,3,7,14,30],transfer=success&&old&&previous&&previous.lesson_id!==attempt.lesson_id&&stamp(old.due_at)<=time;
   const interval_days=transfer?(intervals.find(x=>x>old.interval_days)??30):1;
   const due_at=new Date(time+interval_days*DAY).toISOString();
   const review={course_id:attempt.course_id,objective_id:r.objective_id,objective_version:r.objective_version,due_at,last_attempt_id:attempt.attempt_id,interval_days};
   if(i<0)m.progress.reviews.push(review);else m.progress.reviews[i]=review;
  }
 }
 validateMemory(m,catalog,plan);return {memory:m,result};
}
export function dueReviews(memory,catalog,plan,now,limit=6){
 validateMemory(memory,catalog,plan);const time=stamp(now),{objectives}=validateCatalog(catalog);assert(Number.isInteger(limit)&&limit>=0&&limit<=6,"Review cap");
 return memory.progress.reviews.filter(r=>r.objective_version===objectives.get(r.objective_id)?.version&&stamp(r.due_at)<=time).sort((a,b)=>cmp(a.due_at,b.due_at)||cmp(a.objective_id,b.objective_id)).slice(0,limit).map(clone);
}
export function chooseReinforcement(memory,catalog,plan,lesson,now,enabled=true){
 validateMemory(memory,catalog,plan);validateLesson(lesson,plan);const time=stamp(now),{objectives}=validateCatalog(catalog);
 const pl=plan.lessons.find(l=>l.lesson_id===lesson.lesson_id),o=objectives.get(lesson.primary_objective_id);
 assert(o&&plan.objectives.find(x=>x.objective_id===o.objective_id)?.version===o.version,"Primary version mismatch");
 const targets=[{objective_id:o.objective_id,objective_version:o.version,role:"primary"}];
 if(!enabled)return {targets,adaptive_text:""};
 const candidates=[];
 for(const id of pl.planned_reuses){
  const obj=objectives.get(id),p=plan.objectives.find(x=>x.objective_id===id);
  if(!obj||!p||p.checkpoint||p.version!==obj.version||!memory.taught.some(t=>t.objective_id===id&&t.objective_version===obj.version&&stamp(t.first_seen)<=time))continue;
  const master=memory.progress.mastery.find(x=>x.objective_id===id&&x.objective_version===obj.version);
  const independent=memory.progress.attempts.filter(a=>a.kind!=="practice"&&["deterministic","human"].includes(a.source)&&stamp(a.completed_at)<=time).flatMap(a=>a.results.filter(r=>r.objective_id===id&&r.objective_version===obj.version&&r.outcome==="scored").map(r=>({r,at:a.completed_at}))).sort((a,b)=>cmp(b.at,a.at)).slice(0,3);
  const ai=memory.reports.filter(r=>stamp(r.imported_at)<=time&&time-stamp(r.imported_at)<=30*DAY).sort((a,b)=>cmp(b.imported_at,a.imported_at)).flatMap(r=>r.observations.filter(x=>x.objective_id===id&&x.objective_version===obj.version)).slice(0,5);
  const aiWeak=ai.filter(x=>x.independent_incorrect>0||x.assisted>0||x.recommended_review).length;
  const confirmed=master?.status==="needs_review"||independent[0]?.r.score<85;
  const due=memory.progress.reviews.find(r=>r.objective_id===id&&r.objective_version===obj.version&&stamp(r.due_at)<=time);
  const errors=[...new Set([...independent.flatMap(x=>x.r.error_codes),...ai.flatMap(x=>x.error_codes)])].filter(e=>p.error_codes.includes(e)).slice(0,3);
  if(confirmed||aiWeak>=2||due)candidates.push({id,obj,p,errors,weak:confirmed||aiWeak>=2,priority:(confirmed?100:0)+Math.min(aiWeak,5)*5+(due?Math.min(30,1+Math.floor((time-stamp(due.due_at))/DAY)):0)});
 }
 candidates.sort((a,b)=>b.priority-a.priority||cmp(a.id,b.id));
 const lines=[];for(const c of candidates){const role=c.weak?"weak":"prior";if(targets.filter(t=>t.role===role).length>=3)continue;
  const line=role+" "+c.id+" v"+c.obj.version+": "+c.p.can_do+(c.errors.length?" [errors: "+c.errors.join(", ")+"]":"");
  if(lines.join("\n").length+line.length+1>1200)continue;
  targets.push({objective_id:c.id,objective_version:c.obj.version,role});lines.push(line);
 }
 return {targets,adaptive_text:lines.join("\n")};
}
export function beginSession(memory,catalog,plan,lesson,{session_id,practice_mode,now,enabled=true}){
 sessionId(session_id);const m=markStudied(memory,catalog,plan,lesson,now);
 assert(!m.sessions.some(s=>s.session_id===session_id)&&!m.reports.some(r=>r.session_id===session_id),"Session already used");
 const selected=chooseReinforcement(m,catalog,plan,lesson,now,enabled),s={schema_version:1,course_id:lesson.course_id,lesson_id:lesson.lesson_id,content_version:lesson.content_version,session_id,practice_mode,created_at:now,...selected};
 validateSession(s,lesson,plan,m.taught.map(t=>t.objective_id),now);m.sessions=[...m.sessions,s].slice(-MAX_SESSIONS);validateMemory(m,catalog,plan);return {memory:m,session:clone(s)};
}
export function previewReport(memory,catalog,plan,lesson,raw,session_id,now){
 validateMemory(memory,catalog,plan);sessionId(session_id);const s=activeSessions(memory,catalog,now).find(x=>x.session_id===session_id);
 assert(s,"No active snapshot");
 return validateAIReport(raw,s,lesson,plan,memory.taught.map(t=>t.objective_id),now,new Set(memory.reports.map(r=>r.session_id)));
}
export function consumeReport(memory,catalog,plan,lesson,raw,session_id,now){
 const report=previewReport(memory,catalog,plan,lesson,raw,session_id,now);assert(memory.reports.length<MAX_REPORTS,"Report storage limit; export or delete data");
 const m=clone(memory);m.reports.push({...report,imported_at:now});m.sessions=activeSessions(m,catalog,now).filter(s=>s.session_id!==session_id);
 validateMemory(m,catalog,plan);return {memory:m,report:clone(report)};
}
export function exportMemory(memory,catalog,plan){validateMemory(memory,catalog,plan);return JSON.stringify(memory)}
export function restoreEmptyMemory(current,raw,catalog,plan){
 validateMemory(current,catalog,plan);
 assert(!current.taught.length&&!current.sessions.length&&!current.reports.length&&!current.progress.attempts.length&&!current.progress.mastery.length&&!current.progress.reviews.length,"Restore only into empty learner history; export before explicit deletion");
 assert(typeof raw==="string"&&raw.length<=5000000,"Backup size limit");const m=JSON.parse(raw);validateMemory(m,catalog,plan);return m;
}
