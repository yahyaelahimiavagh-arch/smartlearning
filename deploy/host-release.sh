#!/usr/bin/env bash
set -euo pipefail
# V2: fixed repository, fixed site, flat allowlisted static assets. Never execute downloads.
repo=yahyaelahimiavagh-arch/smartlearning
root="$HOME/domains/elahimiavagh.com/public_html/smartlearning"
target="$root/delivery-pilot"
url="https://elahimiavagh.com/smartlearning/delivery-pilot"
sha="${1:-}"; expected="${2:-}"; mode="${3:-deploy}"
[[ "$sha" =~ ^[a-f0-9]{40}$ && "$expected" =~ ^[a-f0-9]{64}$ && "$mode" =~ ^(deploy|rollback-test)$ ]] || exit 2
[[ -d "$root" && ! -L "$root" && "$(realpath "$root")" == "$root" && ! -L "$target" ]] || exit 2
grep -q 'name="smartlearning-control-center"' "$root/control-center/index.html"
mkdir -p -- "$target"
[[ "$(realpath "$target")" == "$target" && ! -L "$target/index.html" ]] || exit 2
if [[ -e "$target/index.html" ]]; then [[ -f "$target/index.html" ]] && grep -q 'name="smartlearning-delivery-pilot" content="1"' "$target/index.html" || exit 2; fi
umask 077
lock="$target/.deploy-lock"
mkdir -- "$lock" || { echo "Deployment locked" >&2; exit 3; }
work=""; installed=0; had_old=0; success=0
cleanup(){
 rc=$?; trap - EXIT
 if [[ "$installed" == 1 && "$success" != 1 ]]; then
  if [[ "$had_old" == 1 ]]; then mv -f -- "$work/previous.html" "$target/index.html" || { echo "ROLLBACK FAILED; preserve $work" >&2; exit 5; }
  else rm -f -- "$target/index.html" || exit 5; fi
  echo "ROLLBACK COMPLETE" >&2
 fi
 [[ -z "$work" ]] || rm -rf -- "$work"
 rmdir -- "$lock"; exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP
work=$(mktemp -d "$target/.release.XXXXXX")
origin="https://raw.githubusercontent.com/$repo/$sha/web/delivery-pilot"
download(){ curl --proto '=https' --tlsv1.2 -fsS --max-time 30 --max-filesize "$3" "$1" -o "$2"; }
digest(){ sha256sum "$1" | cut -d ' ' -f1; }
download "$origin/index.html" "$work/template.html" 262144
sed "s/__SMARTLEARNING_SHA__/$sha/g" "$work/template.html" > "$work/new.html"
[[ "$(digest "$work/new.html")" == "$expected" ]] || { echo "Index hash mismatch" >&2; exit 4; }
grep -Fq 'name="smartlearning-delivery-pilot" content="1"' "$work/new.html"
grep -Fq "name=\"smartlearning-release-sha\" content=\"$sha\"" "$work/new.html"
manifest=$(sed -n 's/.*<meta name="smartlearning-assets-sha256" content="\([a-f0-9]\{64\}\)">.*/\1/p' "$work/new.html")
[[ "$manifest" =~ ^[a-f0-9]{64}$ ]] || { echo "Missing manifest binding" >&2; exit 4; }
download "$origin/assets-manifest.tsv" "$work/manifest" 65536
[[ "$(digest "$work/manifest")" == "$manifest" ]] || { echo "Manifest hash mismatch" >&2; exit 4; }
[[ ! -L "$target/releases" ]] || exit 2
mkdir -p -m 755 -- "$target/releases"
[[ "$(realpath "$target/releases")" == "$target/releases" ]] || exit 2
release="$target/releases/$sha"; [[ ! -L "$release" ]] || exit 2
mkdir -m 755 "$work/assets"
declare -A seen=()
count=0; total=0
while IFS= read -r line || [[ -n "$line" ]]; do
 [[ "$line" =~ ^([a-f0-9]{64})[[:blank:]]([1-9][0-9]{0,6})[[:blank:]]([A-Za-z0-9_-]+\.(mjs|js|json|css|svg|png|webp|ogg|mp3|wav))$ ]] || { echo "Invalid manifest row" >&2; exit 4; }
 hash="${BASH_REMATCH[1]}"; size="${BASH_REMATCH[2]}"; name="${BASH_REMATCH[3]}"
 [[ "${#name}" -le 100 && "$size" -le 1048576 && -z "${seen[$name]+x}" ]] || exit 4
 seen[$name]="$hash"; count=$((count+1)); total=$((total+size))
 [[ "$count" -le 128 && "$total" -le 16777216 ]] || exit 4
 download "$origin/assets/$name" "$work/assets/$name" "$size"
 [[ "$(wc -c < "$work/assets/$name")" -eq "$size" && "$(digest "$work/assets/$name")" == "$hash" ]] || { echo "Asset mismatch: $name" >&2; exit 4; }
 chmod 644 "$work/assets/$name"
done < "$work/manifest"
[[ "$count" -gt 0 && -n "${seen[app.mjs]+x}" ]] || exit 4
if [[ -e "$release" ]]; then
 [[ -d "$release" && "$(realpath "$release")" == "$release" ]] || exit 2
 for name in "${!seen[@]}"; do [[ -f "$release/$name" && ! -L "$release/$name" && "$(digest "$release/$name")" == "${seen[$name]}" ]] || exit 4; done
else
 # Retain immutable prior versions for cached pages and rollback. Fail closed at a bounded count.
 shopt -s nullglob
 dirs=("$target/releases/"*)
 [[ "${#dirs[@]}" -lt 40 ]] || { echo "Release retention limit; inspect before pruning" >&2; exit 4; }
 mv -- "$work/assets" "$release"
fi
# Assets must already be publicly healthy before switching the entry point.
for name in "${!seen[@]}"; do
 download "$url/releases/$sha/$name" "$work/live-asset" 1048576
 [[ "$(digest "$work/live-asset")" == "${seen[$name]}" ]] || { echo "HTTPS asset mismatch: $name" >&2; exit 4; }
done
if [[ -f "$target/index.html" ]]; then cp -p -- "$target/index.html" "$work/previous.html"; had_old=1; fi
[[ "$mode" != rollback-test || "$had_old" == 1 ]] || exit 4
chmod 644 "$work/new.html"; installed=1; mv -f -- "$work/new.html" "$target/index.html"
if [[ "$mode" == rollback-test ]]; then echo "Intentional failed health check" >&2; exit 4; fi
download "$url/?release=$sha" "$work/live.html" 262144
[[ "$(digest "$work/live.html")" == "$expected" ]] || { echo "HTTPS index mismatch" >&2; exit 4; }
success=1
printf 'DELIVERY_HEALTHY sha=%s hash=%s manifest=%s assets=%s\n' "$sha" "$expected" "$manifest" "$count"
