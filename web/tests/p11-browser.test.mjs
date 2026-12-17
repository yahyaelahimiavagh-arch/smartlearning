import {createServer} from "node:http";
import {readFileSync,mkdtempSync,rmSync,existsSync} from "node:fs";
import {spawn,execFileSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {once} from "node:events";

const base=new URL("../delivery-pilot/",import.meta.url);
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
  const m=p.match(new RegExp("^"+prefix+"releases/"+sha+"/([a-zA-Z0-9_-]+[.](js|json|mp3))$"));
  if(!m){res.statusCode=404;res.end();return}
  res.setHeader("Content-Type",m[2]==="js"?"application/javascript; charset=utf-8":m[2]==="mp3"?"audio/mpeg":"application/json; charset=utf-8");res.end(readFileSync(new URL("assets/"+m[1],base)));
 }catch{res.statusCode=404;res.end()}
});
let browser,ws;const profile=mkdtempSync(join(tmpdir(),"sl-browser-"));
try{
 if(!live){server.listen(0,"127.0.0.1");await once(server,"listening")}
 const url=live?"https://elahimiavagh.com"+prefix+"?release="+sha:"http://127.0.0.1:"+server.address().port+prefix;
 let bin;for(const n of ["google-chrome","chromium","chromium-browser"]){try{bin=execFileSync("which",[n],{encoding:"utf8"}).trim();break}catch{}}
 check(bin,"Chrome/Chromium required");
 browser=spawn(bin,["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-background-networking","--no-first-run","--autoplay-policy=no-user-gesture-required","--mute-audio","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
 const active=join(profile,"DevToolsActivePort"),port=await until(()=>existsSync(active)&&Number(readFileSync(active,"utf8").split("\n")[0]),"Chrome debug port");
 const targets=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json(),target=targets.find(t=>t.type==="page");check(target,"Missing browser page");
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true})});
 let seq=0;const pending=new Map();
 ws.addEventListener("message",event=>{const msg=JSON.parse(event.data);if(msg.id&&pending.has(msg.id)){const {resolve,reject}=pending.get(msg.id);pending.delete(msg.id);msg.error?reject(Error(msg.error.message)):resolve(msg.result)}});
 function rpc(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));setTimeout(()=>{if(pending.delete(id))reject(Error("CDP timeout "+method))},12000).unref()})}
 const ev=async expression=>{const r=await rpc("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
 const click=id=>ev("document.getElementById("+JSON.stringify(id)+").click(); true");
 const set=(id,v,event="input")=>ev("(()=>{const el=document.getElementById("+JSON.stringify(id)+");el.value="+JSON.stringify(v)+";el.dispatchEvent(new Event("+JSON.stringify(event)+",{bubbles:true}));return true})()");
 const val=id=>ev("document.getElementById("+JSON.stringify(id)+").value");
 const txt=id=>ev("document.getElementById("+JSON.stringify(id)+").textContent");
 const ready=()=>until(()=>ev("document.documentElement.dataset.ready==='true' && !document.getElementById('copy').disabled"),"learner and IndexedDB ready");
 await rpc("Page.enable");await rpc("Emulation.setDeviceMetricsOverride",{width:360,height:800,deviceScaleFactor:2,mobile:true});await rpc("Page.navigate",{url});await ready();
 check(await ev("document.querySelector('meta[name=smartlearning-release-sha]').content")===sha,"Wrong release");
 const bundle=await ev("fetch(new URL(document.querySelector('script[type=module]').src.replace(/app[.]js$/,'bundle.json'))).then(r=>r.json())");
 let checks=0,clips=0;const verify=(x,m)=>{check(x,m);checks++};
 verify(bundle.bundles.length===20&&bundle.plannedLessonCount===20,"All twenty preview bundles");
 verify(bundle.bundles.every((b,i)=>b.lesson.sequence===i+1),"Contiguous preview bundles");
 const choose=async(day)=>{await set("lesson-select",String(day),"change");await until(()=>ev("document.getElementById('lesson-eyebrow').textContent.endsWith('"+String(day).padStart(2,"0")+"')"),"select day "+day)};
 const languages=["fa","en","tr","ru","zh-Hans"];
 for(const day of bundle.bundles){
  const n=day.lesson.sequence;await choose(n);
  verify(await txt("title")===day.lesson.title,"wrong lesson title "+n);
  verify(await txt("practice-count")==="1/"+day.practice.items.length,"practice reset "+n);
  for(const l of languages){
   await set("locale",l,"change");
   verify(await ev("document.documentElement.lang==="+JSON.stringify(l)+"&&document.documentElement.dir==="+JSON.stringify(l==="fa"?"rtl":"ltr")),"locale "+l);
   const expected=n===1?(l==="fa"?day.content.sections[0].text:bundle.locales[l].sections["0"]):day.localeOverlay[l].sections["0"];
   verify(await ev("document.querySelector('#sections .objective').textContent")==expected,"wrong localized objective "+n+" "+l);
   verify(await ev("document.documentElement.scrollWidth<=window.innerWidth+1"),"mobile overflow "+n+" "+l);
  }
 }
 await set("locale","en","change");
 verify(bundle.mediaPolicy==="human-pending","policy marker");
 const answer=async(selector,q)=>{
  if(q.type==="choice")await ev("Array.from(document.querySelectorAll("+JSON.stringify(selector+" .choices button")+")).find(x=>x.textContent==="+JSON.stringify(q.answer[0])+").click()");
  else if(q.type==="short_answer")await ev("(()=>{const i=document.querySelector("+JSON.stringify(selector+" input")+");i.value="+JSON.stringify(q.answer[0])+";i.dispatchEvent(new Event('input',{bubbles:true}))})()");
  else throw Error("Unexpected question "+q.type);
 };
 const readyDays=new Set([1,2,3,4,15,18]);
 const blockedObjectives=new Set(bundle.bundles.filter(day=>!readyDays.has(day.lesson.sequence)).map(day=>day.lesson.primary_objective_id));
 let skipped=0,blocked=0,openPractice=0,readyExams=0;
 for(const day of bundle.bundles){
  const n=day.lesson.sequence;await choose(n);const pending=!readyDays.has(n);
  verify(await ev("document.getElementById('start').disabled")===pending,"exam readiness "+n);
  verify(await ev("document.getElementById('ai').hidden")===pending,"AI readiness "+n);
  for(const q of day.practice.items){
   if(q.media_ref){verify(await ev("document.querySelectorAll('#practice-item audio,#practice-item input,#practice-item button').length===0"),"no audio or answer controls");verify((await txt("practice-next")).includes("Skip listening"),"skip label");await click("practice-next");skipped++;continue}
   if(q.type.startsWith("open_")){
    verify(await ev("document.querySelectorAll('#practice-item input[type=checkbox]').length===1 && document.querySelectorAll('#practice-item .question li').length>0"),"open practice rubric "+n+" "+q.item_id);
    await ev("document.querySelector('#practice-item input[type=checkbox]').click()");await ev("document.querySelector('#practice-item .question > button.secondary').click()");
    verify(await ev("document.querySelector('#practice-item .feedback').textContent.length>0 && !document.querySelector('#practice-item .feedback').classList.contains('good') && !document.querySelector('#practice-item .feedback').classList.contains('bad')"),"open practice unscored "+n+" "+q.item_id);await click("practice-next");openPractice++;continue;
   }
   await answer("#practice-item",q);await ev("document.querySelector('#practice-item .question > button.secondary').click()");
   verify(await ev("document.querySelector('#practice-item .feedback').classList.contains('good')"),"practice key "+n+" "+q.item_id);await click("practice-next");
  }
  verify(await ev("!document.getElementById('practice-done').hidden"),"practice end "+n);
  if(pending){await ev("document.getElementById('start').dispatchEvent(new Event('click'));document.getElementById('exam-next').dispatchEvent(new Event('click'));document.getElementById('copy').dispatchEvent(new Event('click'));document.getElementById('import-report').dispatchEvent(new Event('click'));true");verify(await ev("document.getElementById('exam').hidden&&document.getElementById('result').hidden&&document.getElementById('prompt').hidden"),"blocked programmatic entry");verify((await txt("exam-intro"))===bundle.locales.en.ui[n<=7?"pendingExam":"pendingSkill"],"explicit pending reason "+n);verify((await txt("media-status"))===bundle.locales.en.ui[n<=7?"mediaPending":"pendingSkill"],"explicit pending media/skill status "+n);blocked++;continue}
  readyExams++;await click("start");verify(await ev("document.getElementById('lesson-select').disabled"),"exam navigation lock");
  for(const q of day.assessment.items){await answer("#exam-item",q);await click("exam-next")}
  await until(()=>ev("!document.getElementById('result').hidden"),"result "+n);
  verify((await txt("score")).includes("100%"),"ready assessment score "+n);verify(await ev("document.querySelectorAll('#review details').length>0 && document.querySelectorAll('#review details[open]').length===0 && document.querySelectorAll('#review .answer-line bdi').length>0"),"compact correct answers");verify((await txt("save-status")).includes("saved"),"assessment saved");await click("back");
 }
 verify(skipped===52&&blocked===14&&readyExams===6,"deferred coverage "+skipped+"/"+blocked+"/"+readyExams);
 verify(openPractice===bundle.bundles.flatMap(d=>d.practice.items).filter(q=>q.type.startsWith("open_")&&!q.media_ref).length&&openPractice>0,"open practice coverage "+openPractice);
 await click("export");const backup=JSON.parse(await until(()=>val("backup"),"export ready results"));
 verify(backup.progress.attempts.length===readyDays.size&&new Set(backup.progress.attempts.map(a=>a.lesson_id)).size===readyDays.size&&backup.progress.attempts.every(a=>readyDays.has(bundle.bundles.find(d=>d.lesson.lesson_id===a.lesson_id)?.lesson.sequence)),"ready-only attempts");
 verify(backup.progress.mastery.every(m=>!blockedObjectives.has(m.objective_id))&&backup.progress.attempts.every(a=>a.results.every(x=>!blockedObjectives.has(x.objective_id)))&&backup.progress.reviews.every(x=>!blockedObjectives.has(x.objective_id))&&backup.taught.every(x=>!blockedObjectives.has(x.objective_id)),"no pending skill evidence");
 verify(await ev("document.querySelectorAll('audio').length===0 && performance.getEntriesByType('resource').every(r=>!/[.]mp3(?:$|[?])/.test(r.name))"),"no synthetic media requested");
 if(!live)verify(await ev("fetch(new URL('c5p01.mp3',document.querySelector('script[type=module]').src)).then(r=>r.status===404)"),"no synthetic asset served");
 await choose(5);await set("locale","fa","change");verify(await ev("document.getElementById('start').disabled && document.querySelectorAll('audio').length===0"),"language change cannot unlock");
 await choose(1);verify(await ev("document.getElementById('previous-lesson').disabled"),"first lesson boundary");await click("next-lesson");verify((await txt("lesson-eyebrow")).endsWith("02"),"next lesson");
 await click("previous-lesson");verify((await txt("lesson-eyebrow")).endsWith("01"),"previous lesson");
 await choose(bundle.bundles.length);verify(await ev("document.getElementById('next-lesson').disabled"),"last lesson boundary");verify((await txt("available-lessons")).includes("20"),"planned versus available");
 const origin=await ev("performance.timeOrigin");await rpc("Page.reload",{ignoreCache:true});await until(()=>ev("performance.timeOrigin>"+origin+" && document.documentElement.dataset.ready==='true'"),"resume after reload");
 verify((await txt("lesson-eyebrow")).endsWith(String(bundle.bundles.length).padStart(2,"0")),"resume saved lesson");await choose(7);verify(await ev("document.getElementById('start').disabled && document.querySelectorAll('audio').length===0"),"resume pending exam stays locked");
 await choose(1);await click("start");verify(await ev("document.getElementById('previous-lesson').disabled && document.getElementById('next-lesson').disabled"),"navigation locked during exam");
 await click("exam-cancel");verify(await ev("!document.getElementById('next-lesson').disabled"),"navigation restored after cancellation");
 await ev("localStorage.setItem('smartlearning.en.lastOpenedLesson','not-a-known-lesson');true");
 const origin2=await ev("performance.timeOrigin");await rpc("Page.reload",{ignoreCache:true});await until(()=>ev("performance.timeOrigin>"+origin2+" && document.documentElement.dataset.ready==='true'"),"invalid preference fallback");
 verify((await txt("lesson-eyebrow")).endsWith("01"),"unknown saved lesson falls back");
 await set("locale","en","change");await click("start");const first=bundle.bundles[0].assessment.items[0];for(const [i,q] of bundle.bundles[0].assessment.items.entries()){if(i===0){const wrong=q.choices.find(x=>x!==q.answer[0]);await answer("#exam-item",{...q,answer:[wrong]})}else await answer("#exam-item",q);await click("exam-next")}await until(()=>ev("!document.getElementById('result').hidden"),"wrong-answer result");verify(await ev("document.querySelectorAll('#review details[open]').length===1&&document.querySelector('#review details[open] .answer-line.good bdi').textContent==="+JSON.stringify(first.answer[0])),"mistakes open with correct answer");verify(await ev("document.querySelector('#review details[open] .answer-line.bad bdi').textContent!==document.querySelector('#review details[open] .answer-line.good bdi').textContent"),"separate user response");
 console.log("P11_PRODUCT_PREVIEW_OK "+(live?"live":"fixture")+" sha="+sha+" checks="+checks+" lessons="+bundle.bundles.length+" locales=5 readyExams="+readyExams+" pendingExams="+blocked+" skippedPractice="+skipped+" openPractice="+openPractice);
}finally{
 if(ws)ws.close();if(browser){browser.kill("SIGTERM");await Promise.race([once(browser,"exit").catch(()=>{}),sleep(2000)])}
 if(server.listening)await new Promise(r=>server.close(r));rmSync(profile,{recursive:true,force:true,maxRetries:3});
}
