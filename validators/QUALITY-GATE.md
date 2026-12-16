# P04-T01 — quality gate
The public roadmap is unchanged. This PR introduces read-only PR/main regression checks, an active-task and scope gate, pinned checkout action, non-persistent checkout credentials, timeout and concurrency cancellation.

- Manager V8 test execution: 16 gate assertions passed on source read back from GitHub and pinned state. Existing registry, operator and collaboration regression runners are wired into the CI workflow.
- For subsequent PRs the gate code is loaded from the base commit, not from the submitted head. The initial P04 bootstrap necessarily uses the proposed gate; the manager must inspect the bootstrap diff. A PR-editable workflow cannot by itself establish trusted branch enforcement.
- The workflow exposes no deployment credentials or write token. Sensitive paths require explicit manager inspection. It does not grant authority to merge or deploy, nor replace the owner-approved project decisions.
- Repository API confirms admin and push permission; automatic merge is disabled. Actual required check settings, branch/ruleset enforcement, real workflow run, and deployment permissions remain unverified. Do not merge on the assumption that an absent check is a passing check. Do not claim a real CI pass from V8 fixtures.
- No deployment is included. P04-T02 remains locked until this task is accepted on verified evidence.
