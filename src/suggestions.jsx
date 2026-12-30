import React from 'react'
import * as Popover from '@radix-ui/react-popover'
import {
  IconSparklesFilled,
  IconPlayerStopFilled,
  IconChevronLeft,
  IconSparkles,
  IconClock,
  IconArrowBackUp,
  IconRefresh,
  IconInfoCircle,
  IconAlertCircle,
  IconHistory,
} from '@tabler/icons-react'
import { asGap, gapParts, at, duration, plansFor, range, totals, overlapMinutes, overlaps, records, minutesInDay, noDescription } from './day'
import { Actions, EntryDetails, menuAnchor, MobileTimeNotice } from './entry'
import { CallForm, ChangeHistory } from './review'
import { Close, IconButton, Menu, Tip } from './ui'
import { changeItems, revise, entryStatus } from './proposal'

const titles = { call: 'Timer', overlap: 'Overlapping entries', gap: 'Planned time' }

function TimelineEntry({ review, pair, log, projected, editable, status, now, highlight, change, undo, stopTimer, nextStart }) {
  const [open, setOpen] = React.useState(false)
  const [anchor, setAnchor] = React.useState(null)
  const label = log.title || noDescription
  const mobileEnd = review.proposal?.mobileEnds?.[log.uid ?? log.id]
  const conflict = mobileEnd != null && mobileEnd !== log.end
  const index = log.key === 'gap' ? Number(log.id.slice(4)) : undefined
  const content = (
    <>
      <IconClock size={16} aria-hidden="true" />
      <span className="grow">
        <b>{label}</b>
        <small>
          {log.end === null ? 'Started at ' + at(log.start) : range(log)}
          {status?.kind === 'suggested' && (
            <Tip label={status.detail}>
              <span className="timeline-status">
                <IconSparklesFilled size={12} aria-hidden="true" />
                {status.label}
              </span>
            </Tip>
          )}
        </small>
      </span>
      {log.end === null
        ? <strong className="running-label">Running</strong>
        : <strong>{duration(minutesInDay(log))}</strong>}
    </>
  )
  const hover = {
    'data-status': status?.kind,
    onPointerEnter: () => highlight(log.id),
    onPointerLeave: () => highlight(null),
  }
  const stop = stopTimer && (
    <Tip label="Stop timer now">
      <button className="timeline-stop" aria-label="Stop timer now" onClick={stopTimer}>
        <IconPlayerStopFilled size={14} aria-hidden="true" />
      </button>
    </Tip>
  )
  if (!editable) return <div className="timeline-entry" {...hover}>{content}{stop}</div>
  const close = () => { setOpen(false); setAnchor(null) }
  const other = log.key === 'overlap' && overlaps(projected.overlap) &&
    records(projected).find(row => row.key === 'overlap' && row.id !== log.id)
  const props = { entry: log, day: projected, close, review, index, other,
    revise: (key, value) => { close(); change(key, value) } }
  return (
    <div className="timeline-row" {...hover} onBlur={() => highlight(null)}>
      <Popover.Root open={open} onOpenChange={visible => visible ? setOpen(true) : close()}>
        {anchor && <Popover.Anchor virtualRef={anchor} />}
        <Popover.Trigger asChild>
          <button className="timeline-entry" data-log-id={log.id} data-picked={pair.selected(log.id)}
            onContextMenu={e => {
              e.preventDefault()
              setAnchor(log.end === null ? null : menuAnchor(e))
              setOpen(true)
            }}
            onClick={e => pair.select(e, log.id)} onFocus={e => {
            if (e.target.matches(':focus-visible')) highlight(log.id)
          }}>
            {content}
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content side={anchor ? 'bottom' : 'left'} align={anchor ? 'start' : 'center'}
            sideOffset={anchor ? 2 : 12} collisionPadding={12} hideWhenDetached
            className={anchor ? 'pop entry-menu' : 'pop entry-details'}
            aria-label={anchor ? 'Entry options' : 'Edit time entry'} onOpenAutoFocus={e => e.preventDefault()}>
            {anchor ? <Actions {...props} /> : <EntryDetails {...props} now={now} />}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {conflict && <MobileTimeNotice entry={log} end={mobileEnd} day={projected} review={review} now={nextStart ?? now} />}
      {stop}
      {!conflict && undo && (
        <IconButton label={undo.label} size={16} icon={IconArrowBackUp}
          onClick={() => { highlight(null); undo.run() }} />
      )}
    </div>
  )
}

function HistoryMenu({ history }) {
  return (
    <Menu
      label="Change history"
      className="history-pop"
      trigger={
        <button aria-label="Change history" className="icon">
          <IconHistory size={17} />
        </button>
      }
    >
      <h3>Change history</h3>
      <ChangeHistory entries={history} />
    </Menu>
  )
}

function SuggestionFrame({ logged, overlapWarning, count, conflict, dismiss, expand, accept }) {
  return (
    <section className="day-frame" aria-label="Yesterday’s suggestions">
      <div className="frame-heading">
        <IconSparkles size={17} />
        <h2>Suggested day</h2>
        <Close label="Dismiss" onClick={dismiss} />
      </div>
      <div className="frame-bottom">
        <div className="frame-total">
          <strong aria-live="polite">
            <IconClock size={14} aria-hidden="true" />
            {duration(logged)} total
          </strong>
          {count > 0 && <small>No changes saved yet</small>}
          {overlapWarning}
        </div>
        {conflict ? (
          <div className="frame-conflict">
            <span role="status"><IconRefresh size={14} aria-hidden="true" />Time logs changed</span>
            <button onClick={expand}>Review changes</button>
          </div>
        ) : !count ? (
          <button className="primary wide" onClick={dismiss}>Done</button>
        ) : (
          <div className="frame-buttons">
            <button className="outline" onClick={expand}>
              Review
            </button>
            <button className="primary" onClick={accept}>
              Accept
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

export function SuggestionCard({
  changes,
  review,
  pair,
  day,
  proposal,
  complete,
  stopTimer,
  removePart,
  update,
  cancelEdit,
  preview,
  projected,
  highlight,
  now,
  nextStart,
  dismiss,
  apply,
  expand,
  collapseReview,
  undoEdit,
  history,
}) {
  const { editor, expanded } = proposal
  const suggested = !complete
  const originals = records(day)
  const planned = plansFor(projected).reduce((sum, block) => sum + block.end - block.start, 0)
  function revertSection(key) {
    const next = revise(proposal, key, day[key], false)
    update(next, {
      keepRunning: key === 'call' && day.call.end === null,
    })
  }
  function undoFor(log) {
    if (proposal.mergedId === log.id && undoEdit) return { label: 'Undo merge', run: undoEdit }
    if (!changes[log.key]) return null
    if (log.key === 'gap') {
      const index = Number(log.id.slice(4))
      const saved = log.uid && gapParts(day.gap).find(part => part.uid === log.uid)
      if (!saved) return { label: 'Delete', run: () => removePart(index) }
      return {
        label: 'Restore entry',
        run: () => change('gap', asGap(gapParts(projected.gap).map(part => part.uid === log.uid ? saved : part))),
      }
    }
    const label = log.key === 'call' && day.call.end === null ? 'Keep timer running'
      : log.id === 'merged' && !day.overlap.merge ? 'Keep separate entries' : 'Restore ' + titles[log.key].toLowerCase()
    return { label, run: () => revertSection(log.key) }
  }
  const count = changeItems(day, changes).length
  const { logged } = totals(projected)
  const change = (key, value) => {
    if (key === 'gap' && value.empty && !day.gap) update(revise(proposal, key, proposal.values.gap, false))
    else update(revise(proposal, key, value))
  }
  const keepOvernight = day.call.pending && !changes.call
  const overlap = overlapMinutes(projected)
  const overlapWarning = overlap > 0 && (
    <small className="notice overlap-warning" role="status">
      <IconAlertCircle size={15} aria-hidden="true" />
      Includes {duration(overlap)} counted twice.
    </small>
  )
  if (!expanded)
    return (
      <SuggestionFrame
        {...{ count, dismiss, expand, overlapWarning }}
        conflict={Object.keys(proposal.mobileEnds ?? {}).length > 0}
        logged={logged}
        accept={() => apply(changes)}
      />
    )
  return (
    <aside className="suggestion-card" aria-label="Review yesterday">
      <div className="suggestion-top">
        {editor && <IconButton label="Back to suggestions" icon={IconChevronLeft} onClick={cancelEdit} />}
        <h2>{editor ? titles[editor.key] : 'Review yesterday'}</h2>
        {!editor && undoEdit && <IconButton label="Undo last edit" icon={IconArrowBackUp} onClick={undoEdit} />}
        {!editor && history.length > 0 && <HistoryMenu history={history} />}
        <Close label="Close review" onClick={collapseReview} />
      </div>
      {editor ? (
        <CallForm
          key={editor.id}
          staged
          day={{ ...day, ...changes }}
          original={day}
          now={now}
          nextStart={nextStart}
          preview={preview}
          save={(value) => change(editor.key, value)}
          cancel={cancelEdit}
        />
      ) : (
        <>
          <div className="timeline-entries">
            {records(projected).sort((a, b) => a.start - b.start).map(log => {
              const status = entryStatus(log, day, originals, projected)
              return (
                <TimelineEntry key={log.uid ?? log.id}
                  {...{ review, pair, log, projected, status, now, nextStart, highlight, change }}
                  editable={!log.locked && !log.approved}
                  stopTimer={log.end === null && stopTimer}
                  undo={status && undoFor(log)}
                />
              )
            })}
            {suggested && changes.call?.discarded && (
              <button className="text" onClick={() => revertSection('call')}>Restore discarded timer</button>
            )}
          </div>
        </>
      )}
      <div className="suggested-total" aria-live="polite">
        {planned > 0 && <small>Planned <span>{duration(planned)}</span></small>}
        <div>Total logged <b>{duration(logged)}</b></div>
      </div>
      {!editor && suggested && keepOvernight && <small className="notice">The overnight entry stays as recorded.</small>}
      {!editor && overlapWarning}
      {complete && (
        <div className="suggestion-actions">
          <button className="primary" onClick={collapseReview}>Done</button>
        </div>
      )}
      {!editor && suggested && (
        <div className="suggestion-actions">
          <button className="outline" onClick={dismiss}>Dismiss</button>
          <button className="primary" disabled={!count} onClick={() => apply(changes)}>
            Accept
          </button>
        </div>
      )}
    </aside>
  )
}

export function UndoToast({ undo, change, children }) {
  const [visible, setVisible] = React.useState(true)
  React.useEffect(() => {
    setVisible(true)
    const timeout = setTimeout(() => setVisible(false), 7000)
    return () => clearTimeout(timeout)
  }, [change])
  const mac = /Mac|iPhone|iPad/.test(navigator.platform)
  if (!visible) return null
  return (
    <div role="status" className="applied">
      <IconInfoCircle size={18} aria-hidden="true" />
      <span>{children}</span>
      <button onClick={undo} aria-label="Undo" aria-keyshortcuts={mac ? 'Meta+Z' : 'Control+Z'}>
        Undo <kbd aria-hidden="true">{mac ? '⌘' : 'Ctrl'}</kbd><kbd aria-hidden="true">Z</kbd>
      </button>
    </div>
  )
}
