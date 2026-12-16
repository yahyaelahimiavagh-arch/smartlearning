# P01 — Task Registry (locked)

Dependency: P00 accepted with evidence under D005 risk-based review. No P01 implementation before the gate.

Executor: Claude or ChatGPT, designated at dispatch. Reviewer: independent agent if materially useful for architecture/security; routine checks by executor.

Objective: implement a small machine-readable task registry, state machine, acceptance and transition validation from sections 11–12 and 15 of MASTER_PLAN.md. Derive a finite initial registry; do not implement P02 or later functionality.

Allowed implementation paths: contracts/task.schema.json, contracts/review.schema.json, governance/TASKS.json, orchestrator/, tests/orchestrator/, evidence/P01*. No edits to master plan, shared governance, deployment config or unrelated files. Assign narrower per-task paths before dispatch.

Acceptance: valid/invalid task and review schema examples; unique IDs and acyclic dependencies; one active task; verified head SHA; bounded retries; stale review rejected; invalid state and duplicate dispatch rejected; no automatic scope expansion; STOP after completion. Record actual test results and any required risk-based review before accepting. At most two corrective attempts. No publication required for P01.

## D004 acceptance supplement
Before P02, produce the finite ordered full-project baseline registry with consecutive global order, covering P00–P19, retaining P00 IDs and accepted evidence. Test no skipped or parallel task dispatch, blocked predecessor behavior, denominator stability, revision non-counting, and accurate 0–100% completion (100 only when all tasks complete). Require explicit owner-approved version change for any baseline change. P02 shall render all numbered tasks in order with completed/current/locked/blocked statuses and a real overall percentage. Do not build UI in P01.

## D005 acceptance supplement
Target 30–50 total substantial delivery tasks (prefer roughly 36–40), including three existing P00 tasks. Keep P00–P19 as phase groupings, not extra task counts. Combine related implementation, testing and documentation; do not split into microtasks. Assign independent review only where risk or value warrants it. Preserve the full fixed consecutive sequence and meaningful acceptance criteria. No P02 UI implementation here.
