# StateFlow

**SNH-WD-01 · Web Development · StateSync Web**

StateFlow is a report workspace that remembers where you left off. Refresh the page or switch browsers to recover your draft, report step, chart filters, calculator inputs, and editor position.

## Run locally

Use Node.js 22.12+ and npm. From the project folder, run:

```bash
npm ci
npm run build
npm run start -w backend
```

Open [the workspace](http://127.0.0.1:3001/) and check [backend health](http://127.0.0.1:3001/health). Open the same URL in both browsers. For the offline demo, load the production app online once so its Service Worker can cache it.

## Try the demo

1. **Capture work.** Open **Report**, enter a title, and advance to **Analysis** with a draft. Add a note, wait for **Saved on this device**, and refresh. The report opens at the same step.
2. **Sync and resume.** In the first browser, click **Cloud workspace → Create cloud workspace** and copy the access code. In the second browser, use **Cloud workspace → Join workspace** with that code. Draft edits appear in both browsers. Click **Resume Workspace** to restore the latest synced view and editor context.
3. **Work offline.** In one browser, use DevTools → **Network → Offline**. Edit **Working draft**, wait for the local save, and refresh. The edit stays pending. Select **No throttling** to reconnect and sync it.
4. **Resolve a conflict.** Repeat the offline test, but edit **Working draft** differently in the connected browser before reconnecting. Compare the two values and select **Keep my version** or **Use cloud version**. Open **Sync and conflict events** in the **State Inspector** to see what happened.

## How it works

| Layer             | Implementation                                                                                                                                                   |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace         | React, TypeScript, Vite, Tailwind and Zustand. Includes a five-step report, text export, calculator and analytics with sample data.                              |
| Local recovery    | IndexedDB stores workspace snapshots and pending edits. A Service Worker caches the production app for offline reloads.                                          |
| Live sync         | Express validates workspace access codes. WebSockets exchange updates using server revisions, and the backend saves revisions to disk before acknowledging them. |
| Conflict handling | Independent fields merge automatically. Concurrent changes to the same field require a choice.                                                                   |

The demo uses 24-hour workspace access codes. The backend stores data under `backend/.data` by default. Use a private persistent `STATEFLOW_DATA` directory when hosting. Offline refresh requires localhost or HTTPS.

## Verification

The production build and 11 automated tests passed. Playwright verified live updates and recovery between independent Chrome and Edge contexts. The participant also passed the core manual workflows. See the [test report](TEST_REPORT.md) and [presentation content](PPT_CONTENT.md).
