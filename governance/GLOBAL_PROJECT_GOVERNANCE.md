# Global Project Governance — v1.0
Owner-approved reusable development baseline — 2026-12-16

Apply to all future projects unless the owner explicitly records a project-specific exception. This is the common policy, not a product roadmap. Each project maintains its own master plan, authorization, task registry, deployment target and acceptance criteria.

## 1. Scope and continuity
- Start with a finite, versioned master plan and a project constitution, AGENTS.md, decisions, task registry, state and acceptance criteria. Use GitHub as source of truth, not conversation memory.
- Keep one active task initially, one phase at a time; specify objective, prerequisites, allowed files, deliverables, evidence, executor/reviewer, limits and stop condition before dispatch. Use unique IDs and immutable completed records.
- No self-directed scheduled research, endless debates, new tasks, version churn, unrelated changes or scope expansion. New ideas go to backlog; only owner-approved scope changes become tasks.
- Research only against a bounded question, relevant credible sources and a defined deliverable. Reject irrelevant findings, duplicates, fabricated evidence and placeholder work.
- Keep context small and task-specific. Start fresh agent sessions and record a concise handoff with commit SHA, evidence, blockers and exact next eligible action. Never restart accepted work without documented justification and authorization.

## 2. Roles and human control
- ChatGPT is project manager and may execute assigned work; Claude primarily implements; Gemini researches and independently reviews. Adapt roles to actual capabilities and project needs. An executor cannot provide its own independent approval.
- Owner works primarily on mobile, dispatches external agents through explicit copy/open actions and reviews deployed frontend. Do not assume access to another AI account or paid API; read-only agents may return structured reports for ingestion.
- Prefer a small mobile control interface; no permanent personal computer or automatic self-research required. Owner can pause dispatch. No next task runs without an eligible approved contract and required human dispatch where needed.
- At most two corrective attempts after initial submission, one independent review per attempt; then BLOCKED. No fabricated approval or evidence. Provider outage, permission failure and exhausted budget stop rather than loop.

## 3. Engineering and acceptance
- Keep consistent folder structure, modular code/content, clear interfaces and separate production, configuration and secrets. Protect approved UI/UX and existing functions against unrequested redesign.
- Work in bounded changes; check scope diff, unit/integration/regression tests, security, accessibility/mobile behavior and applicable platform compliance. Validate outputs against schema and task-specific acceptance criteria.
- Reviews bind to exact head SHA; a change invalidates old approval. Require independent review when specified; automated tests are not a substitute for content/semantic judgment. Record real status; no unverified percentages.
- Use idempotent dispatch and deploy, one active execution lock, finite retries and stop on completion. Do not claim success without tool evidence.
- Routine in-scope merge and deployment need no owner confirmation after applicable quality gates and verified project-specific access/authorization. Never bypass failing checks, force push, delete data, alter unrelated sites or deploy to unverified targets. Preserve last healthy release; health check after deployment, rollback on failure and report. Owner checks live frontend, reports defects; fix through bounded tasks.
- Use isolated hosting paths and deploy only approved web artifacts. Keep credentials and private data out of source, logs, prompts and public web root. Restrict admin interface and credentials; least privilege. Do not publish unrelated private data to public repositories. Public/private choice is project-specific.
- No assumption that deployment automation is already configured. Termux SSH is an acceptable manual trigger; no cron dependency unless needed and approved.

## 4. Cost and completion
- Reuse existing services, prefer free or low-cost transferable solutions, compare alternatives and full renewal costs before any purchase. No new paid API, subscription, VPS or domain without owner's decision.
- Project ends when approved deliverables pass evidence-based acceptance and applicable production health checks. No automatic expansion after final STOP.
- Status must distinguish planned, implemented, independently reviewed, merged and deployed. Report blockers plainly; only claim actions actually performed.

## Adoption
At the start of a new project, link to a pinned version of this document from its AGENTS.md, record the adopted version and project-specific decisions, then create its own master plan. This policy does not grant tools, credentials or permission to operate on unrelated systems. Do not rewrite this baseline without explicit owner direction.
