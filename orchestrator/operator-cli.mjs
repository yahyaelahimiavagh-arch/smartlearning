#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { operatorSnapshot, operatorAction } from "./operator.mjs";

const repo="yahyaelahimiavagh-arch/smartlearning",root="repos/"+repo;
function gh(args,input){
 return JSON.parse(execFileSync("gh",args,{input,encoding:"utf8",maxBuffer:12*1024*1024,timeout:30000,stdio:["pipe","pipe","pipe"]}));
}
function api(path){return gh(["api",path])}
function assert(x,m){if(!x)throw Error(m)}
function mainSha(){const sha=api(root+"/commits/main").sha;assert(/^[a-f0-9]{40}$/.test(sha),"Bad repository SHA");return sha}
function content(path,sha){const f=api(root+"/contents/"+path+"?ref="+sha);assert(f.encoding==="base64"&&typeof f.content==="string","Missing file");return {text:Buffer.from(f.content,"base64").toString("utf8"),blob:f.sha}}
function snapshot(){
 const me=api("user"),r=api(root);assert(me.login===r.owner.login&&r.permissions?.push===true,"Only the authenticated repository owner may operate");
 const sha=mainSha(),reg=content("governance/TASKS.json",sha),state=content("PROJECT_STATE.md",sha);
 return operatorSnapshot(JSON.parse(reg.text),state.text,sha,state.blob);
}
function readPR(number,base,head){
 assert(Number.isInteger(number)&&number>0&&/^[a-f0-9]{40}$/.test(base)&&/^[a-f0-9]{40}$/.test(head),"Invalid PR reference");
 const p=api(root+"/pulls/"+number);
 assert(p.head.sha===head,"PR head changed");
 let files=[];
 for(let page=1;page<=30;page++){const list=api(root+"/pulls/"+number+"/files?per_page=100&page="+page);assert(Array.isArray(list),"Missing diff");files.push(...list);if(list.length<100)break;if(page===30)throw Error("Diff too large");}
 assert(files.length===p.changed_files,"Incomplete PR file list");
 const compare=api(root+"/compare/"+base+"..."+head);
 assert(Array.isArray(compare.files)&&compare.files.length<300,"Comparison scope unavailable or truncated");
 const paths=[...new Set([...files,...compare.files].flatMap(f=>[f.filename,...(f.previous_filename?[f.previous_filename]:[])]))];
 return {number:p.number,state:p.state,baseRef:p.base.ref,baseRepo:p.base.repo.full_name,headRepo:p.head.repo?.full_name,head:p.head.sha,dispatchBase:base,baseAncestor:compare.status==="ahead"&&compare.merge_base_commit?.sha===base,paths};
}
function write(s,result){
 assert(mainSha()===s.sha,"Repository changed; refresh before trying again");
 const body={message:"ops: "+s.task.task_id+" "+result.op.stage+" / "+result.state.status,content:Buffer.from(result.markdown,"utf8").toString("base64"),sha:s.blob,branch:"main"};
 const response=gh(["api","--method","PUT",root+"/contents/PROJECT_STATE.md","--input","-"],JSON.stringify(body));
 assert(/^[a-f0-9]{40}$/.test(response.commit?.sha),"Write result unverified");
 assert(content("PROJECT_STATE.md",response.commit.sha).text===result.markdown,"State read-back mismatch");
}
function reportFrom(path){assert(path,"Report JSON path required");const raw=readFileSync(path,"utf8");assert(Buffer.byteLength(raw,"utf8")<=65536,"Report exceeds 64 KB");return {report:JSON.parse(raw),digest:createHash("sha256").update(raw).digest("hex")}}
function main(){
 const [action,...rest]=process.argv.slice(2),args=rest.filter(a=>!["--copy","--open"].includes(a));assert(action,"Use status, dispatch, recover, pause, resume, submit FILE, review, review-report FILE or revise");
 const s=snapshot();
 if(action==="status"){console.log(JSON.stringify({sha:s.sha,state:s.state,operator:s.op},null,2));return}
 const payload={};
 if(action==="submit"||action==="review-report"){Object.assign(payload,reportFrom(args[0]));}
 if(action==="submit"){assert(s.op,"No active dispatch");payload.pr=readPR(payload.report.pr_number,s.op.base,payload.report.head_sha)}
 if(action==="review"||action==="review-report"||action==="recover"&&s.op?.stage==="REVIEW_REQUESTED"){assert(s.op,"No active dispatch");payload.pr=readPR(s.op.pr,s.op.base,s.op.head)}
 const result=operatorAction(s,action,payload);
 if(result.changed)write(s,result);
 if(result.prompt){
  console.log(result.prompt);
  const role=result.op.stage==="REVIEW_REQUESTED"?s.task.reviewer:s.task.executor;
  const urls={chatgpt:"https://chatgpt.com/",claude:"https://claude.ai/new",gemini:"https://gemini.google.com/app"};
  console.error("Open fresh session: "+urls[role]);
  if(rest.includes("--copy"))try{execFileSync("termux-clipboard-set",{input:result.prompt,timeout:5000})}catch{console.error("Clipboard unavailable. Copy the displayed prompt; do not dispatch again.")}
  if(rest.includes("--open"))try{execFileSync("termux-open-url",[urls[role]],{timeout:5000})}catch{console.error("Open the printed URL manually; use recover, not dispatch.")}
 }else console.log(JSON.stringify({state:result.state,operator:result.op},null,2));
}
try{main()}catch(e){console.error("STOP: "+e.message+"; no additional task is started. Use status/recover to verify any interrupted write.");process.exitCode=1}
