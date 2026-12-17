import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
const read=p=>readFileSync(new URL(p,import.meta.url));
const c=JSON.parse(read("catalog.json")),s=JSON.parse(read("candidates.json")),d=JSON.parse(read("download-report.json"));const hash=(b,a)=>createHash(a).update(b).digest("hex");
assert.equal(c.status,"STAGED_NOT_RELEASED");assert.equal(c.records.length,12);assert.equal(c.held.length,2);const ids=new Set();let bytes=0;
for(const r of c.records){assert(!ids.has(r.id));ids.add(r.id);assert.match(r.id,/^[a-z0-9-]+$/);const q=s.records.find(x=>x.id===r.id),v=d.records.find(x=>x.id===r.id);assert(q&&v);assert.equal(r.original.path,"originals/"+r.id+".ogg");assert.equal(r.partition,"unassigned");assert(["CC-BY-SA-3.0","PD-self"].includes(r.license));for(const k of ["creator","license","source_url","source_revision","transcript","locale"])assert.equal(r[k],q[k]);const b=read(r.original.path);assert.equal(b.subarray(0,4).toString(),"OggS");assert.equal(b.length,r.original.bytes);assert.equal(hash(b,"sha1"),q.original_sha1);assert.equal(hash(b,"sha256"),v.sha256);assert.equal(hash(b,"sha256"),r.original.sha256);assert.equal(r.recording_identity,q.original_sha1);assert.equal(r.review.owner_playback,"accepted");assert.equal(r.derived.length,0);bytes+=b.length;}
assert.equal(bytes,441955);console.log("D014_STAGED_CATALOG_OK records="+ids.size+" bytes="+bytes);
