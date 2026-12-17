#!/usr/bin/env bash
set -euo pipefail
# Install over the existing forced-command.sh; v2 is a distinct, fail-closed protocol.
cmd="${SSH_ORIGINAL_COMMAND:-}"
pattern='^deploy-v2 ([a-f0-9]{40}) ([a-f0-9]{64})$'
[[ "$cmd" =~ $pattern ]] || { echo "Only SmartLearning deploy-v2 is permitted" >&2; exit 2; }
sha="${BASH_REMATCH[1]}"; hash="${BASH_REMATCH[2]}"
main=$(git ls-remote --exit-code https://github.com/yahyaelahimiavagh-arch/smartlearning.git refs/heads/main | cut -f1)
[[ "$main" == "$sha" ]] || { echo "Only current main may be deployed" >&2; exit 3; }
exec bash "$HOME/.smartlearning-deploy/host-release.sh" "$sha" "$hash"
