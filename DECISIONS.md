# Owner-approved decisions

## D001 — Public repository
Date: 2026-12-16
Owner explicitly chose public visibility for `smartlearning`. This supersedes references to a private repository in MASTER_PLAN.md v1.0 only for repository visibility. The administrative panel and credentials remain private. No secrets or private data may enter Git history.

## D002 — Deployment and mobile workflow
Date: 2026-12-16
Owner authorizes routine in-scope merge and deployment after quality gates without per-release approval; owner checks the live frontend. Use the dedicated `/smartlearning/` web directory; Termux SSH is an acceptable deployment trigger without cron. No authorization to alter unrelated sites or expand scope. Automatic deployment and rollback remain unverified.

## D003 — Reusable project governance
Date: 2026-12-16
Owner directed that the general development rules established today apply to future projects. Adopt Global Project Governance v1.0 at https://github.com/yahyaelahimiavagh-arch/smartlearning/blob/820bdf21deb8f87524010caeb6c1478edb777bec/governance/GLOBAL_PROJECT_GOVERNANCE.md. Keep educational and project-specific decisions separate. Project-specific access and deployment targets still require verification.

## D004 — Strict global task order and project progress
Date: 2026-12-16
Owner requires the mobile Control Center to display the entire approved project task sequence from beginning to end, with consecutive global numbers (1 through N), one current task and a real overall progress percentage (0–100). No skipping or out-of-order execution. All future tasks remain visible but locked until every preceding task is COMPLETED. A blocked or paused task prevents dispatch of its successors; no new tasks are created autonomously.
During P01, derive and freeze a finite full-project baseline registry, including P00 tasks and all remaining phases P01–P19, before P02 implementation. Each task has a stable ID, consecutive global order, bounded deliverable, prerequisites and acceptance criteria. Count a task only after verified completion, including deployment when required. Overall progress = 100 * completed approved baseline tasks / total approved baseline tasks. Show numerator and denominator; cap displayed rounded value below 100 until every task completes. Before the full denominator is established, show progress as pending baseline, not an invented percentage. Separately show the current phase and its progress. Revisions do not increase completed count. Changes to the baseline require explicit owner authorization, versioned decision and transparent recalculation. Preserve historical IDs and accepted evidence. Additions cannot bypass the active task or trigger work automatically.
This is a refinement of existing master-plan sections 11, 12, 14, 15 and Control Center requirements, not an additional product feature or phase. Apply the same sequential baseline principle to future projects under the shared development policy unless the owner specifies an exception.

## D005 — Lean delivery and risk-based review
Date: 2026-12-16
Owner directs approximately 30–50 substantial sequential tasks for the whole SmartLearning project, not hundreds of microtasks. Aim for 36–40; finalize the count in P01 based on meaningful deliverables. Preserve the 20 master-plan phases as grouping labels, not extra execution tasks. No separate milestones merely for tests, documentation or routine verification. Batch cohesive features and curriculum increments without weakening educational quality. Owner reviews the deployed frontend; no routine release confirmation. Independent AI review is selective, not mandatory for routine setup/documentation; retain essential risk-proportionate tests, security and deployment health/rollback. Do not mark unchecked work tested. Use Gemini/Claude when substantively helpful; no redundant calls or unnecessary review loops. This supersedes contrary blanket independent-review requirements in master plan v1.0 and prior decisions. Adopt shared governance v1.1 at https://github.com/yahyaelahimiavagh-arch/smartlearning/blob/879e8148be7a96f2393374b5dfc3caf59b68ead7/governance/GLOBAL_PROJECT_GOVERNANCE.md for current and future projects. D004 sequential order and honest overall progress remain in force.
