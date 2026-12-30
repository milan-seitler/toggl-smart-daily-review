import {
  asGap,
  change,
  earliestTimerStart,
  gapBounds,
  gapParts,
  plansFor,
  plannedSlot,
  receive,
  records,
  sameContext,
  snap,
  validateCall,
  validateEntries,
} from './day.js'

export function addPart(day, part) {
  const parts = [...gapParts(day.gap), { ...part, billable: day.starter ? !!part.billable : true }].sort((a, b) => a.start - b.start)
  if (
    day.starter &&
    parts.length === 2 &&
    parts[0].end === parts[1].start &&
    sameContext(parts[0], parts[1])
  ) {
    return { ...parts[0], end: parts[1].end }
  }
  return validateEntries(day, parts) ? null : asGap(parts)
}

export function editPlan(day, entry, fields) {
  return plansFor(day).map(plan => plan === entry ? { ...plan, ...fields } : plan)
    .sort((a, b) => a.start - b.start)
}

export function dragPlan(day, entry, edge, minute, exact) {
  const length = entry.end - entry.start
  const low = edge === 'end' ? entry.start + 1 : 0
  const high = edge === 'move' ? 1440 - length : edge === 'start' ? entry.end - 1 : 1440
  const points = plansFor(day).filter(p => p !== entry).flatMap(p => [p.start, p.end])
  const guide = snap(minute, low, high, points, exact)
  const fields = edge === 'move' ? { start: guide, end: guide + length } : { [edge]: guide }
  return { key: 'plans', value: editPlan(day, entry, fields), guide }
}

// Only the gap between the earlier entries and the phone timer is available.
// A previously logged part can also sit in the middle of a plan.
export function planDraft(day, plan) {
  const slot = plannedSlot(day)
  if (!slot) return { value: null, minutes: 0 }
  let start = Math.max(plan.start, slot.start)
  const end = Math.min(plan.end, slot.end)
  const parts = []
  for (const log of gapParts(day.gap)) {
    if (log.start >= end) break
    if (start < log.start) parts.push({ ...plan, start, end: log.start })
    start = Math.max(start, log.end)
  }
  if (start < end) parts.push({ ...plan, start, end })
  let value = day.gap
  for (const part of parts) value = addPart({ ...day, gap: value }, part)
  return { value: parts.length ? value : null, minutes: parts.reduce((n, p) => n + p.end - p.start, 0) }
}

export function shorten(day, id) {
  const cut = id === 'first' ? 830 : 850
  return { ...day.overlap, keep: false, cut, restart: cut }
}

// Only an edge can push a neighbor. Keep at least 15 minutes of the other
// log, or its full duration if it was already shorter.
export function dragLog(day, entry, edge, minute, exact, now) {
  if (entry.locked || entry.approved) return null
  const logs = records(day).sort((a, b) => a.start - b.start)
  const i = logs.findIndex((log) => log.id === entry.id)
  const prev = logs[i - 1]
  const next = logs[i + 1]
  const before = prev?.end ?? 0
  const after = next?.start ?? (entry.end > 1440 ? now : 1440)
  const length = entry.end - entry.start
  let low = edge === 'end' ? entry.start + 1 : before
  let high = edge === 'end' ? after : Math.min(edge === 'move' ? after - length : entry.end - 1, 1439)
  const canPush = (other) => other && other.end !== null && !other.locked && !other.approved &&
    entry.billable === other.billable &&
    (entry.client || entry.project || '') === (other.client || other.project || '')
  if (edge === 'start' && canPush(prev)) low = Math.min(before, prev.start + 15)
  if (edge === 'end' && canPush(next)) high = Math.max(after, Math.min(next.end - 15, 1439))
  const boundaries = plansFor(day).flatMap(p => [p.start, p.end])
  const guide = snap(minute, low, high, [before, after, low, high, ...boundaries, 870, 990], exact)
  const start = edge === 'end' ? entry.start : guide
  const end = edge === 'move' ? guide + length : edge === 'end' ? guide : entry.end
  if (start === entry.start && end === entry.end) return { key: entry.key, value: day[entry.key], guide }
  const neighbor = edge === 'start' && start < before ? prev : edge === 'end' && end > after ? next : null
  let pushed
  if (neighbor) {
    if (neighbor.key === 'overlap' && entry.key === 'overlap') {
      const value = { ...day.overlap, cut: guide, restart: guide, keep: false }
      return { key: entry.key, value, guide }
    }
    const times = neighbor === prev ? { start: prev.start, end: guide } : { start: guide, end: next.end }
    const trimmed = logDraft(day, neighbor, times, now)
    if (trimmed.error) return null
    day = { ...day, [neighbor.key]: trimmed.value }
    if (neighbor.key !== entry.key) pushed = { key: neighbor.key, value: trimmed.value }
  }
  const { value, error } = logDraft(day, entry, { start, end }, now)
  return error ? null : { key: entry.key, value, guide, pushed }
}

// The small entry editor and Review write to the same three draft decisions.
export function logDraft(day, entry, fields, now) {
  const { start, end, ...info } = fields
  if (entry.key === 'call') {
    return {
      error: validateCall(start, end, now, gapParts(day.gap).find(p => p.start >= day.call.end && day.call.end !== null)?.start, earliestTimerStart(day)),
      value: { ...day.call, ...fields, pending: undefined },
    }
  }
  if (entry.key === 'gap') {
    const parts = gapParts(day.gap).map((part, i) =>
      entry.id === 'gap-' + i ? { ...part, ...fields } : part,
    ).sort((a, b) => a.start - b.start)
    return { error: validateEntries(day, parts), value: asGap(parts) }
  }
  const value = { ...day.overlap }
  const next = gapParts(day.gap).find(p => p.start >= entry.end)?.start ?? gapBounds(day).end
  if (gapParts(day.gap).some(p => start < p.end && end > p.start)) return { error: 'These times overlap another log.' }
  if (start < 0 || end > next || start >= end) return { error: 'Keep this entry before the next time log.' }
  if (entry.id === 'merged' || value.removed?.length) {
    info.start = start
    info.end = end
  } else {
    if (entry.id === 'first') info.start = start
    else info.end = end
    const cut = entry.id === 'first' ? end : (value.cut ?? 850)
    const restart = entry.id === 'second' ? start : (value.restart ?? value.cut ?? 830)
    if (cut <= restart) Object.assign(value, { cut, restart, keep: false })
    else if (value.cut === null && cut === 850 && restart === 830 && start <= 830 && end >= 850)
      value.keep = true
    else return { error: 'The entries still overlap. Shorten one in More options.' }
  }
  value.details = { ...value.details, [entry.id]: { ...value.details?.[entry.id], ...info } }
  return { value }
}

// Gaps and overlaps must be measured independently. They can cancel each other out.
export function logSelection(day, ids, minimum = 2) {
  const all = records(day).sort((a, b) => a.start - b.start)
  const logs = all.filter(log => ids.includes(log.id))
  if (logs.length < minimum || logs.length !== ids.length) return { error: 'Select at least two logs.' }
  if (logs.some(log => log.locked || log.approved || log.id === 'before' || log.id === 'shared'))
    return { error: 'These entries are read only.' }
  if (logs.some(log => log.end === null))
    return { error: 'Set the timer’s end time first.' }
  const first = logs[0]
  const start = first.start
  let end = start, gap = 0, overlap = 0
  for (const log of logs) {
    gap += Math.max(0, log.start - end)
    overlap += Math.max(0, Math.min(end, log.end) - log.start)
    end = Math.max(end, log.end)
  }
  const selection = { logs, start, end, gap, overlap, minutes: end - start - gap }
  if (logs.some(log => log.pending || log.end > 1440))
    return { ...selection, reason: 'Overnight logs cannot be merged.' }
  if (all.indexOf(logs.at(-1)) - all.indexOf(first) + 1 !== logs.length)
    return { ...selection, reason: 'Select neighboring logs to merge.' }
  if (!logs.every(log => sameContext(first, { ...log, title: first.title })))
    return { ...selection, reason: 'Entry details must match to merge.' }
  return selection
}

export function mergeLogs(day, ids) {
  const { logs, start, end, gap, overlap, error, reason } = logSelection(day, ids)
  if (error || reason) return { error: error || reason }
  const earlier = logs.filter(log => log.key === 'overlap')
  const title = [...new Set(logs.map(log => log.title).filter(Boolean))].join(' · ')
  const changes = {}
  let mergedId = logs[0].id
  if (earlier.length) {
    mergedId = earlier.length > 1 ? 'merged' : earlier[0].id
    const details = { ...day.overlap.details?.[earlier[0].id], title, billable: earlier[0].billable }
    delete details.suggestedMerge
    if (mergedId !== 'second' || start !== earlier[0].start) details.start = start
    if (mergedId !== 'first' || end !== earlier[0].end) details.end = end
    changes.overlap = {
      ...day.overlap,
      ...(earlier.length > 1 && { merge: true, exclude: false }),
      details: { ...day.overlap.details, [mergedId]: details },
    }
    if (ids.includes('call')) changes.call = { ...day.call, mergedInto: mergedId }
  } else if (ids.includes('call')) {
    mergedId = 'call'
    changes.call = { ...day.call, title, start, end }
  }
  if (logs.some(log => log.key === 'gap')) {
    const parts = gapParts(day.gap).flatMap((part, i) => {
      const id = 'gap-' + i
      if (!ids.includes(id)) return [part]
      return id === mergedId ? [{ ...part, title, end }] : []
    })
    changes.gap = asGap(parts) ?? { empty: true }
  }
  return { changes, start, end, delta: gap - overlap, mergedId }
}

export function editLogs(day, ids, field, value) {
  const { logs, error } = logSelection(day, ids)
  if (error) return { error }
  const changes = {}
  for (const log of logs) {
    if (log[field] === value) continue
    if (log.key === 'overlap') {
      const details = changes.overlap?.details ?? day.overlap.details
      changes.overlap = { ...day.overlap, details: { ...details,
        [log.id]: { ...details?.[log.id], [field]: value } } }
    } else if (log.key === 'call') changes.call = { ...day.call, [field]: value }
    else if (!changes.gap) {
      changes.gap = asGap(gapParts(day.gap).map((part, i) =>
        ids.includes('gap-' + i) ? { ...part, [field]: value } : part))
    }
  }
  return { changes }
}

export function canDuplicate(entry) {
  return entry.end !== null && entry.end > entry.start && entry.end + (entry.end - entry.start) <= 1440 &&
    !entry.locked && !entry.approved && !['before', 'shared'].includes(entry.id)
}

export function duplicateEntry(day, entry) {
  if (!canDuplicate(entry)) return { error: 'Choose a finished entry that fits within the day.' }
  const { key, id, uid, start, end, pending, keepBefore, ...details } = entry
  const copy = { ...details, start: end, end: end + (end - start), duplicate: true }
  const entries = key ? gapParts(day.gap) : plansFor(day)
  const next = [...entries, copy].sort((a, b) => a.start - b.start)
  return {
    changes: key ? { gap: asGap(next) } : { plans: next },
    notice: key ? 'Time log duplicated after the original' : 'Planned time duplicated',
  }
}

export function splitLog(day, entry, cut = Math.floor((entry.start + entry.end) / 2)) {
  const { id, key, uid, ...fields } = entry
  const { error } = logSelection(day, [id], 1)
  if (error) return { error }
  if (entry.pending || entry.end > 1440) return { error: 'Overnight logs cannot be split.' }
  if (!Number.isInteger(cut) || cut <= entry.start || cut >= entry.end) return { error: 'Choose a time inside this entry.' }
  if (id === 'merged') {
    // Keep both halves in the same decision so restoring the pair cannot leave an extra log.
    const { start, end, billable, suggestedMerge, ...details } = fields
    const overlap = {
      cut, restart: cut, first: billable, second: billable,
      details: { first: { ...details, start }, second: { ...details, end } },
    }
    return { changes: { overlap }, notice: 'Time entry split' }
  }
  const parts = gapParts(day.gap).slice()
  const changes = {}
  const extra = { ...fields, start: cut }
  if (key === 'gap') {
    const index = Number(id.slice(4))
    parts[index] = { ...parts[index], end: cut }
  } else {
    // Keep the side containing the original overlap attached to its conflict controls.
    const keepEnd = key === 'call' || id === 'first'
    const patch = keepEnd ? { start: cut } : { end: cut }
    if (keepEnd) Object.assign(extra, { start: entry.start, end: cut })
    if (key === 'call') changes.call = { ...day.call, ...patch }
    else {
      const details = day.overlap.details
      changes.overlap = { ...day.overlap, details: { ...details, [id]: { ...details?.[id], ...patch } } }
    }
  }
  parts.push(extra)
  parts.sort((a, b) => a.start - b.start)
  const problem = validateEntries({ ...day, ...changes }, parts)
  if (problem) return { error: problem }
  return { changes: { ...changes, gap: asGap(parts) }, notice: 'Time entry split' }
}

export function deleteLogs(day, ids) {
  const logs = records(day).filter(log => ids.includes(log.id))
  if (!logs.length || logs.length !== ids.length || !logs.every(canDeleteLog))
    return { error: 'These entries cannot be deleted.' }
  const changes = {}
  const removed = logs.filter(log => log.key === 'overlap').map(log => log.id)
  if (removed.length) {
    changes.overlap = { ...day.overlap, removed: [...(day.overlap.removed ?? []), ...removed] }
  }
  if (logs.some(log => log.key === 'gap')) {
    const remaining = gapParts(day.gap).filter((_, i) => !ids.includes('gap-' + i))
    changes.gap = asGap(remaining) ?? { empty: true }
  }
  if (ids.includes('call')) changes.call = { ...day.call, end: day.call.start, pending: false, discarded: true, keepBefore: false }
  return { changes, deleted: true, notice: ids.length === 1 ? 'Time entry deleted' : 'Entries deleted' }
}

export function canDeleteLog(entry) {
  return !!entry.key && !entry.locked && !entry.approved && entry.end !== null &&
    !['before', 'shared'].includes(entry.id)
}

// The phone list is sorted and grouped. Address the original record, never the displayed row.
export function editPhoneLog(state, log, fields, tick) {
  const { day, revision } = state
  if (fields && (fields.start < 0 || fields.start >= 1440 || fields.end <= fields.start ||
      (log.id !== 'call' && fields.end > 1440))) {
    return { error: 'Choose a later end time within this day.' }
  }
  if (log.todayIndex != null) {
    const today = state.today.slice()
    if (fields) {
      const start = Math.round((fields.start + 1440) * 60)
      const end = Math.round((fields.end + 1440) * 60)
      if (end > tick) return { error: 'The end time is in the future.' }
      if (start < (today[log.todayIndex - 1]?.end ?? day.call.end * 60) || end > today[log.todayIndex + 1]?.start)
        return { error: 'These times overlap another timer.' }
      today[log.todayIndex] = { ...today[log.todayIndex], ...fields, start, end }
    } else today.splice(log.todayIndex, 1)
    return { state: receive({ ...state, today, revision: revision + 1 }, revision + 1) }
  }
  if (log.weekDay != null) {
    const parts = gapParts(state.weekLogs[log.weekDay]).slice()
    if (fields) {
      parts[log.weekIndex] = { ...parts[log.weekIndex], ...fields }
      parts.sort((a, b) => a.start - b.start)
    } else parts.splice(log.weekIndex, 1)
    const weekLogs = { ...state.weekLogs, [log.weekDay]: asGap(parts) }
    return { state: receive({ ...state, weekLogs, revision: revision + 1 }, revision + 1) }
  }
  if (!fields) {
    const { changes, error } = deleteLogs(day, [log.id])
    return error ? { error } : { state: change(state, log.key, changes[log.key], 'iPhone') }
  }
  const limit = Math.floor((state.today[0]?.start ?? tick) / 60)
  const { value, error } = logDraft(day, log, fields, limit)
  if (error) return { error }
  if (log.key === 'call' && log.pending && fields.end === log.end) value.pending = true
  if (log.key === 'overlap' && fields.start === log.start && fields.end === log.end) value.keep = day.overlap.keep
  return { state: change(state, log.key, value, 'iPhone') }
}
