import * as engine from "../../learning-core/scoring.mjs";
import * as domain from "../../learning-core/domain.mjs";
import {renderQuestion} from "../../web/question-renderer.mjs";
import {readFileSync} from "node:fs";
const read=p=>JSON.parse(readFileSync(new URL("../../"+p,import.meta.url),"utf8"));
const plan=read("curriculum/en/pre-a1.sequence.v1.json"),lesson=read("courses/en/pre-a1/001/lesson.json"),assessment=read("courses/en/pre-a1/001/assessment.json"),practice=read("courses/en/pre-a1/001/practice.json");
function scoringTests(engine,domain,renderQuestion,plan,lesson,assessment,practice){
 const {evaluateItem,scoreAssessment,recordAssessment,prerequisiteStatus,guidedFeedback}=engine;
 const {emptyProgress,validateProgress,reassessmentNeeds}=domain;
 const clone=x=>JSON.parse(JSON.stringify(x));let n=0;const ok=(c,m)=>{if(!c)throw Error(m);n++};const reject=(fn,m)=>{let failed=false;try{fn()}catch{failed=true}ok(failed,m)};
 const project=l=>Object.fromEntries(Object.entries(l).filter(([k])=>!["schema_version","title","estimated_minutes"].includes(k)));
 const obj=plan.objectives[0],catalog={schema_version:1,course:{course_id:"en",title:"English",content_version:1,levels:["Pre-A1"]},lessons:[project(lesson)],objectives:[Object.fromEntries(Object.entries(obj).filter(([k])=>["objective_id","version","level","kind","can_do","first_lesson_id","prerequisites"].includes(k)))]};
 const answers=Object.fromEntries(assessment.items.map(q=>[q.item_id,q.answer[0]])),ts="2026-12-17T03:00:00.000Z",opts={attempt_id:"A1",completed_at:ts,practice};
 let p=emptyProgress();ok(validateProgress(p,catalog),"empty progress");p.preferences.instruction_locale="zh-Hans";ok(validateProgress(p,catalog),"script locale");
 const run=(r=answers,a=assessment,o={})=>scoreAssessment(lesson,a,plan,r,{practice,...o});
 ok(run().score===100&&run().qualifies&&run().status==="assessed_pass","real day one pass");
 const wrong=clone(answers);for(const q of assessment.items.slice(0,2))wrong[q.item_id]=q.choices.find(x=>x!==q.answer[0]);ok(run(wrong).qualifies,"12/14 passes");
 wrong[assessment.items[2].item_id]=assessment.items[2].choices.find(x=>x!==assessment.items[2].answer[0]);ok(!run(wrong).qualifies,"11/14 fails");
 const partial=clone(answers);delete partial[assessment.items[0].item_id];ok(run(partial).status==="incomplete"&&run(partial).items.every(x=>x.feedback===null&&x.correct===null),"incomplete no feedback");
 reject(()=>recordAssessment(p,catalog,lesson,assessment,plan,partial,opts),"incomplete cannot record");
 reject(()=>run({...answers,UNKNOWN:"x"}),"unknown item");
 const q=assessment.items.find(x=>x.type==="short_answer");ok(evaluateItem(q,q.answer[0].swapCase??q.answer[0].toLowerCase()).correct===false,"case-sensitive");
 ok(evaluateItem(q," "+q.answer[0]+" ").correct,"trim typed whitespace");
 ok(guidedFeedback(practice.items[0],practice.items[0].answer[0]).mastery===false,"practice never mastery");
 const rec=recordAssessment(p,catalog,lesson,assessment,plan,answers,opts);ok(p.attempts.length===0&&rec.progress.attempts.length===1,"immutable transition");ok(rec.progress.mastery[0].status==="assessed_pass"&&validateProgress(rec.progress,catalog),"linked pass");
 reject(()=>recordAssessment(rec.progress,catalog,lesson,assessment,plan,answers,opts),"duplicate attempt");
 reject(()=>recordAssessment(p,catalog,lesson,assessment,plan,answers,{...opts,practice:undefined}),"practice required");
 reject(()=>recordAssessment(p,catalog,lesson,assessment,plan,answers,{...opts,kind:"delayed_review"}),"no fabricated delayed pass");
 const retry=recordAssessment(rec.progress,catalog,lesson,assessment,plan,answers,{...opts,attempt_id:"A2"});ok(retry.result.status==="practice_only"&&retry.progress.attempts.at(-1).kind==="practice","same bank retry practice");ok(retry.progress.mastery[0].evidence_attempt_id==="A1","retry does not overwrite pass");
 const failed=recordAssessment(p,catalog,lesson,assessment,plan,wrong,opts);ok(failed.progress.mastery[0].status==="needs_review","failed evidence");
 const retryFail=recordAssessment(failed.progress,catalog,lesson,assessment,plan,answers,{...opts,attempt_id:"A2"});ok(retryFail.progress.mastery[0].status==="needs_review","memorized retry cannot grant pass");
 const newer=clone(catalog);newer.lessons[0].assessment_version=2;ok(reassessmentNeeds(rec.progress,newer).length===1,"changed assessment needs reassessment");
 const changed=clone(lesson);changed.content_version=2;const changedA=clone(assessment);changedA.content_version=2;const changedP=clone(practice);changedP.content_version=2;ok(scoreAssessment(changed,changedA,plan,answers,{previousAttempts:rec.progress.attempts,practice:changedP}).status==="practice_only","translation/version change not new bank");
 const structured={...assessment.items[0],type:"ordering",choices:["a","b","c"],answer:["b","a","c"]};ok(evaluateItem(structured,["b","a","c"]).correct,"ordering correct");ok(!evaluateItem(structured,["a","b","c"]).correct,"ordering wrong");ok(evaluateItem(structured,["b"]).outcome==="unanswered","partial order");reject(()=>evaluateItem(structured,["a","a","b"]),"duplicate permutation");
 ok(evaluateItem({...structured,type:"match"},["b","a","c"]).correct,"matching ordered slots");
 const open={...assessment.items[0],type:"open_writing",choices:[],answer:[],rubric:["Relevant response"]};ok(evaluateItem(open,true).outcome==="needs_evaluation","open acknowledgement");reject(()=>evaluateItem(open,"I wrote an answer"),"no raw answer for open acknowledgement");
 const a=clone(assessment);a.items[0]=open;const openResponses={...answers,[open.item_id]:true};const pending=run(openResponses,a);ok(pending.status==="needs_evaluation"&&pending.score===null&&!pending.qualifies,"open not scored");const pend=recordAssessment(p,catalog,lesson,a,plan,openResponses,opts);ok(pend.progress.mastery[0].status==="needs_review"&&pend.progress.attempts[0].results[0].score===null,"open no mastery");
 // Two objectives: strong primary must not conceal weak review target.
 const nextPlan=plan.lessons[1],nextObj=plan.objectives[1],l={...lesson,lesson_id:nextPlan.lesson_id,sequence:2,primary_objective_id:nextObj.objective_id,prerequisites:nextPlan.prerequisites,reuses:nextPlan.planned_reuses};
 const c2=clone(catalog);c2.objectives.push(Object.fromEntries(Object.entries(nextObj).filter(([k])=>["objective_id","version","level","kind","can_do","first_lesson_id","prerequisites"].includes(k))));c2.lessons.push(project(l));
 const id={schema_version:1,course_id:"en",lesson_id:l.lesson_id,content_version:1};
 const base=assessment.items[0],primary={...base,item_id:"X",objective_id:nextObj.objective_id,objective_version:nextObj.version,weight:99,stimulus:"Primary fixture"},review={...base,item_id:"Y",objective_id:obj.objective_id,objective_version:obj.version,role:"review",weight:1,stimulus:"Review fixture"};
 const aa={...id,assessment_version:1,pass_percent:85,essential_percent:85,items:[primary,review]},pp={...id,items:[{...primary,item_id:"P",stimulus:"Practice fixture"}]};
 const high=scoreAssessment(l,aa,plan,{X:primary.answer[0],Y:review.choices.find(x=>x!==review.answer[0])},{practice:pp});ok(high.score===99&&!high.qualifies&&high.status==="needs_review","essential objective gate");
 ok(prerequisiteStatus(rec.progress,c2,l.lesson_id).ready===true||l.prerequisites.length===0,"prerequisite evidence");
 // All six views accept a localized label set; no innerHTML, no raw open responses or automatic scores.
 class El{constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.listeners={};this.value="";}append(...x){this.children.push(...x)}replaceChildren(...x){this.children=x}setAttribute(k,v){this.attrs[k]=v}addEventListener(k,f){this.listeners[k]=f}}
 const doc={createElement:t=>new El(t)},container=new El("div"),labels={choose:"Choose",answer:"Answer",undo:"Undo",openNotice:"Needs evaluation",acknowledge:"Completed practice",audio:"Audio",image:"Image"};let value;
 const show=(q,v)=>renderQuestion(doc,container,q,v,x=>value=x,labels);
 let view=show(assessment.items[0],null);view.children[2].children[0].listeners.click();ok(value===assessment.items[0].choices[0],"choice renderer");
 view=show(q,null);view.children[2].value=q.answer[0];view.children[2].listeners.input();ok(value===q.answer[0],"typed renderer");
 view=show(structured,[]);const area=view.children[2];area.children[1].children[1].listeners.click();ok(value[0]==="b","ordering selection");area.children[2].listeners.click();ok(value.length===0,"ordering undo");
 view=show({...structured,type:"match"},["b"]);ok(view.children[2].children[0].children[0].textContent==="b","matching restore");
 for(const type of ["open_speaking","open_writing"]){view=show({...open,type},null);const ack=view.children[4].children[0];ack.checked=true;ack.listeners.change();ok(value===true&&view.children[2].textContent===labels.openNotice,"open acknowledgement "+type)}
 reject(()=>show({...base,media_ref:"../unsafe.mp3"},null),"unsafe media");
 return n;
}
console.log(scoringTests(engine,domain,renderQuestion,plan,lesson,assessment,practice)+" scoring and renderer assertions passed");
