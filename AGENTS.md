# StateFlow engineering guide

Read PROJECT_CONTEXT.md and DEVELOPMENT.md before changing scope. Preserve the working baseline and keep local development credential-free.

- Frontend owns accessible workspace UI and Zustand input capture. The StateSync SDK owns IndexedDB versions and atomic commits. Express owns remote authorization and durable checkpoint storage.
- Use strict TypeScript, workspace imports, ESLint and Prettier. Migrate persisted formats and acknowledge saves only after commit. Preserve edits on conflicts. Render user content as plain text.
- Keep secrets and checkpoint data out of Git and browser snapshots. Verify workspace-scoped tokens on remote reads. Require authenticated sessions, membership checks and PostgreSQL row-level security before adding account-backed shared workspaces.
- Implement only the requested phase. Run README checks and exercise reload, offline and competing clients for recovery changes. Record status, next steps and blockers in DEVELOPMENT.md. Commit or deploy only with explicit approval.

Report DONE, TESTS, RUN, YOU CHECK and BLOCKERS.
