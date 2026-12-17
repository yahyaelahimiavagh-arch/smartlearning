// Generic question view for validated content. Does not score or persist learner answers.
const supported=["choice","short_answer","match","ordering","open_speaking","open_writing"];
export function renderQuestion(doc,container,q,value,onChange,labels){
 if(!supported.includes(q.type))throw Error("Unsupported question");
 const make=(tag,text,cls)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el};
 const wrap=make("div",undefined,"question");wrap.append(make("p",q.instruction));if(!q.media_ref||!/\.(mp3|ogg|wav)$/.test(q.media_ref))wrap.append(make("div",q.stimulus,"stimulus"));
 if(q.media_ref!==null){
  if(!/^([A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(mp3|ogg|wav|webp|png|svg)$/.test(q.media_ref))throw Error("Unsafe media");
  const audio=/\.(mp3|ogg|wav)$/.test(q.media_ref);if(audio)throw Error("Audio not approved in product preview");const media=make("img");
  media.src=labels.mediaBase?new URL(q.media_ref.split("/").at(-1),labels.mediaBase).href:"./"+q.media_ref;if(audio){media.controls=true;media.preload="none";media.setAttribute("aria-label",labels.audio);if(labels.syntheticAudio)wrap.append(make("p",labels.syntheticAudio,"tiny"))}else{media.alt=labels.image;media.loading="lazy"}wrap.append(media);
 }
 if(q.type==="choice"){
  const group=make("div",undefined,"choices");group.setAttribute("role","group");group.setAttribute("aria-label",labels.choose);
  for(const choice of q.choices){const btn=make("button",choice);btn.type="button";btn.setAttribute("aria-pressed",String(choice===value));btn.addEventListener("click",()=>{onChange(choice);for(const el of group.children)el.setAttribute("aria-pressed",String(el===btn))});group.append(btn)}wrap.append(group);
 }else if(q.type==="short_answer"){
  const input=make("input",undefined,"answer");input.type="text";input.maxLength=1000;input.autocomplete="off";input.autocapitalize="off";input.spellcheck=false;input.value=typeof value==="string"?value:"";input.setAttribute("aria-label",labels.answer);input.addEventListener("input",()=>onChange(input.value.trim()));wrap.append(input);
 }else if(q.type==="match"||q.type==="ordering"){
  let selected=Array.isArray(value)?[...value]:[];const area=make("div");const draw=()=>{
   area.replaceChildren();const ordered=make("ol");for(const token of selected){ordered.append(make("li",token))}area.append(ordered);
   const group=make("div",undefined,"choices");for(const token of q.choices.filter(x=>!selected.includes(x))){const btn=make("button",token);btn.type="button";btn.addEventListener("click",()=>{selected.push(token);onChange([...selected]);draw()});group.append(btn)}area.append(group);
   const undo=make("button",labels.undo);undo.type="button";undo.disabled=!selected.length;undo.addEventListener("click",()=>{selected.pop();onChange([...selected]);draw()});area.append(undo);
  };draw();wrap.append(area);
 }else{
  const msg=make("p",labels.openNotice);const rubric=make("ul");for(const criterion of q.rubric)rubric.append(make("li",criterion));
  const label=make("label"),ack=make("input");ack.type="checkbox";ack.checked=value===true;ack.addEventListener("change",()=>onChange(ack.checked?true:null));label.append(ack,make("span",labels.acknowledge));wrap.append(msg,rubric,label);
 }
 container.replaceChildren(wrap);return wrap;
}
