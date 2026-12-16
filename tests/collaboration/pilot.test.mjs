// P03-T01: pinned pre-dispatch repository state; all PR/review payloads are synthetic.
import {execFileSync} from "node:child_process";
import * as api from "../../orchestrator/operator.mjs";
function pilot(registry,markdown,base,blob,api){
 let n=0;
 const ok=(v,m)=>{if(!v)throw Error(m);n++};
 const denied=(fn,m)=>{let rejected=false;try{fn()}catch{rejected=true}ok(rejected,m)};
 const task=registry.tasks[6],head="b".repeat(40),digest="d".repeat(64);
 let s=api.operatorSnapshot(registry,markdown,base,blob);
 ok(s.task.task_id==="P03-T01"&&s.state.completed===6,"correct current task");
 function go(action,payload){const r=api.operatorAction(s,action,payload);if(r.changed)s=api.operatorSnapshot(registry,r.markdown,base,blob);return r}
 const first=go("dispatch");ok(first.prompt.includes(task.task_id)&&first.prompt.includes(base),"dispatch identity");
 ok(first.prompt.includes("Do not merge or deploy")&&first.prompt.includes("STOP"),"scope boundary");
 denied(()=>go("dispatch"),"duplicate dispatch");
 ok(go("recover").prompt===first.prompt,"recover identical prompt");
 go("pause");denied(()=>go("recover"),"pause blocks prompt");go("resume");
 const pr={number:99,state:"open",baseRef:"main",baseRepo:"yahyaelahimiavagh-arch/smartlearning",headRepo:"yahyaelahimiavagh-arch/smartlearning",head,dispatchBase:base,baseAncestor:true,paths:["tests/collaboration/pilot.test.mjs"]};
 const report={task_id:task.task_id,attempt:1,base_sha:base,head_sha:head,pr_number:99,verdict:"pass",criteria:task.acceptance.map(x=>({id:x.id,status:"pass",evidence:"SYNTHETIC TEST FIXTURE ONLY"})),summary:"Synthetic lifecycle test, not real evidence"};
 denied(()=>go("submit",{report,pr:{...pr,paths:["README.md"]},digest}),"out-of-scope PR");
 denied(()=>go("submit",{report:{...report,head_sha:"c".repeat(40)},pr,digest}),"stale head");
 go("submit",{report,pr,digest});const review=go("review",{pr});
 ok(review.prompt.includes("gemini")&&review.prompt.includes(head),"SHA-bound independent review");
 ok(go("recover",{pr}).prompt===review.prompt,"review recovery");
 const rr={task_id:task.task_id,attempt:1,reviewed_sha:head,reviewer:"gemini",verdict:"pass",criteria:task.acceptance.map(x=>({id:x.id,status:"pass",evidence:"SYNTHETIC TEST FIXTURE ONLY"})),blocking_findings:[],nonblocking_findings:[],out_of_scope_suggestions:[]};
 denied(()=>go("review-report",{report:{...rr,reviewed_sha:"c".repeat(40)},pr,digest}),"stale review");
 go("review-report",{report:rr,pr,digest});
 ok(s.state.completed===6&&s.op.stage==="REVIEW_SUBMITTED","report never advances completion");
 denied(()=>go("dispatch"),"next task remains locked");
 return n;
}
const base="446f2b47dc5f5b548a75cec36d230884d0313d44";
const read=path=>execFileSync("git",["show",base+":"+path],{encoding:"utf8"});
const blob=execFileSync("git",["rev-parse",base+":PROJECT_STATE.md"],{encoding:"utf8"}).trim();
console.log(pilot(JSON.parse(read("governance/TASKS.json")),read("PROJECT_STATE.md"),base,blob,api)+" collaboration assertions passed");
