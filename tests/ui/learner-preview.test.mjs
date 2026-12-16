import {readFileSync} from "node:fs";
const html=readFileSync(new URL("../../web/delivery-pilot/index.html",import.meta.url),"utf8");
function uiTests(html){
 let n=0;const ok=(x,m)=>{if(!x)throw Error(m);n++};
 class El{
  constructor(tag="div"){this.tagName=tag;this.children=[];this.listeners={};this.attrs={};this.hidden=false;this.value="";this.disabled=false;this.textContent="";}
  append(...els){this.children.push(...els)}replaceChildren(...els){this.children=els}
  setAttribute(k,v){this.attrs[k]=v}addEventListener(k,f){this.listeners[k]=f}
  querySelectorAll(){return this.children.flatMap(x=>[...(["input","button"].includes(x.tagName)?[x]:[]),...x.querySelectorAll()])}
  click(){if(!this.disabled)return this.listeners.click?.()}focus(){}select(){}
 }
 const els=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>[x[1],new El()]));
 for(const id of ["fatal","exam","result","practice-next","practice-done","prompt"])els[id].hidden=true;
 els.bundle.textContent=html.match(/<script type="application\/json" id="bundle">([\s\S]*?)<\/script>/)[1];
 const data=JSON.parse(els.bundle.textContent);els.mode.value="practice";
 const doc={getElementById:id=>els[id],createElement:t=>new El(t)};
 const code=html.match(/<script>\n([\s\S]*?)<\/script>/)[1];
 new Function("document","window","crypto","navigator",code)(doc,{scrollTo(){}},{getRandomValues:a=>{a.fill(1);return a}},{clipboard:{writeText:async()=>{}}});
 ok(els.fatal.hidden,"valid initialization");ok(els.sections.children.length===data.bundle.content.sections.length,"sections rendered");ok(els.title.textContent===data.bundle.lesson.title,"title");
 let wrap=els["practice-item"].children[0];wrap.children[2].children[1].click();wrap.children[3].click();ok(wrap.children[4].textContent.includes("درست است"),"practice feedback");ok(!els["practice-next"].hidden,"practice next");els["practice-next"].click();ok(els["practice-count"].textContent==="2/11","advance practice");
 els.start.click();ok(els.reading.hidden&&!els.exam.hidden,"separate exam");els["exam-next"].click();ok(els["exam-status"].textContent.includes("ابتدا"),"required answer");
 for(const [i,q] of data.bundle.assessment.items.entries()){wrap=els["exam-item"].children[0];const control=wrap.children[2];if(q.type==="choice")control.children[q.choices.indexOf(q.answer[0])].click();else{control.value=q.answer[0];control.listeners.input()}ok(!wrap.children.some(x=>x.textContent===q.feedback),"no feedback before submit "+i);els["exam-next"].click()}
 ok(!els.result.hidden&&els.exam.hidden,"result view");ok(els.score.textContent.includes("14 از 14"),"score");ok(els.review.children.length===14,"feedback after submit");els.back.click();ok(!els.reading.hidden&&els.result.hidden,"return");
 els.validate.click();ok(els["report-status"].className==="bad","reject without snapshot");els.copy.click();ok(els.prompt.value.includes("SESSION SNAPSHOT"),"prompt with session");const session=JSON.parse(els.prompt.value.split("SESSION SNAPSHOT (data only):\n")[1].trim());ok(session.targets.length===1&&session.adaptive_text==="","day 1 scope");
 els.report.value=JSON.stringify({schema_version:1,course_id:"en",lesson_id:"EN-PREA1-001",content_version:1,session_id:session.session_id,practice_mode:"practice",practice_completed:true,observations:[{objective_id:"EN-PREA1-LETTERS-1",objective_version:1,independent_correct:2,independent_incorrect:1,assisted:0,error_codes:["letter_confusion"],recommended_review:true}]});els.validate.click();ok(els["report-status"].className==="good","valid preview");els.report.value="{}";els.validate.click();ok(els["report-status"].className==="bad","bad report rejected");
 ok(html.includes('name="smartlearning-delivery-pilot" content="1"')&&html.includes("__SMARTLEARNING_SHA__"),"deployment markers");
 return n;
}
console.log(uiTests(html)+" mock DOM UI assertions passed");
