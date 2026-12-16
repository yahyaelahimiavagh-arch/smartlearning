import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {verifyGate} from "./pr-gate.mjs";
const git=(args)=>execFileSync("git",args,{encoding:"utf8",maxBuffer:16*1024*1024});
const ev=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,"utf8")),p=ev.pull_request;
if(!p)throw Error("Pull request event required");
const baseSha=p.base.sha,headSha=p.head.sha;
const markdown=git(["show",baseSha+":PROJECT_STATE.md"]);
const registry=JSON.parse(git(["show",baseSha+":governance/TASKS.json"]));
const blob=git(["rev-parse",baseSha+":PROJECT_STATE.md"]).trim();
const mergeBase=git(["merge-base",baseSha,headSha]).trim();
// Disable rename detection: both old and new paths must be in scope.
const paths=git(["diff","--no-renames","--name-only","-z",mergeBase,headSha]).split("\0").filter(Boolean);
const result=verifyGate({registry,markdown,baseSha,blob,headSha,mergeBase,paths,headRepo:p.head.repo.full_name,baseRepo:p.base.repo.full_name,baseRef:p.base.ref});
console.log(JSON.stringify(result,null,2));
if(result.requiresManagerReview)console.log("Sensitive changes require explicit manager inspection; this check alone is not merge authorization.");
