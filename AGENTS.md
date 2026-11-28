# Repository agent instructions

Read README.md, ARCHITECTURE.md, docs/SCOPE.md, docs/SECURITY.md and PROGRESS.md before changing this workspace. Apply these instructions to all code, documentation, migrations, dependencies and infrastructure. Follow the user's explicit request and treat attached proposals as project evidence.

- Add one PROGRESS.md entry for each user prompt that affects this project, even for documentation-only changes or investigations. Capture the prompt's full actionable intent and constraints, all material file changes, decisions and reasons, verification results, unresolved items and the next dependency. Append follow-ups as they occur and update the entry before reporting completion. Preserve history and omit secrets and private data.
- Keep frontend, use-case, persistence and provider responsibilities separate. Use strict TypeScript, readable names and narrow interfaces. Reuse existing code and add abstractions when there is an established need.
- Validate all external inputs and authorize all business operations in NestJS. Preserve branch isolation, transactions, idempotency, auditability, privacy and historical values. Follow docs/SECURITY.md.
- Preserve existing user changes. Review migrations for integrity and live-data impact. Keep source documents, generated output and secrets out of tracked files. Use placeholders in examples.
- Run relevant checks and verify behaviour at normal entry points. Record actual results, skipped checks and reasons. Avoid claiming a deployment or provider integration without verification.
- Update the owning architecture, scope or security document when a decision changes. Complete work within scope and record remaining dependencies.
