#!/usr/bin/env bash
set -euo pipefail
# Install outside document root, owned by the existing hosting account.
# Bind the deployment key to this forced command, not a general shell.
command="${SSH_ORIGINAL_COMMAND:-}"
pattern='^deploy ([a-f0-9]{40}) ([a-f0-9]{64})$'
if [[ "$command" =~ $pattern ]]; then
  exec bash "$HOME/.smartlearning-deploy/host-pilot.sh" "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}"
fi
echo "Only the SmartLearning pilot deployment command is permitted" >&2
exit 2
