#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd "$(dirname "$0")/../.." && pwd)
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
export HOME="$scratch/home" PATH="$scratch/bin:$PATH"
root="$HOME/domains/elahimiavagh.com/public_html/smartlearning"
export TARGET="$root/delivery-pilot" FIXTURE="$scratch/fixture"
mkdir -p "$scratch/bin" "$root/control-center" "$TARGET" "$FIXTURE/assets"
printf '%s\n' '<meta name="smartlearning-control-center" content="1">' > "$root/control-center/index.html"
printf '%s\n' 'neighbor sentinel' > "$root/../neighbor-test.txt"
printf '%s\n' '<meta name="smartlearning-delivery-pilot" content="1">old' > "$TARGET/index.html"
printf 'export const test=1;\n' > "$FIXTURE/assets/app.js"
printf '{"test":true}\n' > "$FIXTURE/assets/bundle.json"
build_manifest(){
 : > "$FIXTURE/assets-manifest.tsv"
 for name in app.js bundle.json; do
  printf '%s\t%s\t%s\n' "$(sha256sum "$FIXTURE/assets/$name" | cut -d ' ' -f1)" "$(wc -c < "$FIXTURE/assets/$name")" "$name" >> "$FIXTURE/assets-manifest.tsv"
 done
}
index(){
 cat > "$FIXTURE/index.html" <<EOF
<meta name="smartlearning-delivery-pilot" content="1">
<meta name="smartlearning-release-sha" content="__SMARTLEARNING_SHA__">
<meta name="smartlearning-assets-sha256" content="$(sha256sum "$FIXTURE/assets-manifest.tsv" | cut -d ' ' -f1)">
<script type="module" src="./releases/__SMARTLEARNING_SHA__/app.js"></script>
EOF
}
build_manifest; index
cat > "$scratch/bin/curl" <<'MOCK'
#!/usr/bin/env bash
set -euo pipefail
dest=""; url=""
while (($#)); do
 case "$1" in -o) dest="$2"; shift 2;; https://*) url="$1"; shift;; *) shift;; esac
done
case "$url" in
 https://raw.githubusercontent.com/*/web/delivery-pilot/*)
  p="${url#*/web/delivery-pilot/}"; cp "$FIXTURE/$p" "$dest";;
 https://elahimiavagh.com/smartlearning/delivery-pilot/releases/*)
  if [[ "${FAIL_ASSET:-0}" == 1 ]]; then echo corrupt > "$dest"; else p="${url#*/delivery-pilot/}"; cp "$TARGET/$p" "$dest"; fi;;
 https://elahimiavagh.com/smartlearning/delivery-pilot/\?release=*)
  if [[ "${FAIL_INDEX:-0}" == 1 ]]; then echo corrupt > "$dest"; else cp "$TARGET/index.html" "$dest"; fi;;
 *) exit 9;;
esac
MOCK
chmod 700 "$scratch/bin/curl"
a=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
b=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
c=cccccccccccccccccccccccccccccccccccccccc
d=dddddddddddddddddddddddddddddddddddddddd
hash(){ sed "s/__SMARTLEARNING_SHA__/$1/g" "$FIXTURE/index.html" | sha256sum | cut -d ' ' -f1; }
run(){ bash "$repo_root/deploy/host-release.sh" "$@"; }
bad(){ if run "$@"; then echo "Unexpected successful deployment" >&2; exit 1; fi; }
run "$a" "$(hash "$a")"
grep -Fq "$a" "$TARGET/index.html"; cmp "$FIXTURE/assets/app.js" "$TARGET/releases/$a/app.js"
old=$(sha256sum "$TARGET/index.html")
run "$a" "$(hash "$a")" # immutable retry
bad "$b" "$(hash "$a")"
[[ "$(sha256sum "$TARGET/index.html")" == "$old" ]]
export FAIL_ASSET=1
bad "$b" "$(hash "$b")"
unset FAIL_ASSET
[[ "$(sha256sum "$TARGET/index.html")" == "$old" ]]
export FAIL_INDEX=1
bad "$b" "$(hash "$b")"
unset FAIL_INDEX
[[ "$(sha256sum "$TARGET/index.html")" == "$old" ]]
bad "$b" "$(hash "$b")" rollback-test
[[ "$(sha256sum "$TARGET/index.html")" == "$old" ]]
printf 'corrupt' > "$FIXTURE/assets/app.js"
bad "$c" "$(hash "$c")"
printf 'export const test=1;\n' > "$FIXTURE/assets/app.js"
cp "$FIXTURE/assets-manifest.tsv" "$scratch/good"
printf '%064d\t1\t../escape.js\n' 0 >> "$FIXTURE/assets-manifest.tsv"; index
bad "$c" "$(hash "$c")"
cp "$scratch/good" "$FIXTURE/assets-manifest.tsv"; index
ln -s "$root/../neighbor-test.txt" "$TARGET/releases/$c"
bad "$c" "$(hash "$c")"
rm "$TARGET/releases/$c"
mkdir "$TARGET/.deploy-lock"; bad "$c" "$(hash "$c")"; rmdir "$TARGET/.deploy-lock"
run "$c" "$(hash "$c")"
grep -Fq "$c" "$TARGET/index.html"; [[ -d "$TARGET/releases/$a" ]]
[[ "$(cat "$root/../neighbor-test.txt")" == 'neighbor sentinel' ]]
# V2 wrapper still refuses general commands, old protocol and stale release.
mkdir -p "$HOME/.smartlearning-deploy"
cat > "$scratch/bin/git" <<'MOCK'
#!/usr/bin/env bash
printf '%s\trefs/heads/main\n' "$CURRENT_MAIN"
MOCK
cat > "$HOME/.smartlearning-deploy/host-release.sh" <<'MOCK'
#!/usr/bin/env bash
printf '%s %s\n' "$1" "$2" > "$HOME/command-proof"
MOCK
chmod 700 "$scratch/bin/git"; export CURRENT_MAIN="$d"
h=$(hash "$d"); wrap="$repo_root/deploy/forced-command-v2.sh"
SSH_ORIGINAL_COMMAND="deploy-v2 $d $h" bash "$wrap"
[[ "$(cat "$HOME/command-proof")" == "$d $h" ]]
rm "$HOME/command-proof"
for cmd in 'id' "deploy $d $h" "deploy-v2 $a $h" "deploy-v2 $d $h; id"; do
 if SSH_ORIGINAL_COMMAND="$cmd" bash "$wrap"; then exit 1; fi
 [[ ! -e "$HOME/command-proof" ]]
done
echo 'Versioned delivery fixture passed: immutable assets, hashes, traversal, symlink, rollback, lock, neighbor and restricted protocol.'
