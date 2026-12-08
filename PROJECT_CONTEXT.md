# StateFlow project context

**SNH-WD-01 · Web Development · StateSync Web — Websites That Resume Themselves**

Your device changes. Your workflow doesn't.

StateFlow resumes a report workspace after reload, browser interruption or a device change. It captures the active view, draft text and selection, report fields and stage, chart and filters, inspector visibility and scratch calculation.

## MVP scope

React, TypeScript, Tailwind and Zustand provide the frontend. The StateSync SDK commits versioned snapshots in IndexedDB. The production app caches its shell for offline reloads after an initial online visit. Express persists shared revisions and resume points on disk. Two browsers can join a live workspace with a signed, expiring access code. Shared edits propagate automatically. Each device applies the latest navigation and editor context when the user selects Resume Workspace. Explicit handoff checkpoints are also available.

The workspace runs locally without credentials. Share only test data over a trusted network. Public transport requires HTTPS. The charts use labeled sample report data. Revision-based field merging preserves concurrent versions for review. Account-based authorization and character-level collaborative editing are future scope. Describe demo evidence only from verified behavior.
