import test from 'node:test'
import assert from 'node:assert/strict'
import { initialProposal, morning, newExample } from './scenarios.js'
import {
  initial,
  starterDay,
  asGap,
  plansFor,
  countsTwice,
  overlapMinutes,
  unresolved,
  session,
  phoneEntries,
  totals,
  records,
  receive,
  gapParts,
  plannedGap,
  change,
} from './day.js'
import {
  propose,
  selection,
  revise,
  fitTimeline,
  hasRemainingReview,
  changeItems,
  reconcile,
  applyChanges,
  undoBatch,
  availablePlans,
  entryStatus,
} from './proposal.js'
import {
  addPart,
  editPlan,
  dragPlan,
  planDraft,
  shorten,
  logDraft,
  dragLog,
  mergeLogs,
  logSelection,
  editLogs,
  editPhoneLog,
  deleteLogs,
  splitLog,
  duplicateEntry,
} from './logEdits.js'

test('confirming the timer keeps unresolved gaps or edits but clears a timer-only review', () => {
  const resolved = { ...starterDay, overlap: { ...starterDay.overlap, merge: true } }
  const complete = { ...resolved, gap: { start: 870, end: 990, title: 'Client work', billable: false } }
  const confirmed = day => {
    const draft = propose(day)
    return revise(draft, 'call', draft.values.call, false)
  }
  assert.equal(hasRemainingReview(complete, confirmed(complete)), false)
  assert.equal(hasRemainingReview(resolved, confirmed(resolved)), true)
  assert.equal(hasRemainingReview(starterDay, confirmed(starterDay)), true)
  assert.equal(hasRemainingReview(complete, revise(confirmed(complete), 'gap', { ...complete.gap, end: 960 })), true)
})

const differentPlans = {
  ...starterDay,
  plans: [
    { title: 'Research', start: 780, end: 900 },
    { title: 'Design', start: 900, end: 1020 },
  ],
}

test('only uncovered planned minutes inherit a name, never a neighboring log', () => {
  const manual = { title: 'My edit', start: 885, end: 915, billable: false }
  const free = availablePlans({ ...differentPlans, gap: manual })
  assert.deepEqual(free.map(p => [p.title, p.start, p.end]), [
    ['Research', 870, 885],
    ['Design', 915, 990],
  ])
  const blank = { ...starterDay, plans: [{ start: 885, end: 905 }] }
  assert.deepEqual(availablePlans(blank), [{ start: 885, end: 905, title: '', billable: false }])
  assert.deepEqual(availablePlans({ ...starterDay, plans: [] }), [])
  assert.equal(propose(blank).selected.call, false)
  const clients = plansFor(starterDay).map((plan, i) => ({ ...plan, client: String(i) }))
  assert.equal(availablePlans({ ...starterDay, plans: clients }).length, 2)
})

test('each added log counts once, returning a saved log to its original time counts zero', () => {
  const draft = propose(differentPlans)
  const changes = selection(differentPlans, revise(draft, 'gap', draft.values.gap))
  assert.equal(changeItems(differentPlans, changes).length, 4)
  const { day } = applyChanges(session(1, differentPlans), changes)
  const [, research] = records(day)
  const shorter = dragLog(day, research, 'end', 890, false, 1992)
  const edited = { ...day, gap: shorter.value }
  assert.equal(changeItems(day, { gap: shorter.value }).length, 1)
  const back = dragLog(edited, records(edited)[1], 'end', 900, false, 1992)
  assert.deepEqual(selection(day, revise(propose(day), 'gap', back.value)), {})
  const remaining = day.gap.parts[1]
  const removal = changeItems(day, { gap: remaining })
  assert.equal(removal.length, 1)
  assert.equal(removal[0].old.title, 'Research')
})

test('resize stops at protected boundaries and never trims another client', () => {
  const day = { ...starterDay, ...selection(starterDay, propose(starterDay)) }
  for (const flags of [{ locked: true }, { approved: true }, { client: 'Other' }, { billable: true }]) {
    const guarded = { ...day, call: { ...day.call, ...flags } }
    const edit = dragLog(guarded, records(guarded)[0], 'end', 1000, false, 1992)
    assert.equal(edit.guide, 990)
    assert.equal(edit.pushed, undefined)
  }
})

test('a phone correction replaces only the automatic end, including after undo', () => {
  const base = propose(differentPlans, true)
  const draft = { ...revise(base, 'gap', base.values.gap), previous: base }
  const latest = { ...differentPlans, call: { ...differentPlans.call, end: 1060 } }
  const reviewed = reconcile(differentPlans, latest, draft)
  const changes = selection(latest, reviewed)
  assert.equal(reviewed.expanded, true)
  assert.equal(changes.call, undefined)
  assert.equal(selection(latest, reviewed.previous).call, undefined)
  assert.equal(gapParts(changes.gap).length, 2)
  assert.equal(changes.overlap.merge, true)
})

test('stopping now keeps the suggested end, explicit mobile corrections preserve manual web times', () => {
  const base = propose(starterDay)
  const stopped = { ...starterDay, call: { ...starterDay.call, end: 1992, pending: true } }
  assert.equal(selection(stopped, reconcile(starterDay, stopped, base)).call.end, 1020)
  const manual = revise(base, 'call', { ...base.values.call, end: 1050 })
  const corrected = { ...starterDay, call: { ...starterDay.call, end: 1035 } }
  assert.equal(selection(corrected, reconcile(starterDay, corrected, manual)).call.end, 1050)
  assert.equal(corrected.call.end, 1035)
  const declined = revise(base, 'call', base.values.call, false)
  assert.equal(selection(stopped, reconcile(starterDay, stopped, declined)).call, undefined)
})

test('mobile end conflicts stay on the edited log until its time is resolved', () => {
  const base = propose(starterDay)
  const manual = revise(base, 'call', { ...base.values.call, title: 'Client feedback', end: 1050 })
  const latest = { ...starterDay, call: { ...starterDay.call, end: 1035 } }
  const draft = reconcile(starterDay, latest, { ...manual, previous: base }, 'iPhone')
  assert.equal(draft.mobileEnds.call, 1035)
  assert.equal(draft.previous.mobileEnds.call, undefined)
  assert.equal(selection(latest, draft).call.end, 1050)
  const resolved = revise(draft, 'call', { ...draft.values.call, end: draft.mobileEnds.call })
  assert.equal(resolved.mobileEnds.call, undefined)
  const changes = selection(latest, resolved)
  assert.equal(changes.call.end, 1035)
  assert.equal(changes.call.title, 'Client feedback')
  assert.equal(changes.overlap.merge, true)
  assert.equal(revise(resolved, 'call', manual.values.call).mobileEnds.call, undefined)
})

test('a stop, matching times, web updates and title-only edits do not create mobile end conflicts', () => {
  const base = propose(starterDay)
  const manual = revise(base, 'call', { ...base.values.call, end: 1050 })
  const stopped = { ...starterDay, call: { ...starterDay.call, end: 1992, pending: true } }
  const latest = { ...starterDay, call: { ...starterDay.call, end: 1035 } }
  assert.equal(reconcile(starterDay, stopped, manual, 'iPhone').mobileEnds.call, undefined)
  assert.equal(reconcile(starterDay, latest, manual, 'Web').mobileEnds.call, undefined)
  const same = { ...starterDay, call: manual.values.call }
  assert.equal(reconcile(starterDay, same, manual, 'iPhone').mobileEnds.call, undefined)
  const renamed = revise(base, 'call', { ...base.values.call, title: 'Client feedback' })
  const draft = reconcile(starterDay, latest, renamed, 'iPhone')
  assert.equal(draft.mobileEnds.call, undefined)
  assert.equal(draft.values.call.title, 'Client feedback')
  assert.equal(draft.values.call.end, 1035)
})

test('mobile end notices follow each saved log and resolve independently of row order', () => {
  const team = { uid: 'team', title: 'Team sync', start: 870, end: 900 }
  const wireframes = { uid: 'wireframes', title: 'Wireframes', start: 930, end: 990 }
  const day = { ...starterDay, gap: asGap([team, wireframes]) }
  const manual = revise(propose(day), 'gap', asGap([
    { ...team, end: 895 }, { start: 905, end: 915 }, { ...wireframes, end: 980 },
  ]))
  const latest = { ...day, gap: asGap([{ ...team, end: 890 }, { ...wireframes, end: 975 }]) }
  const draft = reconcile(day, latest, manual, 'iPhone')
  assert.deepEqual(draft.mobileEnds, { team: 890, wireframes: 975 })
  const projected = { ...latest, ...selection(latest, draft) }
  const row = records(projected).find(log => log.uid === 'wireframes')
  const edit = logDraft(projected, row, { start: row.start, end: draft.mobileEnds[row.uid] })
  const resolved = revise(draft, 'gap', edit.value)
  assert.deepEqual(resolved.mobileEnds, { team: 890 })
  assert.deepEqual(gapParts(resolved.values.gap).map(log => log.end), [895, 915, 975])
})

test('accepting a web edit keeps mobile changes to other fields and removes deleted siblings, even after undo', () => {
  const sync = { uid: 'sync', start: 870, end: 900, title: 'Team sync' }
  const wireframes = { uid: 'frames', start: 930, end: 990, title: 'Wireframes' }
  const day = { ...starterDay, gap: asGap([sync, wireframes]) }
  const manual = revise(propose(day), 'gap', asGap([sync, { ...wireframes, end: 980 }]))
  const draft = revise(manual, 'call', { ...manual.values.call, title: 'Client work', tag: '', end: 1050 })
  const mobile = { ...wireframes, title: 'Design', start: 945, tag: 'UX' }
  const latest = { ...day, gap: mobile, call: { ...day.call, title: 'Feedback', tag: 'Call', end: 1035 } }
  const next = reconcile(day, latest, { ...draft, previous: manual }, 'iPhone')
  assert.deepEqual(next.mobileEnds, { call: 1035 })
  assert.equal(next.values.call.title, 'Feedback')
  assert.equal(next.values.call.tag, 'Call')
  for (const step of [next, next.previous]) {
    const saved = applyChanges(session(1, latest), selection(latest, step))
    assert.deepEqual(saved.day.gap, { ...mobile, end: 980 })
  }
})

test('switching back to a scenario reconciles phone edits without losing the web draft', () => {
  const state = newExample('split')
  const base = initialProposal(state, 'split')
  const manual = revise(base, 'call', { ...base.values.call, end: 1050 })
  const snapshot = { day: state.day, revision: state.revision, started: state.started, proposal: manual }
  const updated = change(state, 'call', { ...state.day.call, end: 1035 }, 'iPhone')
  const restored = initialProposal(updated, 'split', snapshot)
  assert.equal(selection(updated.day, restored).call.end, 1050)
  assert.deepEqual(restored.mobileEnds, { call: 1035 })
  const reset = { ...state, started: state.started + 1 }
  assert.deepEqual(initialProposal(reset, 'split', snapshot), base)
})

test('a mobile edit can move a log before its neighbors, but cannot overlap them', () => {
  const state = newExample('mixed')
  const log = phoneEntries(state, 0, true).find(row => row.uid === 'wireframes')
  const moved = editPhoneLog(state, log, { start: 720, end: 750 }, morning)
  assert.equal(moved.error, undefined)
  assert.deepEqual(gapParts(moved.state.day.gap).map(row => row.uid), ['wireframes', 'sync'])
  assert.match(editPhoneLog(state, log, { start: 880, end: 910 }, morning).error, /overlap/)
})

test('shortening the first log on web preserves mobile edits and deletion of the second', () => {
  const state = newExample('split')
  const second = phoneEntries(state, 0, true).find(row => row.id === 'second')
  const draft = revise(propose(state.day), 'overlap', shorten(state.day, 'first'))
  function accepted(fields) {
    const updated = editPhoneLog(state, second, fields, morning).state
    const next = reconcile(state.day, updated.day, draft, 'iPhone')
    return records(applyChanges(updated, selection(updated.day, next)).day)
  }
  const renamed = accepted({ start: second.start, end: second.end, title: 'Notes', tag: 'UX' })
  assert.equal(renamed[0].end, 830)
  assert.equal(renamed[1].title, 'Notes')
  assert.equal(renamed[1].tag, 'UX')
  assert.deepEqual(accepted(null).map(row => row.id), ['first', 'call'])
})

test('an intervening duplicate prevents the automatic merge without breaking Smart review', () => {
  const gap = { title: 'Another log', start: 810, end: 835, duplicate: true }
  const day = { ...starterDay, gap }
  const changes = selection(day, propose(day))
  assert.equal(changes.overlap, undefined)
  assert.equal(changes.call.end, 1020)
})

test('overlapping plans never offer the same minutes twice', () => {
  const plans = [{ title: 'Research', start: 780, end: 930 }, { title: 'Design', start: 900, end: 1020 }]
  const day = { ...starterDay, plans }
  assert.deepEqual(availablePlans(day).map(log => [log.start, log.end]), [[870, 930], [930, 990]])
})

test('a synced timer cutting into drafted work leaves the full draft and shows the overlap', () => {
  const base = propose(starterDay)
  const draft = revise(base, 'gap', base.values.gap)
  const latest = { ...starterDay, call: { ...starterDay.call, start: 975, end: 1020 } }
  const changes = selection(latest, reconcile(starterDay, latest, draft))
  assert.equal(changes.gap.end, 990)
  assert.equal(changes.call, undefined)
  assert.equal(overlapMinutes({ ...latest, ...changes }), 15)
})

test('a phone list edit changes only the chosen group member and refreshes the automatic merge', () => {
  const state = session(1, starterDay)
  const second = phoneEntries(state, 0, true).find(log => log.id === 'second')
  const edited = editPhoneLog(state, second, {
    start: second.start, end: second.end, title: 'Wireframes', project: 'Design', tag: 'UX', billable: true,
  }, 1992 * 60).state
  const [first, updated] = records(edited.phone)
  assert.equal(first.title, 'Client work')
  assert.equal(updated.title, 'Wireframes')
  assert.equal(updated.billable, true)
  assert.equal(updated.project, 'Design')
  assert.equal(updated.tag, 'UX')
  assert.equal(edited.day, edited.phone)
  const draft = reconcile(state.day, edited.day, propose(state.day), 'iPhone')
  assert.equal(selection(edited.day, draft).overlap, undefined)
  const removed = editPhoneLog(edited, updated, null, 1992 * 60).state
  assert.deepEqual(records(removed.day).map(log => log.id), ['first', 'call'])
})

test('one overnight list entry backs both calendar halves and keeps second-long timers separate', () => {
  const day = { ...starterDay, call: { ...starterDay.call, end: 1992, pending: true } }
  const timer = { start: 2000 * 60, end: 2000 * 60 + 21 }
  const state = receive({ ...session(1, day), today: [timer] }, 0)
  const call = phoneEntries(state, 0, true).find(log => log.id === 'call')
  assert.equal(call.end, 1992)
  assert.equal(phoneEntries(state, 0).at(-1).end, 1440)
  assert.equal(phoneEntries(state, 1)[0].id, 'call')
  assert.equal(phoneEntries(state, 1, true).length, 1)
  const tick = 2010 * 60
  const corrected = editPhoneLog(state, call, { start: 990, end: 1035 }, tick).state
  assert.equal(corrected.day.call.end, 1035)
  assert.equal(corrected.day.call.pending, undefined)
  const [entry] = phoneEntries(corrected, 1)
  const renamed = editPhoneLog(corrected, entry, { start: entry.start, end: entry.end, title: 'Quick call' }, tick).state
  assert.deepEqual(renamed.phoneToday, [{ ...timer, title: 'Quick call' }])
  assert.deepEqual(editPhoneLog(renamed, entry, null, tick).state.today, [])
})

test('editing and deleting a manual phone log preserves the other days and original identities', () => {
  const other = { uid: 'other', start: 600, end: 620 }
  const weekLogs = { 1: other, 6: { uid: 'sunday', start: 720, end: 780 } }
  const state = receive({ ...session(1, starterDay), weekLogs }, 0)
  const [log] = phoneEntries(state, 6, true)
  const updated = editPhoneLog(state, log, { start: 700, end: 760 }, 1992 * 60).state
  assert.deepEqual(updated.phoneWeekLogs[6], { uid: 'sunday', start: 700, end: 760 })
  const removed = editPhoneLog(updated, log, null, 1992 * 60).state
  assert.deepEqual(phoneEntries(removed, 6), [])
  assert.equal(removed.weekLogs[1], other)
})

test('both suggested logs move at constant duration and resize independently at either edge', () => {
  const day = { ...starterDay, ...selection(starterDay, propose(starterDay)) }
  const [merged, timer] = records(day)
  for (const [log, edge, minute, start, end] of [
    [merged, 'move', 750, 750, 840],
    [merged, 'move', 810, 810, 900],
    [merged, 'start', 762, 760, 870],
    [merged, 'end', 898, 780, 900],
    [timer, 'move', 955, 955, 985],
    [timer, 'move', 1020, 1020, 1050],
    [timer, 'start', 960, 960, 1020],
    [timer, 'end', 1060, 990, 1060],
  ]) {
    const change = dragLog(day, log, edge, minute, false, 1992)
    const result = records({ ...day, [change.key]: change.value })
    assert.deepEqual(result, records(day).map((r) => r.id === log.id ? { ...r, start, end } : r))
  }
  assert.equal(dragLog(day, merged, 'start', 762, true, 1992).guide, 762)
  assert.equal(totals(day).logged, 120)
})

test('resizing transfers time across a shared edge in one reversible change', () => {
  const draft = propose(starterDay)
  const day = { ...starterDay, ...selection(starterDay, draft) }
  const [first, last] = records(day)
  for (const [log, edge, minute, boundary] of [
    [first, 'end', 1000, 1000],
    [first, 'end', 1050, 1005],
    [last, 'start', 855, 855],
    [last, 'start', 750, 795],
  ]) {
    const { key, value, pushed } = dragLog(day, log, edge, minute, false, 1992)
    const next = revise(revise(draft, key, value), pushed.key, pushed.value)
    const fitted = fitTimeline(starterDay, day, next)
    const saved = applyChanges(session(1, starterDay), selection(starterDay, fitted))
    assert.deepEqual(records(saved.day).map(r => [r.start, r.end]), [[780, boundary], [boundary, 1020]])
    assert.equal(totals(saved.day).logged, 240)
    assert.deepEqual(undoBatch(saved, 1).day, starterDay)
  }
  assert.equal(dragLog(starterDay, records(starterDay)[1], 'end', 1010, false, 1992).guide, 990)
})

test('resizing trims the middle log but moving it cannot overwrite its neighbors', () => {
  const draft = propose(starterDay)
  const day = { ...starterDay, ...selection(starterDay, draft) }
  const [merged, timer] = records(day)
  const overlap = dragLog(day, merged, 'move', 810, false, 1992).value
  const call = dragLog(day, timer, 'start', 960, false, 1992).value
  const adjusted = { ...day, overlap, call }
  const [a, b] = plansFor(day)
  assert.equal(planDraft(adjusted, a).minutes, 0)
  assert.equal(planDraft(adjusted, b).minutes, 60)
  const full = { ...adjusted, gap: planDraft(adjusted, b).value }
  const [first, gap, last] = records(full)
  assert.equal(dragLog(full, first, 'end', 940, false, 1992).pushed.value.start, 940)
  assert.equal(dragLog(full, last, 'start', 910, false, 1992).pushed.value.end, 915)
  assert.equal(dragLog(full, gap, 'move', 860, false, 1992).guide, 900)

  const moved = revise(revise(draft, 'overlap', overlap), 'call', call)
  const fitted = fitTimeline(starterDay, day, moved)
  assert.deepEqual([fitted.values.gap.start, fitted.values.gap.end], [900, 960])
  assert.equal(fitTimeline(starterDay, day, revise(moved, 'gap', draft.values.gap)), null)
  const withPlan = revise(fitted, 'gap', fitted.values.gap)
  const saved = applyChanges(session(1, starterDay), selection(starterDay, withPlan))
  assert.deepEqual(records(saved.day).map(({ start, end }) => [start, end]), [
    [810, 900],
    [900, 960],
    [960, 1020],
  ])
  assert.deepEqual(undoBatch(saved, 1).day, starterDay)
})

test('moving an individual entry resolves an overlap without editing its neighbor', () => {
  const [first, second] = records(starterDay)
  for (const [entry, start] of [[first, 745], [second, 860]]) {
    const edit = dragLog(starterDay, entry, 'move', start, false, 1992)
    const changed = { ...starterDay, overlap: edit.value }
    const log = records(changed).find((r) => r.id === entry.id)
    assert.equal(log.start, start)
    assert.equal(log.end - log.start, entry.end - entry.start)
    assert.equal(countsTwice(changed), false)
    assert.deepEqual(records(changed)[entry === first ? 1 : 0], entry === first ? second : first)
  }
})

test('Log time adds only the remaining minutes of the selected plan, even around a manual log', () => {
  const [first, second] = plansFor(starterDay)
  const draft = planDraft(starterDay, first)
  assert.equal(draft.minutes, 30)
  const partial = { ...starterDay, gap: draft.value }
  assert.deepEqual(planDraft(partial, first), { minutes: 0, value: null })
  const rest = planDraft(partial, second)
  assert.equal(rest.minutes, 90)
  assert.deepEqual(
    gapParts(rest.value).map(({ start, end }) => [start, end]),
    [[870, 990]],
  )
  const manual = { start: 915, end: 930, task: 'Call', title: 'Client work', billable: false }
  const filled = planDraft({ ...starterDay, gap: manual }, second)
  assert.equal(filled.minutes, 75)
  assert.deepEqual(
    gapParts(filled.value).map(({ start, end }) => [start, end]),
    [
      [900, 915],
      [915, 930],
      [930, 990],
    ],
  )
  assert.deepEqual(gapParts(filled.value)[1], manual)
})

test('shortening either overlapping log removes 20 minutes and preserves the other log', () => {
  for (const [id, cut] of [
    ['first', 830],
    ['second', 850],
  ]) {
    const changed = { ...starterDay, overlap: shorten(starterDay, id) }
    const [a, b] = records(changed)
    assert.deepEqual([a.start, a.end, b.start, b.end], [780, cut, cut, 870])
    assert.equal(totals(changed).logged, 90)
    assert.equal(countsTwice(changed), false)
  }
})

test('entry details stage edited times, title and task for Review without changing the saved day', () => {
  const state = session(1, starterDay)
  const proposal = propose(state.day)
  const day = { ...state.day, ...selection(state.day, proposal) }
  const [merged, timer] = records(day)
  const fields = { title: 'Design', task: 'Sketches', start: 785, end: 865 }
  const changed = logDraft(day, merged, fields)
  const edited = revise(proposal, merged.key, changed.value)
  assert.equal(totals(state.day).logged, 110)
  const saved = applyChanges(state, selection(state.day, edited))
  assert.deepEqual(records(saved.day)[0], { ...merged, ...fields })
  assert.equal(totals(saved.day).logged, 110)
  assert.ok(logDraft(day, timer, { start: 990, end: 2010 }, 1992).error)
  assert.deepEqual(undoBatch(saved, 1).day, starterDay)
})

test('the three logs share a description and keep it when the merge is accepted', () => {
  const state = session(1, starterDay)
  assert.deepEqual(
    plansFor(starterDay).map((p) => p.title),
    ['Client work', 'Client work'],
  )
  assert.deepEqual(
    records(state.day).map((r) => r.title),
    ['Client work', 'Client work', 'Client work'],
  )
  const draft = propose(state.day)
  assert.equal(countsTwice(state.day), true)
  const changes = selection(state.day, draft)
  assert.equal(changes.overlap.merge, true)
  assert.equal(changes.gap, undefined)
  const saved = applyChanges(state, changes)
  assert.deepEqual(totals(saved.day), { logged: 120, billable: 0 })
  assert.deepEqual(
    records(saved.day).map((e) => [e.start, e.end, e.title]),
    [
      [780, 870, 'Client work'],
      [990, 1020, 'Client work'],
    ],
  )
  assert.equal(countsTwice(saved.day), false)
  assert.equal(unresolved(saved.day, 'overlap'), false)
  assert.equal(records(saved.phone).length, 3)
  assert.equal(records(receive(saved, 1).phone).length, 2)
  assert.deepEqual(undoBatch(saved, 1).day, starterDay)
})

test('the common description makes one optional two-hour entry without moving the planned boundary', () => {
  const [work, ...rest] = availablePlans(starterDay)
  assert.deepEqual([work.start, work.end, rest.length], [870, 990, 0])
  const draft = revise(propose(starterDay), 'gap', addPart(starterDay, work))
  const day = { ...starterDay, ...selection(starterDay, draft) }
  assert.deepEqual(totals(day), { logged: 240, billable: 0 })
  assert.equal(gapParts(day.gap).length, 1)
  assert.equal(availablePlans(day).length, 0)
  assert.equal(plansFor(day)[0].end, 900)
  assert.deepEqual(
    gapParts(addPart({ ...starterDay, gap: { ...work, end: 900 } }, { ...work, start: 900 })),
    [work],
  )
})

test('declining a merge, keeping both and editing separate boundaries preserve distinct entries', () => {
  const draft = propose(starterDay)
  const original = starterDay.overlap
  for (const [value, minutes] of [
    [original, 110],
    [{ ...original, keep: true }, 110],
    [{ ...original, cut: 835, restart: 845 }, 80],
  ]) {
    const changed = { ...starterDay, ...selection(starterDay, revise(draft, 'overlap', value)) }
    assert.equal(records(changed).length, 3)
    assert.equal(totals(changed).logged, minutes + 30)
    assert.equal(countsTwice(changed), minutes === 110)
  }
})

test('original, proposed and optional planned time remain distinct until Apply', () => {
  const state = session()
  const draft = propose(state.day)
  const changes = selection(state.day, draft)
  assert.deepEqual(Object.keys(changes), ['call', 'overlap'])
  assert.equal(changes.overlap.cut, 840)
  assert.equal(changes.call.end, 1020)
  assert.deepEqual(totals({ ...state.day, ...changes }), { logged: 120, billable: 120 })
  const includingPlan = revise(draft, 'gap', draft.values.gap)
  assert.deepEqual(totals({ ...state.day, ...selection(state.day, includingPlan) }), {
    logged: 240,
    billable: 240,
  })
  assert.equal(state.phone.call.end, null)
  assert.deepEqual(totals(state.day), { logged: 110, billable: 110 })
  assert.equal(state.revision, 0)
})

test('declining individual suggestions preserves the timer, the original overlap and custom edits', () => {
  let draft = propose(initial)
  draft = revise(draft, 'call', { ...draft.values.call, end: 1050 }, false)
  draft = revise(draft, 'overlap', draft.values.overlap, false)
  const state = session()
  assert.equal(applyChanges(state, selection(initial, draft)), state)
  const onlyGap = revise(draft, 'gap', plannedGap([false, true], true))
  const next = applyChanges(state, selection(initial, onlyGap))
  assert.equal(next.day.call.end, null)
  assert.equal(next.day.overlap.cut, null)
  assert.equal(totals(next.day).billable, 200)
  const includeAgain = revise(draft, 'call', draft.values.call)
  assert.equal(selection(initial, includeAgain).call.end, 1050)
})

test('overlapping plan fragments disappear, and a second selection never overwrites a resized log', () => {
  const [a, b] = availablePlans(initial)
  const part = { ...b, end: 960, billable: false }
  const day = { ...initial, gap: part }
  assert.deepEqual(availablePlans(day), [a])
  assert.equal(addPart(day, b), null)
  assert.deepEqual(gapParts(addPart(day, a)), [{ ...a, billable: true }, part])
})

test('a single revision delivers all edits together, and undo is limited to the exact saved revision', () => {
  const state = { ...session(), online: false }
  let draft = propose(initial)
  draft = revise(draft, 'call', { start: 997, end: 1027, billable: true, keepBefore: true })
  draft = revise(draft, 'gap', plannedGap([false, true], true))
  const saved = applyChanges(state, selection(initial, draft))
  assert.equal(saved.revision, 1)
  assert.equal(records(saved.day).length, 5)
  assert.deepEqual(totals(saved.day), { logged: 217, billable: 210 })
  assert.equal(receive(saved, 1).phone.call.end, null)
  const synced = receive({ ...saved, online: true }, 1)
  assert.deepEqual(synced.phone, saved.day)
  const restored = undoBatch(synced, 1)
  assert.deepEqual(restored.day, initial)
  assert.deepEqual(restored.history, [])
  assert.equal(restored.revision, 2)
  assert.equal(receive(restored, 2).phone.call.end, null)
  const newer = change(synced, 'gap', { empty: true }, 'iPhone')
  assert.equal(undoBatch(newer, 1), newer)
})

test('reopening a reviewed day or correcting a stopped timer cannot silently replace earlier decisions', () => {
  const before = change(session(), 'call', { ...initial.call, end: 1992, pending: true })
  const corrected = applyChanges(before, selection(before.day, propose(before.day)))
  assert.equal(totals(corrected.day, true).logged, 0)
  assert.deepEqual(undoBatch(corrected, 2).day, before.day)
  const partial = { ...corrected.day, gap: plannedGap([true, false], false) }
  assert.deepEqual(selection(partial, propose(partial)), {})
  assert.equal(totals(partial).billable, 120)
})

test('merging in either order counts an overlap once and preserves the original for undo', () => {
  const { changes, delta } = mergeLogs(starterDay, ['second', 'first'])
  assert.equal(delta, -20)
  const state = session(0, starterDay)
  const saved = applyChanges(state, changes)
  assert.equal(totals(saved.day).logged, 90)
  assert.deepEqual(undoBatch(saved, saved.revision).day, starterDay)
  assert.ok(mergeLogs(starterDay, ['second', 'call']).error)
})

test('manual merge keeps unique descriptions in time order and counts the overlap once', () => {
  const day = { ...starterDay, gap: { title: 'Team sync', start: 870, end: 900, billable: false } }
  const { changes, delta } = mergeLogs(day, ['gap-0', 'second', 'first'])
  const [merged, timer] = records({ ...day, ...changes })
  assert.equal(merged.title, 'Client work · Team sync')
  assert.deepEqual([merged.start, merged.end, delta], [780, 900, -20])
  assert.equal(timer.id, 'call')
})

test('a merge discloses a gap and saves the stopped timer only once', () => {
  const draft = propose(starterDay)
  const preview = { ...starterDay, ...selection(starterDay, draft) }
  const { changes, delta } = mergeLogs(preview, ['merged', 'call'])
  assert.equal(delta, 120)
  const next = Object.entries(changes).reduce((d, [k, v]) => revise(d, k, v), draft)
  const result = { ...starterDay, ...selection(starterDay, fitTimeline(starterDay, preview, next)) }
  assert.equal(records(result).length, 1)
  assert.equal(totals(result).logged, 240)
  assert.equal(result.call.end, 1020)
  assert.equal(availablePlans(result).length, 0)
})

test('merge keeps neighboring logs, respects metadata and never skips an intervening entry', () => {
  const day = { ...starterDay, ...selection(starterDay, propose(starterDay)) }
  day.gap = { title: 'Client work', start: 870, end: 990, billable: false }
  assert.ok(mergeLogs(day, ['merged', 'call']).error)
  for (const id of ['merged', 'call']) {
    const result = { ...day, ...mergeLogs(day, [id, 'gap-0']).changes }
    assert.equal(records(result).length, 2)
    assert.equal(totals(result).logged, 240)
  }
  day.gap.project = 'Other'
  assert.ok(mergeLogs(day, ['merged', 'gap-0']).error)
})

test('multi-select counts actual intervals even when gaps cancel an overlap', () => {
  const day = { ...starterDay, call: { ...starterDay.call, end: 1020 },
    gap: { title: 'Client work', start: 890, end: 990, billable: false } }
  const ids = ['call', 'first', 'gap-0', 'second']
  const selection = logSelection(day, ids)
  assert.equal(selection.gap, 20)
  assert.equal(selection.overlap, 20)
  assert.equal(selection.minutes, 220)
  const { changes } = mergeLogs(day, ids)
  const merged = records({ ...day, ...changes })
  assert.equal(merged.length, 1)
  assert.equal(merged[0].start, 780)
  assert.equal(merged[0].end, 1020)
})

test('bulk edits preserve time and unselected logs, and undo as a single batch', () => {
  const day = { ...starterDay, call: { ...starterDay.call, end: 1020 },
    gap: { title: 'Break', start: 890, end: 910, billable: false } }
  const ids = ['first', 'second', 'call']
  assert.ok(mergeLogs(day, ids).error)
  const { changes } = editLogs(day, ids, 'title', 'Planning')
  const saved = applyChanges(session(0, day), changes)
  assert.deepEqual(records(saved.day).map(log => log.title), ['Planning', 'Planning', 'Break', 'Planning'])
  assert.equal(entryStatus(records(saved.day)[3], day, records(day)).kind, 'edited')
  assert.equal(records({ ...saved.day, ...selection(saved.day, propose(saved.day)) })[0].title, 'Planning')
  assert.deepEqual(totals(saved.day), totals(day))
  assert.deepEqual(undoBatch(saved, saved.revision).day, day)
  assert.ok(editLogs(starterDay, ids, 'tag', 'Client').error)
})

test('bulk delete can clear the draft, preserve plans and undo the saved batch', () => {
  const draft = propose(starterDay)
  const preview = { ...starterDay, ...selection(starterDay, draft) }
  const { changes } = deleteLogs(preview, ['call', 'merged'])
  const next = Object.entries(changes).reduce((d, [k, v]) => revise(d, k, v), draft)
  const saved = applyChanges(session(0, starterDay), selection(starterDay, fitTimeline(starterDay, preview, next)))
  assert.deepEqual(records(saved.day), [])
  assert.equal(totals(saved.day).logged, 0)
  assert.deepEqual(availablePlans(saved.day).map(p => [p.start, p.end]), [[780, 1020]])
  assert.deepEqual(undoBatch(saved, saved.revision).day, starterDay)
})

test('bulk delete preserves unselected logs, clears the overlap and protects a live timer', () => {
  const day = { ...starterDay, gap: { title: 'Meeting', start: 900, end: 930, billable: false } }
  assert.ok(deleteLogs(day, ['first', 'call']).error)
  const result = { ...day, ...deleteLogs(day, ['first', 'gap-0']).changes }
  assert.deepEqual(records(result), records(day).filter(log => ['second', 'call'].includes(log.id)))
  assert.equal(countsTwice(result), false)
  assert.equal(totals(result).logged, 40)
})

test('split preserves time and metadata, can merge back and undo in one step', () => {
  const day = { ...starterDay, call: { ...starterDay.call, end: 1020 },
    gap: { title: 'Sync', start: 880, end: 931, billable: false, uid: 'meeting', tag: 'team' } }
  for (const log of records(day)) {
    const cut = Math.floor((log.start + log.end) / 2)
    const result = splitLog(day, log)
    assert.equal(result.error, undefined)
    const saved = applyChanges(session(0, day), result.changes)
    assert.deepEqual(totals(saved.day), totals(day))
    const halves = records(saved.day).filter(p => (p.start === log.start && p.end === cut) || (p.start === cut && p.end === log.end))
    assert.equal(halves.length, 2)
    assert.ok(halves.every(p => p.title === log.title && p.tag === log.tag))
    const merged = mergeLogs(saved.day, halves.map(p => p.id))
    assert.equal(merged.error, undefined)
    assert.deepEqual(totals({ ...saved.day, ...merged.changes }), totals(day))
    assert.deepEqual(undoBatch(saved, saved.revision).day, day)
  }
})

test('splitting a suggested merge replaces it with two editable halves and leaves the timer suggestion intact', () => {
  const day = starterDay
  const proposal = propose(day)
  const preview = { ...day, ...selection(day, proposal) }
  const [merged] = records(preview)
  const { changes } = splitLog(preview, merged)
  let edited = proposal
  for (const [key, value] of Object.entries(changes)) edited = revise(edited, key, value)
  const next = fitTimeline(day, preview, edited)
  const draft = { ...day, ...selection(day, next) }
  const [first, second, timer] = records(draft)
  assert.deepEqual([first, second].map(log => [log.start, log.end]), [[780, 825], [825, 870]])
  for (const log of [first, second]) {
    assert.equal(log.title, merged.title)
    assert.equal(log.suggestedMerge, undefined)
    assert.deepEqual(entryStatus(log, day, records(day), draft), { kind: 'edited' })
  }
  assert.equal(entryStatus(timer, day, records(day), draft).label, 'Suggested end')
  assert.equal(overlapMinutes(draft), 0)
  assert.equal(totals(draft).logged, 120)
  assert.ok(fitTimeline(day, draft, revise(next, 'overlap', day.overlap, false)))
  const saved = applyChanges(session(0, day), selection(day, next))
  assert.deepEqual(records(saved.day), records(draft))
  assert.deepEqual(undoBatch(saved, saved.revision).day, day)
})

test('single delete and split protect live timers and invalid cuts', () => {
  const [first, second, timer] = records(starterDay)
  assert.ok(deleteLogs(starterDay, [timer.id]).error)
  assert.ok(splitLog(starterDay, timer, 1000).error)
  assert.ok(splitLog(starterDay, first, first.end).error)
  assert.ok(splitLog(starterDay, second, 840).error)
  const next = { ...starterDay, ...deleteLogs(starterDay, [first.id]).changes }
  assert.deepEqual(records(next), [second, timer])
})

test('a drawn log before work or after a stopped timer fits the draft without changing existing logs', () => {
  const draft = propose(starterDay)
  const view = { ...starterDay, ...selection(starterDay, draft) }
  for (const start of [690, 1040, 800]) {
    const gap = { title: '', start, end: start + 60, billable: false }
    const next = fitTimeline(starterDay, view, revise(draft, 'gap', gap))
    if (start === 800) assert.equal(next, null)
    else {
      const updated = { ...starterDay, ...selection(starterDay, next) }
      assert.equal(totals(updated).logged, 180)
      assert.deepEqual(records(updated).filter(p => p.key !== 'gap'), records(view))
    }
  }
})

test('deleting a stopped overnight timer removes both days and undo restores the entire entry', () => {
  for (const pending of [true, false]) {
    const day = { ...starterDay, call: { ...starterDay.call, end: 1992, pending } }
    const { changes } = deleteLogs(day, ['call'])
    const saved = applyChanges(session(0, day), changes)
    assert.equal(totals(saved.day).logged, 110)
    assert.equal(totals(saved.day, true).logged, 0)
    assert.equal(propose(saved.day).selected.call, false)
    assert.deepEqual(undoBatch(saved, saved.revision).day, day)
  }
})

test('multi-select keeps edit and delete available for a stopped overnight log without offering merge or split', () => {
  const day = { ...starterDay, call: { ...starterDay.call, end: 1992, pending: true } }
  const ids = ['second', 'call']
  const selection = logSelection(day, ids)
  assert.equal(selection.error, undefined)
  assert.ok(selection.reason)
  assert.ok(splitLog(day, records(day).at(-1), 1020).error)
  assert.equal(editLogs(day, ids, 'tag', 'Work').changes.call.tag, 'Work')
  assert.deepEqual(records({ ...day, ...deleteLogs(day, ids).changes }).map(log => log.id), ['first'])
})

test('duplicate copies details after the source without sharing its identity or moving a neighbor', () => {
  const day = { ...starterDay, gap: { start: 930, end: 990, uid: 'a', title: 'Wireframes', tag: 'design', project: 'Site', billable: true } }
  const draft = propose(day)
  const view = { ...day, ...selection(day, draft) }
  const source = records(view).find(log => log.uid === 'a')
  const { changes } = duplicateEntry(view, source)
  const next = fitTimeline(day, view, revise(draft, 'gap', changes.gap))
  const saved = applyChanges(session(0, day), selection(day, next))
  const [original, copy] = gapParts(saved.day.gap)
  assert.deepEqual(original, day.gap)
  assert.notEqual(copy.uid, original.uid)
  assert.deepEqual([copy.start, copy.end, copy.title, copy.tag, copy.project, copy.billable], [990, 1050, 'Wireframes', 'design', 'Site', true])
  assert.equal(overlapMinutes(saved.day), 30)
  assert.equal(saved.day.call.start, 990)
  assert.deepEqual(undoBatch(saved, saved.revision).day, day)
})

test('duplicating an occupied plan changes only planned time and can be undone', () => {
  const day = starterDay
  const { changes } = duplicateEntry(day, plansFor(day)[0])
  const draft = revise({ ...propose(day), selected: {} }, 'plans', changes.plans)
  const saved = applyChanges(session(0, day), selection(day, draft))
  assert.deepEqual(plansFor(saved.day).map(p => [p.start, p.end]), [[780, 900], [900, 1020], [900, 1020]])
  assert.deepEqual(totals(saved.day), totals(day))
  assert.deepEqual(plansFor(undoBatch(saved, 1).day), plansFor(day))
  assert.ok(duplicateEntry(day, records(day).at(-1)).error)
})

test('review badges describe the remaining suggestion while manual changes retain undo', () => {
  const day = { ...starterDay, gap: { title: 'Team sync', start: 870, end: 900, billable: false } }
  const preview = { ...day, ...selection(day, propose(day)) }
  const status = log => entryStatus(log, day, records(day))
  const [merged, team, timer] = records(preview)
  assert.equal(status(merged).label, 'Merged')
  assert.equal(status({ ...merged, title: 'Research' }).label, 'Merged')
  assert.equal(status({ ...timer, start: 960, title: 'Call' }).label, 'Suggested end')
  assert.deepEqual(status({ ...timer, end: 1030 }), { kind: 'edited' })
  assert.equal(status(team), undefined)
  const { changes } = mergeLogs(preview, [merged.id, team.id])
  const [manual] = records({ ...preview, ...changes })
  assert.deepEqual(status({ ...manual, end: 870 }), { kind: 'edited' })
  assert.equal(status(merged).label, 'Merged')
})

test('plan edits and dragging change only planned time, including on accept and undo', () => {
  const day = starterDay
  const [first, second] = plansFor(day)
  const plans = editPlan(day, first, { title: 'Planning', start: 810 })
  const draft = revise({ ...propose(day), selected: {} }, 'plans', plans)
  const saved = applyChanges(session(0, day), selection(day, draft))
  assert.equal(saved.day.plans[0].title, 'Planning')
  assert.deepEqual(records(saved.day), records(day))
  assert.deepEqual(plansFor(undoBatch(saved, saved.revision).day), plansFor(day))
  assert.equal(dragPlan(day, first, 'start', 812, false).value[0].start, 810)
  assert.equal(dragPlan(day, second, 'end', 970, false).value[1].end, 970)
  const moved = dragPlan(day, second, 'move', 700, false).value
  assert.deepEqual(moved, [{ ...second, start: 700, end: 820 }, first])
  assert.deepEqual(selection(day, revise(draft, 'plans', editPlan(saved.day, plans[0], first))), {})
})
