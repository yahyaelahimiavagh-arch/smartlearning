#!/usr/bin/env python3
"""Bounded P13 candidate intake; never assigns or publishes a recording."""
import datetime, email.utils, hashlib, json, math, pathlib, re, subprocess
import sys, tempfile, time, urllib.error, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent
PLAN = ROOT.parent / "pre-a1/media-plans/p13-number-candidates-batch2.json"
OUT = ROOT / "number-originals-batch2"
REPORT = ROOT / "p13-number-batch2-download-report.json"
COOLDOWN = pathlib.Path.home() / ".smartlearning-wikimedia-retry-after"
CAP = 2_000_000

def atomic(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        tmp = pathlib.Path(f.name)
        f.write(data)
    tmp.replace(path)

def save(rows):
    atomic(REPORT, (json.dumps({
        "schema_version": 1, "status": "staged_not_approved",
        "records": rows
    }, ensure_ascii=False, indent=2) + "\n").encode())

def verify(row, data, suffix):
    if not 0 < len(data) <= CAP:
        raise ValueError("size outside bounds")
    if row.get("reported_bytes") is not None and len(data) != row["reported_bytes"]:
        raise ValueError("source size mismatch")
    sha1 = hashlib.sha1(data).hexdigest()
    sha256 = hashlib.sha256(data).hexdigest()
    for key, actual in (("reported_sha1", sha1), ("reported_sha256", sha256)):
        if row.get(key) and row[key].lower() != actual:
            raise ValueError("pinned checksum mismatch: " + key)
    if suffix == ".wav" and not (data[:4] == b"RIFF" and data[8:12] == b"WAVE"):
        raise ValueError("not a WAV")
    if suffix == ".ogg" and data[:4] != b"OggS":
        raise ValueError("not an Ogg")
    with tempfile.TemporaryDirectory() as d:
        sample = pathlib.Path(d) / ("sample" + suffix)
        sample.write_bytes(data)
        subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-i", str(sample),
                        "-map", "0:a:0", "-f", "null", "-"], check=True)
        duration = float(subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(sample)], text=True))
    if not math.isfinite(duration) or not 0.1 < duration < 15:
        raise ValueError("unexpected duration")
    return {"bytes": len(data), "sha1": sha1, "sha256": sha256,
            "duration_seconds": duration, "recording_identity": sha1}

def fetch(row):
    if COOLDOWN.exists() and time.time() < float(COOLDOWN.read_text()):
        raise RuntimeError("Wikimedia cooldown active; do not retry before " +
            datetime.datetime.fromtimestamp(float(COOLDOWN.read_text())).astimezone().isoformat())
    name = row["filename"].replace(" ", "_")
    digest = hashlib.md5(name.encode()).hexdigest()
    url = "https://upload.wikimedia.org/wikipedia/commons/" + digest[0] + "/" + digest[:2] + "/" + urllib.parse.quote(name, safe="")
    req = urllib.request.Request(url, headers={
        "User-Agent": "SmartLearning-Audio-Curation/1.1 (https://github.com/yahyaelahimiavagh-arch/smartlearning)"
    })
    try:
        with urllib.request.urlopen(req, timeout=40) as response:
            u = urllib.parse.urlparse(response.geturl())
            if u.scheme != "https" or u.hostname != "upload.wikimedia.org":
                raise ValueError("unexpected redirect")
            return response.read(CAP + 1)
    except urllib.error.HTTPError as e:
        if e.code in (429, 503):
            try:
                wait = max(60, int(e.headers.get("Retry-After")))
            except (ValueError, TypeError):
                try:
                    wait = max(60, email.utils.parsedate_to_datetime(e.headers.get("Retry-After")).timestamp() - time.time())
                except (ValueError, TypeError, AttributeError, OverflowError):
                    wait = 3600
            until = time.time() + wait
            atomic(COOLDOWN, str(until).encode())
            raise RuntimeError("HTTP %s; rate limit/cooldown until %s. Stop." % (
                e.code, datetime.datetime.fromtimestamp(until).astimezone().isoformat())) from e
        raise

def main():
    rows = json.loads(PLAN.read_text(encoding="utf-8"))["records"]
    if len(rows) != 14 or len({x["id"] for x in rows}) != 14:
        raise ValueError("unexpected manifest")
    OUT.mkdir(exist_ok=True)
    report = []
    seen = set()
    for r in rows:
        rid = r["id"]
        if not re.fullmatch(r"[a-z0-9-]{1,90}", rid):
            raise ValueError("unsafe id")
        suffix = pathlib.Path(r["filename"]).suffix.lower()
        if suffix not in (".ogg", ".wav") or "/" in r["filename"] or "\\" in r["filename"]:
            raise ValueError("unsafe filename")
        if r["license"] not in ("CC0-1.0", "CC-BY-SA-3.0", "CC-BY-SA-4.0", "CC-BY-4.0", "PD-self"):
            raise ValueError("unsupported license")
        row = {k: r.get(k) for k in ("id", "transcript", "creator", "license", "license_url", "source_revision")}
        row.update(partition="unassigned", listening_review="pending", final_rights_review="pending")
        if not (r.get("reported_sha1") or r.get("reported_sha256")):
            report.append(dict(row, status="held_missing_pinned_checksum"))
            save(report)
            print("HELD", rid, flush=True)
            continue
        for key, length in (("reported_sha1", 40), ("reported_sha256", 64)):
            if r.get(key) and not re.fullmatch(r"[a-fA-F0-9]{%d}" % length, r[key]):
                raise ValueError("invalid published checksum: " + rid)
        dest = OUT / (rid + suffix)
        try:
            cached = dest.exists()
            data = dest.read_bytes() if cached else fetch(r)
            details = verify(r, data, suffix)
            if details["recording_identity"] in seen:
                raise ValueError("duplicate recording")
            seen.add(details["recording_identity"])
            if not cached:
                atomic(dest, data)
            report.append(dict(row, **details, path=str(dest.relative_to(ROOT)), status="bytes_verified_decoded_not_approved"))
            save(report)
            print("OK", rid, "cached" if cached else "downloaded", flush=True)
            if not cached:
                time.sleep(10)
        except Exception as e:
            report.append(dict(row, status="stopped", reason=str(e)))
            save(report)
            print("STOP", rid, str(e), file=sys.stderr, flush=True)
            return 1
    print("P13_NUMBER_BATCH2_OK", len(seen), "verified; no assessment enabled", flush=True)
    return 0

if __name__ == "__main__":
    sys.exit(main())
