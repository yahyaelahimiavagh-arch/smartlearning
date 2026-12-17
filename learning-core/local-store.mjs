// Single object-store transaction per update. No cloud transfer, no localStorage fallback.
export function openLearnerStore(indexedDB,{name="smartlearning-en-local",validate,initial}){
 if(!indexedDB||typeof validate!=="function"||typeof initial!=="function")return Promise.reject(Error("Local database unavailable"));
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(name,1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("learner"))db.createObjectStore("learner")};
  request.onerror=()=>reject(request.error||Error("Database open failed"));
  request.onblocked=()=>reject(Error("Database upgrade blocked"));
  request.onsuccess=()=>{
   const db=request.result;
   db.onversionchange=()=>db.close();
   function run(mode,transform){
    return new Promise((done,fail)=>{
     let tx,value,error;
     try{tx=db.transaction("learner",mode)}catch(e){fail(e);return}
     tx.oncomplete=()=>done(value);
     tx.onabort=()=>fail(error||tx.error||Error("Local transaction aborted"));
     tx.onerror=()=>{if(!error)error=tx.error||Error("Local database error")};
     const store=tx.objectStore("learner"),get=store.get("state");
     get.onerror=()=>{error=get.error||Error("Read failed")};
     get.onsuccess=()=>{
      try{
       const current=get.result===undefined?initial():get.result;validate(current);
       const result=transform(current);
       if(result&&typeof result.then==="function")throw Error("Async transform is not allowed");
       if(mode==="readwrite"){
        if(result===undefined)throw Error("Missing update");
        validate(result);store.put(result,"state");
       }
       value=result;
      }catch(e){error=e;try{tx.abort()}catch{}}
     };
    });
   }
   resolve({read:()=>run("readonly",x=>x),update:fn=>run("readwrite",fn),clear:()=>new Promise((done,fail)=>{
    let tx;try{tx=db.transaction("learner","readwrite");tx.oncomplete=()=>done();tx.onabort=()=>fail(tx.error||Error("Delete failed"));tx.onerror=()=>{};tx.objectStore("learner").delete("state")}catch(e){fail(e)}
   }),close:()=>db.close()});
  };
 });
}
