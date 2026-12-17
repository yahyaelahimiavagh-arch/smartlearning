import {readFileSync,writeFileSync,mkdirSync,readdirSync,unlinkSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {auditBundles} from "../validators/curriculum-auditor.mjs";
import {validateCatalog} from "../learning-core/domain.mjs";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),raw=p=>readFileSync(new URL(p,root));
const names={"content-contracts.js":"validators/content-contracts.mjs","domain.js":"learning-core/domain.mjs","scoring.js":"learning-core/scoring.mjs","memory.js":"learning-core/memory.mjs","local-store.js":"learning-core/local-store.mjs","question-renderer.js":"web/question-renderer.mjs","app.js":"web/learner-app.mjs"};
const hash=x=>createHash("sha256").update(x).digest("hex"),assets={},langs=["fa","en","tr","ru","zh-Hans"],locales={},bundles=[];
for(const [name,path] of Object.entries(names))assets[name]=Buffer.from(read(path).replaceAll("../validators/content-contracts.mjs","./content-contracts.js").replaceAll("./domain.mjs","./domain.js").replaceAll("./scoring.mjs","./scoring.js"));
const plan=JSON.parse(read("curriculum/en/pre-a1.sequence.v1.json"));
for(const k of langs)locales[k]=JSON.parse(read("web/locales/"+k+".json"));
const questionKeys=JSON.parse(read("web/locales/question-keys.json"));
const report=JSON.parse(read("courses/en/pre-a1/audio-source/p11-generated.json"));
if(report.schema_version!==1||report.clips.length!==58||new Set(report.clips.map(x=>x.path)).size!==58)throw Error("Missing verified media report");
const source=JSON.parse(read("courses/en/pre-a1/audio-source/p11-clips.json"));if(report.source_manifest_sha256!==hash(raw("courses/en/pre-a1/audio-source/p11-clips.json"))||source.clips.length!==58||source.clips.filter(x=>x.exchange?.length===2).length!==24||report.clips.filter(x=>x.exchange?.length===2).length!==24)throw Error("Exchange provenance mismatch");
const used=new Set();
const parts=["lesson","content","practice","assessment","prompts"];
let gap=false;
for(let d=1;d<=plan.lessons.length;d++){
 const dir="courses/en/pre-a1/"+String(d).padStart(3,"0")+"/",bundle={};
 const present=[...parts,"locales"].filter(k=>existsSync(new URL(dir+k+".json",root)));if(!present.length){gap=true;continue}if(gap||parts.some(k=>!present.includes(k))||(d!==1&&!present.includes("locales")))throw Error("Partial or non-contiguous lesson "+d);for(const k of parts)bundle[k]=JSON.parse(read(dir+k+".json"));
 if(d!==1){
  const l=JSON.parse(read(dir+"locales.json"));if(l.lesson_id!==bundle.lesson.lesson_id||l.schema_version!==1)throw Error("Invalid locale identity");bundle.localeOverlay=l.locales;
  for(const lang of langs){
   const o=l.locales[lang];if(!o)throw Error("Missing locale");
   for(const [i,s] of bundle.content.sections.entries())if(s.lang==="fa"&&(!o.sections[i]||(lang==="fa"&&o.sections[i]!==s.text)))throw Error("Missing or mismatched section");
   for(const q of [...bundle.practice.items,...bundle.assessment.items])if(!o.items[q.item_id]?.instruction||!o.items[q.item_id]?.feedback||(lang==="fa"&&(o.items[q.item_id].instruction!==q.instruction||o.items[q.item_id].feedback!==q.feedback)))throw Error("Missing or mismatched item");
  }
 }
 for(const q of [...bundle.practice.items,...bundle.assessment.items])if(q.media_ref!==null){
  const name=q.media_ref.split("/").at(-1),path=dir+q.media_ref;if(d>7){if(!/\.(mp3|ogg|wav)$/.test(name))throw Error("New visual media not yet supported");continue;}if(!/^c[567][pa][0-9]{2}[.]mp3$/.test(name)||used.has(path))throw Error("Unsafe or duplicate media");
  const row=report.clips.find(x=>x.path===path),bytes=raw(path);if(!row||row.bytes!==bytes.length||row.sha256!==hash(bytes)||row.duration_seconds<=0||row.duration_seconds>=4)throw Error("Media verification mismatch: "+path);
  used.add(path); // archive verification only: no synthetic media in current delivery
 }
 bundles.push(bundle);
}
if(bundles.length<7||bundles.length>20||used.size!==58)throw Error("Unreferenced media");
const audit=auditBundles(plan,bundles);if(!audit.structural_pass||audit.checked!==bundles.length)throw Error("Pilot audit failed: "+JSON.stringify(audit.issues));
const projection={course_id:plan.course_id,level:plan.level,lessons:plan.lessons.slice(0,bundles.length),objectives:plan.objectives.filter(o=>bundles.some(x=>x.lesson.primary_objective_id===o.objective_id))};
const omit=(o,fields)=>Object.fromEntries(Object.entries(o).filter(([k])=>!fields.includes(k)));
const catalog={schema_version:1,course:{course_id:"en",title:"English",content_version:1,levels:["Pre-A1"]},lessons:bundles.map(b=>omit(b.lesson,["schema_version","title","estimated_minutes"])),objectives:projection.objectives.map(o=>omit(o,["parent_outcome_id","error_codes","assessment_evidence","checkpoint","parent_outcome_ids"]))};
validateCatalog(catalog);
assets["bundle.json"]=Buffer.from(JSON.stringify({bundle:bundles[0],bundles,plan:projection,catalog,locales,questionKeys,mediaPolicy:"human-pending",plannedLessonCount:plan.lessons.length})+"\n");
const entries=Object.keys(assets).sort(),manifest=entries.map(name=>hash(assets[name])+"\t"+assets[name].length+"\t"+name).join("\n")+"\n";
const index=read("web/release.template.html").replace("__ASSETS_HASH__",hash(manifest));
if(entries.length>128||entries.some(n=>assets[n].length>1048576)||entries.reduce((s,n)=>s+assets[n].length,0)>16777216||Buffer.byteLength(index)>262144)throw Error("Release bounds");
const base=new URL("web/delivery-pilot/",root),dir=new URL("assets/",base),check=process.argv.includes("--check");
if(!check){mkdirSync(dir,{recursive:true});for(const n of readdirSync(dir))if(/^c[567][pa][0-9]{2}[.]mp3$/.test(n))unlinkSync(new URL(n,dir));}
for(const [path,content] of Object.entries({"index.html":Buffer.from(index),"assets-manifest.tsv":Buffer.from(manifest),...Object.fromEntries(Object.entries(assets).map(([n,v])=>["assets/"+n,v]))})){
 const file=new URL(path,base);if(check){if(!readFileSync(file).equals(content))throw Error("Generated asset mismatch: "+path)}else writeFileSync(file,content);
}
if(readdirSync(dir).sort().join()!==entries.join())throw Error("Unexpected generated assets");
console.log("Versioned pilot: "+entries.length+" assets, "+bundles.length+" lessons, manifest "+hash(manifest));

// Keep local/Termux build checks dependency-free; protected Actions runs the bounded pilot browser suite.
if(check&&process.env.GITHUB_ACTIONS==="true")execFileSync(process.execPath,[new URL("tests/p11-browser.test.mjs",import.meta.url).pathname],{stdio:"inherit",timeout:300000});
