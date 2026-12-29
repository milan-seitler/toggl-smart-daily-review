# Review yesterday

An independent interaction prototype for Toggl. A freelancer opens their laptop the morning after leaving a phone timer running. Two earlier logs overlap, and two hours of planned work have no logs.

The review opens in the Timer’s daily Split view. All people, clients and records are fictional. There are no API calls to Toggl.

## Run locally

Use Node.js 22.12+ and npm. Run `npm ci`, then `npm run dev` and open [the prototype](http://127.0.0.1:5186/). Run `npm test` for the time and sync rules. The production build command is `npm run build`. Serve the contents of `dist/` on a static host.

## Try it

1. Set the call to **16:37–17:07** and save. Only the half hour on the call counts. The timer stops without waiting for the rest of the review.
2. Pick **14:00** as the task switch. The two logs now cover 90 minutes in total. Drag the divider or use the arrow keys to try a different minute.
3. Select just **Prototype revisions, 15:00–16:30**. Save the 90 minutes. The first 30 minutes remain empty. With all entries billable, the result is **3h 30m**.
4. Open **View on iPhone** to check the four entries, stopped timer and total. Check the history icon to see what changed.

Try a different answer. Leave the gap empty, enter a custom interval, or mark work non-billable. Restart from **Display preferences → Reset example**.

## Two views, one browser

The phone can also be opened at [/?phone](http://127.0.0.1:5186/?phone) in a second tab on the same origin and browser profile. Both tabs use local storage. A hard refresh keeps saved edits. Unsaved previews stay local to the editor.

To simulate a delayed sync, open the phone settings and turn off **Internet connection** before saving on the web. The phone retains its last received snapshot and becomes read-only. Reconnect to receive the latest revision. This models acknowledgement with a short delay. It does not communicate with a physical phone or another browser. A real implementation would need device acknowledgement, write failure handling and conflict resolution.

## Boundaries

- The example starts on Tuesday, December 29, 2026 at 09:12 local time. It uses a simulated morning and one time zone. The calendar focuses on the relevant afternoon.
- One freelancer, one project and one client. Billing is enabled. The overlapping tasks represent a handoff, with no simultaneous work. There’s no automatic claim that all planned time was worked.
- Totals include stopped logs. Overnight calls are divided at local midnight for the day totals. Suggested work is clipped to the original 14:30–16:30 gap. Select either or both parts, or replace them with one custom log.
- The sidebar, reports and today’s timer provide context. The prototype does not implement full project administration, locked time, billing exports, notifications or production offline editing.

## Built with

React, [Radix Primitives](https://www.radix-ui.com/primitives) for the dialogs, popovers, switches, tooltips and slider, [Loading](https://github.com/jakubkrehel/loading) by Jakub Krehel, [Tabler Icons](https://tabler.io/icons) and [Inter](https://rsms.me/inter/). Motion uses short transitions and respects reduced motion.

The web UI follows the signed-in Toggl Timer. Product references include [planned and logged time](https://docs.toggl.com/planned-vs-logged-time-in-toggls-calendar), [timer controls](https://docs.toggl.com/time-tracking-in-toggl-2-0) and [mobile behavior](https://docs.toggl.com/toggl-mobile-app). The review workflow is a proposal. Toggl’s name and [app icon](https://app.toggl.com/focus-v2-inactive.svg) belong to Toggl.
