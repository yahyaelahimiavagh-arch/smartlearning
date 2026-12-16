#!/usr/bin/env bash
set -euo pipefail
# Run on the authorized host. This script never executes downloaded content.
# Fixed target and URL; no caller-supplied paths, hosts, commands or credentials.
repo=yahyaelahimiavagh-arch/smartlearning
root="$HOME/domains/elahimiavagh.com/public_html/smartlearning"
target="$root/delivery-pilot"
url="https://elahimiavagh.com/smartlearning/delivery-pilot/"
sha="${1:-}"
expected="${2:-}"
mode="${3:-deploy}"
[[ "$sha" =~ ^[a-f0-9]{40}$ && "$expected" =~ ^[a-f0-9]{64}$ ]] || { echo "Invalid release identity" >&2; exit 2; }
[[ "$mode" == deploy || "$mode" == rollback-test ]] || exit 2
[[ -d "$root" && ! -L "$root" && ! -L "$target" ]] || { echo "Unverified isolated root" >&2; exit 2; }
[[ "$(realpath "$root")" == "$root" ]] || { echo "Unexpected root resolution" >&2; exit 2; }
grep -q 'name="smartlearning-control-center"' "$root/control-center/index.html"
mkdir -p -- "$target"
[[ "$(realpath "$target")" == "$target" ]] || exit 2
[[ ! -L "$target/index.html" ]] || exit 2
# Refuse to overwrite any non-pilot content.
if [[ -e "$target/index.html" ]]; then
  [[ -f "$target/index.html" ]] && grep -q 'name="smartlearning-delivery-pilot" content="1"' "$target/index.html" || exit 2
fi
umask 077
lock="$target/.deploy-lock"
mkdir -- "$lock" || { echo "Deployment already active; inspect lock if stale" >&2; exit 3; }
work=""
installed=0
had_old=0
success=0
cleanup(){
  rc=$?
  trap - EXIT
  if [[ "$installed" == 1 && "$success" != 1 ]]; then
    if [[ "$had_old" == 1 ]]; then
      mv -f -- "$work/previous.html" "$target/index.html" || { echo "ROLLBACK FAILED; preserve $work" >&2; exit 5; }
    else
      rm -f -- "$target/index.html" || { echo "ROLLBACK FAILED" >&2; exit 5; }
    fi
    echo "ROLLBACK COMPLETE" >&2
  fi
  [[ -z "$work" ]] || rm -rf -- "$work"
  rmdir -- "$lock"
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP
work=$(mktemp -d "$target/.release.XXXXXX")
curl --proto '=https' --tlsv1.2 -fsS --max-time 25 --max-filesize 65536 "https://raw.githubusercontent.com/$repo/$sha/web/delivery-pilot/index.html" -o "$work/template.html"
grep -q 'name="smartlearning-delivery-pilot" content="1"' "$work/template.html"
sed "s/__SMARTLEARNING_SHA__/$sha/g" "$work/template.html" > "$work/new.html"
actual=$(sha256sum "$work/new.html" | cut -d ' ' -f1)
[[ "$actual" == "$expected" ]] || { echo "Artifact hash mismatch" >&2; exit 4; }
grep -Fq "name=\"smartlearning-release-sha\" content=\"$sha\"" "$work/new.html"
if [[ -f "$target/index.html" ]]; then
  cp -p -- "$target/index.html" "$work/previous.html"
  had_old=1
fi
if [[ "$mode" == rollback-test && "$had_old" != 1 ]]; then
  echo "Rollback test requires an existing healthy pilot" >&2; exit 4
fi
chmod 644 "$work/new.html"
installed=1
mv -f -- "$work/new.html" "$target/index.html"
if [[ "$mode" == rollback-test ]]; then
  echo "Intentional failed health check; exercising rollback" >&2
  exit 4
fi
curl --proto '=https' --tlsv1.2 -fsS --max-time 25 -H 'Cache-Control: no-cache' "$url?release=$sha" -o "$work/live.html"
live=$(sha256sum "$work/live.html" | cut -d ' ' -f1)
[[ "$live" == "$expected" ]] || { echo "HTTPS response hash mismatch" >&2; exit 4; }
success=1
printf 'DELIVERY_HEALTHY sha=%s hash=%s\n' "$sha" "$expected"
