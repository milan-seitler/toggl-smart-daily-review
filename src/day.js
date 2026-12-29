// Fixed local dates, minutes since Monday 00:00. A null end means running.
export const project = 'Website redesign'
export const client = 'Forma'
export const plans = [
  { title: 'Homepage concepts', start: 780, end: 900 },
  { title: 'Prototype revisions', start: 900, end: 1020 },
]
export const initial = {
  call: { start: 990, end: null, billable: true },
  overlap: { cut: null, first: true, second: true },
  gap: null,
}
export const sections = ['call', 'overlap', 'gap']
export const unresolved = (day, key) =>
  key === 'call' ? day.call.end === null : key === 'overlap' ? day.overlap.cut === null : day.gap === null

export const two = (n) => String(n).padStart(2, '0')
export const at = (n) => two(Math.floor(n / 60) % 24) + ':' + two(n % 60)
export const elapsed = (seconds) =>
  Math.floor(seconds / 3600) + ':' + two(Math.floor(seconds / 60) % 60) + ':' + two(seconds % 60)
export const duration = (n) =>
  n < 60 ? n + 'm' : Math.floor(n / 60) + 'h' + (n % 60 ? ' ' + (n % 60) + 'm' : '')
export const range = ({ start, end }) =>
  at(start) + ' – ' + (end === null ? 'Running' : at(end) + (end >= 1440 ? ' +1' : ''))
export function parseTime(value) {
  const match = /^(\d{1,2}):?(\d{2})$/.exec(value.trim())
  if (!match || +match[1] > 23 || +match[2] > 59) return null
  return +match[1] * 60 + +match[2]
}

// Intersect plans with the actual uncovered interval, never their full spans.
export const suggestions = plans.map((p) => ({
  ...p,
  start: Math.max(p.start, 870),
  end: Math.min(p.end, 990),
}))
export function plannedGap(selection, billable) {
  const parts = suggestions.filter((_, i) => selection[i]).map((p) => ({ ...p, billable }))
  if (!parts.length) return null
  return parts.length === 1
    ? parts[0]
    : { title: 'Both planned tasks', parts, start: 870, end: 990, billable }
}
export function records({ call, overlap, gap }) {
  const { cut, first, second } = overlap
  const logs = [
    { id: 'first', key: 'overlap', title: plans[0].title, start: 780, end: cut ?? 850, billable: first },
    { id: 'second', key: 'overlap', title: 'Design review', start: cut ?? 830, end: 870, billable: second },
  ]
  if (gap?.parts) {
    for (const [i, part] of gap.parts.entries()) logs.push({ ...part, id: 'gap-' + i, key: 'gap' })
  } else if (gap?.end) logs.push({ ...gap, id: 'gap', key: 'gap' })
  if (!call.discarded) logs.push({ ...call, id: 'call', key: 'call', title: 'Client call' })
  return logs
}

// Open timers are deliberately excluded. Midnight belongs to the next day.
export function totals(day, today = false) {
  let logged = 0,
    billable = 0
  for (const log of records(day)) {
    if (log.end === null) continue
    const mins = today ? Math.max(0, log.end - 1440) : Math.min(log.end, 1440) - log.start
    logged += mins
    if (log.billable) billable += mins
  }
  return { logged, billable }
}
export function validateCall(start, end, now) {
  if (start === null || end === null) return 'Enter a time in 24-hour format.'
  if (start < 990) return 'The phone timer started at 16:30.'
  if (end <= start) return 'End the call after it started.'
  if (end > now) return 'The end time is in the future.'
}
export function validateGap(start, end, title) {
  if (start === null || end === null) return 'Enter a time in 24-hour format.'
  if (end <= start) return 'End time must be after start time.'
  if (start < 870 || end > 990) return 'Keep this log within 14:30 – 16:30.'
  if (!title.trim()) return 'Give the time log a name.'
}
export function session(started = Date.now()) {
  return {
    day: initial,
    phone: initial,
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
  return {
    ...state,
    day,
    revision,
    history,
    ...(source === 'iPhone' ? { phone: day, phoneToday: state.today, received: revision } : {}),
  }
}
export function receive(state, revision) {
  if (!state.online || revision !== state.revision) return state
  return { ...state, phone: state.day, phoneToday: state.today, received: revision }
}
