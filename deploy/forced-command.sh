#!/usr/bin/env bash
set -euo pipefail
# Install outside document root, owned by the existing hosting account.
# Bind the deployment key to this forced command, not a general shell.
command="${SSH_ORIGINAL_COMMAND:-}"
pattern='^deploy ([a-f0-9]{40}) ([a-f0-9]{64})$'
if [[ "$command" =~ $pattern ]]; then
  sha="${BASH_REMATCH[1]}"
  hash="${BASH_REMATCH[2]}"
  main=$(git ls-remote --exit-code https://github.com/yahyaelahimiavagh-arch/smartlearning.git refs/heads/main | cut -f1)
  [[ "$main" == "$sha" ]] || { echo "Only current main may be deployed" >&2; exit 3; }
  exec bash "$HOME/.smartlearning-deploy/host-pilot.sh" "$sha" "$hash"
fi
echo "Only the SmartLearning pilot deployment command is permitted" >&2
exit 2
