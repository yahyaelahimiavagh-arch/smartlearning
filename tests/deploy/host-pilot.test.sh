#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd "$(dirname "$0")/../.." && pwd)
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
export HOME="$scratch/home"
export PATH="$scratch/bin:$PATH"
export TEMPLATE="$repo_root/web/delivery-pilot/index.html"
root="$HOME/domains/elahimiavagh.com/public_html/smartlearning"
export TARGET="$root/delivery-pilot/index.html"
mkdir -p "$scratch/bin" "$root/control-center"
printf '%s\n' '<meta name="smartlearning-control-center" content="0.2.0">' > "$root/control-center/index.html"
printf '%s\n' 'neighbor sentinel' > "$root/../neighbor-test.txt"
cat > "$scratch/bin/curl" <<'MOCK'
#!/usr/bin/env bash
set -euo pipefail
dest=""
url=""
while (($#)); do
 case "$1" in
  -o) dest="$2"; shift 2;;
  https://*) url="$1"; shift;;
  *) shift;;
 esac
done
case "$url" in
 https://raw.githubusercontent.com/*) cp "$TEMPLATE" "$dest";;
 https://elahimiavagh.com/*) if [[ "${FAIL_HEALTH:-0}" == 1 ]]; then printf 'bad response' > "$dest"; else cp "$TARGET" "$dest"; fi;;
 *) exit 9;;
esac
MOCK
chmod +x "$scratch/bin/curl"
a=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
b=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
hash(){ sed "s/__SMARTLEARNING_SHA__/$1/g" "$TEMPLATE" | sha256sum | cut -d ' ' -f1; }
run(){ bash "$repo_root/deploy/host-pilot.sh" "$@"; }
expect_fail(){ if run "$@"; then echo 'Expected failure' >&2; exit 1; fi; }
run "$a" "$(hash "$a")"
grep -Fq "$a" "$TARGET"
old=$(sha256sum "$TARGET")
expect_fail "$b" "$(hash "$b")" rollback-test
[[ "$(sha256sum "$TARGET")" == "$old" ]]
export FAIL_HEALTH=1
expect_fail "$b" "$(hash "$b")"
[[ "$(sha256sum "$TARGET")" == "$old" ]]
unset FAIL_HEALTH
expect_fail "$b" "$(hash "$a")"
[[ "$(sha256sum "$TARGET")" == "$old" ]]
mkdir "$root/delivery-pilot/.deploy-lock"
expect_fail "$b" "$(hash "$b")"
rmdir "$root/delivery-pilot/.deploy-lock"
run "$b" "$(hash "$b")"
grep -Fq "$b" "$TARGET"
[[ "$(cat "$root/../neighbor-test.txt")" == 'neighbor sentinel' ]]
grep -Fq 'smartlearning-control-center' "$root/control-center/index.html"
rm "$TARGET"
ln -s "$root/../neighbor-test.txt" "$TARGET"
expect_fail "$a" "$(hash "$a")"
[[ "$(cat "$root/../neighbor-test.txt")" == 'neighbor sentinel' ]]
rm "$TARGET"
echo 'Delivery fixture checks passed: isolated target, valid release, rollback on simulated/HTTP failure, hash mismatch, lock, symlink rejection, neighbor preservation.'
