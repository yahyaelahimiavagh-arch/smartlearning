// Bounded LZSS for the existing 64 KiB single-file deployment artifact.
// UTF-8 bytes, 16-bit backward offset, length 4..259, base64 transport.
const ALPHABET="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function packJSON(text){
 const input=encodeURIComponent(text).replace(/%([0-9A-F]{2})/g,(_,h)=>String.fromCharCode(parseInt(h,16)));
 const out=[],heads=new Map();let i=0;
 function remember(pos){if(pos+3>=input.length)return;const key=input.slice(pos,pos+4),a=heads.get(key)||[];a.push(pos);if(a.length>32)a.shift();heads.set(key,a)}
 while(i<input.length){const flags=out.length;out.push(0);for(let bit=0;bit<8&&i<input.length;bit++){
 let best=0,offset=0;const candidates=heads.get(input.slice(i,i+4))||[];
 for(let k=candidates.length-1;k>=0;k--){const pos=candidates[k],dist=i-pos;if(dist>65535||dist<1)continue;let len=0;while(len<259&&i+len<input.length&&input.charCodeAt(pos+len)===input.charCodeAt(i+len))len++;if(len>best){best=len;offset=dist}if(best===259)break}
 if(best>=4){out[flags]|=1<<bit;out.push(offset>>8,offset&255,best-4);for(let j=0;j<best;j++)remember(i+j);i+=best}else{out.push(input.charCodeAt(i));remember(i++);}
 }}
 let result="";for(let j=0;j<out.length;j+=3){const a=out[j],b=out[j+1]||0,c=out[j+2]||0;result+=ALPHABET[a>>2]+ALPHABET[((a&3)<<4)|(b>>4)]+(j+1<out.length?ALPHABET[((b&15)<<2)|(c>>6)]:"=")+(j+2<out.length?ALPHABET[c&63]:"=")}
 return result;
}
export function unpackJSON(encoded){
 if(typeof encoded!=="string"||encoded.length>65536||encoded.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded))throw Error("Invalid packed data");
 const bytes=[];for(let i=0;i<encoded.length;i+=4){const a=ALPHABET.indexOf(encoded[i]),b=ALPHABET.indexOf(encoded[i+1]),c=ALPHABET.indexOf(encoded[i+2]),d=ALPHABET.indexOf(encoded[i+3]);if(a<0||b<0)throw Error("Invalid base64");bytes.push((a<<2)|(b>>4));if(c>=0)bytes.push(((b&15)<<4)|(c>>2));if(d>=0&&c>=0)bytes.push(((c&3)<<6)|d)}
 const out=[];let i=0;while(i<bytes.length){const flags=bytes[i++];for(let bit=0;bit<8&&i<bytes.length;bit++){if(flags&(1<<bit)){if(i+2>=bytes.length)throw Error("Truncated packed data");const distance=(bytes[i++]<<8)|bytes[i++],len=bytes[i++]+4;if(!distance||distance>out.length)throw Error("Invalid back reference");for(let j=0;j<len;j++)out.push(out[out.length-distance]);}else out.push(bytes[i++]);if(out.length>300000)throw Error("Decoded size limit");}}
 return decodeURIComponent(out.map(x=>"%"+x.toString(16).padStart(2,"0")).join(""));
}
