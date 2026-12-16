# P01 — Task registry evidence

- Baseline: 38 meaningful tasks, consecutive 1–38, phases P00–P19, D004/D005 compliant. Three accepted P00 contracts copied from the historical bootstrap ledger without resetting their completion.
- Runtime checks: 39 assertions passed on exact GitHub branch source read back into JavaScript V8. Includes dependency/order, stale revision/SHA, duplicate dispatch, pause, review validation, bounded retries, out-of-scope changes, stable baseline, verified merge/deploy completion and STOP.
- Contract checks: 43 assertions passed for both JSON Schema documents using a dependency-free checker of the keywords actually used. This is not a general-purpose JSON Schema engine.
- Test command for future CI: `node tests/orchestrator/task-machine.test.mjs`. The equivalent test functions were executed in V8; the Node command itself was not run here.
- Tested code commit: 04f530cc28bad7ab8d5ade0bdd070d6efb962222. Test review fixtures are synthetic, not real AI approvals.
- Manager self-verification under D005; no independent review claimed. No CI, real persistent transaction/lock, authenticated server, SSH, live deployment or rollback claimed. P02/P04 own those integrations. The pure state machine expects trustworthy evidence events from the future authenticated adapter.
- P01 is not deployable. P00 remains 3/38 (7.89%) until P01 actually merges and completion is recorded. After P01 completion: 4/38 (10.52%, truncated to two decimals), P02-T01 becomes eligible.
