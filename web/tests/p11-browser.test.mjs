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
 verify(bundle.bundles.length===7,"Seven bundles");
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
 await set("locale","en","change");await choose(5);
 verify(await ev("document.querySelector('#practice-item audio').src.endsWith('/c5p01.mp3')"),"audio asset location");
 verify(await ev("Array.from(document.querySelectorAll('#practice-item .choices button')).every(x=>x.disabled)"),"initial audio lock");
 // Force an actual failed fetch in the fixture only; don't simulate a successful ended event.
 if(!live){
  await ev("(()=>{const a=document.querySelector('#practice-item audio');a.src=new URL('missing-audio.mp3',a.src).href;a.load();return true})()");
  await until(()=>ev("document.querySelector('#practice-item .feedback').textContent.includes('unavailable')"),"failed media feedback");
  verify(await ev("Array.from(document.querySelectorAll('#practice-item .choices button')).every(x=>x.disabled)"),"audio error fail-closed");
  await choose(6);await choose(5);
 }
 const play=async(selector,q)=>{
  const s=JSON.stringify(selector+" audio");
  verify(await ev("document.querySelector("+s+").src.endsWith("+JSON.stringify("/"+q.media_ref.split("/").at(-1))+")"),"correct immutable audio source "+q.item_id);
  verify(await ev("Array.from(document.querySelectorAll("+JSON.stringify(selector+" .choices button")+")).every(x=>x.disabled)"),"answer not locked "+q.item_id);
  // Actual Chromium decoding and real end-of-playback event, without artificial event dispatch.
  await ev("(async()=>{const a=document.querySelector("+s+");await a.play();return true})()");
  await until(()=>ev("(()=>{const a=document.querySelector("+s+");return a.ended&&Number.isFinite(a.duration)&&a.duration>0&&a.currentTime>=a.duration-0.08})()"),"actual audio ended "+q.item_id,15000);
  verify(await ev("Array.from(document.querySelectorAll("+JSON.stringify(selector+" .choices button")+")).every(x=>!x.disabled)"),"audio answer not unlocked "+q.item_id);clips++;
 };
 const answer=async(selector,q)=>{
  if(q.type==="choice")await ev("Array.from(document.querySelectorAll("+JSON.stringify(selector+" .choices button")+")).find(x=>x.textContent==="+JSON.stringify(q.answer[0])+").click()");
  else if(q.type==="short_answer")await ev("(()=>{const i=document.querySelector("+JSON.stringify(selector+" input")+");i.value="+JSON.stringify(q.answer[0])+";i.dispatchEvent(new Event('input',{bubbles:true}))})()");
  else throw Error("Unexpected question type "+q.type);
 };
 // Every practice and assessment item across all seven lessons, all 58 audio clips.
 for(const day of bundle.bundles){
  const n=day.lesson.sequence;await choose(n);
  for(const q of day.practice.items){
   if(q.media_ref)await play("#practice-item",q);
   await answer("#practice-item",q);
   await ev("document.querySelector('#practice-item .question > button.secondary').click()");
   verify(await ev("document.querySelector('#practice-item .feedback').classList.contains('good')"),"practice key "+n+" "+q.item_id);
   await click("practice-next");
  }
  verify(await ev("!document.getElementById('practice-done').hidden"),"practice complete "+n);
  await click("start");
  verify(await ev("document.getElementById('lesson-select').disabled"),"exam navigation lock "+n);
  for(const q of day.assessment.items){
   if(q.media_ref){
    const before=await txt("exam-count");await click("exam-next");
    verify(await txt("exam-count")===before&& (await txt("exam-status")).includes("Listen"),"no skipped audio "+n+" "+q.item_id);
    await play("#exam-item",q);
   }
   await answer("#exam-item",q);await click("exam-next");
  }
  await until(()=>ev("!document.getElementById('result').hidden"),"result "+n);
  verify((await txt("score")).includes("100%"),"assessment score "+n);
  verify((await txt("save-status")).includes("saved"),"assessment persistence "+n);
  await click("back");verify(await ev("!document.getElementById('lesson-select').disabled"),"navigation unlocked "+n);
 }
 verify(clips===58,"Audio coverage: "+clips);
 await click("export");const backup=JSON.parse(await until(()=>val("backup"),"export seven lessons"));
 verify(backup.progress.attempts.length===7,"Seven distinct attempts");
 verify(new Set(backup.progress.attempts.map(a=>a.lesson_id)).size===7,"Cross-lesson identity");
 verify(backup.progress.mastery.some(m=>m.objective_id==="EN-PREA1-REVIEW-1"&&m.status==="assessed_pass"),"Weekly review evidence");
 console.log("P11_BROWSER_OK "+(live?"live":"fixture")+" sha="+sha+" checks="+checks+" lessons=7 locales=5 audio="+clips);
}finally{
 if(ws)ws.close();if(browser){browser.kill("SIGTERM");await Promise.race([once(browser,"exit").catch(()=>{}),sleep(2000)])}
 if(server.listening)await new Promise(r=>server.close(r));rmSync(profile,{recursive:true,force:true,maxRetries:3});
}
