# P01 — Task Registry (locked)

Dependency: P00 accepted with independent review. No P01 implementation before the gate.

Executor: Claude or ChatGPT, designated at dispatch. Reviewer: independent agent.

Objective: implement a small machine-readable task registry, state machine, acceptance and transition validation from sections 11–12 and 15 of MASTER_PLAN.md. Derive a finite initial registry; do not implement P02 or later functionality.

Allowed implementation paths: contracts/task.schema.json, contracts/review.schema.json, governance/TASKS.json, orchestrator/, tests/orchestrator/, evidence/P01*. No edits to master plan, shared governance, deployment config or unrelated files. Assign narrower per-task paths before dispatch.

Acceptance: valid/invalid task and review schema examples; unique IDs and acyclic dependencies; one active task; verified head SHA; bounded retries; stale review rejected; invalid state and duplicate dispatch rejected; no automatic scope expansion; STOP after completion. Record actual test results and independent review before accepting. At most two corrective attempts. No publication required for P01.

## D004 acceptance supplement
Before P02, produce the finite ordered full-project baseline registry with consecutive global order, covering P00–P19, retaining P00 IDs and accepted evidence. Test no skipped or parallel task dispatch, blocked predecessor behavior, denominator stability, revision non-counting, and accurate 0–100% completion (100 only when all tasks complete). Require explicit owner-approved version change for any baseline change. P02 shall render all numbered tasks in order with completed/current/locked/blocked statuses and a real overall percentage. Do not build UI in P01.
