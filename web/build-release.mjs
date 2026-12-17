import {readFileSync,writeFileSync,mkdirSync,readdirSync} from "node:fs";
import {createHash} from "node:crypto";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8");
const names={"content-contracts.js":"validators/content-contracts.mjs","domain.js":"learning-core/domain.mjs","scoring.js":"learning-core/scoring.mjs","memory.js":"learning-core/memory.mjs","local-store.js":"learning-core/local-store.mjs","question-renderer.js":"web/question-renderer.mjs","app.js":"web/learner-app.mjs"};
function assemble(read,hash,byteLength){
 const assets={};
 for(const [name,path] of Object.entries(names))assets[name]=read(path).replaceAll("../validators/content-contracts.mjs","./content-contracts.js").replaceAll("./domain.mjs","./domain.js").replaceAll("./scoring.mjs","./scoring.js");
 const plan=JSON.parse(read("curriculum/en/pre-a1.sequence.v1.json")),bundle={},locales={};
 for(const k of ["lesson","content","practice","assessment","prompts"])bundle[k]=JSON.parse(read("courses/en/pre-a1/001/"+k+".json"));
 for(const k of ["fa","en","tr","ru","zh-Hans"])locales[k]=JSON.parse(read("web/locales/"+k+".json"));
 const questionKeys=JSON.parse(read("web/locales/question-keys.json"));
 const projection={course_id:plan.course_id,level:plan.level,lessons:[plan.lessons[0]],objectives:[plan.objectives[0]]};
 const omit=(o,fields)=>Object.fromEntries(Object.entries(o).filter(([k])=>!fields.includes(k)));
 const catalog={schema_version:1,course:{course_id:"en",title:"English",content_version:1,levels:["Pre-A1"]},lessons:[omit(bundle.lesson,["schema_version","title","estimated_minutes"])],objectives:[omit(plan.objectives[0],["parent_outcome_id","error_codes","assessment_evidence"])]};
 assets["bundle.json"]=JSON.stringify({bundle,plan:projection,catalog,locales,questionKeys})+"\n";
 const entries=Object.keys(assets).sort(),manifest=entries.map(name=>hash(assets[name])+"\t"+byteLength(assets[name])+"\t"+name).join("\n")+"\n";
 const index=read("web/release.template.html").replace("__ASSETS_HASH__",hash(manifest));
 if(entries.length>128||entries.some(n=>byteLength(assets[n])>1048576)||entries.reduce((s,n)=>s+byteLength(assets[n]),0)>16777216||byteLength(index)>262144)throw Error("Release bounds");
 return {assets,manifest,index};
}
const hash=x=>createHash("sha256").update(x,"utf8").digest("hex");
const {assets,manifest,index}=assemble(read,hash,Buffer.byteLength);
const base=new URL("web/delivery-pilot/",root),dir=new URL("assets/",base),check=process.argv.includes("--check");
if(!check)mkdirSync(dir,{recursive:true});
for(const [path,content] of Object.entries({"index.html":index,"assets-manifest.tsv":manifest,...Object.fromEntries(Object.entries(assets).map(([n,v])=>["assets/"+n,v]))})){
 const file=new URL(path,base);
 if(check){if(readFileSync(file,"utf8")!==content)throw Error("Generated asset mismatch: "+path)}
 else writeFileSync(file,content);
}
if(readdirSync(dir).sort().join()!==Object.keys(assets).sort().join())throw Error("Unexpected generated assets");
console.log("Versioned release: "+Object.keys(assets).length+" assets, manifest "+hash(manifest));
