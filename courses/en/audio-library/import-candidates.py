#!/usr/bin/env python3
"""Sequential, resumable D014 import; stop on server rate limits."""
import hashlib,json,pathlib,subprocess,tempfile,urllib.request,urllib.parse,urllib.error,time,datetime,email.utils,sys
root=pathlib.Path(__file__).resolve().parent
records=json.loads((root/"candidates.json").read_text(encoding="utf-8"))["records"]
assert len(records)==14 and len({r["id"] for r in records})==14
output=root/"originals";output.mkdir(exist_ok=True)
cooldown=root/".wikimedia-retry-after"
report=root/"download-report.json"
def atomic(path,data):
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        tmp=pathlib.Path(f.name)
        f.write(data)
    tmp.replace(path)
def validate(r,data,dest):
    if len(data)>2_000_000 or hashlib.sha1(data).hexdigest()!=r["original_sha1"] or data[:4]!=b"OggS":
        raise RuntimeError("Source byte mismatch: "+r["id"])
    with tempfile.TemporaryDirectory() as directory:
        sample=pathlib.Path(directory)/dest.name
        sample.write_bytes(data)
        subprocess.run(["ffmpeg","-v","error","-xerror","-i",str(sample),"-f","null","-"],check=True)
        duration=float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",str(sample)],text=True))
    if not 0.2<duration<60: raise RuntimeError("Unexpected duration: "+r["id"])
    return dict(id=r["id"],file=dest.name,source_sha1=r["original_sha1"],sha256=hashlib.sha256(data).hexdigest(),bytes=len(data),duration_seconds=duration,source_url=r["source_url"],license=r["license"],creator=r["creator"],listening_status="pending")
def save(results):
    status="DOWNLOADED_DECODED_NOT_LISTENING_REVIEWED" if len(results)==len(records) else "PARTIAL"
    atomic(report,(json.dumps({"status":status,"records":results},indent=2,ensure_ascii=False)+"\n").encode())
def retry_time(header):
    now=time.time()
    try:
        return now+max(60,int(header))
    except (ValueError,TypeError):
        try: return max(now+60,email.utils.parsedate_to_datetime(header).timestamp())
        except (ValueError,TypeError,OverflowError,AttributeError): return now+3600
def fetch(r):
    if cooldown.exists() and time.time()<float(cooldown.read_text()):
        raise SystemExit("Wikimedia cooldown active until "+datetime.datetime.fromtimestamp(float(cooldown.read_text())).astimezone().isoformat()+"; no request sent.")
    name=r["filename"].replace(" ","_")
    md5=hashlib.md5(name.encode()).hexdigest()
    url="https://upload.wikimedia.org/wikipedia/commons/"+md5[0]+"/"+md5[:2]+"/"+urllib.parse.quote(name)
    req=urllib.request.Request(url,headers={"User-Agent":"SmartLearning-Audio-Curation/1.1 (https://github.com/yahyaelahimiavagh-arch/smartlearning)"})
    try:
        with urllib.request.urlopen(req,timeout=45) as response:
            if urllib.parse.urlparse(response.geturl()).hostname!="upload.wikimedia.org":
                raise RuntimeError("Unexpected redirect host")
            return response.read(2_000_001)
    except urllib.error.HTTPError as e:
        if e.code in (429,503):
            until=retry_time(e.headers.get("Retry-After"))
            atomic(cooldown,str(until).encode())
            raise SystemExit("HTTP "+str(e.code)+": stopped. Retry no earlier than "+datetime.datetime.fromtimestamp(until).astimezone().isoformat()+". Verified files preserved.")
        raise SystemExit("HTTP "+str(e.code)+" for "+r["id"]+"; stopped without retry.")
results=[]
for r in records:
    dest=output/(r["id"]+".ogg")
    downloaded=not dest.exists()
    data=fetch(r) if downloaded else dest.read_bytes()
    row=validate(r,data,dest)
    if downloaded: atomic(dest,data)
    results.append(row);save(results)
    print("OK",len(results),"/",len(records),r["id"],"downloaded" if downloaded else "cached",flush=True)
    if downloaded and len(results)<len(records): time.sleep(10)
cooldown.unlink(missing_ok=True)
print("D014_CANDIDATES_OK",len(results),"files;",sum(x["bytes"] for x in results),"bytes; listening review pending")
