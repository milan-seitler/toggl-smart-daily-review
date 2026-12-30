import React, { useEffect, useEffectEvent, useState } from 'react'
import { createRoot } from 'react-dom/client'
import * as Tooltip from '@radix-ui/react-tooltip'
import * as Dialog from '@radix-ui/react-dialog'
import { IconInfoCircle, IconRotate } from '@tabler/icons-react'
import {
  change,
  timerTitle,
  noDescription,
  receive,
  at,
  weekTime,
  elapsed,
  plansFor,
  range,
  weekLoggedSeconds,
  gapParts,
  asGap,
} from './day'
import { useSession, useTheme } from './useSession'
import { Option, Toggle } from './ui'
import { Phone, PhoneDialog } from './phone'
import { Calendar } from './calendar'
import { initialProposal, morning, newExample, scenarios } from './scenarios'
import { CalendarSummary, CalendarToolbar, Sidebar, TimerBar } from './workspace'
import {
  applyChanges,
  changedSections,
  fitTimeline,
  hasRemainingReview,
  propose,
  reconcile,
  revise,
  selection,
  undoBatch,
} from './proposal'
import { editPhoneLog } from './logEdits'
import { useLogSelection } from './entry'
import { UndoToast, SuggestionCard } from './suggestions'
import './style.css'
import './phone.css'
import './timeline.css'
import './entry.css'

const params = new URLSearchParams(location.search)
const companion = params.has('phone')
const route = params.get('view') ?? document.documentElement.dataset.view
const requested = params.get('scenario') ?? route
const initialScenario = scenarios.some(([id]) => id === requested) ? requested : 'split'

function Prototype() {
  const [scenario, setScenario] = useState(initialScenario)
  const [drafts, setDrafts] = useState({})
  const [theme, setTheme] = useTheme()
  const [compact, collapse] = useState(false)
  function switchScenario(id, snapshot) {
    if (id === scenario) return
    setDrafts(previous => ({ ...previous, [scenario]: snapshot }))
    if (location.protocol !== 'file:') {
      const url = new URL(location.href)
      url.searchParams.delete('view')
      if (id === 'split' && !document.documentElement.dataset.view) url.searchParams.delete('scenario')
      else url.searchParams.set('scenario', id)
      window.history.replaceState(null, '', url)
    }
    setScenario(id)
  }
  return <App key={scenario} snapshot={drafts[scenario]} {...{ scenario, switchScenario, theme, setTheme, compact, collapse }} />
}

const media = matchMedia('(max-width: 700px)')

function App({ scenario, switchScenario, snapshot, theme, setTheme, compact, collapse }) {
  const [message, setMessage] = useState('')
  const { state, read, write, incoming } = useSession(scenario, !!snapshot || companion, updateReview, setMessage)
  const restore = snapshot?.started === state.started
  const { day, online, revision, received } = state
  const [gesture, setGesture] = useState(null)
  const [draft, setDraft] = useState(null)

  const [phone, show] = useState(false)

  const [showPlanned, setShowPlanned] = useState(true)
  const [weekly, setWeekly] = useState(restore ? snapshot.weekly : true)
  const [proposal, setProposal] = useState(() => initialProposal(state, scenario, snapshot))
  const [highlight, setHighlight] = useState(null)
  const [result, setResult] = useState(null)
  const [editNotice, setEditNotice] = useState(null)
  const [resume, askResume] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [dayIndex, setDayIndex] = useState(0)
  const today = dayIndex === 1
  const [reset, askReset] = useState(false)
  const [narrow, setNarrow] = useState(media.matches)

  const [syncNotice, setSyncNotice] = useState('')
  const [now, setNow] = useState(Date.now)
  const [title, typeTitle] = useState('')

  const [confirmedTimer, setConfirmedTimer] = useState(restore ? snapshot.confirmedTimer : undefined)
  const running = day.call.end === null
  const stillTracking = running && confirmedTimer === state.started
  const showReminder = running && !stillTracking
  const live = state.today.at(-1)?.end === null ? state.today.at(-1) : null
  // The example covers yesterday and today only.
  const tick = Math.min(48 * 3600 - 1, morning + Math.max(0, Math.floor((now - state.started) / 1000)))
  const isPhone = companion || (narrow && !phone)
  const desktop = !isPhone
  const inCalendar = desktop && dayIndex === 0
  const paused = desktop && proposal?.hidden
  const review = inCalendar && !paused && proposal
  const expanded = !!review?.expanded
  const week = inCalendar && weekly && !expanded
  // Only Monday has plans in the example. All seven days follow the visible range.
  const planned = showPlanned && inCalendar && plansFor(day).length > 0
  const editor = review?.editor
  const projected = gesture?.value ?? draft
  const target = gesture?.key ?? editor?.key
  const changes = proposal && !paused ? selection(day, proposal) : {}
  const staged = review ? changes : {}
  const complete = expanded && !editor && !Object.keys(staged).length
  const edited = projected && target ? { [target]: projected } : {}
  const pushed = gesture?.pushed
  const suggested = { ...day, ...staged, ...(pushed && { [pushed.key]: pushed.value }), ...edited }
  const preview = Object.keys(staged).length > 0 || !!(target && projected)
  const view = paused && !gesture ? day : preview ? suggested : day
  const pair = useLogSelection(day, proposal, view, changeLogs)
  function changeLogs({ changes, mergedId, deleted, notice, error }) {
    if (error) return setMessage(error)
    setHighlight(null)
    if (!review) return apply(changes, notice)
    let next = proposal
    for (const [key, value] of Object.entries(changes)) next = revise(next, key, value)
    updateProposal(next, { mergedId, deleted, notice })
  }
  function clearDraft() {
    setHighlight(null)
    setDraft(null)
    setGesture(null)
  }
  function updateReview(updated) {
    const changed = changedSections(day, updated.day)
    if (updated.started === state.started && changed.length && proposal && !companion) {
      const source = updated.history.at(-1)?.source
      const next = reconcile(day, updated.day, proposal, source)
      setProposal(next)
      setEditNotice(null)
      if (source === 'iPhone' && !proposal.hidden && changed.includes('call')) {
        const call = updated.day.call
        const kept = selection(updated.day, next).call && !call.pending
        setSyncNotice(next.mobileEnds.call != null ? ''
          : kept ? 'Timer updated on mobile. Your draft was kept.'
          : call.discarded ? 'Timer discarded on mobile'
          : call.pending ? 'Timer stopped on mobile'
          : 'Timer updated on mobile · ' + range(call))
      }
    } else if (updated.started !== state.started || changed.length) {
      clearDraft()
      setProposal(!updated.revision ? initialProposal(updated, scenario) : null)
    }
    setResult(null)
    askResume(false)
  }

  useEffect(() => {
    const resize = () => {
      setNarrow(media.matches)
      if (!media.matches) clearDraft()
    }
    media.addEventListener('change', resize)
    return () => media.removeEventListener('change', resize)
  }, [])
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => setMessage(''), 3600)
      return () => clearTimeout(id)
    }
  }, [message])
  useEffect(() => {
    if (!syncNotice || phone) return
    const id = setTimeout(() => setSyncNotice(''), 3600)
    return () => clearTimeout(id)
  }, [syncNotice, phone])
  const canUndoSave = desktop && result?.batch === revision && (week || dayIndex === result.dayIndex)
  const undoSave = result?.wasRunning ? () => askResume(true) : revert
  const onKeyDown = useEffectEvent(e => {
    if (e.defaultPrevented || phone || reset || resume || e.target.closest('[role="dialog"]')) return
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && (review?.previous || canUndoSave) &&
        !editor && !e.target.closest('input, textarea, [contenteditable], [role="dialog"]')) {
      e.preventDefault()
      if (canUndoSave) undoSave()
      else undoEdit()
    }
    if (e.key === 'Escape') {
      if (editor) cancelEdit()
      else if (expanded) collapseReview()
      else if (review) dismiss()
    }
  })
  useEffect(() => {
    const listen = event => onKeyDown(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  function confirmTracking() {
    if (proposal) {
      const next = revise(proposal, 'call', proposal.values.call, false)
      const fitted = fitTimeline(day, { ...day, ...selection(day, proposal) }, next)
      if (!fitted) {
        setMessage('Adjust the entries that overlap the running timer first.')
        return
      }
      setProposal(hasRemainingReview(day, fitted) ? fitted : null)
    }
    setConfirmedTimer(state.started)
  }
  function dismiss() {
    clearDraft()
    setEditNotice(null)
    if (proposal) setProposal({ ...propose(day), hidden: true })
  }
  function resumeReview() {
    // Start from the current calendar without recording the discarded draft as an undo step.
    clearDraft()
    setResult(null)
    setProposal(propose(day))
  }
  function undoEdit() {
    clearDraft()
    setEditNotice(null)
    const { undoConfirmation, wasConfirmed, ...previous } = proposal.previous
    if (undoConfirmation) setConfirmedTimer(undefined)
    // Only a sidebar confirmation made after this edit overrides its timer selection.
    const selected = stillTracking && !wasConfirmed && !undoConfirmation
      ? { ...previous.selected, call: false }
      : previous.selected
    setProposal({ ...previous, selected, hidden: false, expanded, editor: null })
  }
  function updateProposal(next, { keepRunning = false, mergedId, deleted, notice } = {}) {
    next = fitTimeline(day, { ...day, ...staged }, next)
    if (!next) {
      setMessage('These logs would overlap. Adjust the neighboring entry first.')
      return
    }
    if (keepRunning) setConfirmedTimer(state.started)
    if (proposal?.editor || next.editor) clearDraft()
    const previous = proposal ?? { ...propose(day), selected: {} }
    if (!next.editor && JSON.stringify(selection(day, previous)) !== JSON.stringify(selection(day, next))) {
      next = {
        ...next,
        mergedId,
        previous: { ...previous, editor: null, wasConfirmed: stillTracking, undoConfirmation: keepRunning && showReminder },
      }
      const parts = draft => gapParts(selection(day, draft).gap ?? day.gap).length
      const delta = parts(next) - parts(previous)
      setEditNotice({
        previous: next.previous,
        text: notice ?? (deleted ? 'Entries deleted' : mergedId ? 'Entries merged' : delta > 0 ? 'Planned time added' : delta < 0 ? 'Time removed from draft' : 'Time log updated'),
      })
    }
    setProposal({ ...next, hidden: false })
    setDayIndex(0)
    setResult(null)
  }
  function expand() {
    setProposal({ ...proposal, expanded: true })
  }
  function collapseReview() {
    if (!Object.keys(staged).length) return dismiss()
    clearDraft()
    setProposal({ ...proposal, expanded: false, editor: null })
  }
  function cancelEdit() {
    clearDraft()
    setProposal({ ...proposal, editor: null })
  }
  function openTimer() {
    if (editor) return
    const base = proposal && !proposal.hidden ? proposal : { ...propose(day), selected: {} }
    clearDraft()
    setDayIndex(0)
    setProposal({ ...base, hidden: false, expanded: true, editor: { key: 'call', id: Date.now() } })
  }
  function reviseSuggestion(k, value, neighbor) {
    const next = revise(proposal, k, value)
    updateProposal(neighbor ? revise(next, neighbor.key, neighbor.value) : next)
  }
  function removePart(index) {
    const gap = asGap(gapParts(view.gap).filter((_, i) => i !== index))
    if (gap) reviseSuggestion('gap', gap)
    else if (gapParts(day.gap).length) reviseSuggestion('gap', { empty: true })
    else updateProposal(revise(proposal, 'gap', proposal.values.gap, false))
  }
  function apply(changes, notice, keepReview = false) {
    const latest = read()
    if (latest.started !== state.started || latest.revision !== revision) {
      incoming(latest)
      return
    }
    const next = applyChanges(latest, changes)
    if (!write(next)) return
    clearDraft()
    setEditNotice(null)
    setProposal(keepReview && proposal ? reconcile(day, next.day, proposal)
      : paused ? { ...propose(next.day), hidden: true } : null)
    setResult({
      undoProposal: proposal,
      dayIndex,
      batch: next.revision,
      notice,
      wasRunning: !!changes.call && running,
    })
  }
  function saveWeekLog(index, gap, notice = 'Time entry updated') {
    const latest = read()
    if (latest.started !== state.started || latest.revision !== revision) return incoming(latest)
    const batch = revision + 1
    const parts = gapParts(gap).map((part, i) => ({ ...part, uid: part.uid ?? batch + '-' + i }))
    const weekLogs = { ...latest.weekLogs, [index]: asGap(parts) }
    if (!write({ ...latest, weekLogs, revision: batch })) return
    setEditNotice(null)
    setResult({ batch, dayIndex: index, beforeWeekLogs: latest.weekLogs ?? {}, notice })
  }
  function revert() {
    const latest = read()
    if (latest.started !== state.started || latest.revision !== result.batch) return
    if (result.beforeWeekLogs) {
      if (write({ ...latest, weekLogs: result.beforeWeekLogs, revision: revision + 1 })) setResult(null)
      return
    }
    const restored = undoBatch(latest, result.batch)
    if (!write(restored)) return
    askResume(false)
    setResult(null)
    setProposal(result.undoProposal)
  }
  function save(k, value, source = 'Web') {
    const latest = read()
    if (latest.started !== state.started || latest.revision !== revision) return incoming(latest)
    const next = change(latest, k, value, source)
    if (write(next) && !companion) incoming(next)
  }
  function track(source = 'Web', description = title) {
    if (running) {
      save('call', { ...day.call, end: Math.floor(tick / 60), pending: true }, source)
      return
    }
    const s = read()
    if (s.revision !== revision || s.started !== state.started) return
    const entries = s.today.slice()
    if (live) entries[entries.length - 1] = { ...live, end: Math.max(tick, live.start + 1) }
    else
      entries.push({
        title: description.trim() || noDescription,
        start: tick,
        end: null,
        billable: false,
      })
    const next = { ...s, today: entries, revision: revision + 1 }
    if (!write(source === 'iPhone' ? receive(next, next.revision) : next)) return
    setResult(null)
    typeTitle('')
    if (source === 'Web' && !live) viewToday()
  }
  function restart() {
    const fresh = newExample(scenario)
    if (!write(fresh)) return
    setNow(fresh.started)
    clearDraft()
    setConfirmedTimer(undefined)
    setResult(null)
    setEditNotice(null)
    setSyncNotice('')
    setMessage('')
    setDayIndex(0)
    setShowPlanned(true)
    setWeekly(true)
    setProposal(initialProposal(fresh, scenario))
    setZoom(1)
    askReset(false)
    typeTitle('')
    show(false)
  }
  function savePhoneLog(entry, fields) {
    const latest = read()
    if (latest.started !== state.started || latest.revision !== revision || !latest.online) {
      incoming(latest)
      return 'This log changed. Reopen it to see the latest version.'
    }
    const result = editPhoneLog(latest, entry, fields, tick)
    if (result.error) return result.error
    if (!write(result.state)) return 'Couldn’t save changes. Please try again.'
    if (!companion) incoming(result.state)
  }
  const phoneProps = {
    savePhoneLog,
    state,
    tick,
    online: (v) => write({ ...read(), online: v }),
    save,
    track,
    setTheme,
    theme,
    restart,
    phoneLink: '?scenario=' + scenario + '&phone',
  }
  function viewToday() {
    viewDay(1)
  }
  function viewDay(i) {
    if (expanded && i !== 0) collapseReview()
    setWeekly(false)
    setDayIndex(i)
    setHighlight(null)
  }
  const nextStart = state.today.length ? Math.floor(state.today[0].start / 60) : undefined
  const nowMinute = Math.floor(tick / 60)
  const preferences = (
    <>
      <label className="between">
        <span>Dark mode</span>
        <Toggle
          label="Dark mode"
          checked={theme === 'dark'}
          onChange={(v) => setTheme(v ? 'dark' : 'light')}
        />
      </label>
      <Option onClick={() => askReset(true)}>
        <IconRotate size={16} />
        Reset example
      </Option>
    </>
  )
  function scenarioOption([id, label]) {
    return (
      <Option key={id} selected={id === scenario} onClick={() => switchScenario(id, {
        started: state.started, revision, day, confirmedTimer, proposal: proposal && { ...proposal, editor: null }, weekly,
      })}>
        {label}
      </Option>
    )
  }
  const debugOptions = (
    <>
      <small className="debug-heading">Scenarios</small>
      {scenarios.map(scenarioOption)}
    </>
  )
  if (isPhone) return <Phone standalone {...phoneProps} />
  const playing = running || live
  const time = playing ? elapsed(tick - (running ? day.call.start * 60 : live.start)) : '0:00:00'
  const name = running ? timerTitle(day) : live?.title
  const timerStart = week ? weekTime(day.call.start) : at(day.call.start)
  const inline = review && !expanded
  // Only the review shows the draft. The calendar totals follow the saved entries.
  const seconds = weekLoggedSeconds(day, state.today, state.weekLogs)
  const timerExcluded = (week || dayIndex <= 1) && running || (week || today) && live


  function startEntry(description) {
    if (running) {
      setMessage('Review yesterday’s running timer before starting another.')
      if (inCalendar) openTimer()
    } else if (live) {
      setMessage('Stop the current timer before starting another.')
    } else track('Web', description)
  }
  const calendarReview = inCalendar && {
    changeLogs,
    pair,
    stillTracking,
    proposal: review || null,
    resume: paused ? resumeReview : null,
    highlight,
    drop: review ? reviseSuggestion : (key, value, neighbor) => {
      const changes = { [key]: value }
      if (neighbor) changes[neighbor.key] = neighbor.value
      apply(changes)
    },
    revise: reviseSuggestion,
    removePart,
    start: startEntry,
  }
  const schedule = {
    entries: state.today, tick, logs: state.weekLogs, save: saveWeekLog, start: startEntry,
    overnight: {
      now: nextStart ?? nowMinute,
      proposed: changes.call,
      review: calendarReview || {
        pair, start: startEntry,
        drop: (key, value) => apply({ [key]: value }, 'Time entry updated', true),
        changeLogs: ({ changes, notice }) => apply(changes, notice, true),
      },
    },
  }
  const suggestions = review && (
    <SuggestionCard
      review={calendarReview}
      changes={staged}
      pair={pair}
      {...{ day, proposal, complete, removePart, nextStart, dismiss, apply, expand, cancelEdit, collapseReview }}
      stopTimer={running ? () => track() : null}
      undoEdit={proposal.previous ? undoEdit : null}
      update={updateProposal}
      preview={setDraft}
      projected={suggested}
      highlight={setHighlight}
      now={nowMinute}
      history={state.history}
    />
  )
  return (
    <div className={compact ? 'app collapsed' : 'app'}>
      <Sidebar
        {...{ compact, collapse, playing, time, showReminder, timerStart, track, debugOptions, preferences }}
        onConfirm={editor ? null : confirmTracking}
        onTimer={() => setDayIndex(0)}
        onMobile={() => show(true)}
      />
      <main>
        <TimerBar {...{ playing, time, name, title, typeTitle, track }} onOpen={running ? openTimer : viewToday} />
        <CalendarToolbar
          {...{ week, dayIndex, viewDay, showPlanned, setShowPlanned, debugOptions, preferences }}
          viewWeek={() => {
            if (expanded) collapseReview()
            setDayIndex(0)
            setWeekly(true)
          }}
        />
        <CalendarSummary
          {...{ day, dayIndex, week, planned, seconds, timerExcluded }}
          reviewing={!!review}
        />
        <div className={'content' + (expanded ? ' reviewing' : '')}>
          <div className="canvas">
            <Calendar
              day={view}
              original={day}
              gesture={setGesture}
              stopTimer={playing ? () => track() : null}
              originalNow={nowMinute}
              now={nextStart ?? nowMinute}
              active={editor?.key}
              {...{ zoom, setZoom, planned, preview }}
              week={week && { ...schedule, seconds, goDay: viewDay }}
              otherDay={dayIndex > 0 && { ...schedule, index: dayIndex }}
              review={calendarReview}
            >
              {inline && suggestions}
            </Calendar>
          </div>
          <div className="review-slot">{expanded && suggestions}</div>
          {inCalendar && pair.menu}
        </div>
      </main>
      <PhoneDialog visible={phone} close={() => show(false)} {...phoneProps} />
      {canUndoSave && (
        <UndoToast undo={undoSave} change={result}>
          {!online && received !== revision ? 'Saved · Waiting for mobile sync' : received !== revision ? 'Syncing changes…' : result.notice ?? 'Changes saved'}
        </UndoToast>
      )}
      {editNotice && review?.previous === editNotice.previous && !editor && (
        <UndoToast undo={undoEdit} change={editNotice}>{editNotice.text}</UndoToast>
      )}
      <Dialog.Root open={resume} onOpenChange={askResume}>
        <Dialog.Portal>
          <Dialog.Overlay className="veil" />
          <Dialog.Content className="reset">
            <Dialog.Title>Undo and resume the timer?</Dialog.Title>
            <Dialog.Description>
              This restores the original time logs and resumes the timer from yesterday at 16:30.
            </Dialog.Description>
            <div className="buttons">
              <button onClick={() => askResume(false)}>Cancel</button>
              <button className="primary" onClick={revert}>
                Undo & resume
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <Dialog.Root open={reset} onOpenChange={askReset}>
        <Dialog.Portal>
          <Dialog.Overlay className="veil" />
          <Dialog.Content className="reset">
            <Dialog.Title>Reset example?</Dialog.Title>
            <Dialog.Description>
              Restore this scenario on both screens. Other scenarios stay unchanged.
            </Dialog.Description>
            <div className="buttons">
              <button onClick={() => askReset(false)}>Cancel</button>
              <button className="primary" onClick={restart}>
                Reset
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {syncNotice && !phone && !canUndoSave && !editNotice && (
        <div className="applied" role="status">
          <IconInfoCircle size={18} aria-hidden="true" />
          {syncNotice}
        </div>
      )}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(
  <Tooltip.Provider delayDuration={420}>
    <Prototype />
  </Tooltip.Provider>,
)
