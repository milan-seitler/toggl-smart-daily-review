import {
  asGap,
  at,
  gapBounds,
  gapParts,
  plansFor,
  plannedGap,
  plannedSlot,
  records,
  sameContext,
  minutesInDay,
  sections,
  suggestions,
  timerTitle,
  unresolved,
  validateEntries,
  validateParts,
} from './day.js'
import { logDraft, mergeLogs } from './logEdits.js'

// A selection is a draft. Unselected values stay available when comparing or changing one's mind.
export function propose(day, expanded = false) {
  const end = Math.max(...plansFor(day).map(p => p.end))
  const canEnd = unresolved(day, 'call') && end > day.call.start && !day.call.locked && !day.call.approved
  const [first, second] = records(day)
  const unresolvedPair = unresolved(day, 'overlap')
  const merge = day.starter && unresolvedPair && sameContext(first, second)
    ? mergeLogs(day, [first.id, second.id]).changes?.overlap
    : null
  const canResolve = day.starter ? !!merge : unresolvedPair
  const values = {
    call: canEnd ? { ...day.call, end, pending: undefined } : day.call,
    overlap: canResolve ? merge ?? { ...day.overlap, cut: (830 + 850) / 2 } : day.overlap,
    gap: gapParts(day.gap).length ? day.gap : day.starter ? plannedSlot(day) : plannedGap([true, true], true),
  }
  if (canResolve && day.starter) values.overlap.details.merged.suggestedMerge = true
  return {
    values,
    selected: { call: !!canEnd, overlap: canResolve, gap: false },
    expanded,
    editor: null,
  }
}

function sameLog(a, b) {
  return a && b && a.start === b.start && a.end === b.end && sameContext(a, b)
}

// Compare saved entries, not pointer movements. A merge is one decision.
export function changeItems(day, changes) {
  const before = records(day)
  const after = records({ ...day, ...changes })
  const items = []
  for (const [name, value] of Object.entries(changes)) {
    const mergeChanged = name === 'overlap' && !!value.merge !== !!day.overlap.merge
    if (name === 'call' || name === 'plans' || mergeChanged) {
      items.push({ name, value, id: name })
      continue
    }
    const previous = before.filter(log => log.key === name)
    const current = after.filter(log => log.key === name)
    for (const log of current) {
      const index = previous.findIndex(old => old.uid ? old.uid === log.uid : old.id === log.id)
      const old = index < 0 ? null : previous.splice(index, 1)[0]
      if (!sameLog(old, log)) items.push({
        name, value, id: log.id, log, old, delta: minutesInDay(log) - (old ? minutesInDay(old) : 0),
      })
    }
    for (const old of previous) items.push({ name, value, id: 'removed-' + old.id, old, delta: -minutesInDay(old) })
    if (name === 'overlap' && !!value.keep !== !!day.overlap.keep && !items.some(item => item.name === name)) {
      items.push({ name, value, id: name })
    }
  }
  return items
}

export function selection(day, proposal) {
  const changes = {}
  for (const key of [...sections, 'plans']) {
    const value = proposal.values[key]
    if (!proposal.selected[key] || JSON.stringify(day[key]) === JSON.stringify(value)) continue
    if (key === 'plans' && value.length === plansFor(day).length && value.every((plan, i) => sameLog(plan, plansFor(day)[i]))) continue
    if (day.starter && key === 'call' && !day.call.pending && !value.discarded && !day.call.discarded && !value.mergedInto && !day.call.mergedInto) {
      const call = records(day).find(r => r.id === 'call')
      if (sameLog(call, { ...value, title: value.title ?? call.title })) continue
    }
    if (day.starter && key !== 'call' && !changeItems(day, { [key]: value }).length) continue
    changes[key] = value
  }
  return changes
}

export function revise(proposal, key, value, selected = true) {
  const next = {
    ...proposal,
    editor: null,
    values: { ...proposal.values, [key]: value },
    selected: { ...proposal.selected, [key]: selected },
  }
  if (proposal.mobileEnds) {
    const remaining = {}
    for (const log of records(next.values)) {
      const id = log.uid ?? log.id
      const mobile = proposal.mobileEnds[id]
      if (next.selected[log.key] && mobile != null && mobile !== log.end) remaining[id] = mobile
    }
    next.mobileEnds = remaining
  }
  return next
}

// Keep an untouched plan suggestion in sync with the space between the two logs.
// Never silently trim time that the user has already selected.
export function fitTimeline(day, current, next) {
  const proposed = { ...day, ...selection(day, next) }
  const bounds = gapBounds(proposed)
  if (bounds.start > bounds.end || validateEntries(proposed, gapParts(proposed.gap))) return null
  if (next.selected.gap || gapParts(day.gap).length) return next
  const gap = next.values.gap
  const automatic = JSON.stringify(gap) === JSON.stringify(plannedSlot(current))
  if (!automatic && !validateParts(gapParts(gap), true, bounds)) return next
  return { ...next, values: { ...next.values, gap: plannedSlot(proposed) } }
}

// Copy only fields the web draft hasn't touched. End times have their own conflict UI.
function syncedFields(old, saved, local, defaultTitle = '') {
  const result = {}
  for (const field of ['title', 'project', 'task', 'tag', 'billable', 'start']) {
    // The entry editor fills in the displayed title and empty text inputs.
    const fallback = field === 'title' ? defaultTitle : ''
    if (old[field] !== saved[field] && (local[field] ?? fallback) === (old[field] ?? fallback)) {
      result[field] = saved[field]
    }
  }
  return result
}

// A manual edit to one half of the pair must not roll back the other half.
function syncOverlap(previous, overlap, originals, saved) {
  const next = { ...overlap }
  for (const local of records({ ...previous, overlap })) {
    if (local.key !== 'overlap') continue
    const old = originals.find(row => row.id === local.id)
    if (!old) continue
    const current = saved.find(row => row.id === local.id)
    if (!current) {
      if (sameLog(old, local)) next.removed = [...(next.removed ?? []), local.id]
      continue
    }
    const patch = syncedFields(old, current, local)
    // The pair's inner boundaries live on the pair, not in the detail overrides.
    if (local.id === 'second' && patch.start != null && !next.removed?.length) {
      next.restart = patch.start
      const first = originals.find(row => row.id === 'first')
      if (next.cut === null && first?.end <= next.restart) next.cut = first.end
      delete patch.start
    }
    if (Object.keys(patch).length) {
      next.details = { ...next.details, [local.id]: { ...next.details?.[local.id], ...patch } }
    }
  }
  return next
}

export function changedSections(before, after) {
  return [...sections, 'plans'].filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
}

// A mobile correction replaces an automatic suggestion, never a manual web edit.
// Rebase undo steps too, so undoing a different edit cannot revive a stale timer.
export function reconcile(previous, day, proposal, source) {
  const before = propose(previous)
  const fresh = propose(day)
  const changed = changedSections(previous, day)
  // Gap rows can be renumbered when a log is inserted. Match saved logs by UID.
  const saved = records(day)
  const originals = records(previous)
  const updates = []
  for (const old of originals) {
    if (!changed.includes(old.key) || (old.key === 'gap' && !old.uid) || old.id === 'before') continue
    const id = old.uid ?? old.id
    const log = saved.find(row => (row.uid ?? row.id) === id)
    if (log && log.end === old.end && log.pending === old.pending) continue
    updates.push({ id, log, originalEnd: old.id === 'call' ? before.values.call.end : old.end })
  }
  function rebase(draft) {
    const values = { ...draft.values }
    const selected = { ...draft.selected }
    for (const key of changed) {
      if (!selected[key]) {
        values[key] = day[key]
        continue
      }
      if (before.selected[key] && JSON.stringify(values[key]) === JSON.stringify(before.values[key])) {
        values[key] = fresh.values[key]
        selected[key] = fresh.selected[key]
      } else if (key === 'overlap') {
        values.overlap = syncOverlap(previous, values.overlap, originals, saved)
      } else if (key === 'gap') {
        const parts = gapParts(values.gap).flatMap(local => {
          const old = local.uid && gapParts(previous.gap).find(row => row.uid === local.uid)
          if (!old) return [local]
          const saved = gapParts(day.gap).find(row => row.uid === local.uid)
          if (!saved) return sameLog(old, local) ? [] : [local]
          return [{ ...local, ...syncedFields(old, saved, local) }]
        })
        values.gap = asGap(parts.sort((a, b) => a.start - b.start)) ?? { empty: true }
      } else if (key === 'call' && !values.call.discarded && !day.call.discarded) {
        values.call = { ...values.call, ...syncedFields(previous.call, day.call, values.call, timerTitle(previous)) }
      }
    }
    const mobileEnds = { ...draft.mobileEnds }
    for (const { id, log, originalEnd } of updates) {
      delete mobileEnds[id]
      if (source !== 'iPhone' || !log || !selected[log.key] || log.pending || log.end === null) continue
      const projected = { ...day, ...selection(day, { values, selected }) }
      const local = records(projected).find(row => (row.uid ?? row.id) === id)
      if (!local || local.end === log.end) continue
      // Editing a name or a neighboring row doesn't count as choosing an end time.
      if (local.end === originalEnd) {
        const edit = logDraft(projected, local, { start: local.start, end: log.end }, Infinity)
        if (!edit.error) {
          values[log.key] = edit.value
          continue
        }
      }
      mobileEnds[id] = log.end
    }
    const next = { ...draft, values, selected, mobileEnds }
    if (draft.previous) next.previous = rebase(draft.previous)
    // Keep the user's intervals visible if a new mobile time introduces an overlap.
    return fitTimeline(day, { ...previous, ...selection(previous, draft) }, next) ?? next
  }
  return rebase(proposal)
}

// Only offer plan fragments that fit without moving existing or manually resized logs.
export function availablePlans(day) {
  const occupied = gapParts(day.gap)
  if (!day.starter) return suggestions.filter(p => !occupied.some(log => log.start < p.end && log.end > p.start))
  const free = []
  for (const slot of gapParts(plannedSlot(day))) {
    let start = slot.start
    for (const log of occupied) {
      if (log.start >= slot.end) break
      if (log.start > start) free.push({ ...slot, start, end: log.start })
      start = Math.max(start, log.end)
    }
    if (start < slot.end) free.push({ ...slot, start })
  }
  return free
}

export function hasRemainingReview(day, proposal) {
  return Object.keys(selection(day, proposal)).length > 0 ||
    unresolved(day, 'overlap') || (!day.gap?.empty && availablePlans(day).length > 0)
}

// A batch is a single save and a single phone revision, with one history line per edited interval group.
export function applyChanges(state, changes) {
  const keys = Object.keys(changes)
  if (!keys.length) return state
  const revision = state.revision + 1
  if (state.day.starter && gapParts(changes.gap).length) {
    const parts = gapParts(changes.gap).map((part, i) => ({ ...part, uid: part.uid ?? revision + '-' + i }))
    changes = { ...changes, gap: asGap(parts) }
  }
  const history = keys.map((key) => ({
    key,
    before: state.day[key],
    after: changes[key],
    source: 'Web',
    batch: revision,
  }))
  return { ...state, revision, day: { ...state.day, ...changes }, history: [...state.history, ...history] }
}

export function undoBatch(state, batch) {
  if (state.revision !== batch) return state
  const changes = state.history.filter((entry) => entry.batch === batch)
  if (!changes.length) return state
  const day = { ...state.day }
  for (const { key, before } of changes) day[key] = before
  return { ...state, day, revision: state.revision + 1, history: state.history.slice(0, -changes.length) }
}

export function entryStatus(log, day, originals, projected = day) {
  const original = originals.find(row => row.uid ? row.uid === log.uid : row.id === log.id)
  if (log.id === 'merged' && !day.overlap.merge && log.suggestedMerge) {
    return { kind: 'suggested', label: 'Merged', detail: 'Two entries overlapped from 13:50 to 14:10.' }
  }
  if (log.id === 'call' && (day.call.end === null || day.call.pending) && log.end !== day.call.end &&
      log.end === Math.max(...plansFor(day).map(p => p.end)) &&
      log.end === Math.max(...plansFor(projected).map(p => p.end))) {
    return { kind: 'suggested', label: 'Suggested end', detail: 'Your last planned block ended at ' + at(log.end) + '.' }
  }
  // Manual changes still have an undo action, but no suggestion badge.
  if (!sameLog(original, log)) return { kind: 'edited' }
}
