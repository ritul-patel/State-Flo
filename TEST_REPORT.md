# StateFlow final test report

**SNH-WD-01 · 8 December 2026**

## Automated results

| Check                                         | Result | Evidence                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vitest                                        | PASS   | 11 tests across 2 suites. IndexedDB, workspace state and field merging.                                                                                                                                                                                                                                      |
| Typecheck, ESLint, Prettier, production build | PASS   | Final sync fix compiled and passed repository checks.                                                                                                                                                                                                                                                        |
| Browser state capture and unfinished workflow | PASS   | Production browser checks restored draft selection, scroll, chart filters and unfinished Analysis. The resumed report completed and exported.                                                                                                                                                                |
| Chrome–Edge Playwright verification           | PASS   | Independent contexts joined the same workspace with distinct device IDs. The server file and acknowledgment matched, and Edge applied Chrome edits after a competing cache write and reload. Also verified Resume Workspace, offline refresh, draft conflict resolution and recovery after a server restart. |
| Conflict regression                           | PASS   | Two isolated Chrome profiles verified independent-field merges, both resolver choices and persisted offline conflicts.                                                                                                                                                                                       |

## Manual results reported by the participant

| Scenario                     | Result                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------- |
| Cross-device synchronization | PASS after the sync fix. Earlier manual run failed because Edge displayed stale data. |
| State recovery               | PASS                                                                                  |
| Conflict resolution          | PASS                                                                                  |
| Offline editing              | PASS                                                                                  |
| Offline refresh and recovery | PASS                                                                                  |
| Reconnection                 | PASS                                                                                  |

The participant reported these manual results separately. They do not constitute verified testing on physical devices or public HTTPS. Deployment and forced browser termination were outside the verified scope.

## Submission secret check

The proposed GitHub file set contained 44 files and excluded runtime data, local environment files and tool settings. A pattern scan found no matching credentials in that set. The built frontend contained no matching private-key or signed-token strings. The running app returned HTTP 404 for the tested environment and signing-key paths. The folder has no Git history to inspect.
