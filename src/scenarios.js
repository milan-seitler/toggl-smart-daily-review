import { asGap, plans, session, starterDay, unresolved } from './day.js'
import { propose, reconcile, revise } from './proposal.js'

export const scenarios = [
  ['split', 'Client work'],
  ['mixed', 'Mixed entries'],
  ['conflict', 'Mobile conflict'],
  ['research', 'Research & Design'],
  ['untitled', 'Untitled plans'],
  ['stopped', 'Timer stopped overnight'],
  ['offline', 'Phone offline'],
]

export const morning = (1440 + 9 * 60 + 12) * 60

export function newExample(scenario) {
  const day = { ...starterDay }
  if (scenario === 'mixed' || scenario === 'conflict') {
    day.gap = asGap([
      { uid: 'sync', title: 'Team sync', start: 870, end: 900, billable: false },
      { uid: 'wireframes', title: 'Wireframes', start: 930, end: 990, billable: false },
    ])
    day.call = { ...day.call, title: 'Client feedback' }
    if (scenario === 'conflict') day.call.end = 17 * 60 + 15
  }
  if (scenario === 'research' || scenario === 'untitled') {
    day.plans = plans.map(({ start, end }, i) => ({
      start, end, title: scenario === 'untitled' ? '' : i ? 'Design' : 'Research',
    }))
  }
  if (scenario === 'stopped') day.call = { ...day.call, end: morning / 60, pending: true }
  return { ...session(Date.now(), day), online: scenario !== 'offline' }
}

// A second tab can edit this example while the desktop shows another scenario.
export function initialProposal({ day, revision, started, history }, scenario, snapshot) {
  if (snapshot?.started === started) {
    if (!snapshot.proposal || snapshot.revision === revision) return snapshot.proposal
    return reconcile(snapshot.day, day, snapshot.proposal, history.at(-1)?.source)
  }
  if (!unresolved(day, 'call') && !unresolved(day, 'overlap')) return null
  if (scenario !== 'conflict' || revision) return propose(day)
  // Replay the web edit made before the phone saved its correction.
  const previous = { ...day, call: { ...day.call, end: null } }
  const base = propose(previous)
  const manual = revise(base, 'call', { ...base.values.call, end: 17 * 60 + 30 })
  return reconcile(previous, day, { ...manual, previous: base }, 'iPhone')
}
