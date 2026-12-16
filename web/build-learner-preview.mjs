import {readFileSync,writeFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const plan=JSON.parse(read("curriculum/en/pre-a1.sequence.v1.json")),bundle={};
for(const k of ["lesson","content","practice","assessment","prompts"])bundle[k]=JSON.parse(read("courses/en/pre-a1/001/"+k+".json"));
const projection={course_id:plan.course_id,level:plan.level,lessons:[plan.lessons[0]],objectives:[plan.objectives[0]]};
const html=read("web/learner-preview.template.html").replace("__BUNDLE_JSON__",()=>JSON.stringify({bundle,plan:projection}).replace(/</g,"\\u003c")).replace("__VALIDATOR_SOURCE__",()=>read("validators/content-contracts.mjs").replace(/^export /gm,""));
if(Buffer.byteLength(html)>65536)throw Error("Pilot artifact exceeds deployment limit");
const target=new URL("./delivery-pilot/index.html",import.meta.url);
if(process.argv.includes("--check")){if(readFileSync(target,"utf8")!==html)throw Error("Generated preview differs");console.log("Preview build matches");}
else writeFileSync(target,html);
