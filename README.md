# Toggl · Smart Daily Review

[Open the live prototype](https://toggl-smart-daily-review.milan-seitler.chatgpt.site/) in a desktop browser. No sign-in required.

A freelancer opens their laptop the morning after leaving a phone timer running. Two earlier logs overlap, and two hours of planned work have no logs. This independent prototype explores how Toggl could help the freelancer check yesterday’s records, correct them in the calendar and verify the result on a simulated phone.

The Timer opens in the weekly Calendar. Both plans and all three time entries share the description “Client work”. A calendar icon marks a plan and a clock marks a time entry. This freelancer has no projects, saved clients, tasks or rates. The prototype uses fictional local records and makes no requests to Toggl.

## Run locally

Use Node.js 22.12+ and npm. Run `npm ci`, then `npm run dev` and open [the prototype](http://127.0.0.1:5186/). Run `npm test` for the time and sync rules. The production build command is `npm run build`. Serve the contents of `dist/` on a static host.

## Code map

- `src/scenarios.js` defines the examples. `day.js` turns each day's plans, overlapping pair, additional logs and overnight timer into calendar entries and totals. Monday starts at minute 0. Live timer ticks use seconds.
- `src/logEdits.js` handles individual and bulk edits. `proposal.js` keeps those edits in a draft, reconciles incoming phone changes and applies a batch that can be undone together. The rules are covered by `day.test.js` and `proposal.test.js`.
- `src/main.jsx` connects the workspace and calendar to the review panel and the phone. `useSession.js` shares saved records between views and simulates delivery to the phone. If the browser blocks storage, use the built-in **Mobile app** in the same tab.

## Try it

Reload the desktop prototype to restart with Monday’s **Suggested day**. The weekly summary shows the saved **1h 50m**, including a 20-minute overlap. The running timer is excluded. The preview shows **2h** because it counts the overlap once and ends the timer at 17:00.

1. Choose **Review**. Compare the read-only **Original** on the left with **Review** on the right. Each shows plans and logs side by side. Click an original log to inspect it. Hover over the stars to see why an edit was suggested.
2. Keep the proposed merge of the two overlapping logs into **13:00–14:30**. Click the second plan in **Review** and choose **Log time**. This adds **15:00–16:30** and leaves a half-hour break.
3. Suppose the call lasted 15 minutes longer than planned. Drag the bottom edge of the last entry to **17:15**. The preview now shows **3h 45m** against a **4h** plan.
4. Choose **Accept**. Open **Mobile app** above **Debug menu** and expand the group to check all three saved logs. **Undo** on the web restores the previous records and the draft. Resuming a timer requires confirmation.

To try a different outcome, use **Keep timer running** and **Keep separate entries** in the review panel. With no changes left, choose **Done**. **Smart review** starts a fresh suggestion after **Dismiss** or **Done**. Closing the panel with × keeps a draft with pending changes.

Click **Add time** to fill an uncovered interval or drag in the calendar to draw an entry. Shift-click multiple entries for group actions. **Undo last edit** or Cmd/Ctrl + Z reverses a draft edit. **Display preferences → Show planned time** toggles the plan column.

Use **Debug menu** to try mixed entries, different plan names, an overnight stop, a mobile conflict or an offline phone. **Reset example** resets the current scenario on both simulated devices.

## Two views, one browser

The phone can also be opened at [/?phone](http://127.0.0.1:5186/?phone) in a second tab on the same origin and browser profile. Local storage connects the phone to the active desktop session. Reloading the desktop resets both views. Reloading the phone reconnects to the current session.

Choose **Debug menu → Mobile conflict** to start with a saved end time of 17:15 and a web draft ending at 17:30. **Review changes** opens the comparison. Choose **Use mobile time** on a changed entry to bring that time into the draft. **Accept** saves the draft and **Dismiss** keeps the saved logs. **Reset example** restores the conflict.

To simulate a delayed sync, open the phone settings and turn off **Internet connection** before saving on the web. The phone retains its last received snapshot and becomes read-only. Reconnect to receive the latest revision. This models acknowledgement with a short delay. It does not communicate with a physical phone or another browser. A real implementation would need device acknowledgement, write failure handling and conflict resolution.

## Boundaries

- The example starts on Tuesday, December 29, 2026 at 09:12 local time. It uses a simulated morning and one time zone. The calendar focuses on the relevant afternoon.
- The main example has one week of data. The freelancer decides whether the two overlapping entries belong together and whether to track any of the gap. Plan edits stay in the draft until you accept. The prototype does not calculate invoices.
- Totals include stopped entries. Overnight entries are divided at local midnight. Suggestions cover uncovered portions of plans between the earlier logs and the timer. The user can leave it empty or enter several non-overlapping intervals.
- Undo restores the latest batch together. If this would resume the running timer, the app asks first. A later save invalidates that undo.
- The sidebar and today’s timer provide context. The prototype does not implement full project administration, locked time, billing exports, notifications or production offline editing.

## Built with

React, [Radix Primitives](https://www.radix-ui.com/primitives) for dialogs, popovers, switches and tooltips, [Loading](https://github.com/jakubkrehel/loading) by Jakub Krehel for the sync indicator, [Tabler Icons](https://tabler.io/icons) and [Inter](https://rsms.me/inter/). Press and dialog transitions adapt the timing from Jakub Antalík’s [transitions.dev](https://github.com/Jakubantalik/transitions.dev) recipes 39 and 06. Motion respects reduced motion preferences.

The web UI follows the signed-in Toggl Timer. Product references include [planned and logged time](https://docs.toggl.com/planned-vs-logged-time-in-toggls-calendar), [timer controls](https://docs.toggl.com/time-tracking-in-toggl-2-0) and [mobile behavior](https://docs.toggl.com/toggl-mobile-app). The review workflow is a proposal. Toggl’s name and [app icon](https://app.toggl.com/focus-v2-inactive.svg) belong to Toggl.
