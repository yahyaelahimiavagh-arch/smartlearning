// P11 two-turn greeting composition from the pinned original synthetic recordings.
// No network or external dependencies in the byte-level helper.
export const baseline="e8b841e613f7dfe4b09e962fa85eb813d1fea42e";
export const pairs={
 c6p01:"c6p03",c6p02:"c6p05",c6p03:"c6p06",c6p04:"c6p01",c6p05:"c6p02",c6p06:"c6p04",
 c6a01:"c6a04",c6a02:"c6a03",c6a03:"c6a06",c6a04:"c6a01",c6a05:"c6a02",
 c6a06:"c6a09",c6a07:"c6a10",c6a08:"c6a05",c6a09:"c6a08",c6a10:"c6a07",
 c7p04:"c6p06",c7p10:"c6p02",c7a07:"c7a21",c7a08:"c7a22",c7a21:"c7a23",c7a22:"c7a24",c7a23:"c7a21",c7a24:"c7a08"
};
export const pathFor=id=>"courses/en/pre-a1/00"+id[1]+"/audio/"+id+".mp3";
const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function decode(s){let v=0,n=0,out=[];for(const c of s.replace(/\s/g,"")){if(c==="=")break;let k=alphabet.indexOf(c);if(k<0)throw Error("Invalid base64");v=(v<<6)|k;n+=6;if(n>=8){n-=8;out.push((v>>>n)&255)}}return Uint8Array.from(out)}
export function encode(b){let s="";for(let i=0;i<b.length;i+=3){const v=(b[i]<<16)|((b[i+1]||0)<<8)|(b[i+2]||0);s+=alphabet[v>>>18]+alphabet[(v>>>12)&63]+(i+1<b.length?alphabet[(v>>>6)&63]:"=")+(i+2<b.length?alphabet[v&63]:"=")}return s}
export function sha256(input){const bytes=Array.from(input),l=bytes.length*8;bytes.push(128);while(bytes.length%64!==56)bytes.push(0);for(let i=7;i>=0;i--)bytes.push(Math.floor(l/2**(i*8))&255);const K=[],H=[];for(let n=2;K.length<64;n++){let p=true;for(let i=2;i*i<=n;i++)if(n%i===0){p=false;break}if(p){if(H.length<8)H.push((Math.sqrt(n)%1*2**32)|0);K.push((Math.cbrt(n)%1*2**32)|0)}}const rr=(v,n)=>(v>>>n)|(v<<(32-n));for(let p=0;p<bytes.length;p+=64){const w=[];for(let i=0;i<16;i++){const o=p+4*i;w[i]=(bytes[o]<<24)|(bytes[o+1]<<16)|(bytes[o+2]<<8)|bytes[o+3]}for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=(w[i-16]+(rr(a,7)^rr(a,18)^(a>>>3))+w[i-7]+(rr(b,17)^rr(b,19)^(b>>>10)))|0}let [a,b,c,d,e,f,g,h]=H;for(let i=0;i<64;i++){const t1=(h+(rr(e,6)^rr(e,11)^rr(e,25))+((e&f)^(~e&g))+K[i]+w[i])|0,t2=((rr(a,2)^rr(a,13)^rr(a,22))+((a&b)^(a&c)^(b&c)))|0;h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0}for(const [i,v] of [a,b,c,d,e,f,g,h].entries())H[i]=(H[i]+v)|0}return H.map(x=>(x>>>0).toString(16).padStart(8,"0")).join("")}
export function utf8(s){const u=[];for(const c of s){const n=c.codePointAt(0);if(n<128)u.push(n);else if(n<2048)u.push(192|(n>>6),128|(n&63));else if(n<65536)u.push(224|(n>>12),128|((n>>6)&63),128|(n&63));else u.push(240|(n>>18),128|((n>>12)&63),128|((n>>6)&63),128|(n&63))}return Uint8Array.from(u)}
// Remove ID3 and Info/Xing metadata; concatenate complete independent MPEG-2 Layer III mono frames.
export function frames(b){let p=0;if(String.fromCharCode(...b.slice(0,3))==="ID3"){if(b[5]&16)throw Error("Unexpected footer");p=10+((b[6]<<21)|(b[7]<<14)|(b[8]<<7)|b[9]);}let start=-1,n=0;
 while(p<b.length){const h=b.slice(p,p+4);if(h.length!==4||h[0]!==255||(h[1]&0xfe)!==0xf2||(h[1]&1)!==1||(h[3]>>6)!==3||((h[2]>>2)&3)!==0)throw Error("Unexpected MP3 frame format");
 const br=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160][h[2]>>4],size=Math.floor(72000*br/22050)+((h[2]>>1)&1);if(!br||p+size>b.length)throw Error("Invalid frame length");
 const tag=String.fromCharCode(...b.slice(p+13,p+17));
 if(start<0&&(tag==="Info"||tag==="Xing")){p+=size;continue}
 if(start<0){if(b[p+4]!==0)throw Error("Initial frame reservoir dependency");start=p}
 n++;p+=size;
 }if(start<0||n===0)throw Error("No audio");return {bytes:b.slice(start),n}}
export function compose(a,b){const x=frames(a),y=frames(b),bytes=new Uint8Array(x.bytes.length+y.bytes.length);bytes.set(x.bytes);bytes.set(y.bytes,x.bytes.length);const duration=(x.n+y.n)*576/22050;if(duration<=0.2||duration>=4)throw Error("Duration outside release limit");return {bytes,duration,sha256:sha256(bytes)}}
