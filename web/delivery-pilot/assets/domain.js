// P05-T01: domain-neutral metadata and learner data boundaries. No I/O, scoring or UI.
export const SCHEMA_VERSION=1;
const ID=/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const own=(o,k)=>Object.hasOwn(o,k);
const fail=m=>{throw new Error(m)};
function record(o,keys,name){if(!o||typeof o!=="object"||Array.isArray(o)||Object.keys(o).length!==keys.length||keys.some(k=>!own(o,k)))fail("Invalid "+name+" fields");}
function id(x){if(typeof x!=="string"||!ID.test(x)||["__proto__","constructor","prototype"].includes(x))fail("Invalid identifier");}
function ver(x){if(!Number.isSafeInteger(x)||x<1)fail("Invalid version");}
function text(x){if(typeof x!=="string"||!x.trim()||x.length>300)fail("Invalid text");}
function choice(x,list){if(!list.includes(x))fail("Invalid enum");}
function date(x){if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x).toISOString()!==x)fail("Invalid UTC time");}
function ids(xs){if(!Array.isArray(xs)||new Set(xs).size!==xs.length)fail("Invalid identifiers");xs.forEach(id);}
function array(xs){if(!Array.isArray(xs))fail("Invalid array");}
function unique(xs,key){if(new Set(xs.map(key)).size!==xs.length)fail("Duplicate record");}
const key=(...parts)=>JSON.stringify(parts);
function ref(x){if(typeof x!=="string"||!/^([A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.json$/.test(x))fail("Invalid content reference");}
const FOCUS=["grammar","vocabulary","speaking","listening","reading","writing","pronunciation","review","assessment","concept","procedure"];
export function validateCatalog(c){
 record(c,["schema_version","course","objectives","lessons"],"catalog");
 if(c.schema_version!==SCHEMA_VERSION)fail("Unsupported schema");
 const course=c.course;
 record(course,["course_id","title","content_version","levels"],"course");id(course.course_id);text(course.title);ver(course.content_version);ids(course.levels);if(!course.levels.length)fail("No levels");
 array(c.objectives);array(c.lessons);unique(c.objectives,x=>x.objective_id);unique(c.lessons,x=>x.lesson_id);unique(c.lessons,x=>x.sequence);
 const objectives=new Map();
 for(const o of c.objectives){
  record(o,["objective_id","version","level","kind","can_do","first_lesson_id","prerequisites"],"objective");
  id(o.objective_id);ver(o.version);choice(o.level,course.levels);id(o.kind);text(o.can_do);id(o.first_lesson_id);ids(o.prerequisites);objectives.set(o.objective_id,o);
 }
 const seen=new Set(),lessons=new Map();
 const sorted=[...c.lessons].sort((a,b)=>a.sequence-b.sequence);
 for(let i=0;i<sorted.length;i++){
  const l=sorted[i];record(l,["lesson_id","course_id","level","sequence","focus","primary_objective_id","prerequisites","reuses","content_version","assessment_version","content_ref","practice_ref","assessment_ref","ai_prompt_ref"],"lesson");
  id(l.lesson_id);if(l.course_id!==course.course_id||l.sequence!==i+1)fail("Invalid lesson sequence/course");
  choice(l.level,course.levels);choice(l.focus,FOCUS);id(l.primary_objective_id);ids(l.prerequisites);ids(l.reuses);ver(l.content_version);ver(l.assessment_version);
  for(const r of ["content_ref","practice_ref","assessment_ref","ai_prompt_ref"])ref(l[r]);
  const o=objectives.get(l.primary_objective_id);
  if(!o||o.first_lesson_id!==l.lesson_id||o.level!==l.level||seen.has(o.objective_id))fail("Primary objective mismatch");
  for(const pre of [...o.prerequisites,...l.prerequisites,...l.reuses])if(!seen.has(pre))fail("Untaught prerequisite/reuse");
  if(o.prerequisites.some(pre=>!l.prerequisites.includes(pre)))fail("Missing objective prerequisite");
  seen.add(o.objective_id);lessons.set(l.lesson_id,l);
 }
 if(seen.size!==objectives.size)fail("Unmapped objective");
 return {course,objectives,lessons};
}
export function emptyProgress(){return {schema_version:SCHEMA_VERSION,attempts:[],mastery:[],reviews:[],preferences:{instruction_locale:"fa"}};}
export function validateProgress(p,catalog){
 const {course,objectives,lessons}=validateCatalog(catalog);
 record(p,["schema_version","attempts","mastery","reviews","preferences"],"progress");
 if(p.schema_version!==SCHEMA_VERSION)fail("Unsupported progress schema");
 record(p.preferences,["instruction_locale"],"preferences");
 if(typeof p.preferences.instruction_locale!=="string"||! /^[a-z]{2,3}(-[A-Z][a-z]{3})?(-[A-Z]{2})?$/.test(p.preferences.instruction_locale))fail("Invalid locale");
 array(p.attempts);array(p.mastery);array(p.reviews);
 unique(p.attempts,a=>a.attempt_id);unique(p.mastery,m=>key(m.course_id,m.objective_id,m.objective_version));unique(p.reviews,r=>key(r.course_id,r.objective_id,r.objective_version));
 const attempts=new Map();
 for(const a of p.attempts){
  record(a,["attempt_id","course_id","lesson_id","content_version","assessment_version","kind","source","completed_at","results"],"attempt");
  id(a.attempt_id);id(a.lesson_id);if(a.course_id!==course.course_id||!lessons.has(a.lesson_id))fail("Unknown course/lesson");ver(a.content_version);ver(a.assessment_version);choice(a.kind,["practice","assessment","delayed_review"]);choice(a.source,["deterministic","human","external_ai","self_report"]);date(a.completed_at);array(a.results);unique(a.results,r=>r.objective_id);
  const l=lessons.get(a.lesson_id);if(a.content_version>l.content_version||a.assessment_version>l.assessment_version)fail("Future attempt version");
  for(const r of a.results){
   record(r,["objective_id","objective_version","outcome","score","error_codes"],"result");id(r.objective_id);ver(r.objective_version);choice(r.outcome,["scored","needs_evaluation","practice_only"]);ids(r.error_codes);
   const o=objectives.get(r.objective_id);if(!o||r.objective_version>o.version)fail("Unknown objective version");
   if(r.objective_id!==l.primary_objective_id&&!l.reuses.includes(r.objective_id))fail("Unaligned objective");
   if(r.outcome==="scored"){if(!["deterministic","human"].includes(a.source)||a.kind==="practice"||typeof r.score!=="number"||!Number.isFinite(r.score)||r.score<0||r.score>100)fail("Untrusted or invalid score");}
   else if(r.score!==null)fail("Unverified result must not have score");
  }attempts.set(a.attempt_id,a);
 }
 for(const m of p.mastery){
  record(m,["course_id","objective_id","objective_version","status","evidence_attempt_id","updated_at"],"mastery");id(m.objective_id);ver(m.objective_version);date(m.updated_at);choice(m.status,["not_assessed","needs_review","assessed_pass","reassessment_required"]);
  const o=objectives.get(m.objective_id);if(m.course_id!==course.course_id||!o||m.objective_version>o.version)fail("Unknown mastery objective");
  if(m.evidence_attempt_id!==null){id(m.evidence_attempt_id);const a=attempts.get(m.evidence_attempt_id);if(!a||a.completed_at>m.updated_at||!a.results.some(r=>r.objective_id===m.objective_id&&r.objective_version===m.objective_version))fail("Invalid mastery evidence");}
  if(m.status==="assessed_pass"){const a=attempts.get(m.evidence_attempt_id);if(!a||!["deterministic","human"].includes(a.source)||a.kind==="practice"||!a.results.some(r=>r.objective_id===m.objective_id&&r.objective_version===m.objective_version&&r.outcome==="scored"&&r.score>=85))fail("No qualifying scored mastery evidence");}
 }
 for(const r of p.reviews){
  record(r,["course_id","objective_id","objective_version","due_at","last_attempt_id","interval_days"],"review");id(r.objective_id);ver(r.objective_version);date(r.due_at);
  const o=objectives.get(r.objective_id);if(r.course_id!==course.course_id||!o||r.objective_version>o.version||!Number.isSafeInteger(r.interval_days)||r.interval_days<0)fail("Invalid review schedule");
  if(r.last_attempt_id!==null){id(r.last_attempt_id);const a=attempts.get(r.last_attempt_id);if(!a||a.completed_at>r.due_at||!a.results.some(x=>x.objective_id===r.objective_id&&x.objective_version===r.objective_version))fail("Invalid review evidence");}
 }
 return true;
}
// Import only known versions; never silently discard unknown fields or future schemas.
export function importProgress(json,catalog){if(typeof json!=="string"||json.length>5_000_000)fail("Invalid import");const p=JSON.parse(json);validateProgress(p,catalog);return p;}
export function exportProgress(p,catalog){validateProgress(p,catalog);return JSON.stringify(p);}
// Historical records stay version-bound. Return review requirements; do not mutate data or infer equivalence.
export function reassessmentNeeds(p,catalog){
 validateProgress(p,catalog);const {objectives,lessons}=validateCatalog(catalog);
 return p.mastery.filter(m=>m.status==="assessed_pass").flatMap(m=>{
  const o=objectives.get(m.objective_id),a=p.attempts.find(x=>x.attempt_id===m.evidence_attempt_id),l=lessons.get(a.lesson_id);
  if(m.objective_version!==o.version||a.assessment_version!==l.assessment_version)return [{course_id:m.course_id,objective_id:m.objective_id,previous_objective_version:m.objective_version,current_objective_version:o.version,reason:m.objective_version!==o.version?"objective_changed":"assessment_changed"}];return [];
 });
}
