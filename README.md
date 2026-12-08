# StateFlow — Intelligent Workspace Continuity

**SNH-WD-01 · Web Development · StateSync Web — Websites That Resume Themselves**

StateFlow restores a report workspace after reload or interruption. It saves drafts, report progress, calculator inputs, chart filters, and editor context.

## Run the demo

Use Node 22.12+ and npm. From the project folder in PowerShell:

```powershell
npm.cmd ci
npm.cmd run build
$env:PORT = '3010'
npm.cmd run start -w backend
```

Open [StateFlow](http://127.0.0.1:3010/) and check [backend health](http://127.0.0.1:3010/health). Open the same full URL in both browsers. Load once online before testing offline refresh. The production build includes the offline Service Worker.

## What works

- **Document and Report** — Edit a draft and resume the five-step report with fields and progress intact. Download the completed report as text.
- **Analytics and Calculator** — Preserve the chart, filters, and temporary calculations. Analytics uses sample data.
- **Local recovery** — IndexedDB keeps saved work through reloads, including while offline. Pending edits replay on reconnect.
- **Live sync** — In Chrome, choose **Cloud workspace → Create cloud workspace**. In Edge, choose **Cloud workspace**, enter the same access code, and click **Join workspace**. Updates use authorized WebSockets and persisted server revisions. **Resume Workspace** restores the synced interaction context.
- **Conflicts** — Independent changes merge automatically. If both browsers change the same field, compare both values and choose **Keep my version** or **Use cloud version**.
- **Inspector and handoff** — Inspect local and cloud revisions, recovery, sync and conflict events. **Device handoff** also supports point-in-time checkpoint transfer.

The frontend uses React, TypeScript, Vite, Zustand and Tailwind. Express serves the frontend, HTTP API and WebSockets from one origin. Server files persist under `backend/.data` by default. Set `STATEFLOW_DATA` to a private persistent directory when hosting. Demo codes expire after 24 hours and grant workspace access without an account. Offline refresh requires localhost or HTTPS after the initial online load.

## Verify and submit

Run `npm.cmd test`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run format:check`, and `npm.cmd run build`.

- [Test report](TEST_REPORT.md)
- [Presentation content](PPT_CONTENT.md)
- [Demo video script](DEMO_SCRIPT.md)
- [GitHub submission instructions](SUBMISSION.md)
