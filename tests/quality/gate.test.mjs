import {execFileSync} from "node:child_process";
import {verifyGate} from "../../validators/pr-gate.mjs";
function gateTests(registry,markdown,blob,verifyGate){
 let n=0;const ok=(x,m)=>{if(!x)throw Error(m);n++},reject=(f,m)=>{let failed=false;try{f()}catch{failed=true}ok(failed,m)};
 const input={registry,markdown,blob,baseSha:"e4ff334200c261ec78d917aa3bbfe2a76840fd17",headSha:"a".repeat(40),mergeBase:"b50ec6888f5c10485f930e7a73f88528f722af55",paths:["validators/pr-gate.mjs","tests/quality/gate.test.mjs"],headRepo:"yahyaelahimiavagh-arch/smartlearning",baseRepo:"yahyaelahimiavagh-arch/smartlearning",baseRef:"main"};
 const test=(x)=>verifyGate({...input,...x});
 const v=test({});ok(v.task==="P04-T01"&&v.attempt===1,"current task");ok(v.requiresManagerReview&&v.sensitive.length===1,"sensitive scope");ok(!test({paths:["tests/quality/gate.test.mjs"]}).requiresManagerReview,"routine test scope");
 reject(()=>test({headRepo:"someone/fork"}),"fork");reject(()=>test({baseRef:"dev"}),"wrong target");reject(()=>test({headSha:"bad"}),"bad SHA");reject(()=>test({mergeBase:"c".repeat(40)}),"wrong ancestry");
 reject(()=>test({paths:["README.md"]}),"out of scope");reject(()=>test({paths:["validators/../README.md"]}),"traversal");reject(()=>test({paths:["tests/a","tests/a"]}),"duplicate paths");reject(()=>test({paths:[]}),"empty");
 reject(()=>test({markdown:markdown.replace('"status":"IN_PROGRESS"','"status":"BLOCKED"').replace('"stage":"DISPATCHED"','"stage":"BLOCKED"')}),"blocked");
 reject(()=>test({markdown:markdown.replace('"status":"IN_PROGRESS"','"status":"PAUSED"').replace('"pausedFrom":null','"pausedFrom":"IN_PROGRESS"')}),"paused");
 reject(()=>test({markdown:markdown.replace('"head":null','"head":"'+"b".repeat(40)+'"')}),"stale head");
 reject(()=>test({markdown:markdown.replace('"attempt":1','"attempt":4')}),"attempt budget");
 reject(()=>test({markdown:markdown.replace('"current":"P04-T01"','"current":"P04-T02"')}),"skip task");
 return n;
}
const ref="e4ff334200c261ec78d917aa3bbfe2a76840fd17";
const get=path=>execFileSync("git",["show",ref+":"+path],{encoding:"utf8"});
const blob=execFileSync("git",["rev-parse",ref+":PROJECT_STATE.md"],{encoding:"utf8"}).trim();
console.log(gateTests(JSON.parse(get("governance/TASKS.json")),get("PROJECT_STATE.md"),blob,verifyGate)+" quality gate assertions passed");
