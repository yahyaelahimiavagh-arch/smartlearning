# Curriculum Auditor v1 — P07-T02

Run node tests/auditor/curriculum-auditor.test.mjs. API validators/curriculum-auditor.mjs: auditMap(plan) and auditBundles(plan,bundles,{requireComplete:false}). Bundle is {lesson,content,practice,assessment,prompts}; input must be read from the trusted course directory by the later loader. This module does not read files or perform network calls.

## Checks
- Map order, unique lesson and objective IDs, matching objective prerequisites, backward-only references, checkpoint scope, unreferenced objectives and missing planned reuse.
- All five content contracts, one primary target, exact map alignment, placeholder markers, duplicate substantial explanations, repeated stimuli and contradictory keys within lesson, practice/test leakage.
- A lesson with planned prior targets must assess at least one; checkpoints must cover all mapped targets. Final assessment must cover all previously introduced non-checkpoint objectives. Listening needs an audio reference and open production needs an aligned task/rubric. These are necessary structural checks, not proof media exists or rubric is valid.
- D008: reuse pool is not a prompt; the existing session/report validator enforces 3+3 and size limits. Real learner history, relevance, selection, and atomic persistence remain P10.

## Status semantics
structural_pass is a check of submitted bundles, not release authorization. requireComplete=true additionally requires every planned bundle and applies level-exit blockers. A later lesson's release_blocker is reported even for an earlier partial batch; it prevents the affected exit lesson or full-level audit, not unrelated first-lesson work. release_ready is always false: the tool has no independent educational evidence or deployment health. Required human/independent review includes factual accuracy, appropriate level, rich examples, validity of answer keys and rubrics, novel equivalent items, actual audio/accessibility, natural cumulative reuse, and prompt quality. A short explanation is a warning, not an automatic pedagogical failure. No claim of semantic duplicate detection, validated instructional quality, or CEFR certification.

## Actual finding on approved Pre-A1 map
EXIT_COVERAGE_GAP in EN-PREA1-020: EN-PREA1-LETTERS-1 through EN-PREA1-LETTERS-4 absent from exit planned_reuses. They appear earlier (weekly checkpoint), but the level-exit blueprint requires every taught objective. Record this concrete blocker until the map is corrected within an authorized curriculum task (before exit assessment, P13). Do not silently change the completed P06 map from P07. Synthetic corrected map test verifies the blocker disappears. P08 first lesson and P11 first seven lessons can proceed. A full release remains blocked. No change to curriculum files, UI, hosting, or real learner records.

The existing protected CI runs previous regression suites, not the new auditor runner; execute exact read-back fixtures separately and integrate at an authorized workflow task.
