#!/usr/bin/env python3
"""Download only pinned D014 candidates; never alter pilot/release assets."""
import hashlib,json,pathlib,subprocess,tempfile,urllib.request,urllib.parse
from concurrent.futures import ThreadPoolExecutor
root=pathlib.Path(__file__).resolve().parent
catalog=json.loads((root/"candidates.json").read_text(encoding="utf-8"))
records=catalog["records"]
assert len(records)==14 and len({r["id"] for r in records})==14
def fetch(r,tmp):
    name=r["filename"].replace(" ","_")
    md5=hashlib.md5(name.encode()).hexdigest()
    url="https://upload.wikimedia.org/wikipedia/commons/"+md5[0]+"/"+md5[:2]+"/"+urllib.parse.quote(name)
    req=urllib.request.Request(url,headers={"User-Agent":"SmartLearning-Audio-Curation/1.0 (https://github.com/yahyaelahimiavagh-arch/smartlearning)"})
    with urllib.request.urlopen(req,timeout=45) as response:
        if urllib.parse.urlparse(response.geturl()).hostname!="upload.wikimedia.org":
            raise RuntimeError("Unexpected redirect host")
        data=response.read(2_000_001)
    if len(data)>2_000_000 or hashlib.sha1(data).hexdigest()!=r["original_sha1"] or data[:4]!=b"OggS":
        raise RuntimeError("Source byte mismatch: "+r["id"])
    dest=tmp/(r["id"]+".ogg")
    dest.write_bytes(data)
    subprocess.run(["ffmpeg","-v","error","-xerror","-i",str(dest),"-f","null","-"],check=True)
    duration=float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",str(dest)],text=True))
    if not 0.2<duration<60: raise RuntimeError("Unexpected duration")
    return dict(id=r["id"],file=dest.name,source_sha1=r["original_sha1"],sha256=hashlib.sha256(data).hexdigest(),bytes=len(data),duration_seconds=duration,source_url=r["source_url"],license=r["license"],creator=r["creator"],listening_status="pending")
with tempfile.TemporaryDirectory() as directory:
    tmp=pathlib.Path(directory)
    with ThreadPoolExecutor(max_workers=2) as pool:
        results=list(pool.map(lambda r:fetch(r,tmp),records))
    output=root/"originals";output.mkdir(exist_ok=True)
    for row in results:
        (output/row["file"]).write_bytes((tmp/row["file"]).read_bytes())
    (root/"download-report.json").write_text(json.dumps({"status":"DOWNLOADED_DECODED_NOT_LISTENING_REVIEWED","records":results},indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
print("D014_CANDIDATES_OK",len(results),"files;",sum(x["bytes"] for x in results),"bytes; listening review pending")
