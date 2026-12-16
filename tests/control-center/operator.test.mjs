import {readFileSync} from "node:fs";
import {operatorSnapshot,operatorAction} from "../../orchestrator/operator.mjs";
function runOperatorTests(registry,operatorSnapshot,operatorAction){
 let count=0;const check=(v,m)=>{if(!v)throw Error(m);count++},reject=(fn,m)=>{let caught=false;try{fn()}catch{caught=true}check(caught,m)};
 const a="a".repeat(40),b="b".repeat(40),c="c".repeat(40),h="d".repeat(64);
 const md='- Overall baseline progress: 6/38 completed\n\n<!-- SL_PUBLIC_STATE {"completed":6,"total":38,"current":"P03-T01","status":"READY"} -->\n';
 let s=operatorSnapshot(registry,md,a,b);
 function go(action,payload){const r=operatorAction(s,action,payload);if(r.changed)s=operatorSnapshot(registry,r.markdown,c,b);return r}
 const start=go("dispatch");check(start.prompt.includes("P03-T01")&&start.prompt.includes(a)&&start.prompt.includes("STOP"),"bounded prompt");check(s.op.attempt===1&&s.state.completed===6,"dispatch does not count completion");reject(()=>go("dispatch"),"duplicate dispatch");const recovered=go("recover");check(!recovered.changed&&recovered.prompt===start.prompt,"recover identical prompt");go("pause");reject(()=>go("dispatch"),"paused dispatch");reject(()=>go("recover"),"paused recovery");go("resume");check(s.op.attempt===1&&s.state.status==="IN_PROGRESS","resume same attempt");
 const rep=()=>({task_id:s.task.task_id,attempt:s.op.attempt,base_sha:s.op.base,head_sha:b,pr_number:10,verdict:"pass",criteria:s.task.acceptance.map(x=>({id:x.id,status:"pass",evidence:"fixture"})),summary:"fixture"});
 const pr=()=>({number:10,state:"open",baseRef:"main",baseRepo:"yahyaelahimiavagh-arch/smartlearning",headRepo:"yahyaelahimiavagh-arch/smartlearning",head:b,dispatchBase:s.op.base,baseAncestor:true,paths:["orchestrator/test.mjs"]});
 reject(()=>go("submit",{report:{...rep(),attempt:2},pr:pr(),digest:h}),"stale attempt");
 reject(()=>go("submit",{report:{...rep(),base_sha:c},pr:pr(),digest:h}),"wrong base");
 reject(()=>go("submit",{report:rep(),pr:{...pr(),head:c},digest:h}),"stale PR head");
 reject(()=>go("submit",{report:rep(),pr:{...pr(),paths:["README.md"]},digest:h}),"out of scope");
 reject(()=>go("submit",{report:rep(),pr:{...pr(),baseAncestor:false},digest:h}),"nonancestor");
 reject(()=>go("submit",{report:rep(),pr:{...pr(),headRepo:"other/repo"},digest:h}),"fork excluded");
 reject(()=>go("submit",{report:rep(),pr:pr(),digest:"bad"}),"digest");
 reject(()=>go("submit",{report:{...rep(),criteria:rep().criteria.map(x=>({...x,status:"unverified"}))},pr:pr(),digest:h}),"unverified pass");
 go("submit",{report:rep(),pr:pr(),digest:h});check(s.op.stage==="SUBMITTED","submission");reject(()=>go("submit",{report:rep(),pr:pr(),digest:h}),"duplicate submission");reject(()=>go("revise"),"no failure");
 const review=go("review",{pr:pr()});check(review.prompt.includes("gemini")&&review.prompt.includes(b),"review prompt pinned");reject(()=>go("review",{pr:pr()}),"duplicate review");
 reject(()=>go("recover",{pr:{...pr(),head:c}}),"stale recovery");check(go("recover",{pr:pr()}).prompt===review.prompt,"review recovery");
 const rr={task_id:s.task.task_id,attempt:1,reviewed_sha:b,reviewer:s.task.reviewer,verdict:"pass",criteria:s.task.acceptance.map(x=>({id:x.id,status:"pass",evidence:"fixture"})),blocking_findings:[],nonblocking_findings:[],out_of_scope_suggestions:[]};
 reject(()=>go("review-report",{report:{...rr,reviewed_sha:c},pr:pr(),digest:h}),"stale review");
 go("review-report",{report:rr,pr:pr(),digest:h});check(s.op.stage==="REVIEW_SUBMITTED"&&s.state.completed===6,"review not automatic completion");reject(()=>go("review-report",{report:rr,pr:pr(),digest:h}),"duplicate review report");
 s=operatorSnapshot(registry,md,a,b);
 for(let i=0;i<3;i++){go("dispatch");go("submit",{report:{...rep(),verdict:"fail"},pr:pr(),digest:h});go("revise");check(s.op.attempt===i+1,"attempt budget")}
 check(s.state.status==="BLOCKED","third failure blocks");reject(()=>go("dispatch"),"blocked");
 reject(()=>operatorSnapshot(registry,md.replace('"total":38','"total":39'),a,b),"denominator mismatch");
 reject(()=>operatorSnapshot(registry,md.replace('"current":"P03-T01"','"current":"P04-T01"'),a,b),"skip locked task");
 reject(()=>operatorSnapshot(registry,md.replace('"status":"READY"','"status":"IN_PROGRESS"'),a,b),"no active record");
 reject(()=>operatorSnapshot(registry,md+md,a,b),"duplicate state");
 return count;
}
const registry=JSON.parse(readFileSync(new URL("../../governance/TASKS.json",import.meta.url),"utf8"));
console.log(runOperatorTests(registry,operatorSnapshot,operatorAction)+" operator assertions passed");
