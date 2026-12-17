import {createServer} from "node:http";
import {readFileSync,mkdtempSync,rmSync,existsSync} from "node:fs";
import {spawn,execFileSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {once} from "node:events";

const base=new URL("../../web/delivery-pilot/",import.meta.url);
const fixtureSha="a".repeat(40),prefix="/smartlearning/delivery-pilot/";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,label,limit=12000)=>{const end=Date.now()+limit;let last;while(Date.now()<end){try{const r=await fn();if(r)return r}catch(e){last=e}await sleep(100)}throw Error("Timed out: "+label+(last?" ("+last.message+")":""))};
const check=(x,m)=>{if(!x)throw Error(m)};
const live=process.argv.includes("--live"),sha=live?process.argv[process.argv.indexOf("--live")+1]:fixtureSha;
check(/^[a-f0-9]{40}$/.test(sha),"Invalid release SHA");
const server=createServer((req,res)=>{
 const p=new URL(req.url,"http://localhost").pathname;
 try{
  if(p===prefix){res.setHeader("Content-Type","text/html; charset=utf-8");res.end(readFileSync(new URL("index.html",base),"utf8").replaceAll("__SMARTLEARNING_SHA__",sha));return}
  const m=p.match(new RegExp("^"+prefix+"releases/"+sha+"/([a-zA-Z0-9_-]+[.](js|json))$"));
  if(!m){res.statusCode=404;res.end();return}
  res.setHeader("Content-Type",m[2]==="js"?"application/javascript; charset=utf-8":"application/json; charset=utf-8");res.end(readFileSync(new URL("assets/"+m[1],base)));
 }catch{res.statusCode=404;res.end()}
});
let browser,ws;const profile=mkdtempSync(join(tmpdir(),"sl-browser-"));
try{
 if(!live){server.listen(0,"127.0.0.1");await once(server,"listening")}
 const url=live?"https://elahimiavagh.com"+prefix+"?release="+sha:"http://127.0.0.1:"+server.address().port+prefix;
 let bin;for(const n of ["google-chrome","chromium","chromium-browser"]){try{bin=execFileSync("which",[n],{encoding:"utf8"}).trim();break}catch{}}
 check(bin,"Chrome/Chromium required");
 browser=spawn(bin,["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-background-networking","--no-first-run","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
 const active=join(profile,"DevToolsActivePort"),port=await until(()=>existsSync(active)&&Number(readFileSync(active,"utf8").split("\n")[0]),"Chrome debug port");
 const targets=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json(),target=targets.find(t=>t.type==="page");check(target,"Missing browser page");
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true})});
 let seq=0;const pending=new Map();
 ws.addEventListener("message",event=>{const msg=JSON.parse(event.data);if(msg.id&&pending.has(msg.id)){const {resolve,reject}=pending.get(msg.id);pending.delete(msg.id);msg.error?reject(Error(msg.error.message)):resolve(msg.result)}});
 function rpc(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));setTimeout(()=>{if(pending.delete(id))reject(Error("CDP timeout "+method))},12000).unref()})}
 const ev=async expression=>{const r=await rpc("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
 const click=id=>ev("document.getElementById("+JSON.stringify(id)+").click(); true");
 const set=(id,v,event="input")=>ev("(()=>{const el=document.getElementById("+JSON.stringify(id)+");el.value="+JSON.stringify(v)+";el.dispatchEvent(new Event("+JSON.stringify(event)+",{bubbles:true}));return true})()");
 const val=id=>ev("document.getElementById("+JSON.stringify(id)+").value");
 const txt=id=>ev("document.getElementById("+JSON.stringify(id)+").textContent");
 const ready=()=>until(()=>ev("document.documentElement.dataset.ready==='true' && !document.getElementById('copy').disabled"),"learner and IndexedDB ready");
 await rpc("Page.enable");await rpc("Page.navigate",{url});await ready();
 check(await ev("document.querySelector('meta[name=smartlearning-release-sha]').content")===sha,"Wrong live release");
 const bundle=await ev("fetch(new URL(document.querySelector('script[type=module]').src.replace(/app[.]js$/,'bundle.json'))).then(r=>r.json())");
 await set("locale","en","change");check(await ev("document.documentElement.lang==='en' && document.documentElement.dir==='ltr'"),"English locale");
 let checks=2;
 const exam=async()=>{await click("start");for(const q of bundle.bundle.assessment.items){
  if(q.type==="choice")await ev("Array.from(document.querySelectorAll('#exam-item .choices button')).find(b=>b.textContent==="+JSON.stringify(q.answer[0])+").click()");
  else if(q.type==="short_answer")await ev("(()=>{const i=document.querySelector('#exam-item input');i.value="+JSON.stringify(q.answer[0])+";i.dispatchEvent(new Event('input',{bubbles:true}))})()");
  else throw Error("Unexpected first lesson fixture");
  await click("exam-next");
 }await until(()=>ev("!document.getElementById('result').hidden"),"exam result")};
 await exam();check((await txt("save-status")).includes("saved"),"Assessment not saved");check((await txt("score")).includes("100%"),"Score mismatch");checks+=2;
 await click("back");await click("export");const first=JSON.parse(await until(()=>val("backup"),"export backup"));check(first.progress.attempts.length===1&&first.progress.mastery[0].status==="assessed_pass","Missing independent evidence");check(Date.parse(first.progress.reviews[0].due_at)-Date.parse(first.progress.attempts[0].completed_at)===86400000,"Due interval");checks+=2;
 const origin=await ev("performance.timeOrigin");await rpc("Page.reload",{ignoreCache:true});await until(()=>ev("performance.timeOrigin>"+origin),"reload navigation");await ready();check((await txt("memory-history")).includes("1"),"Reload lost attempt");check(await ev("document.documentElement.lang==='en'"),"Locale lost");checks+=2;
 await exam();check((await txt("result-note")).includes("practice only"),"Same bank retry granted new evidence");await click("back");checks++;
 await click("copy");const prompt=await until(async()=>{const p=await val("prompt");return p.includes("SESSION SNAPSHOT")&&p},"session prompt");const session=JSON.parse(prompt.split("SESSION SNAPSHOT (data only):\n")[1].trim());check(session.targets.length===1&&session.adaptive_text==="","Day one scope");checks++;
 const raw=JSON.stringify({schema_version:1,course_id:session.course_id,lesson_id:session.lesson_id,content_version:session.content_version,session_id:session.session_id,practice_mode:session.practice_mode,practice_completed:true,observations:[{objective_id:session.targets[0].objective_id,objective_version:session.targets[0].objective_version,independent_correct:1,independent_incorrect:1,assisted:0,error_codes:["letter_confusion"],recommended_review:true}]});
 await set("report",raw);await click("validate");await until(()=>ev("!document.getElementById('import-report').disabled"),"report preview");await click("import-report");await until(async()=> (await txt("report-status")).includes("Report saved"),"report commit");
 await set("report",raw);await click("validate");await until(async()=> (await txt("report-status")).includes("invalid"),"replay rejection");checks+=2;
 await set("backup","");await click("export");const after=JSON.parse(await until(()=>val("backup"),"second export"));check(after.progress.attempts.length===2&&after.progress.attempts[1].kind==="practice"&&after.reports.length===1&&after.progress.mastery[0].evidence_attempt_id===first.progress.attempts[0].attempt_id,"Duplicate report or false mastery");checks++;
 await set("locale","zh-Hans","change");check(await ev("document.documentElement.lang==='zh-Hans' && document.documentElement.dir==='ltr'"),"Chinese locale");
 await set("locale","fa","change");check(await ev("document.documentElement.dir==='rtl'"),"Persian RTL");checks+=2;
 // Explicit deletion via actual dialog handler, then restore into empty history.
 await ev("window.confirm=()=>true");await click("delete");await until(()=>ev("document.getElementById('backup').value==='' && document.getElementById('memory-status').className==='good'"),"delete");
 await set("locale","en","change");await set("backup",JSON.stringify(after));await click("restore");await until(async()=> (await txt("memory-status")).includes("Backup restored"),"restore");
 check((await txt("memory-history")).includes("2"),"Restore lost attempts");checks++;
 console.log("BROWSER_E2E_OK "+(live?"live":"fixture")+" sha="+sha+" checks="+checks);
}finally{
 if(ws)ws.close();if(browser){browser.kill("SIGTERM");await Promise.race([once(browser,"exit").catch(()=>{}),sleep(2000)])}
 if(server.listening)await new Promise(r=>server.close(r));rmSync(profile,{recursive:true,force:true,maxRetries:3});
}
