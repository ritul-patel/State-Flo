# Recovery boundary

The workspace applies input immediately in Zustand, then saves the latest pending snapshot. IndexedDB version 5 preserves version 1–4 drafts, report stages, revisions, pending updates and existing installation identifiers. It generates a random identifier once per browser profile and origin. The identifier and revision accompany local snapshots. The SDK compares the expected revision and writes in one transaction. The UI only acknowledges a save after that transaction completes. A competing tab retains its edits in memory and can create a handoff checkpoint before reloading. An abrupt exit can lose the pending transaction.

Startup reads the saved snapshot before rendering its data and applying interaction context. View, report stage and chart selection come from workspace data. Named regions anchor page scroll, named controls restore focus, and the editor restores text offsets, selection direction and relative scroll. Relative offsets adapt to responsive layouts and can clamp at the end of the page. The Inspector measures recovery with a monotonic clock through context application and records timestamped events for the most recent recovery.

The snapshot codec projects only known workspace fields. The issuing and receiving browser keep separate local identifiers. Handoff codes and request authorization are outside workspace snapshots and recovery events.

The production service worker caches the application shell and its versioned assets before activating. It serves the matching shell on offline refresh after the first successful online visit. Live workspace state stays in IndexedDB. The browser connectivity indicator reports browser network state. The handoff UI reports server storage and lookup from actual responses.

Express stores each handoff checkpoint as a distinct file and issues a 24-hour signed token that grants access to that checkpoint. The destination previews the handoff and explicitly confirms replacement. Use HTTPS outside local development and protect the server data directory. An expired code can no longer read a checkpoint. Operators can delete expired files as part of normal disk maintenance.

## Live synchronization

Browser clients send a workspace-scoped JWT in the first WebSocket frame. The server checks its signature, audience, workspace and expiry before sending data. It enforces upgrade origin and payload limits, closes unauthenticated sockets and expires active grants. The device identifier carries no access rights.

Shared report data, workflow stage and calculator state have one optimistic revision. Resume context (view, filters, caret, focus and relative scroll) is a separate lane and leaves another browser's layout in place until Resume Workspace. The server serializes writes per workspace, flushes staged files and atomically replaces the previous state before acknowledging or broadcasting. Store files and the signing key on a persistent volume and use a single Node process.

Each authorized workspace has an isolated IndexedDB cache. The last acknowledged shared values, pending flags, local edits and unresolved field IDs are committed together. After reconnect, the client compares local and server values against that baseline. Independent edits merge and can sync while other fields await resolution. Each conflicting field keeps its local value and current cloud value until the user decides. The calculator expression is one field so a merge cannot remix operands or operators. A migrated cache with pending work and no known baseline treats differing fields conservatively if the server revision advanced.

The server compares revisions on each shared write. Clients rebase after a stale rejection, and identical requests do not increment the shared revision. Remotely applied values bypass the local capture path. The State Inspector records actual recovery, sync, and conflict events in a bounded local history. While disconnected, pending work remains on that device.

Account-based access and character-level collaborative editing are future scope.
