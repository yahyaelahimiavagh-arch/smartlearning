# Decisions / ADRs

## ADR-0001 — Public repository
- Date: 2026-12-16
- Status: Accepted by product owner
- Decision: Keep `smartlearning` public to avoid GitHub plan limitations. This explicitly supersedes the repository visibility requirement in Master Plan v1.0; other scope and acceptance gates remain in force.
- Consequences: All committed code, history, issues, logs and artifacts must be safe for public exposure. Do not commit credentials, actual server access details, personal learner data, private reports or raw deployment evidence. Keep the runtime Control Center authenticated and private.
- Verify actual branch protection and merge settings before relying on automatic delivery. Public visibility is not authorization to expose data, purchase services or publish an incomplete learner application.
- Master plan bootstrap commit: 27973ba37e47065b9c6068315939ab2989f3dca0.
