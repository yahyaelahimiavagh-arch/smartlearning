export function validateRegistry(r){
 const check=(v,m)=>{if(!v)throw Error(m)};
 check(r&&r.version==="1.0"&&r.plan_version==="1.0"&&Array.isArray(r.tasks),"registry shape");
 check(r.tasks.length>=30&&r.tasks.length<=50&&r.baseline_count===r.tasks.length,"denominator");
 const ids=new Set(),phases=new Set();
 r.tasks.forEach((t,i)=>{
  check(typeof t.task_id==="string"&&/^P(0[0-9]|1[0-9])-T[0-9]{2}$/.test(t.task_id)&&!ids.has(t.task_id),"task id");
  check(t.order===i+1&&t.phase===t.task_id.slice(0,3),"sequence");
  check(!i||t.phase>=r.tasks[i-1].phase,"phase order");
  check(JSON.stringify(t.depends_on)===JSON.stringify(i?[r.tasks[i-1].task_id]:[]),"dependency");
  check([t.title,t.objective].every(x=>typeof x==="string"&&x.trim()),"objective");
  check(["chatgpt","claude","gemini"].includes(t.executor)&&(t.reviewer===null||(["chatgpt","claude","gemini"].includes(t.reviewer)&&t.reviewer!==t.executor)),"roles");
  check(Array.isArray(t.allowed_paths)&&t.allowed_paths.length&&t.allowed_paths.every(p=>typeof p==="string"&&p.trim()===p&&!p.startsWith("/")&&!p.includes("..")&&!p.includes("\\")&&!p.includes("*")),"scope");
  check(Array.isArray(t.expected_deliverables)&&t.expected_deliverables.length&&t.expected_deliverables.every(x=>typeof x==="string"&&x.trim()),"deliverables");
  check(Array.isArray(t.acceptance)&&t.acceptance.length&&t.acceptance.every((a,j)=>a.id===`AC${j+1}`&&typeof a.evidence==="string"&&a.evidence.trim()),"criteria");
  check(t.max_revisions===2&&t.review_rounds_per_attempt===(t.reviewer?1:0)&&t.weight===1&&typeof t.publishable==="boolean"&&t.base_commit==="resolved_at_dispatch"&&t.scope_change_requires_owner===true&&t.routine_release_requires_owner===false&&t.on_failure==="BLOCKED","policy");
  ids.add(t.task_id);phases.add(t.phase);
 });
 check(phases.size===20&&r.tasks[0].task_id==="P00-T01"&&r.tasks[1].task_id==="P00-T02"&&r.tasks[2].task_id==="P00-T03","phase coverage/history");
 return true;
}

export function initialState(r,accepted=[]){
 validateRegistry(r);
 if(!Array.isArray(accepted)||accepted.some((a,i)=>a.task_id!==r.tasks[i]?.task_id||typeof a.evidence!=="string"||!a.evidence.trim()))throw Error("historical evidence");
 return {version:r.version,baseline:JSON.stringify(r),revision:0,index:accepted.length,status:accepted.length===r.tasks.length?"STOPPED":"READY",attempt:0,head:null,base:null,merge:null,pausedFrom:null,completed:accepted.map(a=>({...a})),events:{}};
}

export function progress(r,s){
 if(s.baseline!==JSON.stringify(r))throw Error('baseline changed');
 const total=r.baseline_count,completed=s.completed.length;
 return {completed,total,percentage:completed===total?100:Math.min(99.99,Math.floor(10000*completed/total)/100),current:s.index<total?r.tasks[s.index].task_id:null};
}

export function validateReview(task,attempt,head,report){
 const fail=m=>{throw Error(m)};
 if(!report||typeof report!=="object"||Array.isArray(report))fail("review object");
 const keys=["task_id","attempt","reviewed_sha","reviewer","verdict","criteria","blocking_findings","nonblocking_findings","out_of_scope_suggestions"];
 if(Object.keys(report).length!==keys.length||keys.some(k=>!Object.prototype.hasOwnProperty.call(report,k)))fail("review shape");
 if(!task.reviewer||report.task_id!==task.task_id||report.attempt!==attempt||report.reviewed_sha!==head||!/^[a-f0-9]{40}$/.test(head)||report.reviewer!==task.reviewer)fail("stale or incorrect review");
 if(!["pass","fail","blocked"].includes(report.verdict)||!Array.isArray(report.criteria)||report.criteria.length!==task.acceptance.length)fail("review criteria");
 const ids=new Set();for(const c of report.criteria){if(!c||Object.keys(c).length!==3||!task.acceptance.some(a=>a.id===c.id)||ids.has(c.id)||!["pass","fail","unverified"].includes(c.status)||typeof c.evidence!=="string"||!c.evidence.trim())fail("invalid criterion");ids.add(c.id)}
 for(const k of ["blocking_findings","nonblocking_findings","out_of_scope_suggestions"]){if(!Array.isArray(report[k])||report[k].some(x=>typeof x!=="string"||!x.trim()))fail("review findings")}
 if(report.verdict==="pass"&&(report.blocking_findings.length||report.criteria.some(c=>c.status!=="pass")))fail("unverified pass");
 return true;
}

export function validateChangedPaths(task,paths){
 if(!Array.isArray(paths)||!paths.length)throw Error("empty diff");
 for(const p of paths){if(typeof p!=="string"||!p||p.startsWith("/")||p.includes("\\")||p.split("/").some(x=>!x||x==="."||x==="..")||!task.allowed_paths.some(a=>a.endsWith("/")?p.startsWith(a):p===a))throw Error("out-of-scope path")}
 return true;
}

export function transition(r,s,e){
 const fail=m=>{throw Error(m)},sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x),evidence=x=>typeof x==="string"&&x.trim().length>0;
 if(s.baseline!==JSON.stringify(r))fail("baseline changed");
 if(!e||typeof e.id!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(e.id)||["__proto__","constructor","prototype"].includes(e.id))fail("event id");
 if(Object.prototype.hasOwnProperty.call(s.events,e.id)){if(s.events[e.id]!==JSON.stringify(e))fail("event id collision");return s}
 if(e.expected_revision!==s.revision)fail("stale revision");
 if(s.status==="STOPPED"||s.index>=r.tasks.length)fail("stopped");
 const t=r.tasks[s.index];
 if(e.task_id!==t.task_id)fail("locked or incorrect task");
 const n={...s,completed:s.completed.slice(),events:{...s.events,[e.id]:JSON.stringify(e)},revision:s.revision+1};
 const require=(cond,msg)=>{if(!cond)fail(msg)};
 const status=(...allowed)=>require(allowed.includes(s.status),"invalid transition");
 const head=()=>require(sha(e.head)&&e.head===s.head,"stale head");
 const verified=()=>require(e.verified===true&&evidence(e.evidence),"verified evidence required");
 switch(e.type){
 case "pause": status("READY","DISPATCHED","SUBMITTED","VALIDATING","REVIEW_READY","REVIEW_SUBMITTED","REVISION_READY","ACCEPTED","MERGED","DEPLOYING","DEPLOYED");n.pausedFrom=s.status;n.status="PAUSED";break;
 case "resume":status("PAUSED");n.status=s.pausedFrom;n.pausedFrom=null;break;
 case "block":require(evidence(e.evidence),"block reason");n.status="BLOCKED";break;
 case "dispatch":status("READY","REVISION_READY");require(s.attempt<1+t.max_revisions&&sha(e.base),"attempt/base");n.attempt++;n.base=e.base;n.head=null;n.merge=null;n.reviewVerdict=null;n.status="DISPATCHED";break;
 case "submit":status("DISPATCHED");require(sha(e.head)&&evidence(e.evidence),"submission");n.head=e.head;n.status="SUBMITTED";break;
 case "validate":status("SUBMITTED");head();n.status="VALIDATING";break;
 case "validation_pass":status("VALIDATING");head();verified();n.status=t.reviewer?"REVIEW_READY":"ACCEPTED";break;
 case "review_submit":status("REVIEW_READY");head();require(e.reviewer===t.reviewer&&evidence(e.evidence),"review identity/evidence");validateReview(t,s.attempt,s.head,e.report);n.reviewVerdict=e.report.verdict;n.status="REVIEW_SUBMITTED";break;
 case "review_pass":status("REVIEW_SUBMITTED");head();verified();require(e.reviewer===t.reviewer&&s.reviewVerdict==="pass","reviewer/verdict");n.status="ACCEPTED";break;
 case "revise":status("VALIDATING","REVIEW_SUBMITTED");head();require(evidence(e.evidence),"failure evidence");n.status=s.attempt<1+t.max_revisions?"REVISION_READY":"BLOCKED";break;
 case "merge":status("ACCEPTED");head();verified();require(sha(e.merge),"merge SHA");n.merge=e.merge;n.status="MERGED";break;
 case "deploy":status("MERGED");require(t.publishable&&e.merge===s.merge,"deployment not allowed");n.status="DEPLOYING";break;
 case "deployment_pass":status("DEPLOYING");verified();require(e.merge===s.merge&&e.healthy===true,"deployment health");n.status="DEPLOYED";break;
 case "complete":status(t.publishable?"DEPLOYED":"MERGED");verified();require(e.merge===s.merge,"completion SHA");n.completed.push({task_id:t.task_id,evidence:e.evidence,merge:s.merge});n.index++;n.status=n.index===r.tasks.length?"STOPPED":"READY";n.attempt=0;n.head=null;n.base=null;n.merge=null;n.reviewVerdict=null;break;
 default: fail("unknown event");
 }
 return n;
}
