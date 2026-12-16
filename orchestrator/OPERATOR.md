# SmartLearning — Operator workflow (P02-T02)

The portfolio roadmap remains public and read-only. This tool is internal source code, not a deployed webpage or public write endpoint. It runs only on an owner's authenticated machine via GitHub CLI. ChatGPT can perform the same owner-authorized repository operations in the mobile conversation; external model dispatch remains manual.

## Usage
Requires Node.js 18+ and an existing authenticated GitHub CLI session with repository-owner push permission. No new services or API keys are required. From the checked-out repository:

```sh
node orchestrator/operator-cli.mjs status
node orchestrator/operator-cli.mjs dispatch --copy --open
node orchestrator/operator-cli.mjs recover --copy
node orchestrator/operator-cli.mjs pause
node orchestrator/operator-cli.mjs resume
node orchestrator/operator-cli.mjs submit /local/path/execution-report.json
node orchestrator/operator-cli.mjs review --copy --open
node orchestrator/operator-cli.mjs review-report /local/path/review-report.json
node orchestrator/operator-cli.mjs revise
```

Clipboard/open flags optionally use existing Termux utilities; if unavailable, copy the displayed prompt and open the printed URL manually. If the write is interrupted, use status/recover, never dispatch blindly. The operator never sends a task to another service automatically.

## Safety and source of truth
- One canonical PROJECT_STATE.md, with SL_PUBLIC_STATE and bounded SL_OPERATOR_STATE metadata. The baseline registry remains unchanged.
- Read registry/state at the same repository SHA. Owner authentication, current-main check and file blob compare-and-set protect state writes. If repository permissions or branch protection prevent the write, stop rather than bypass.
- Only the current task can dispatch. Recover is read-only and returns the same attempt; pause/resume preserves the attempt. An unavailable GitHub connection prevents a new prompt.
- Reports are local JSON, bounded to 64 KiB; validate exact task, attempt, dispatch base, open same-repository PR head, criteria, allowed paths and ancestor comparison. Store only digest, verdict and PR identifiers; never publish raw reports or secrets.
- A structurally valid report is not acceptance or independent proof. The project manager still verifies evidence, required review and merge/deployment gates. This tool cannot mark milestones complete or merge PRs.
- On manager-verified completion, record evidence, advance the canonical completed count by one, and remove the old SL_OPERATOR_STATE marker in the same authorized state update.
- No portfolio HTML or server configuration changes. D006 remains in effect.

## Verification
34 assertions on exact read-back core JavaScript passed: sequential eligibility, duplicate dispatch/submission, pause, recovery, stale SHA, PR scope, required review and three-attempt limit. 11 additional mocked adapter assertions passed: owner check, read-only status, persistence before clipboard/open, duplicate prevention, recovery without write, network failure and stale main protection. Test fixtures do not represent real external reviews or GitHub API calls. The portable Node runner is `node tests/control-center/operator.test.mjs`; its equivalent functions were executed in V8, not on the owner's Termux. Real external session, actual PR/review cycle and CLI/device behavior are to be verified during P03. GitHub connector access is available for the manager's authorized operations; no live CLI auth or CI execution is claimed.
