import {readFileSync,writeFileSync} from "node:fs";
import {packJSON,unpackJSON} from "./preview-codec.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const plan=JSON.parse(read("curriculum/en/pre-a1.sequence.v1.json")),bundle={},locales={};
for(const k of ["lesson","content","practice","assessment","prompts"])bundle[k]=JSON.parse(read("courses/en/pre-a1/001/"+k+".json"));
for(const k of ["fa","en","tr","ru","zh-Hans"])locales[k]=JSON.parse(read("web/locales/"+k+".json"));
const questionKeys=JSON.parse(read("web/locales/question-keys.json"));
const projection={course_id:plan.course_id,level:plan.level,lessons:[plan.lessons[0]],objectives:[plan.objectives[0]]};
const data=JSON.stringify({bundle,plan:projection,locales,questionKeys}),packed=packJSON(data);
if(unpackJSON(packed)!==data)throw Error("Preview compression mismatch");
const codec=read("web/preview-codec.mjs").replace(/^export /gm,"");
const decoder=codec.slice(0,codec.indexOf("function packJSON"))+codec.slice(codec.indexOf("function unpackJSON"));
const html=read("web/learner-preview.template.html").replace("__BUNDLE_PACKED__",()=>packed).replace("__VALIDATOR_SOURCE__",()=>read("validators/content-contracts.mjs").replace(/^export /gm,"")).replace("__DECODER_SOURCE__",()=>decoder);
if(Buffer.byteLength(html)>65536)throw Error("Pilot artifact exceeds deployment limit");
const target=new URL("./delivery-pilot/index.html",import.meta.url);
if(process.argv.includes("--check")){if(readFileSync(target,"utf8")!==html)throw Error("Generated preview differs");console.log("Preview build matches");}
else writeFileSync(target,html);
