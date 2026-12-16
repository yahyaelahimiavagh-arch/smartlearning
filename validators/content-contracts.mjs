// Strict, dependency-free v1 content contracts. Data only; no rendering or scoring.
const ID=/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const SESSION=/^[a-f0-9]{32}$/;
const fail=m=>{throw new Error(m)};
function exact(o,keys){if(!o||typeof o!=="object"||Array.isArray(o)||Object.keys(o).length!==keys.length||keys.some(k=>!Object.hasOwn(o,k)))fail("Unexpected fields");}
function id(x){if(typeof x!=="string"||!ID.test(x)||["__proto__","constructor","prototype"].includes(x))fail("Invalid id");}
function integer(x,min=1,max=1000000){if(!Number.isSafeInteger(x)||x<min||x>max)fail("Invalid integer");}
function str(x,max=20000){if(typeof x!=="string"||!x.trim()||x.length>max)fail("Invalid text");}
function list(x,min=0,max=100){if(!Array.isArray(x)||x.length<min||x.length>max)fail("Invalid list");}
function enumOf(x,xs){if(!xs.includes(x))fail("Invalid choice");}
function uniq(xs){if(new Set(xs).size!==xs.length)fail("Duplicate values");}
function ids(xs,max=100){list(xs,0,max);xs.forEach(id);uniq(xs);}
function bool(x){if(typeof x!=="boolean")fail("Invalid boolean");}
function version(x){if(x!==1)fail("Unsupported schema");}
function utc(x){if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x).toISOString()!==x)fail("Invalid timestamp");}
const base=["schema_version","course_id","lesson_id","content_version"];
function identity(o,l){version(o.schema_version);id(o.course_id);id(o.lesson_id);integer(o.content_version);if(o.course_id!==l.course_id||o.lesson_id!==l.lesson_id||o.content_version!==l.content_version)fail("Lesson identity mismatch");}
const focus=["grammar","vocabulary","speaking","listening","reading","writing","pronunciation","review","assessment","concept","procedure"];
const ref=x=>{if(typeof x!=="string"||!/^([A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.json$/.test(x))fail("Unsafe content reference")};
export function validateLesson(l,plan){
 exact(l,[...base,"level","sequence","focus","title","primary_objective_id","prerequisites","reuses","assessment_version","estimated_minutes","content_ref","practice_ref","assessment_ref","ai_prompt_ref"]);
 version(l.schema_version);id(l.course_id);id(l.lesson_id);id(l.level);integer(l.sequence);enumOf(l.focus,focus);str(l.title,200);id(l.primary_objective_id);ids(l.prerequisites);ids(l.reuses);integer(l.content_version);integer(l.assessment_version);integer(l.estimated_minutes,1,240);
 for(const k of ["content_ref","practice_ref","assessment_ref","ai_prompt_ref"])ref(l[k]);
 uniq([l.content_ref,l.practice_ref,l.assessment_ref,l.ai_prompt_ref]);
 const pl=plan.lessons.find(x=>x.lesson_id===l.lesson_id);
 if(!pl||plan.course_id!==l.course_id||plan.level!==l.level||pl.sequence!==l.sequence||pl.focus!==l.focus||pl.primary_objective_id!==l.primary_objective_id)fail("Lesson not aligned with approved map");
 const same=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
 if(!same(l.prerequisites,pl.prerequisites)||!same(l.reuses,pl.planned_reuses))fail("Prerequisite/reuse mismatch");
 const prior=new Set(plan.lessons.filter(x=>x.sequence<l.sequence).map(x=>x.primary_objective_id));
 if([...l.prerequisites,...l.reuses].some(x=>!prior.has(x)))fail("Untaught objective");
 return true;
}
export function validateContent(c,l){
 exact(c,[...base,"sections"]);identity(c,l);list(c.sections,1,40);
 for(const x of c.sections){exact(x,["kind","lang","text"]);enumOf(x.kind,["explanation","example","common_error","instruction","audio_transcript"]);enumOf(x.lang,["fa","en"]);str(x.text); }
 if(!c.sections.some(x=>x.kind==="explanation")||!c.sections.some(x=>x.kind==="example"))fail("Explanation and example required");
 return true;
}
const questionTypes=["choice","match","short_answer","ordering","open_speaking","open_writing"];
function item(q,l,plan){
 exact(q,["item_id","objective_id","objective_version","type","instruction","stimulus","choices","answer","rubric","weight","feedback","error_codes","role","media_ref"]);
 id(q.item_id);id(q.objective_id);integer(q.objective_version);enumOf(q.type,questionTypes);str(q.instruction,2000);str(q.stimulus,8000);list(q.choices,0,30);q.choices.forEach(x=>str(x,500));uniq(q.choices);list(q.answer,0,30);q.answer.forEach(x=>str(x,1000));uniq(q.answer);list(q.rubric,0,10);q.rubric.forEach(x=>str(x,500));integer(q.weight,1,100);str(q.feedback,2000);ids(q.error_codes,20);enumOf(q.role,["primary","review"]);if(q.media_ref!==null){if(typeof q.media_ref!=="string"||!/^([A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(mp3|ogg|wav|webp|png|svg)$/.test(q.media_ref))fail("Invalid media reference");}
 const o=plan.objectives.find(x=>x.objective_id===q.objective_id);
 if(!o||o.version!==q.objective_version||q.error_codes.some(x=>!o.error_codes.includes(x)))fail("Objective or error-code mismatch");
 if(q.role==="primary"?q.objective_id!==l.primary_objective_id:!l.reuses.includes(q.objective_id))fail("Item objective not aligned");
 if(q.type.startsWith("open_")){if(q.answer.length||q.choices.length||!q.rubric.length)fail("Open skill requires rubric, no automatic key");}
 else{
 if(!q.answer.length||q.rubric.length)fail("Closed item requires key");
 if(q.type==="choice"&&(q.choices.length<2||q.answer.length!==1||!q.choices.includes(q.answer[0])))fail("Invalid choice key");
 if(q.type==="short_answer"&&q.choices.length)fail("Short answer cannot show options");
 if(["match","ordering"].includes(q.type)&&(q.choices.length<2||q.answer.length!==q.choices.length||q.answer.some(x=>!q.choices.includes(x))))fail("Invalid structured key");
 }
}
export function validatePractice(p,l,plan){exact(p,[...base,"items"]);identity(p,l);list(p.items,1,100);p.items.forEach(x=>item(x,l,plan));uniq(p.items.map(x=>x.item_id));if(!p.items.some(x=>x.role==="primary"))fail("Missing primary practice");return true;}
export function validateAssessment(a,l,plan,practice){
 exact(a,[...base,"assessment_version","pass_percent","essential_percent","items"]);identity(a,l);
 if(a.assessment_version!==l.assessment_version)fail("Assessment version mismatch");integer(a.pass_percent,85,100);integer(a.essential_percent,85,100);
 list(a.items,1,100);a.items.forEach(x=>item(x,l,plan));uniq(a.items.map(x=>x.item_id));
 if(!a.items.some(x=>x.role==="primary"))fail("Missing primary assessment");
 if(practice){validatePractice(practice,l,plan);const keys=new Set(practice.items.map(x=>x.item_id));const texts=new Set(practice.items.map(x=>x.stimulus.trim().toLowerCase()));if(a.items.some(x=>keys.has(x.item_id)||texts.has(x.stimulus.trim().toLowerCase())))fail("Practice/assessment reuse");}
 return {valid:true,requires_open_evaluation:a.items.some(x=>x.type.startsWith("open_"))};
}
export function validatePrompts(p,l){exact(p,[...base,"practice","summary"]);identity(p,l);
 for(const k of ["practice","summary"]){const x=p[k];exact(x,["mode","instruction","primary_objective_id","adaptive_slot","report_required"]);if(x.mode!==k||x.primary_objective_id!==l.primary_objective_id||x.adaptive_slot!=="{{ADAPTIVE_REINFORCEMENT}}"||x.report_required!==true)fail("Invalid prompt contract");str(x.instruction,6000);}
 return true;
}
// Only a locally created, trusted snapshot may authorize a report. No external AI score or mastery field exists.
export function validateSession(s,l,plan,taughtIds,now){
 exact(s,[...base,"session_id","practice_mode","created_at","targets","adaptive_text"]);identity(s,l);
 if(typeof s.session_id!=="string"||!SESSION.test(s.session_id))fail("Invalid session");enumOf(s.practice_mode,["practice","summary"]);utc(s.created_at);utc(now);
 if(Date.parse(now)<Date.parse(s.created_at)||Date.parse(now)-Date.parse(s.created_at)>30*86400000)fail("Session expired or future");
 list(s.targets,1,7);uniq(s.targets.map(t=>t.objective_id));
 if(typeof s.adaptive_text!=="string"||s.adaptive_text.length>1200)fail("Adaptive budget exceeded");
 const taught=new Set(taughtIds),prior=new Set(plan.lessons.filter(x=>x.sequence<l.sequence).map(x=>x.primary_objective_id));
 for(const t of s.targets){exact(t,["objective_id","objective_version","role"]);id(t.objective_id);integer(t.objective_version);enumOf(t.role,["primary","weak","prior"]);const o=plan.objectives.find(x=>x.objective_id===t.objective_id);
 if(!o||o.version!==t.objective_version)fail("Unknown session objective/version");
 if(t.role==="primary"?t.objective_id!==l.primary_objective_id:(!prior.has(t.objective_id)||!taught.has(t.objective_id)))fail("Untaught or incorrect target");}
 if(s.targets.filter(t=>t.role==="primary").length!==1||s.targets.filter(t=>t.role==="weak").length>3||s.targets.filter(t=>t.role==="prior").length>3)fail("Target limits exceeded");
 return true;
}
export function validateAIReport(raw,s,l,plan,taughtIds,now,consumed){
 validateLesson(l,plan);validateSession(s,l,plan,taughtIds,now);
 if(!(consumed instanceof Set)||consumed.has(s.session_id))fail("Duplicate or missing consumption ledger");
 if(typeof raw!=="string"||raw.length>8192)fail("Report byte limit");
 let bytes=0;for(const char of raw){const cp=char.codePointAt(0);bytes+=cp<128?1:cp<2048?2:cp<65536?3:4;}if(bytes>8192)fail("Report byte limit");
 const r=JSON.parse(raw);exact(r,[...base,"session_id","practice_mode","practice_completed","observations"]);identity(r,l);
 if(r.session_id!==s.session_id||r.practice_mode!==s.practice_mode)fail("Session mismatch");bool(r.practice_completed);
 list(r.observations,1,7);uniq(r.observations.map(x=>x.objective_id));let total=0;
 for(const x of r.observations){exact(x,["objective_id","objective_version","independent_correct","independent_incorrect","assisted","error_codes","recommended_review"]);id(x.objective_id);integer(x.objective_version);for(const k of ["independent_correct","independent_incorrect","assisted"])integer(x[k],0,100);
 const n=x.independent_correct+x.independent_incorrect+x.assisted;if(!n)fail("No observed opportunities");total+=n;ids(x.error_codes,20);bool(x.recommended_review);
 const t=s.targets.find(y=>y.objective_id===x.objective_id);const o=plan.objectives.find(y=>y.objective_id===x.objective_id);
 if(!t||!o||t.objective_version!==x.objective_version||x.error_codes.some(y=>!o.error_codes.includes(y)))fail("Observation outside snapshot");
 if(x.error_codes.length&&!x.independent_incorrect&&!x.assisted)fail("Errors without evidence");
 }
 if(total>100)fail("Opportunity limit");
 if(r.practice_completed&&!r.observations.some(x=>x.objective_id===l.primary_objective_id))fail("Completed report without primary evidence");
 // Pure preview: caller must atomically persist normalized observation + session consumption, never score.
 return {source:"external_ai",trust:"supplementary_unverified",session_id:s.session_id,course_id:l.course_id,lesson_id:l.lesson_id,content_version:l.content_version,practice_mode:r.practice_mode,practice_completed:r.practice_completed,observations:r.observations};
}
