import test from 'node:test'
import assert from 'node:assert/strict'
import {
  initial,
  totals,
  plannedGap,
  parseTime,
  validateCall,
  validateGap,
  records,
  change,
  receive,
  session,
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
