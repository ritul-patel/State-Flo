# SNH — Build. Break. Innovate.

## Slide 1 — Basic Information

- **Full name** — [Participant name]
- **Track** — Web Development
- **Project ID** — SNH-WD-01
- **Project title** — StateFlow — Intelligent Workspace Continuity
- **Tagline** — Your device changes. Your workflow doesn't.

**Speaker notes:** Introduce the participant and StateFlow as a report workspace designed to resume operational context.

## Slide 2 — Problem & Context

- **Problem** — Interruptions can leave users reconstructing drafts, report progress and dashboard context.
- **Users** — People preparing reports or working with dashboards on changing devices or unreliable networks.
- **Stakeholders** — Report authors, reviewers and teams relying on workflow continuity.
- **Operational relevance** — Retaining working context can reduce repeated setup and help users continue interrupted tasks.
- **Challenge** — SNH-WD-01, StateSync Web — Websites That Resume Themselves.

**Speaker notes:** Frame productivity benefits as expected outcomes. The project has not measured real-world time savings.

## Slide 3 — Solution Overview

- Capture drafts, workflow stage, filters, selection and temporary calculations.
- Save locally, synchronize shared data and let users resume context on another browser.
- Merge independent fields and present both values for same-field conflicts.
- Built a report workspace, StateSync SDK, local recovery and authenticated live sync.
- Stack used — React, TypeScript, Zustand, Tailwind, IndexedDB, Node.js, Express and WebSockets.

```mermaid
flowchart LR
  A["Workspace interaction"] --> B["StateSync SDK"]
  B --> C["IndexedDB snapshot"]
  C --> D["Pending updates"]
  D -->|"Reconnect / WebSocket"| E["Express sync server"]
  E --> F["Persistent server files"]
  E --> G["Authorized second browser"]
  G --> H["Resume Workspace"]
  D --> I["Field merge / conflict choice"]
```

**Speaker notes:** Offline edits remain on the originating device until it reconnects. Resume Workspace applies the latest synchronized view and interaction context.

## Slide 4 — Web Development

- **Frontend** — React/Vite interface with Zustand state and responsive Tailwind styling.
- **Local engine** — Versioned IndexedDB snapshots and a Service Worker for offline shell reload.
- **Backend** — Express HTTP API and workspace-authorized WebSockets with revision checks.
- **Storage** — Local IndexedDB and persistent server files.
- **Workspace** — Editable draft, five-step report, sample-data dashboard, calculator and State Inspector.

```mermaid
flowchart LR
  UI["React workspace"] --> SDK["StateSync SDK"]
  SDK <--> IDB[("Browser IndexedDB")]
  UI -->|"HTTP: create workspace"| API["Express API"]
  UI <-->|"Authorized WebSocket"| API
  API <--> FILES[("Server workspace files")]
  SW["Service Worker shell cache"] --> UI
```

**Speaker notes:** The server validates signed workspace access codes and acknowledges updates after saving. Dashboard charts use labeled sample data.

## Slide 5 — Impact & Demo Summary

- **Expected benefit** — Less repeated navigation and re-entry after interruptions.
- **Differentiator** — Resume working context alongside report content.
- **Demo** — Start an unfinished report, create a cloud workspace and join it in a second browser.
- **Demo** — Go offline, edit and refresh, then reconnect and observe pending changes sync.
- **Judges should notice** — Resume Workspace, field-level conflict choices and the State Inspector event history.

**Speaker notes:** Playwright verified Chrome-to-Edge sync, and the participant confirmed the core scenarios manually. The demo uses 24-hour workspace edit codes.

### Web Development checklist

| Requirement                         | Status      | Evidence                                                                             |
| ----------------------------------- | ----------- | ------------------------------------------------------------------------------------ |
| State capture                       | Implemented | Draft, selection, scroll, view, filters and workflow fields restored on refresh.     |
| State synchronization               | Implemented | Authorized profiles exchanged live updates and retrieved server state after restart. |
| Conflict resolution                 | Implemented | Independent fields merged. Same-field versions remained available for a choice.      |
| Cross-device recovery               | Implemented | A second browser profile resumed the unfinished workspace.                           |
| Offline/online transition           | Implemented | Offline refresh restored pending edits and reconnect synchronized them.              |
| Restoration of unfinished workflows | Implemented | An unfinished Analysis step reopened and continued to completion.                    |

**Speaker notes:** These statuses reflect the recorded implementation and local browser-profile tests. Physical-device testing remains open. See [TEST_REPORT.md](TEST_REPORT.md) for the test conditions and limitations.
