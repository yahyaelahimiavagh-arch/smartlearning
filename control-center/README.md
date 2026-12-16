# SmartLearning Control Center v0.1.0

Public read-only static dashboard under D006. Only `index.html` is a deployable web artifact. The application requires no server-side code, dependency, key, login or write permission.

- Source: same GitHub main commit for registry and project state; fallback is visibly identified as stale if synchronization fails.
- Canonical state: `PROJECT_STATE.md`, including its machine-readable public state marker; never maintain a separate editable completion count.
- Public browser operations: fetch public GitHub data, refresh display, open documentation. No dispatch, pause, report ingestion, merge, deploy or administrative endpoints.
- Deployment target: verified existing SmartLearning web root, independent child `control-center/`; deploy only the pinned HTML using HTTPS, safe path checks and atomic file replacement. Never modify the parent site.
- Removal: remove the known deployed `control-center/index.html` and then the empty `control-center/` directory. No changes to other paths are necessary.
- Direct host access and live browser/HTTP checks remain pending until an authorized SSH deployment.

## Verification
17 initial checks of registry, canonical state, status, percentage, script compilation and static restrictions passed. 10 read-back DOM simulation assertions passed (mocked DOM and fetch, not a real browser): phase/task counts, current task, stale fallback, updated state and pinned commit. No external model review, CI, actual mobile browser or live hosting claim.
