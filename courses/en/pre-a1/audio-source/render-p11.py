#!/usr/bin/env python3
"""Build P11 synthetic MP3 assets locally, with strict source and decode checks."""
import subprocess as sp, pathlib, json, hashlib, tempfile, shutil, re, sys
root=pathlib.Path(__file__).resolve().parents[4]
source=root/"courses/en/pre-a1/audio-source/p11-clips.json"
base=source.parent.parent
manifest=json.loads(source.read_text(encoding="utf-8"))
phon={"A":"eI","E":"i:","I":"aI","O":"oU","U":"ju:","B":"bi:","D":"di:","P":"pi:"}
expected={"A":{"eɪ"},"E":{"iː"},"I":{"aɪ"},"O":{"əʊ","oʊ"},"U":{"juː"},"B":{"biː"},"D":{"diː"},"P":{"piː"}}
espeak=shutil.which("espeak-ng") or shutil.which("espeak")
ffmpeg=shutil.which("ffmpeg");ffprobe=shutil.which("ffprobe")
if not all((espeak,ffmpeg,ffprobe)): sys.exit("Install eSpeak/eSpeak-NG, ffmpeg and ffprobe first.")
clips=manifest["clips"]
assert manifest["schema_version"]==1 and len(clips)==58
canonical={}
for day in (5,6,7):
 for bank in ("practice","assessment"):
  data=json.loads((base/f"{day:03}"/(bank+".json")).read_text(encoding="utf-8"))
  for q in data["items"]:
   if q["media_ref"] is not None:
    canonical[(day,bank,q["item_id"])]=q
assert len(canonical)==len(clips)
records=[];hashes=set();seen=set()
with tempfile.TemporaryDirectory() as tmp:
 staging=pathlib.Path(tmp)
 for c in clips:
  day,item,word,speed=c["lesson"],c["item_id"],c["expected"],c["speed"]
  bank=c["partition"]; voice="en-gb" if bank=="practice" else "en-us"
  assert day in (5,6,7) and bank in ("practice","assessment") and c["voice"]==voice and 110<=speed<=150
  assert re.fullmatch("[PA][0-9]{2}",item) and item[0]==("P" if bank=="practice" else "A")
  key=(day,bank,item);assert key not in seen;seen.add(key)
  q=canonical[key];name=f"c{day}{item.lower()}.mp3"
  assert c["path"]==q["media_ref"]=="audio/"+name
  assert word in phon or word in ("Hello","Hi","Goodbye")
  answer=word if word in phon else "2" if word=="Goodbye" else "1"
  assert q["answer"]==[answer]
  text="[["+phon[word]+"]]" if word in phon else word
  ipa=sp.check_output([espeak,"-v",voice,"-q","--ipa",text],text=True).strip()
  norm="".join(ipa.replace("ˈ","").replace("ˌ","").split())
  if word in expected: assert norm in expected[word],(word,voice,ipa)
  wav=staging/"speech.wav";dest=staging/name
  pitch=42+(day*7+int(item[1:])*3)%19
  sp.run([espeak,"-v",voice,"-s",str(speed),"-p",str(pitch),"-w",str(wav),text],check=True)
  sp.run([ffmpeg,"-v","error","-y","-i",str(wav),"-af","apad=pad_dur=0.15","-ac","1","-ar","22050","-codec:a","libmp3lame","-b:a","32k","-map_metadata","-1",str(dest)],check=True)
  meta=json.loads(sp.check_output([ffprobe,"-v","error","-show_entries","format=duration:stream=codec_name,channels,sample_rate","-of","json",str(dest)]))
  duration=float(meta["format"]["duration"]);stream=meta["streams"][0]
  assert .2<duration<4 and stream["codec_name"]=="mp3" and stream["channels"]==1 and stream["sample_rate"]=="22050"
  sp.run([ffmpeg,"-v","error","-xerror","-i",str(dest),"-f","null","-"],check=True)
  digest=hashlib.sha256(dest.read_bytes()).hexdigest();assert digest not in hashes;hashes.add(digest)
  records.append(dict(path=f"courses/en/pre-a1/{day:03}/audio/{name}",expected=word,voice=voice,ipa=ipa,duration_seconds=duration,bytes=dest.stat().st_size,sha256=digest))
 assert seen==set(canonical)
 for record in records:
  dest=root/record["path"];dest.parent.mkdir(parents=True,exist_ok=True)
  shutil.copyfile(staging/dest.name,dest)
 version=sp.check_output([espeak,"--version"],text=True).splitlines()[0]
 evidence=dict(schema_version=1,engine=version,source_manifest_sha256=hashlib.sha256(source.read_bytes()).hexdigest(),provenance="synthetic speech; phoneme output and decoding verified; not independently listening-reviewed",clips=records)
 (source.parent/"p11-generated.json").write_text(json.dumps(evidence,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print(f"P11_AUDIO_OK clips={len(records)} unique={len(hashes)} bytes={sum(x['bytes'] for x in records)}")
