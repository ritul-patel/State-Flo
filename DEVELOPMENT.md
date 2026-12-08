# Implementation checklist

## Hackathon MVP

- Responsive editor, five-step report with text export, filterable sample charts, calculator and State Inspector.
- Atomic IndexedDB snapshots capture the active view, report data and stage, editor selection and scroll, chart and filters, calculator inputs and inspector visibility. Version 1 drafts migrate in place.
- The production build caches its shell for offline restart. Express persists user-initiated handoff checkpoints and accepts signed codes for 24 hours.
- Two tabs editing the same local revision surface a conflict and keep unsaved edits in the stale tab.

**Next step:** practice the demo using a second device and the documented production setup. Keep the handoff server on a trusted network or behind HTTPS.

**Scope limits:** The MVP uses explicit handoff checkpoints and sample chart data. Account-based workspaces, continuous replication and collaborative merge require a later phase.

**Verification:** Typecheck, both Vitest regressions, ESLint, Prettier and the production build passed. Chrome smoke checks verified draft selection and focus recovery, the five report stages, analytics filters, calculator output, competing tabs, checkpoint authorization and handoff between isolated browser profiles, mobile-width layout, offline reload and reconnect. The development frontend and API returned HTTP 200 on override ports 5174 and 3002. A physical-device handoff remains to be exercised.

## Operational state engine

- IndexedDB version 3 preserves prior snapshots and records a stable, randomly generated local device ID beside each revision. The workspace codec copies only declared fields.
- Recovery renders the saved page, active selection and incomplete content before applying editor selection, control focus and semantic scroll anchors. The Inspector exposes captured JSON, timestamped recovery events and measured context restoration time.
- Typecheck, four Vitest regressions, lint, Prettier and the production build passed. Headless Chrome verified selection direction and focus, viewport restoration, offline reload, stale-tab conflicts and handoff between isolated profiles. Device IDs stayed stable on reload and differed across profiles.

**Next step:** demo handoff on two physical devices with the documented production setup.

**Blockers:** None for local recovery. Physical-device handoff remains unverified.

## Live cross-device sync

- Express authenticates by 24-hour workspace-scoped codes. Connected devices exchange revisioned shared state and separately track the latest resume context over WebSockets. Server acknowledgments follow persistent writes.
- Local cloud caches isolate each workspace and retain offline edits and pending flags. Reconnect replays updates against their base revision. Conflicting edits stay local until resolved. Resume Workspace explicitly applies the synchronized view.
- Two isolated Chrome profiles verified access checks, live draft and workflow changes, calculator state, explicit resume, offline replay, outbox recovery after reload, conflict handling and acknowledged persistence across a backend restart. Six IndexedDB regressions cover migration, durable outbox metadata, competing writers and snapshot allowlisting.

**Next step:** rehearse the documented two-device demo on the intended network.

**Blockers:** Physical-device testing remains open. This single-process demo uses edit codes. Account-based roles and collaborative merge remain future work.

## Offline recovery and field conflicts

- The production worker caches a complete versioned shell. The workspace stays editable offline and restores pending edits from IndexedDB after a refresh.
- IndexedDB version 5 stores each synced workspace's merge baseline, unresolved field IDs and recent events. Reconnect merges independent fields. When two devices change the same field, both values remain available for an explicit choice.
- The cloud strip distinguishes local-only, pending and cloud-synced states. The State Inspector shows timestamped recovery, synchronization and conflict events.
- Eleven Vitest tests, typecheck, lint and production build passed. Two isolated Chrome profiles verified offline refresh, pending isolation, independent merges, two simultaneous conflicts, both resolver choices, conflict recovery after an offline refresh, Inspector history and persistence across a server restart.

**Next step:** rehearse the offline and conflict demo on the intended devices.

**Blockers:** Physical-device testing remains open. Concurrent changes inside one draft or calculator expression require a user choice.

## Final submission review

- Final production browser checks passed for all six requirements. The initial 320 px clipping issue was fixed and verified at 320, 390 and 768 px. Sync badges, the recovery notification and the State Inspector now expose distinct local, pending and cloud states.
- Eleven tests, typecheck, lint, formatting and production build passed. See [TEST_REPORT.md](TEST_REPORT.md) for the checklist, observations, timing samples and limitations.

**Next step:** run the documented two-profile check against the existing HTTPS demo endpoint before sharing it.

**Blockers:** The public host and physical devices were not tested in this review. No deployment was performed.

## Presentation content

- Created PPT_CONTENT.md with six requested slides, architecture diagrams and speaker notes grounded in the implementation and test report.
- Next step is to replace the participant name placeholder and rehearse the demo.
- Blocker: physical-device and public HTTPS checks remain unverified.

## Chrome and Edge sync repair

- Reproduced an Edge tab receiving a newer WebSocket revision without applying it after another tab advanced its IndexedDB cache revision. The app now applies remote updates in memory and retries local writes only when rebasing can preserve pending edits and conflicts. The cloud badge checks the applied revision.
- Playwright with installed Chrome and Edge verified the same authorized workspace, different device IDs, matching acknowledgment and disk revision, live edits after a cache collision, reload, resumed analytics context, offline conflict resolution, and reconnect through a server restart.
- For the local demo, open the same full URL in both browsers. The verified build is running on port 3010. Account sign-in is unavailable. Access uses the workspace code.

## Final submission package

- Updated the README and separated automated results from the participant’s manual results. Prepared presentation content, a timed demo script and GitHub instructions.
- Next step is to record the demo and submit the reviewed repository and presentation.
- The participant name placeholder remains. The project folder has no Git checkout.
