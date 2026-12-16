#!/usr/bin/env bash
set -euo pipefail
wrapper="$(cd "$(dirname "$0")/../.." && pwd)/deploy/forced-command.sh"
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
export HOME="$temp/home" PATH="$temp/bin:$PATH" RECORD="$temp/record"
mkdir -p "$HOME/.smartlearning-deploy" "$temp/bin"
cat > "$temp/bin/git" <<'EOF'
#!/bin/bash
printf '%s\trefs/heads/main\n' "$CURRENT_MAIN"
EOF
cat > "$HOME/.smartlearning-deploy/host-pilot.sh" <<'EOF'
#!/bin/bash
printf '%s %s\n' "$1" "$2" > "$RECORD"
EOF
chmod 700 "$temp/bin/git"
export CURRENT_MAIN=$(printf 'a%.0s' {1..40})
hash=$(printf 'b%.0s' {1..64})
export SSH_ORIGINAL_COMMAND="deploy $CURRENT_MAIN $hash"
bash "$wrapper"
[[ "$(cat "$RECORD")" == "$CURRENT_MAIN $hash" ]]
rm "$RECORD"
for cmd in 'id' 'bash' "deploy $(printf 'c%.0s' {1..40}) $hash" "deploy $CURRENT_MAIN $hash; id"; do
  if SSH_ORIGINAL_COMMAND="$cmd" bash "$wrapper"; then echo "Unexpected acceptance" >&2; exit 1; fi
  [[ ! -e "$RECORD" ]]
done
echo "Forced command tests passed: current main only, shell/old SHA/injection denied."
