import { readFileSync } from "node:fs";
import { validateRegistry, initialState, progress, transition, validateReview, validateChangedPaths } from "../../orchestrator/task-machine.mjs";
function runTests(r,validateRegistry,initialState,progress,transition,validateReview,validateChangedPaths){
 let count=0;const assert=(x,m)=>{if(!x)throw Error(m);count++},reject=(f,m)=>{let threw=false;try{f()}catch{threw=true}assert(threw,m)};
 const clone=x=>JSON.parse(JSON.stringify(x)),a="a".repeat(40),b="b".repeat(40),c="c".repeat(40);
 assert(validateRegistry(r),"valid registry");let bad=clone(r);bad.tasks[4].order=8;reject(()=>validateRegistry(bad),"out of order");bad=clone(r);bad.tasks[4].depends_on=[];reject(()=>validateRegistry(bad),"dependency");bad=clone(r);bad.tasks[4].allowed_paths=["../other"];reject(()=>validateRegistry(bad),"unsafe scope");bad=clone(r);bad.tasks[4].reviewer=bad.tasks[4].executor;reject(()=>validateRegistry(bad),"self review");
 const report=(task,attempt,head)=>({task_id:task.task_id,attempt,reviewed_sha:head,reviewer:task.reviewer,verdict:"pass",criteria:task.acceptance.map(a=>({id:a.id,status:"pass",evidence:"fixture"})),blocking_findings:[],nonblocking_findings:[],out_of_scope_suggestions:[]});
 const valid=report(r.tasks[4],1,b);assert(validateReview(r.tasks[4],1,b,valid),"valid review");
 reject(()=>validateReview(r.tasks[4],1,c,valid),"stale review");
 reject(()=>validateReview(r.tasks[4],2,b,valid),"stale attempt");
 reject(()=>validateReview(r.tasks[4],1,b,{...valid,criteria:[]}),"missing criteria");
 reject(()=>validateReview(r.tasks[4],1,b,{...valid,blocking_findings:["blocking"]}),"blocking pass");
 reject(()=>validateReview(r.tasks[4],1,b,{...valid,criteria:valid.criteria.map(c=>({...c,status:"unverified"}))}),"unverified pass");
 assert(validateChangedPaths(r.tasks[3],["orchestrator/task-machine.mjs","governance/TASKS.json"]),"scope allowed");
 reject(()=>validateChangedPaths(r.tasks[3],["MASTER_PLAN.md"]),"scope denied");
 reject(()=>validateChangedPaths(r.tasks[3],["orchestrator/../MASTER_PLAN.md"]),"traversal denied");
 const hist=r.tasks.slice(0,3).map(t=>({task_id:t.task_id,evidence:"evidence/P00-foundation.md"}));
 let s=initialState(r,hist),i=0;const event=(type,props={})=>({id:`e${++i}`,task_id:r.tasks[s.index].task_id,expected_revision:s.revision,type,...props});const go=(type,props={})=>{s=transition(r,s,event(type,props))};
 assert(progress(r,s).completed===3&&progress(r,s).percentage===7.89,"historical progress");
 reject(()=>transition(r,s,event("dispatch",{task_id:r.tasks[4].task_id,base:a})),"skip");
 reject(()=>transition(r,s,event("complete",{verified:true,evidence:"fake"})),"premature completion");
 const d=event("dispatch",{base:a});s=transition(r,s,d);assert(transition(r,s,d)===s,"duplicate idempotency");reject(()=>transition(r,s,{...d,base:b}),"id collision");reject(()=>transition(r,s,event("submit",{expected_revision:0,head:b,evidence:"pr"})),"stale revision");
 go("pause");reject(()=>transition(r,s,event("submit",{head:b,evidence:"pr"})),"paused");go("resume");assert(s.status==="DISPATCHED","resume");
 go("submit",{head:b,evidence:"pr"});reject(()=>transition(r,s,event("validate",{head:c})),"stale head");go("validate",{head:b});reject(()=>transition(r,s,event("validation_pass",{head:b,verified:false,evidence:"tests"})),"unverified");go("validation_pass",{head:b,verified:true,evidence:"tests"});go("merge",{head:b,merge:c,verified:true,evidence:"merge"});
 reject(()=>transition(r,s,event("deploy",{merge:c})),"nonpublishable");go("complete",{merge:c,verified:true,evidence:"merged"});assert(s.index===4&&s.status==="READY","next unlock");
 go("dispatch",{base:a});go("submit",{head:b,evidence:"pr"});go("validate",{head:b});go("validation_pass",{head:b,verified:true,evidence:"checks"});assert(s.status==="REVIEW_READY","review required");reject(()=>transition(r,s,event("merge",{head:b,merge:c,verified:true,evidence:"merge"})),"review bypass");reject(()=>transition(r,s,event("review_submit",{head:b,reviewer:"claude",evidence:"review"})),"wrong reviewer");
 go("review_submit",{head:b,reviewer:"gemini",evidence:"review",report:report(r.tasks[s.index],s.attempt,b)});go("review_pass",{head:b,reviewer:"gemini",verified:true,evidence:"review verified"});go("merge",{head:b,merge:c,verified:true,evidence:"merge"});go("complete",{merge:c,verified:true,evidence:"merged"});assert(s.index===5,"review completion");
 for(let k=0;k<3;k++){go("dispatch",{base:a});go("submit",{head:b,evidence:"pr"});go("validate",{head:b});go("revise",{head:b,evidence:"failed"});}
 assert(s.status==="BLOCKED"&&s.attempt===3,"bounded retry");reject(()=>transition(r,s,event("dispatch",{base:a})),"blocked dispatch");
 s=initialState(r,r.tasks.slice(0,8).map(t=>({task_id:t.task_id,evidence:"test fixture"})));go("dispatch",{base:a});go("submit",{head:b,evidence:"pr"});go("validate",{head:b});go("validation_pass",{head:b,verified:true,evidence:"tests"});go("review_submit",{head:b,reviewer:"gemini",evidence:"review",report:report(r.tasks[s.index],s.attempt,b)});go("review_pass",{head:b,reviewer:"gemini",verified:true,evidence:"review"});go("merge",{head:b,merge:c,verified:true,evidence:"merge"});reject(()=>transition(r,s,event("complete",{merge:c,verified:true,evidence:"merge"})),"deployment required");go("deploy",{merge:c});reject(()=>transition(r,s,event("deployment_pass",{merge:c,healthy:false,verified:true,evidence:"http"})),"failed health");go("deployment_pass",{merge:c,healthy:true,verified:true,evidence:"http"});go("complete",{merge:c,verified:true,evidence:"health"});assert(s.index===9,"deploy completion");
 s=initialState(r,r.tasks.map(t=>({task_id:t.task_id,evidence:"test fixture"})));assert(s.status==="STOPPED"&&progress(r,s).percentage===100,"stop");
 return count;
}
const registry=JSON.parse(readFileSync(new URL("../../governance/TASKS.json", import.meta.url), "utf8"));
console.log(runTests(registry,validateRegistry,initialState,progress,transition,validateReview,validateChangedPaths)+" assertions passed");
