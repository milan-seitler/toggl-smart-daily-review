// Fixed local dates, minutes since Monday 00:00. A null end means running.
export const plans = [
  { title: 'Homepage concepts', start: 780, end: 900 },
  { title: 'Prototype revisions', start: 900, end: 1020 },
]
export const initial = {
  call: { start: 990, end: null, billable: true },
  overlap: { cut: null, first: true, second: true },
  gap: null,
}
// The freelancer reused one description without setting up a project or client.
export const starterDescription = 'Client work'
export const starterDay = {
  starter: true,
  call: { start: 990, end: null, billable: false },
  overlap: { cut: null, first: false, second: false },
  gap: null,
}
export const noDescription = '(No description)'
const starterPlans = plans.map(({ start, end }) => ({ title: starterDescription, start, end }))
export const plansFor = (day) => (day.plans ?? (day.starter ? starterPlans : plans))
export const plannedWork = { title: starterDescription, start: 870, end: 990, billable: false }
export const timerTitle = (day) => day.call.title ?? (day.starter ? starterDescription : 'Client call')
export const overlaps = (o) => o.cut === null && !o.merge && !o.removed?.length
export const sections = ['call', 'overlap', 'gap']
export function unresolved(day, key) {
  if (key === 'call') return day.call.end === null || !!day.call.pending
  if (key === 'overlap') return overlaps(day.overlap) && !day.overlap.keep
  return day.gap === null
}
export const firstIssue = (day) => sections.find((key) => unresolved(day, key)) ?? null
export const minutesInDay = (log) => (log.end === null ? 0 : Math.min(log.end, 1440) - log.start)
export const gapParts = (gap) => gap?.parts ?? (gap?.end ? [gap] : [])
export const gapMinutes = (gap) => gapParts(gap).reduce((sum, p) => sum + p.end - p.start, 0)
export function overlapMinutes(day) {
  const logs = records(day).filter(log => log.end !== null).sort((a, b) => a.start - b.start)
  let end = 0, minutes = 0
  for (const log of logs) {
    minutes += Math.max(0, Math.min(end, log.end, 1440) - log.start)
    end = Math.max(end, log.end)
  }
  return minutes
}
export const countsTwice = day => day.starter ? overlapMinutes(day) > 0 :
  overlaps(day.overlap) && day.overlap.first && day.overlap.second && !day.overlap.exclude

export const two = (n) => String(n).padStart(2, '0')
export const at = (n) => two(Math.floor(n / 60) % 24) + ':' + two(n % 60)
export function weekTime(minutes) {
  const hour = Math.floor(minutes / 60) % 24
  return (hour % 12 || 12) + ':' + two(minutes % 60) + (hour < 12 ? ' AM' : ' PM')
}
export const elapsed = (seconds) =>
  Math.floor(seconds / 3600) + ':' + two(Math.floor(seconds / 60) % 60) + ':' + two(seconds % 60)
export const duration = (n) =>
  n < 60 ? n + 'm' : Math.floor(n / 60) + 'h' + (n % 60 ? ' ' + (n % 60) + 'm' : '')
export const range = ({ start, end }) =>
  at(start) + ' – ' + (end === null ? 'Running' : at(end) + (end >= 1440 ? ' +1' : ''))
export const dailyRange = (entry) => (entry.end >= 1440 ? at(entry.start) + ' – 24:00' : range(entry))
export function parseTime(value) {
  const match = /^(\d{1,2}):?(\d{2})$/.exec(value.trim())
  if (!match || +match[1] > 23 || +match[2] > 59) return null
  return +match[1] * 60 + +match[2]
}

// Accept the 12-hour week ruler as well as the 24-hour times used in Review.
export function clockMinutes(text) {
  const match = /^(\d{1,2})(?::?(\d{2}))?\s*(am|pm)$/i.exec(text.trim())
  if (!match) return parseTime(text)
  if (+match[1] < 1 || +match[1] > 12 || +match[2] > 59) return null
  return ((+match[1] % 12) + (match[3].toLowerCase() === 'pm' ? 12 : 0)) * 60 + Number(match[2] || 0)
}

// Intersect plans with the actual uncovered interval, never their full spans.
export const suggestions = plans.map((p) => ({
  ...p,
  start: Math.max(p.start, 870),
  end: Math.min(p.end, 990),
}))
export function asGap(parts) {
  if (!parts.length) return null
  return parts.length === 1
    ? parts[0]
    : { title: 'Planned work', parts, start: parts[0].start, end: parts.at(-1).end }
}
export function plannedGap(selection, billable) {
  return asGap(suggestions.filter((_, i) => selection[i]).map((p) => ({ ...p, billable })))
}
// A remembered break can cut a plan in two. Leave the plans themselves intact.
export function outsideBreak(start, end, billable) {
  return asGap(
    suggestions
      .flatMap((p) => [
        { ...p, end: Math.min(start, p.end), billable },
        { ...p, start: Math.max(end, p.start), billable },
      ])
      .filter((p) => p.start < p.end),
  )
}
export function records(day) {
  const { call, overlap, gap, starter } = day
  if (day.manualOnly) return gapParts(gap).map((part, i) => ({ ...part, id: 'gap-' + i, key: 'gap' }))
  const { cut, first, second } = overlap
  const logs = overlap.merge
    ? [{ id: 'merged', key: 'overlap', title: starterDescription, start: 780, end: 870, billable: false }]
    : [
        {
          id: 'first',
          key: 'overlap',
          title: starter ? starterDescription : plans[0].title,
          start: 780,
          end: cut ?? 850,
          billable: first,
        },
        {
          id: 'second',
          key: 'overlap',
          title: starter ? starterDescription : 'Design review',
          start: overlap.restart ?? cut ?? 830,
          end: 870,
          billable: second,
        },
      ]
  if (overlap.exclude) {
    logs[1].start = 850
    logs.splice(1, 0, { ...logs[1], id: 'shared', start: 830, end: 850, billable: false })
  }
  for (const log of logs) Object.assign(log, overlap.details?.[log.id])
  for (const [i, part] of gapParts(gap).entries()) logs.push({ ...part, id: 'gap-' + i, key: 'gap' })
  if (call.keepBefore && call.start > initial.call.start) {
    logs.push({
      id: 'before',
      key: 'call',
      title: 'Before the call',
      start: initial.call.start,
      end: call.start,
      billable: false,
    })
  }
  if (!call.discarded && !call.mergedInto) logs.push({ ...call, id: 'call', key: 'call', title: timerTitle(day) })
  return overlap.removed ? logs.filter(log => !overlap.removed.includes(log.id)) : logs
}

// Open timers are deliberately excluded. Midnight belongs to the next day.
export function totals(day, today = false) {
  let logged = 0,
    billable = 0
  for (const log of records(day)) {
    if (log.end === null) continue
    const mins = today ? Math.max(0, log.end - 1440) : minutesInDay(log)
    logged += mins
    if (log.billable) billable += mins
  }
  return { logged, billable }
}
// Today's timer entries use seconds. Calendar blocks use minutes.
export function weekLoggedSeconds(day, today, weekLogs) {
  const seconds = Array.from({ length: 7 }, (_, i) => gapMinutes(weekLogs?.[i]) * 60)
  seconds[0] = totals(day).logged * 60
  seconds[1] += totals(day, true).logged * 60
  for (const entry of today) {
    if (entry.end !== null) seconds[1] += entry.end - entry.start
  }
  return seconds
}

// Moving a log changes the available space for its neighbors, not the original plan.
export function gapBounds(day) {
  if (!day.starter) return plannedWork
  const earlier = records(day).filter((entry) => entry.key === 'overlap')
  return { start: Math.max(0, ...earlier.map(log => log.end)), end: day.call.discarded || day.call.mergedInto ? 1440 : day.call.start }
}
// Only adjacent plans with identical context share a suggestion.
export function plannedSlot(day) {
  const bounds = gapBounds(day)
  const slots = []
  for (const plan of plansFor(day)) {
    const last = slots.at(-1)
    const start = Math.max(bounds.start, plan.start, last?.end ?? 0)
    const end = Math.min(bounds.end, plan.end)
    if (start >= end) continue
    const slot = { ...plan, title: plan.title || '', start, end, billable: !!plan.billable }
    if (last?.end === start && sameContext(last, slot)) last.end = end
    else slots.push(slot)
  }
  return asGap(slots)
}
export function sameContext(a, b) {
  return ['title', 'client', 'project', 'task', 'tag', 'billable'].every(
    (field) => (a[field] ?? '') === (b[field] ?? ''),
  )
}
export function earliestTimerStart(day) {
  if (!day.starter) return initial.call.start
  return Math.max(gapBounds(day).start, ...gapParts(day.gap).filter(p => p.end <= day.call.start).map(p => p.end))
}

// Manual entries can also sit before the first log or after a stopped timer.
export function validateEntries(day, parts) {
  if (!day.starter) return validateParts(parts)
  // Duplicate intentionally keeps its position even if another log is already there.
  for (const part of parts) {
    if (!part.duplicate) continue
    const error = validateGap(part.start, part.end, part.title, true, { start: 0, end: 1440 })
    if (error) return error
  }
  const ordinary = parts.filter(p => !p.duplicate)
  const error = validateParts(ordinary, true, { start: 0, end: 1440 })
  if (error) return error
  const fixed = records(day).filter(log => log.key !== 'gap')
  if (ordinary.some(p => fixed.some(log => p.start < (log.end ?? 1440) && p.end > log.start)))
    return 'These times overlap another log.'
}
export function validateCall(start, end, now, nextStart, earliest = initial.call.start) {
  if (start === null || end === null) return 'Enter a time in 24-hour format.'
  if (start < earliest) return 'Start at or after ' + at(earliest) + '.'
  if (start >= 1440) return 'The timer started yesterday.'
  if (end <= start) return 'The end must be after the start.'
  if (end > now) return 'The end time is in the future.'
  if (end > nextStart) return 'Today’s next log starts at ' + at(nextStart) + '.'
}
export function validateParts(parts, allowUnnamed = false, bounds = plannedWork) {
  for (const [index, entry] of parts.entries()) {
    const error = validateGap(entry.start, entry.end, entry.title, allowUnnamed, bounds)
    if (error) return error
    if (index && entry.start < parts[index - 1].end)
      return 'These times overlap. Check where the first log ends.'
  }
}
export function snap(minute, low, high, points, exact = false) {
  const near = points.find((point) => Math.abs(point - minute) <= 4)
  const target = exact ? Math.round(minute) : (near ?? Math.round(minute / 5) * 5)
  return Math.max(low, Math.min(high, target))
}
export function validateGap(start, end, title, allowUnnamed = false, bounds = plannedWork) {
  if (start === null || end === null) return 'Enter a time in 24-hour format.'
  if (end <= start) return 'End time must be after start time.'
  if (start < bounds.start || end > bounds.end) return 'Keep this log within ' + dailyRange(bounds) + '.'
  if (!allowUnnamed && !title.trim()) return 'Give the time log a name.'
}
export function session(started = Date.now(), day = initial) {
  return {
    day,
    phone: day,
    revision: 0,
    received: 0,
    online: true,
    started,
    history: [],
    today: [],
    phoneToday: [],
  }
}
export function change(state, key, value, source = 'Web') {
  const day = { ...state.day, [key]: value }
  const revision = state.revision + 1
  const history = [...state.history, { key, before: state.day[key], after: value, source }]
  const next = { ...state, day, revision, history }
  return source === 'iPhone' ? receive(next, revision) : next
}
export function receive(state, revision) {
  if (!state.online || revision !== state.revision) return state
  return { ...state, phone: state.day, phoneToday: state.today, phoneWeekLogs: state.weekLogs, received: revision }
}
// Today's timer stores seconds since Monday. Both calendars use minutes from midnight.
export function tuesdaySpans(day, entries) {
  const spans = entries.map(log => ({
    ...log,
    start: log.start / 60 - 1440,
    end: log.end === null ? null : log.end / 60 - 1440,
  }))
  const { call } = day
  if (call.end === null || call.end > 1440) {
    spans.unshift({ ...call, id: 'call', title: timerTitle(day), start: 0, end: call.end === null ? null : call.end - 1440 })
  }
  return spans
}
// Both phone tabs read the last received revision.
export function phoneEntries({ phone, phoneToday, phoneWeekLogs }, index, list = false) {
  // The list groups a whole log under its start date. Only the calendar clips at midnight.
  if (index === 0) return records(phone).map(log =>
    !list && log.end > 1440 ? { ...log, end: 1440 } : log)
  const entries = gapParts(phoneWeekLogs?.[index]).map((log, i) => ({ ...log, weekDay: index, weekIndex: i }))
  if (index !== 1) return entries
  const spans = tuesdaySpans(phone, phoneToday.map((log, todayIndex) => ({ ...log, todayIndex })))
  if (list && spans[0]?.id === 'call') spans.shift()
  return [...spans, ...entries]
}
export function toggleBillable(day, id) {
  if (id === 'call') return { ...day.call, billable: !day.call.billable }
  if (id === 'first' || id === 'second') {
    const o = day.overlap
    return { ...o, [id]: !o[id], exclude: false }
  }
  return asGap(
    gapParts(day.gap).map((part, i) => (id === 'gap-' + i ? { ...part, billable: !part.billable } : part)),
  )
}
