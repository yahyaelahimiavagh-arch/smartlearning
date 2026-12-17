import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync} from "node:fs";
import {baseline,pairs,pathFor,sha256,compose} from "./compose-p11-exchanges.mjs";
const root=new URL("../../../../",import.meta.url),read=p=>readFileSync(new URL(p,root)),report=JSON.parse(read("courses/en/pre-a1/audio-source/p11-generated.json"));
const old=JSON.parse(execFileSync("git",["show",baseline+":courses/en/pre-a1/audio-source/p11-generated.json"],{cwd:root}));const map=new Map(old.clips.map(x=>[x.path,x]));
const get=id=>{const path=pathFor(id),bytes=execFileSync("git",["show",baseline+":"+path],{cwd:root});if(sha256(bytes)!==map.get(path).sha256)throw Error("Baseline hash "+id);return bytes};
const staged=[];for(const [id,reply] of Object.entries(pairs)){const path=pathFor(id),a=compose(get(id),get(reply)),row=report.clips.find(x=>x.path===path);if(a.sha256!==row.sha256||a.bytes.length!==row.bytes)throw Error("Reproduction mismatch "+id);staged.push([path,a.bytes]);}
for(const [path,bytes] of staged)writeFileSync(new URL(path,root),bytes);console.log("P11_EXCHANGES_REPRODUCED "+staged.length);
