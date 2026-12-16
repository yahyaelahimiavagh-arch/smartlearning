import {validateLesson,validateContent,validatePractice,validateAssessment,validatePrompts} from "./content-contracts.mjs";

// A deterministic audit, not an AI teacher or a certification of educational quality.
const normalize=s=>s.normalize("NFKC").toLowerCase().replace(/\s+/gu," ").trim();
const placeholder=s=>/^(?:todo|tbd|placeholder|lorem ipsum|coming soon|not implemented|sample content|متن نمونه|به زودی)[.!…\s]*$/iu.test(normalize(s))||/\blorem ipsum\b/iu.test(s)||/^\s*(?:TODO|TBD|PLACEHOLDER)\s*:/iu.test(s);
const same=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
const unique=a=>new Set(a).size===a.length;
const stringArray=a=>Array.isArray(a)&&a.every(x=>typeof x==="string"&&x.trim());
const format=(code,lesson_id,detail,level="error")=>({code,lesson_id,detail,level});
export function auditMap(plan){
 const issues=[];
 const add=(c,l,d,severity)=>issues.push(format(c,l,d,severity));
 if(!plan||!Array.isArray(plan.lessons)||!Array.isArray(plan.objectives)||!plan.lessons.length){add("INVALID_MAP",null,"Missing objectives/lessons");return {valid:false,issues};}
 const objs=new Map,seen=new Set,lessons=new Set,used=new Set;
 const list=[...plan.lessons].sort((a,b)=>(a?.sequence??0)-(b?.sequence??0));
 for(const o of plan.objectives){
  if(!o||typeof o.objective_id!=="string"||!o.objective_id||!Number.isSafeInteger(o.version)||o.version<1||!stringArray(o.prerequisites)||!unique(o.prerequisites)){add("INVALID_OBJECTIVE",null,"Malformed objective or prerequisites");continue;}
  if(objs.has(o.objective_id))add("DUPLICATE_OBJECTIVE",o.first_lesson_id,o.objective_id);
  else objs.set(o.objective_id,o);
 }
 for(let i=0;i<list.length;i++){
  const l=list[i];
  if(!l||typeof l.lesson_id!=="string"||!l.lesson_id||l.sequence!==i+1||!stringArray(l.prerequisites)||!stringArray(l.planned_reuses)||!unique(l.prerequisites)||!unique(l.planned_reuses)){add("INVALID_LESSON_MAP",l?.lesson_id??null,"Invalid sequence or target lists");continue;}
  if(lessons.has(l.lesson_id))add("DUPLICATE_LESSON",l.lesson_id,"Repeated lesson ID");
  lessons.add(l.lesson_id);
  const o=objs.get(l.primary_objective_id);
  if(!o||o.first_lesson_id!==l.lesson_id||seen.has(l.primary_objective_id)){add("PRIMARY_ALIGNMENT",l.lesson_id,"Missing or reused primary objective");continue;}
  if(!same(l.prerequisites,o.prerequisites))add("MISSING_PREREQUISITE",l.lesson_id,"Lesson and objective prerequisites differ");
  for(const x of new Set([...l.prerequisites,...o.prerequisites,...l.planned_reuses])){
   if(!seen.has(x))add("UNTAUGHT_REFERENCE",l.lesson_id,x);
  }
  for(const x of l.planned_reuses)if(seen.has(x))used.add(x);
  if(o.checkpoint&&l.planned_reuses.length===0)add("EMPTY_CHECKPOINT",l.lesson_id,"No prior target in checkpoint");
  if(l.focus==="assessment"&&o.checkpoint&&i===list.length-1){
   const missing=[...seen].filter(x=>!objs.get(x)?.checkpoint&&!l.planned_reuses.includes(x));
   if(missing.length)add("EXIT_COVERAGE_GAP",l.lesson_id,missing.join(", "),"release_blocker");
  }
  seen.add(l.primary_objective_id);
 }
 for(const [id,o] of objs)if(!seen.has(id))add("UNMAPPED_OBJECTIVE",o.first_lesson_id,id);
 for(const id of seen){const o=objs.get(id);if(!o.checkpoint&&!used.has(id)&&o.first_lesson_id!==list.at(-1)?.lesson_id)add("NO_PLANNED_REUSE",o.first_lesson_id,id,"warning");}
 return {valid:!issues.some(x=>x.level==="error"),issues};
}
export function auditBundles(plan,bundles,{requireComplete=false}={}){
 const map=auditMap(plan),issues=[...map.issues],notes=[],seenLessons=new Set,seenExplanations=new Map;
 const add=(c,l,d,severity)=>issues.push(format(c,l,d,severity));
 if(!Array.isArray(bundles)||bundles.length===0){add("EMPTY_BATCH",null,"No lesson bundle supplied");return {structural_pass:false,release_ready:false,issues,notes,checked:0};}
 if(!map.valid)return {structural_pass:false,release_ready:false,issues,notes,checked:0};
 let checked=0;
 const planned=new Map((plan?.lessons||[]).map(l=>[l?.lesson_id,l]));
 const ordered=[...bundles].sort((a,b)=>(a?.lesson?.sequence??0)-(b?.lesson?.sequence??0));
 for(const bundle of ordered){
  const l=bundle?.lesson, lid=l?.lesson_id??null;
  if(!l||!bundle.content||!bundle.practice||!bundle.assessment||!bundle.prompts){add("MISSING_BUNDLE_PART",lid,"Required lesson/content/practice/assessment/prompts missing");continue;}
  if(seenLessons.has(lid)){add("DUPLICATE_BUNDLE",lid,"Duplicate lesson bundle");continue;}
  seenLessons.add(lid);
  const checks=[["LESSON_CONTRACT",()=>validateLesson(l,plan)],["CONTENT_CONTRACT",()=>validateContent(bundle.content,l)],["PRACTICE_CONTRACT",()=>validatePractice(bundle.practice,l,plan)],["ASSESSMENT_CONTRACT",()=>validateAssessment(bundle.assessment,l,plan,bundle.practice)],["PROMPT_CONTRACT",()=>validatePrompts(bundle.prompts,l)]];
  let good=true;for(const [code,fn] of checks){try{fn()}catch(e){good=false;add(code,lid,String(e.message));}}
  if(!good)continue;
  checked++;
  const texts=[l.title,...bundle.content.sections.map(x=>x.text),...["practice","assessment"].flatMap(k=>bundle[k].items.flatMap(q=>[q.instruction,q.stimulus,q.feedback,...q.choices,...q.answer,...q.rubric])),bundle.prompts.practice.instruction,bundle.prompts.summary.instruction];
  if(texts.some(placeholder))add("PLACEHOLDER_CONTENT",lid,"Placeholder marker found");
  const explanations=bundle.content.sections.filter(x=>x.kind==="explanation").map(x=>normalize(x.text));
  if(explanations.every(x=>x.length<30))add("THIN_EXPLANATION",lid,"Short explanations need educational review","warning");
  for(const x of explanations.filter(x=>x.length>=40)){
   const prev=seenExplanations.get(x);if(prev&&prev!==lid)add("DUPLICATE_EXPLANATION",lid,"Exact substantial explanation also in "+prev);else if(prev===lid)add("DUPLICATE_EXPLANATION",lid,"Repeated substantial explanation in same lesson");else seenExplanations.set(x,lid);
  }
  const all=[...bundle.practice.items,...bundle.assessment.items],itemIds=new Set,stimuli=new Map;
  for(const q of all){
   if(itemIds.has(q.item_id))add("DUPLICATE_ITEM",lid,q.item_id);
   itemIds.add(q.item_id);
   // Include media identity: repeated audio instructions with distinct recordings can be legitimate.
   const key=JSON.stringify([normalize(q.stimulus),q.media_ref]);
   const prior=stimuli.get(key);
   if(prior){if(JSON.stringify(prior.answer)!==JSON.stringify(q.answer)&&prior.type===q.type)add("CONFLICTING_KEY",lid,q.item_id);else add("DUPLICATE_STIMULUS",lid,q.item_id);}
   else stimuli.set(key,q);
  }
  const pl=planned.get(lid),obj=plan.objectives.find(o=>o.objective_id===l.primary_objective_id);
  const covered=new Set(bundle.assessment.items.filter(q=>q.role==="review").map(q=>q.objective_id));
  if(pl.planned_reuses.length&&!covered.size)add("ABSENT_REVIEW_TARGET",lid,"No prior mapped objective assessed");
  if(obj?.checkpoint){const missing=pl.planned_reuses.filter(x=>!covered.has(x));if(missing.length)add("CHECKPOINT_COVERAGE_GAP",lid,missing.join(", "));}
  if(obj?.parent_outcome_id?.endsWith("-L")&&!obj.checkpoint){
   const primary=bundle.assessment.items.filter(q=>q.role==="primary");
   if(primary.some(q=>!q.media_ref||!/\.(mp3|ogg|wav)$/.test(q.media_ref)))add("MISSING_LISTENING_AUDIO",lid,"Listening evidence needs a real audio reference");
  }
  if(obj&&!obj.checkpoint&&(/-(SI|SP|W)$/.test(obj.parent_outcome_id))){
   const required=obj.parent_outcome_id.endsWith("-W")?"open_writing":"open_speaking";
   if(!bundle.assessment.items.some(q=>q.role==="primary"&&q.type===required))add("OPEN_SKILL_EVIDENCE_GAP",lid,"Open skill needs an appropriately aligned task/rubric");
  }
  notes.push({lesson_id:lid,required_review:["accuracy and level fit","clarity and sufficiency","answer keys and equivalent retries","natural cumulative reuse","actual media accessibility","open-skill rubric validity","prompt quality and no answer leakage"]});
 }
 if(requireComplete){for(const l of plan.lessons||[])if(!seenLessons.has(l.lesson_id))add("MISSING_PLANNED_LESSON",l.lesson_id,"Full-level audit requires bundle");}
 const blocker=issues.some(x=>x.level==="release_blocker"&&(requireComplete||seenLessons.has(x.lesson_id)));
 return {structural_pass:!issues.some(x=>x.level==="error")&&!blocker,release_ready:false,checked,issues,notes};
}
