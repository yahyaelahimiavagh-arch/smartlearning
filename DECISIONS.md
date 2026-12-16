# Owner-approved decisions

## D001 — Public repository
Date: 2026-12-16
Owner explicitly chose public visibility for `smartlearning`. This supersedes references to a private repository in MASTER_PLAN.md v1.0 only for repository visibility. The administrative panel and credentials remain private. No secrets or private data may enter Git history.

## D002 — Deployment and mobile workflow
Date: 2026-12-16
Owner authorizes routine in-scope merge and deployment after quality gates without per-release approval; owner checks the live frontend. Use the dedicated `/smartlearning/` web directory; Termux SSH is an acceptable deployment trigger without cron. No authorization to alter unrelated sites or expand scope. Automatic deployment and rollback remain unverified.
