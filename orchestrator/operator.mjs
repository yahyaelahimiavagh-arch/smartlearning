import { validateRegistry, validateChangedPaths, validateReview } from "./task-machine.mjs";

export function operatorSnapshot(registry,markdown,sha,blob){
 validateRegistry(registry);
 if(!/^[a-f0-9]{40}$/.test(sha)||!/^[a-f0-9]{40}$/.test(blob))throw Error("Invalid repository snapshot");
 const p=[...markdown.matchAll(/<!-- SL_PUBLIC_STATE (\{[^\n]*\}) -->/g)],o=[...markdown.matchAll(/<!-- SL_OPERATOR_STATE (\{[^\n]*\}) -->/g)];
 if(p.length!==1||o.length>1)throw Error("Missing or ambiguous canonical state");
 const state=JSON.parse(p[0][1]);
 if(!Number.isInteger(state.completed)||state.completed<0||state.completed>registry.baseline_count||state.total!==registry.baseline_count||state.current!==(registry.tasks[state.completed]?.task_id??null)||!["READY","IN_PROGRESS","PAUSED","BLOCKED","DEPLOY_PENDING","STOPPED"].includes(state.status)||(state.status==="STOPPED")!==(state.completed===state.total))throw Error("Inconsistent canonical state");
 const task=registry.tasks[state.completed]??null;
 const op=o.length?JSON.parse(o[0][1]):null;
 if(op){
 if(!task||op.task_id!==task.task_id||!Number.isInteger(op.attempt)||op.attempt<0||op.attempt>3||!["READY","DISPATCHED","SUBMITTED","REVIEW_REQUESTED","REVIEW_SUBMITTED","REVISION_READY","BLOCKED"].includes(op.stage))throw Error("Stale operator record");
 if(op.attempt>0&&!/^[a-f0-9]{40}$/.test(op.base))throw Error("Invalid dispatch base");
 if(["SUBMITTED","REVIEW_REQUESTED","REVIEW_SUBMITTED"].includes(op.stage)&&(!/^[a-f0-9]{40}$/.test(op.head)||!Number.isInteger(op.pr)||op.pr<1))throw Error("Invalid submission record");
 if(state.status==="PAUSED"&&!["READY","IN_PROGRESS"].includes(op.pausedFrom))throw Error("Invalid pause record");
 if(state.status==="READY"&&!["READY","REVISION_READY"].includes(op.stage)||state.status==="IN_PROGRESS"&&!["DISPATCHED","SUBMITTED","REVIEW_REQUESTED","REVIEW_SUBMITTED"].includes(op.stage)||state.status==="BLOCKED"&&op.stage!=="BLOCKED")throw Error("State mismatch");
 }else if(["IN_PROGRESS","PAUSED","BLOCKED"].includes(state.status))throw Error("Active task requires an operator record");
 return {registry,markdown,sha,blob,state,task,op};
}

export function executionReport(task,op,report){
 const keys=["task_id","attempt","base_sha","head_sha","pr_number","verdict","criteria","summary"];
 const fail=m=>{throw Error(m)};
 if(!report||typeof report!=="object"||Array.isArray(report)||Object.keys(report).length!==keys.length||keys.some(k=>!Object.hasOwn(report,k)))fail("Execution report shape");
 if(report.task_id!==task.task_id||report.attempt!==op.attempt||report.base_sha!==op.base||!/^[a-f0-9]{40}$/.test(report.head_sha)||!Number.isInteger(report.pr_number)||report.pr_number<1||!["pass","fail","blocked"].includes(report.verdict))fail("Wrong task, attempt or commit");
 if(typeof report.summary!=="string"||!report.summary.trim()||report.summary.length>1500||!Array.isArray(report.criteria)||report.criteria.length!==task.acceptance.length)fail("Missing evidence");
 const seen=new Set();
 for(const c of report.criteria){if(!c||Object.keys(c).length!==3||!task.acceptance.some(a=>a.id===c.id)||seen.has(c.id)||!["pass","fail","unverified"].includes(c.status)||typeof c.evidence!=="string"||!c.evidence.trim()||c.evidence.length>2000)fail("Invalid criterion");seen.add(c.id)}
 if(report.verdict==="pass"&&report.criteria.some(c=>c.status!=="pass"))fail("Unverified pass");
 return true;
}

export function verifyOperatorPR(task,op,report,pr){
 if(!pr||pr.number!==report.pr_number||pr.state!=="open"||pr.baseRef!=="main"||pr.baseRepo!=="yahyaelahimiavagh-arch/smartlearning"||pr.headRepo!=="yahyaelahimiavagh-arch/smartlearning"||pr.head!==report.head_sha||pr.dispatchBase!==op.base||pr.baseAncestor!==true)throw Error("PR or dispatch SHA mismatch");
 validateChangedPaths(task,pr.paths);
 return true;
}

export function operatorPrompt(task,op,kind){
 const reviewer=kind==="review";
 const role=reviewer?task.reviewer:task.executor;
 if(!role)throw Error("No reviewer assigned");
 const schema=reviewer?{task_id:task.task_id,attempt:op.attempt,reviewed_sha:op.head,reviewer:role,verdict:"pass|fail|blocked",criteria:task.acceptance.map(a=>({id:a.id,status:"pass|fail|unverified",evidence:"actual evidence"})),blocking_findings:[],nonblocking_findings:[],out_of_scope_suggestions:[]}:{task_id:task.task_id,attempt:op.attempt,base_sha:op.base,head_sha:"actual PR head SHA",pr_number:"actual PR number",verdict:"pass|fail|blocked",criteria:task.acceptance.map(a=>({id:a.id,status:"pass|fail|unverified",evidence:"actual evidence"})),summary:"concise factual result"};
 return ["SmartLearning — bounded "+kind+" contract","Repository: https://github.com/yahyaelahimiavagh-arch/smartlearning","Plan version: 1.0; read AGENTS.md and DECISIONS.md. Task: "+task.task_id+" (global "+task.order+")","Role: "+role+"; attempt "+op.attempt+" of 3","Dispatch base SHA: "+op.base,...(reviewer?["Review ONLY PR #"+op.pr+" at head "+op.head+"; read-only review; do not modify code."]:["Implement only this task in a branch and PR based on the dispatch SHA. Do not merge or deploy."]),"Objective: "+task.objective,"Allowed paths: "+task.allowed_paths.join(", "),"Deliverables: "+task.expected_deliverables.join("; "),"Acceptance criteria:",...task.acceptance.map(a=>a.id+": "+a.evidence),"Use actual evidence, not claims. Do not reveal credentials or private data. No extra tasks, research loops, or scope changes. No fabricated checks. If blocked report the limitation. Return only the JSON report (replace all placeholders and enum examples). STOP.",JSON.stringify(schema,null,2)].join("\n");
}

export function operatorAction(s,action,payload={}){
 const task=s.task;const fail=m=>{throw Error(m)},req=(x,m)=>{if(!x)fail(m)};
 req(task&&s.state.status!=="STOPPED","No eligible task");
 const state={...s.state},op=s.op?{...s.op}:{task_id:task.task_id,attempt:0,stage:"READY",base:null,head:null,pr:null,reportDigest:null,reviewDigest:null,pausedFrom:null};
 const stage=(...x)=>req(x.includes(op.stage),"Invalid stage");
 const status=(...x)=>req(x.includes(state.status),"Task is not eligible");
 let prompt=null,changed=true;
 switch(action){
 case "dispatch":
  status("READY");stage("READY","REVISION_READY");req(op.attempt<3,"Retry exhausted");
  Object.assign(op,{attempt:op.attempt+1,stage:"DISPATCHED",base:s.sha,head:null,pr:null,reportDigest:null,reviewDigest:null,verdict:null,reviewVerdict:null,pausedFrom:null});
  state.status="IN_PROGRESS";prompt=operatorPrompt(task,op,"execution");break;
 case "recover":
  status("IN_PROGRESS");stage("DISPATCHED","REVIEW_REQUESTED");
  if(op.stage==="REVIEW_REQUESTED")verifyOperatorPR(task,op,{pr_number:op.pr,head_sha:op.head},payload.pr);
  changed=false;prompt=operatorPrompt(task,op,op.stage==="DISPATCHED"?"execution":"review");break;
 case "pause":
  status("READY","IN_PROGRESS");op.pausedFrom=state.status;state.status="PAUSED";break;
 case "resume":
  status("PAUSED");req(["READY","IN_PROGRESS"].includes(op.pausedFrom),"Invalid resume");state.status=op.pausedFrom;op.pausedFrom=null;break;
 case "submit":
  status("IN_PROGRESS");stage("DISPATCHED");executionReport(task,op,payload.report);
  verifyOperatorPR(task,op,payload.report,payload.pr);req(/^[a-f0-9]{64}$/.test(payload.digest),"Missing report digest");
  Object.assign(op,{head:payload.report.head_sha,pr:payload.report.pr_number,reportDigest:payload.digest,verdict:payload.report.verdict,stage:payload.report.verdict==="blocked"?"BLOCKED":"SUBMITTED"});
  if(op.stage==="BLOCKED")state.status="BLOCKED";break;
 case "review":
  status("IN_PROGRESS");stage("SUBMITTED");req(task.reviewer&&op.verdict==="pass","No eligible review");verifyOperatorPR(task,op,{pr_number:op.pr,head_sha:op.head},payload.pr);
  op.stage="REVIEW_REQUESTED";prompt=operatorPrompt(task,op,"review");break;
 case "review-report":
  status("IN_PROGRESS");stage("REVIEW_REQUESTED");verifyOperatorPR(task,op,{pr_number:op.pr,head_sha:op.head},payload.pr);
  validateReview(task,op.attempt,op.head,payload.report);req(/^[a-f0-9]{64}$/.test(payload.digest),"Missing review digest");
  Object.assign(op,{reviewDigest:payload.digest,reviewVerdict:payload.report.verdict,stage:payload.report.verdict==="blocked"?"BLOCKED":"REVIEW_SUBMITTED"});
  if(op.stage==="BLOCKED")state.status="BLOCKED";break;
 case "revise":
  status("IN_PROGRESS");stage("SUBMITTED","REVIEW_SUBMITTED");req(op.verdict==="fail"||op.reviewVerdict==="fail","No documented failure");
  if(op.attempt===3){op.stage="BLOCKED";state.status="BLOCKED"}else{op.stage="REVISION_READY";state.status="READY"}break;
 default:fail("Unknown action");
 }
 if(!changed)return {changed:false,prompt,state,op,markdown:s.markdown};
 const pct=Math.floor(10000*state.completed/state.total)/100;
 const text="- Overall baseline progress: "+state.completed+"/"+state.total+" completed = "+pct.toFixed(2)+"% (truncated to 2 decimals). Only "+state.current+" (global task "+task.order+") is "+state.status+"; successors LOCKED.";
 let markdown=s.markdown.replace(/^-\s*Overall baseline progress:.*$/m,text).replace(/<!-- SL_PUBLIC_STATE \{[^\n]*\} -->/,"<!-- SL_PUBLIC_STATE "+JSON.stringify(state)+" -->");
 const marker="<!-- SL_OPERATOR_STATE "+JSON.stringify(op)+" -->";
 markdown=/<!-- SL_OPERATOR_STATE /.test(markdown)?markdown.replace(/<!-- SL_OPERATOR_STATE \{[^\n]*\} -->/,marker):markdown.trimEnd()+"\n\n"+marker+"\n";
 return {changed:true,prompt,state,op,markdown};
}
