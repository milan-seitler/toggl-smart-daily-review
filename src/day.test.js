import test from 'node:test'
import assert from 'node:assert/strict'
import {
  initial,
  totals,
  weekLoggedSeconds,
  plannedGap,
  parseTime,
  validateCall,
  validateGap,
  records,
  change,
  phoneEntries,
  receive,
  session,
  firstIssue,
  gapParts,
  gapMinutes,
  countsTwice,
  outsideBreak,
  validateParts,
  snap,
  toggleBillable,
  dailyRange,
} from './day.js'

test('never includes plans, empty time or a running timer', () => {
  assert.deepEqual(totals(initial), { logged: 110, billable: 110 })
  for (let cut = 830; cut <= 850; cut++) {
    const day = { ...initial, overlap: { ...initial.overlap, cut } }
    assert.equal(totals(day).logged, 90)
    assert.equal(records(day)[1].start, records(day)[0].end)
  }
})
test('allows a late start, a break and non-billable time', () => {
  const day = {
    call: { start: 1000, end: 1020, billable: true },
    gap: { start: 910, end: 990, billable: false },
    overlap: { cut: 840, first: true, second: true },
  }
  assert.deepEqual(totals(day), { logged: 190, billable: 110 })
  assert.equal(totals({ ...day, call: { discarded: true }, gap: { empty: true } }).logged, 90)
})
test('keeps yesterday and today separate across midnight', () => {
  const day = { ...initial, call: { start: 990, end: 1475, billable: true } }
  assert.equal(totals(day).logged, 560)
  assert.equal(totals(day, true).logged, 35)
})
test('validates actual clock times, order, future and overlap', () => {
  assert.equal(parseTime('9:03'), 543)
  assert.equal(parseTime('1710'), 1030)
  for (const time of ['23:60', '24:01', '12:a0', '', '-1:00']) assert.equal(parseTime(time), null)
  assert.ok(validateCall(990, 990, 1900))
  assert.ok(validateCall(990, 1901, 1900))
  assert.ok(validateGap(869, 980, 'Review'))
  assert.ok(validateGap(900, 991, 'Review'))
  assert.ok(validateGap(900, 899, 'Review'))
  assert.equal(validateGap(870, 990, 'Review'), undefined)
})
test('offline phone retains its last record and only receives the latest revision', () => {
  let state = change({ ...session(), online: false }, 'call', { ...initial.call, end: 1020 })
  assert.equal(receive(state, 1).phone.call.end, null)
  state = change({ ...state, online: true }, 'gap', { empty: true })
  assert.equal(receive(state, 1).received, 0)
  const synced = receive(state, 2)
  assert.equal(synced.phone, synced.day)
  assert.equal(synced.phone.call.end, 1020)
  assert.equal(synced.history[0].before.end, null)
})

test('clips each plan to the actual gap without overwriting existing entries', () => {
  assert.equal(plannedGap([false, false], true), null)
  for (const [selection, minutes] of [
    [[true, false], 30],
    [[false, true], 90],
    [[true, true], 120],
  ]) {
    const day = { ...initial, gap: plannedGap(selection, false) }
    assert.deepEqual(totals(day), { logged: 110 + minutes, billable: 110 })
    for (const entry of records(day).filter((log) => log.key === 'gap')) {
      assert.ok(entry.start >= 870 && entry.end <= 990)
    }
  }
})

test('a reflex stop frees the timer, but does not endorse an overnight bill', () => {
  const stopped = { ...initial, call: { ...initial.call, end: 1992, pending: true } }
  assert.equal(firstIssue(stopped), 'call')
  assert.equal(dailyRange(stopped.call), '16:30 – 24:00')
  assert.equal(totals(stopped).logged, 110 + 450)
  assert.equal(totals(stopped, true).logged, 552)
  assert.ok(validateCall(990, 1993, 2000, 1992))
  assert.equal(validateCall(990, 1992, 2000, 1992), undefined)
  const corrected = { ...stopped, call: { ...initial.call, end: 1020 } }
  assert.equal(firstIssue(corrected), 'overlap')
  assert.equal(totals(corrected, true).logged, 0)
})

test('optional travel, a partial plan and a task switch follow one saved record to the phone', () => {
  let state = change(session(), 'call', { start: 997, end: 1027, billable: true, keepBefore: true })
  state = change(state, 'overlap', { ...initial.overlap, cut: 840 })
  state = change(state, 'gap', plannedGap([false, true], true))
  assert.equal(firstIssue(state.day), null)
  assert.deepEqual(totals(state.day), { logged: 217, billable: 210 })
  assert.equal(totals(state.phone).logged, 110)
  assert.equal(state.phone.call.end, null)
  const phone = receive(state, state.revision).phone
  assert.deepEqual(
    records(phone).map((r) => [r.start, r.end, r.billable]),
    [
      [780, 840, true],
      [840, 870, true],
      [900, 990, true],
      [990, 997, false],
      [997, 1027, true],
    ],
  )
  assert.equal(totals({ ...phone, call: { ...phone.call, keepBefore: false } }).logged, 210)
})

test('simultaneous work can keep 110 minutes logged but bill only 90', () => {
  const day = { ...initial, overlap: { ...initial.overlap, keep: true, exclude: true } }
  assert.equal(countsTwice(initial), true)
  assert.equal(countsTwice(day), false)
  assert.deepEqual(totals(day), { logged: 110, billable: 90 })
  assert.deepEqual(
    records(day)
      .slice(1, 3)
      .map((r) => [r.start, r.end, r.billable]),
    [
      [830, 850, false],
      [850, 870, true],
    ],
  )
  const justFirst = { ...initial, overlap: toggleBillable(initial, 'second') }
  assert.equal(totals(justFirst).billable, 70)
  assert.equal(countsTwice(justFirst), false)
})

test('subtract a break from either plan or across the boundary, down to one minute', () => {
  for (const [a, b] of [
    [870, 990],
    [875, 889],
    [885, 945],
    [900, 901],
    [921, 951],
  ]) {
    const gap = outsideBreak(a, b, true)
    assert.equal(gapMinutes(gap), 120 - (b - a))
    assert.equal(validateParts(gapParts(gap)), undefined)
    for (const row of gapParts(gap)) {
      assert.ok(row.end <= a || row.start >= b)
      assert.ok(row.end <= 900 || row.start >= 900)
    }
  }
  const gap = outsideBreak(885, 945, true)
  assert.equal(totals({ ...initial, gap: toggleBillable({ gap }, 'gap-1') }).billable, 125)
})

test('manual adjustments snap to plan boundaries and cannot stack gap entries', () => {
  const parts = gapParts(plannedGap([true, true], true))
  assert.ok(validateParts([{ ...parts[0], end: 901 }, parts[1]]))
  assert.equal(snap(897, 870, 990, [900]), 900)
  assert.equal(snap(897, 870, 990, [900], true), 897)
  assert.equal(snap(1005, 870, 990, [900]), 990)
})

test('week includes overnight time once, manual entries through Sunday and only stopped timers', () => {
  const day = { ...initial, call: { ...initial.call, end: 1470 } }
  const today = [{ start: 100, end: 135 }, { start: 140, end: null }]
  const logs = { 1: { start: 600, end: 620 }, 6: { start: 720, end: 780 } }
  const seconds = weekLoggedSeconds(day, today, logs)
  assert.deepEqual(seconds, [560 * 60, 50 * 60 + 35, 0, 0, 0, 0, 3600])
  assert.equal(seconds.reduce((sum, n) => sum + n, 0), 670 * 60 + 35)
})

test('phone list and calendar see the same saved week, including reconnect and undo', () => {
  const saved = {
    ...session(),
    day: { ...initial, call: { ...initial.call, end: 1470 } },
    today: [{ start: 90300, end: 90321 }],
    weekLogs: { 1: { start: 420, end: 480 }, 6: { start: 720, end: 780 } },
    revision: 1,
  }
  const offline = receive({ ...saved, online: false }, 1)
  assert.deepEqual(phoneEntries(offline, 6), [])
  assert.equal(phoneEntries(offline, 1)[0].end, null)
  const synced = receive(saved, 1)
  const seconds = weekLoggedSeconds(saved.day, saved.today, saved.weekLogs)
  seconds.forEach((total, index) => {
    const logs = phoneEntries(synced, index)
    assert.equal(logs.reduce((sum, log) => sum + Math.round((log.end - log.start) * 60), 0), total)
  })
  const restored = receive({ ...synced, weekLogs: undefined, revision: 2 }, 2)
  assert.deepEqual(phoneEntries(restored, 6), [])
})
