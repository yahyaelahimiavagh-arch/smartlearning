import {openLearnerStore} from "../../learning-core/local-store.mjs";
// Minimal event-driven transaction double. Real IndexedDB/browser verification is separate.
export async function storageTests(openLearnerStore){
 let n=0;const ok=(c,m)=>{if(!c)throw Error(m);n++};
 const copy=x=>JSON.parse(JSON.stringify(x)),later=f=>Promise.resolve().then(f);
 let persisted,queue=Promise.resolve(),failWrite=false;
 const db={objectStoreNames:{contains:()=>true},close(){},transaction(name,mode){
  let finish;const prior=queue;queue=new Promise(r=>finish=r);
  let aborted=false,pending,del=false;const tx={error:null,abort(){if(aborted)return;aborted=true;later(()=>{tx.onabort?.();finish()})}};
  const complete=()=>later(()=>{if(aborted)return;if(failWrite&&(pending!==undefined||del)){failWrite=false;tx.error=Error("QuotaExceeded");tx.abort();return}if(mode==="readwrite"){if(del)persisted=undefined;else if(pending!==undefined)persisted=copy(pending)}tx.oncomplete?.();finish()});
  tx.objectStore=()=>({get(){const req={};prior.then(()=>{if(aborted)return;req.result=persisted===undefined?undefined:copy(persisted);req.onsuccess?.();complete()});return req},put(v){pending=copy(v)},delete(){del=true;prior.then(complete)}});
  return tx;
 }};
 const idb={open(){const req={result:db};later(()=>req.onsuccess());return req}};
 const opts={validate:x=>{if(!x||!Array.isArray(x.reports)||new Set(x.reports).size!==x.reports.length)throw Error("Bad state")},initial:()=>({reports:[]})};
 const a=await openLearnerStore(idb,opts),b=await openLearnerStore(idb,opts);
 ok((await a.read()).reports.length===0,"initial empty");
 await a.update(s=>({reports:[...s.reports,"one"]}));ok((await b.read()).reports[0]==="one","read across connections");
 const update=id=>s=>{if(s.reports.includes(id))throw Error("Duplicate");return {reports:[...s.reports,id]}};
 const results=await Promise.allSettled([a.update(update("two")),b.update(update("two"))]);ok(results.filter(r=>r.status==="fulfilled").length===1&&results.filter(r=>r.status==="rejected").length===1,"serialized duplicate reject");
 ok((await a.read()).reports.length===2,"single consumption");
 failWrite=true;let rejected=false;try{await a.update(update("three"))}catch{rejected=true}ok(rejected&&(await b.read()).reports.length===2,"write abort retains previous state");
 rejected=false;try{await a.update(s=>({reports:[...s.reports,"one"]}))}catch{rejected=true}ok(rejected&&(await b.read()).reports.length===2,"invalid transition aborted");
 await b.clear();ok((await a.read()).reports.length===0,"explicit delete");
 a.close();b.close();return n;
}
console.log(await storageTests(openLearnerStore)+" transaction-double assertions passed");
