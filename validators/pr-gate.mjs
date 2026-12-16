import { validateRegistry, validateChangedPaths } from "../orchestrator/task-machine.mjs";
import { operatorSnapshot } from "../orchestrator/operator.mjs";

const SHA=/^[a-f0-9]{40}$/;
const protectedPath=p=>/^(\.github\/|deploy\/|validators\/|orchestrator\/|contracts\/|governance\/)/.test(p)||["AGENTS.md","MASTER_PLAN.md","DECISIONS.md","PROJECT_STATE.md","PROJECT_CONSTITUTION.md"].includes(p);
export function verifyGate({registry,markdown,baseSha,blob,headSha,mergeBase,paths,headRepo,baseRepo,baseRef}){
 validateRegistry(registry);
 const snap=operatorSnapshot(registry,markdown,baseSha,blob),task=snap.task;
 if(baseRepo!=="yahyaelahimiavagh-arch/smartlearning"||headRepo!==baseRepo||baseRef!=="main")throw Error("Unapproved repository or target");
 if(!SHA.test(headSha)||!SHA.test(mergeBase)||!snap.op||snap.op.base!==mergeBase)throw Error("Dispatch ancestry mismatch");
 if(snap.state.status!=="IN_PROGRESS"||!["DISPATCHED","SUBMITTED","REVIEW_REQUESTED","REVIEW_SUBMITTED"].includes(snap.op.stage))throw Error("No eligible active task");
 if(snap.op.head&&snap.op.head!==headSha)throw Error("Stale submitted head");
 if(!Array.isArray(paths)||new Set(paths).size!==paths.length)throw Error("Invalid diff");
 validateChangedPaths(task,paths);
 // Governance and canonical state are managed separately, never by an executor PR.
 if(paths.some(p=>/^(governance\/)/.test(p)||["AGENTS.md","MASTER_PLAN.md","DECISIONS.md","PROJECT_STATE.md","PROJECT_CONSTITUTION.md"].includes(p)))throw Error("Protected governance change");
 // Workflow, validation and deployment changes are high-risk even when in the task scope.
 const sensitive=paths.filter(protectedPath);
 return {task:task.task_id,head:headSha,attempt:snap.op.attempt,sensitive,requiresManagerReview:sensitive.length>0};
}
