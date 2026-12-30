import React, { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import {
  IconClock,
  IconLock,
  IconCalendar,
  IconArrowDown,
  IconLayersIntersect,
  IconPlayerPlayFilled,
  IconPlayerStopFilled,
  IconSparkles,
  IconSparklesFilled,
  IconPlus,
  IconMinus,
} from '@tabler/icons-react'
import {
  at,
  weekTime,
  duration,
  plans,
  plansFor,
  tuesdaySpans,
  noDescription,
  overlaps,
  range,
  records,
  asGap,
  gapParts,
  snap,
  countsTwice,
} from './day'
import { copyLayout, weekDates } from './calendarLayout'
import { IconButton, Tip } from './ui'
import { availablePlans, entryStatus } from './proposal'
import { dragPlan, dragLog, planDraft } from './logEdits'
import { EntryBox, OriginalDetails, useLogSelection } from './entry'

function Block({
  placement,
  entry,
  active,
  planned,
  both,
  scale,
  readOnly,
  originalNow,
  projected,
  status,
  emphasized,
  mobileChange,
  drag,
  index,
  editor,
  zoom,
}) {
  const { id, key, title, start, end } = entry
  const running = end === null
  const mins = Math.min(end ?? 1440, 1440) - start
  const long = mins >= 58,
    short = mins * zoom < 38
  const className = [
    'block',
    emphasized && 'emphasized',
    mobileChange && 'mobile-change',
    planned ? 'plan' : 'log',
    running ? 'running' : '',
    projected ? 'projected' : '',
    status?.kind === 'suggested' && 'has-suggestion',
    !title && 'unnamed',
    key && 'group-' + key,
    both ? id : '',
    active && active === key && 'current',
    long ? 'long' : short ? 'short' : '',
    mins < 18 ? 'tiny' : '',
    mins < 13 ? 'sliver' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const style = { ...placement, top: scale(start), height: 'calc(' + scale(start + mins, start) + ' - 3px)' }
  const label = (title || noDescription) + ' · ' + range(entry)
  const TypeIcon = planned ? IconCalendar : both ? IconLayersIntersect : IconClock
  const content = (
    <>
      <div className="block-name">
        <TypeIcon className="entry-type" size={14} aria-label={planned ? 'Planned' : both ? 'Overlapping log' : 'Tracked'} />
        <b>{title || noDescription}</b>
      </div>
      {long && (entry.task || entry.project) && (
        <div className="entry-task">{entry.task || entry.project}</div>
      )}
      {!short && (
        <div className="block-duration">
          {running ? 'Running' : duration(mins)}
          {editor && !running && <span>{planned ? ' planned' : ' logged'}</span>}
        </div>
      )}
      {running && (
        <span className="continues">
          <IconArrowDown size={14} />
          Continues into today
        </span>
      )}
    </>
  )
  if (originalNow != null)
    return (
      <div className={className} style={style}>
        {content}
        <OriginalDetails {...{ entry, label, planned }} now={originalNow} />
      </div>
    )
  if (readOnly || entry.locked || entry.approved)
    return (
      <div className={className} style={style} title={label}>
        {content}
      </div>
    )
  const movable = !running
  const grips = (
    <>
      {(movable || id === 'second') && (
        <span className="grip top" data-edge="start" onPointerDown={(e) => drag(e, entry, 'start', index)} />
      )}
      {(movable || id === 'first') && (
        <span className="grip bottom" data-edge="end" onPointerDown={(e) => drag(e, entry, 'end', index)} />
      )}
      {status?.kind === 'suggested' && (
        <Tip label={status.detail}>
          <span className="suggested-mark" role="img" aria-label={status.label}>
            <IconSparklesFilled size={14} aria-hidden="true" />
          </span>
        </Tip>
      )}
    </>
  )
  function onPointerDown(e) {
    if (planned) drag(e, entry, 'plan')
    else if (movable) drag(e, entry, 'move', index)
  }
  return (
    <EntryBox {...editor} {...{ entry, className, style, onPointerDown, grips, index, both, label }}>
      {content}
    </EntryBox>
  )
}

function WeekHeader({ week, day }) {
  const live = day.call.end === null || week.entries.at(-1)?.end === null
  return weekDates.map(({ name, number, date }, i) => {
    const minutes = Math.floor(week.seconds[i] / 60)
    return (
      <button
        key={name}
        className={'weekday ' + (i === 0 ? 'monday' : i === 1 ? 'tuesday' : '')}
        onClick={() => week.goDay(i)}
        aria-label={'View ' + name + ', ' + date}
      >
        <b>{number}</b>
        <span>
          {name.slice(0, 3)}
          <small title="Tracked time">
            {i === 0 && countsTwice(day) && <IconLayersIntersect size={14} />}
            {i === 1 && live && <i className="live" />}
            {minutes ? duration(minutes) : week.seconds[i] ? '<1m' : '–'}
          </small>
        </span>
      </button>
    )
  })
}

function Tuesday({ schedule, spans, scale, goDay, stopTimer, day }) {
  const minute = schedule.tick / 60 - 1440
  return (
    <>
      {spans.map(({ title, start, end }, i) => {
        const style = end === null
          ? { bottom: 'calc(100% - ' + scale(minute) + ' + 1px)', height: scale(minute, start) }
          : { top: scale(start), height: scale(end, start) }
        const content = (
          <>
            <div className="block-name">
              {end !== null && <IconClock className="entry-type" size={14} aria-label="Tracked" />}
              <b>{title || noDescription}</b>
            </div>
            {end !== null && (goDay ? (
              end - start >= 44 && <span className="block-duration">{duration(Math.floor(end - start))}</span>
            ) : (
              <small>{at(Math.floor(start))} – {at(Math.floor(end))}</small>
            ))}
          </>
        )
        // Only the first span can be the continuation of Monday's timer.
        if (i === 0 && day.call.end > 1440) {
          const entry = records(day).find(log => log.id === 'call')
          const { proposed, review, now } = schedule.overnight
          const note = proposed?.discarded ? 'Accepting yesterday’s Smart Review will delete this entire entry, including today’s hours.'
            : proposed?.end <= 1440
              ? 'Smart Review suggests ending this log yesterday at ' + weekTime(proposed.end) + '.'
              : null
          return (
            <EntryBox key="overnight" className={'today-block log overnight' + (note ? ' has-suggestion' : '')}
              {...{ entry, day, review, now, style, note }}
              label={(title || noDescription) + ' · ' + range(entry)}
              grips={note && (
                <Tip label={note}>
                  <span className="suggested-mark" role="img" aria-label={note}>
                    <IconSparklesFilled size={14} aria-hidden="true" />
                  </span>
                </Tip>
              )}>
              {content}
            </EntryBox>
          )
        }
        return (
          <button key={i} className={'today-block log' + (end === null ? ' running' : '')}
            data-compact={end === null && minute - start < 60 || undefined}
            title={title + ' · ' + (end === null ? 'Running' : range({ start: Math.floor(start), end: Math.floor(end) }))}
            aria-label={end === null ? (title || noDescription) + ' · Running' : undefined}
            disabled={!goDay} onClick={() => goDay(1)} style={style}>
            {content}
          </button>
        )
      })}
      {stopTimer && spans.some(entry => entry.end === null) && (
        <button
          className="calendar-stop"
          aria-label="Stop timer in calendar"
          style={{ top: scale(minute) }}
          onClick={stopTimer}
        >
          <IconPlayerStopFilled size={14} />
        </button>
      )}
      <div className="current-time" style={{ top: scale(minute) }}>
        <IconPlayerPlayFilled size={9} />
      </div>
    </>
  )
}

function Drawing({ preview, scale }) {
  const draft = preview?.drawing
  if (!draft) return null
  return (
    <div className="block log drawing" style={{ top: scale(draft.start), height: scale(draft.end, draft.start) }}>
      {range(draft)}
    </div>
  )
}

function DayLogs({ index, schedule, day, drag, preview, scale, zoom, stopTimer }) {
  const gap = schedule.logs?.[index]
  const model = React.useMemo(() => ({
    starter: true, manualOnly: true, gap,
    dateLabel: weekDates[index].name.slice(0, 3) + ', ' + weekDates[index].date,
  }), [gap, index])
  const [gesture, setGesture] = useState(null)
  const view = gesture ? { ...model, gap: gesture.value } : model
  const entries = records(view)
  const layout = copyLayout(entries)
  const spans = index === 1 ? tuesdaySpans(day, schedule.entries) : []
  const busy = spans.map(log => ({
    start: Math.floor(log.start),
    end: Math.ceil(log.end ?? schedule.tick / 60 - 1440),
  }))
  function changeLogs({ changes, notice }) {
    schedule.save(index, changes.gap, notice)
  }
  const pair = useLogSelection(model, null, view, changeLogs)
  const review = {
    pair, changeLogs, start: schedule.start,
    drop: (key, value) => schedule.save(index, value),
  }
  const startDrag = (e, entry, edge, part) => drag(e, entry, edge, part, {
    index, day: view, items: [...entries, ...busy], gesture: setGesture, review,
  })
  return (
    <div className="other-day" onPointerDown={e => {
      if (e.target === e.currentTarget) startDrag(e, null, 'create')
    }}>
      {index === 1 && <Tuesday {...{ schedule, spans, scale, stopTimer, day }} goDay={schedule.goDay} />}
      <div className="day-logs">
        <Drawing {...{ preview, scale }} />
        {entries.map((entry, i) => (
          <Block key={entry.uid} placement={layout.get(entry)} index={i} drag={startDrag} {...{ entry, scale, zoom }}
            editor={{ day: view, review }} />
        ))}
        {typeof preview?.guide === 'number' && (
          <div className="snap-line" style={{ top: scale(preview.guide) }}>
            <b>{schedule.goDay ? weekTime(preview.guide) : at(preview.guide)}</b>
          </div>
        )}
      </div>
      {pair.menu}
    </div>
  )
}

export function Calendar({
  day,
  active,
  zoom,
  setZoom,
  planned = true,
  preview = false,
  original = day,
  originalNow,
  gesture,
  stopTimer,
  now,
  week,
  otherDay,
  review,
  children,
}) {
  const grid = useRef(null)
  const overlapZone = useRef(null)
  const skipClick = useRef(false)
  const [pointerPreview, setDragPreview] = useState(null)
  const dragPreview = pointerPreview?.dayIndex ? null : pointerPreview
  const guide = dragPreview?.guide ?? null
  const resumeButton = review?.resume && (
    <button className="smart-review" title="Smart review" aria-label="Smart review" onClick={review.resume}>
      <IconSparkles size={15} aria-hidden="true" />
      <span>Smart review</span>
    </button>
  )
  const split = review?.proposal?.expanded
  const readOnly = !!review?.proposal?.editor
  const hints = !!review?.proposal
  const finish = review?.proposal?.values.call.end ?? 1020
  const both = overlaps(day.overlap)
  const stacked = both && !hints
  const from = 0,
    span = 1440
  const scale = (n, base = from) => ((n - base) / span) * 100 + '%'
  const hours = Array.from({ length: 23 }, (_, i) => (i + 1) * 60)
  // The frame and entries share a fixed time scale, even on a tall display.
  const first = plans[0].start
  const last = plans.at(-1).end
  const items = records(day)
  const logLayout = copyLayout(items)
  const planLayout = copyLayout(plansFor(day), true)
  const frameStart = Math.min(first, ...plansFor(day).map(p => p.start), ...items.map((item) => item.start))
  const beforeTimer = review?.stillTracking && day.call.end === null
  const frameEnd = beforeTimer ? day.call.start : Math.min(1440, Math.max(last, ...plansFor(day).map(p => p.end), ...items.map((item) => item.end ?? 1440)))
  const end = review?.proposal?.selected.call ? finish : original.call.end
  const through = end > last && end <= last + 120 ? end : last
  const dayIndex = otherDay?.index
  const weekly = !!week
  const hasCard = !!children
  // Recenter only on layout changes, never on a ticking timer.
  const currentMinute = useEffectEvent(() => otherDay.tick / 60 - 1440)
  useLayoutEffect(() => {
    const node = grid.current
    const frame = node.parentElement
    const footer = node.querySelector('.frame-bottom')
    function align() {
      if (node.querySelector('.overnight[data-open="true"]')) return
      const px = node.offsetHeight / span
      const center = dayIndex ? currentMinute() : (first + through) / 2
      const top = center * px - frame.clientHeight / 2
      // Show more of the morning when there is room for the actions below the plan.
      const controls = footer?.offsetHeight ?? 0
      // In Day view the Undo toast and the actions share the bottom-right corner.
      const bottom = through * px + (beforeTimer ? 0 : controls) + (footer && !weekly ? 76 : 32)
      frame.scrollTop =
        dayIndex
          ? top
          : Math.min(first * px - 52 - (beforeTimer ? controls : 0), Math.max(top - 60 * px, bottom - frame.clientHeight))
    }
    align()
    const observer = new ResizeObserver(align)
    observer.observe(frame)
    if (footer) observer.observe(footer)
    return () => observer.disconnect()
  }, [zoom, weekly, dayIndex, hasCard, first, through, beforeTimer])
  // Gap IDs are positional. Merging an earlier log can renumber an unchanged block.
  const blockKey = log => log.uid ?? log.id
  const mobileChange = log => split && review.proposal.mobileEnds?.[blockKey(log)] != null
  const highlighted = review?.highlight && items.find(log => log.id === review.highlight)
  const old = records(original)
  const oldLayout = copyLayout(old)
  const oldPlanLayout = copyLayout(plansFor(original), true)
  // Neighboring logs resize live but keep their pre-drag styling and outlines.
  const styledItems = dragPreview
    ? items.map(item => item.id === dragPreview.id ? item : dragPreview.before.find(row => row.id === item.id) ?? item)
    : items
  const parts = gapParts(day.gap)
  const gaps = hints && !review.proposal.editor && !day.gap?.empty ? availablePlans(day) : []
  const initialGaps = availablePlans(original)
  function fillGap(log) {
    review.revise('gap', asGap([...parts, log].sort((a, b) => a.start - b.start)))
  }
  const editor = !readOnly && { day, review, now, overlapZone }
  // Comparing with the original must not overwrite portions already in the draft.
  const planDay = review?.proposal?.selected.gap
    ? { ...day, gap: review.proposal.values.gap }
    : day
  function drag(e, entry, edge, index, context = { day, items, gesture, review }) {
    const { day: source, items: occupied, gesture: showGesture, review: actions, index: dayIndex } = context
    if (!showGesture || e.button !== 0) return
    e.stopPropagation()
    const { clientX, clientY, pointerId } = e
    const target = grid.current
    const box = target.getBoundingClientRect()
    const minute = (y) => from + ((y - box.top) * span) / box.height
    const drawing = edge === 'create'
    const origin = drawing || edge === 'plan' ? minute(clientY) : edge === 'end' ? entry.end : entry.start
    const limits = drawing && [0, ...occupied.flatMap(log => [log.start, log.end ?? 1440]), 1440]
    if (drawing && occupied.some(log => log.start < origin && origin < (log.end ?? 1440))) return
    let moving = false,
      proposal
    function move(event) {
      if (event.pointerId !== pointerId) return
      if (!moving && Math.hypot(event.clientX - clientX, event.clientY - clientY) < 4) return
      // Resolving an overlap can replace the grip under the pointer.
      if (!moving) target.setPointerCapture(pointerId)
      moving = true
      if (drawing) {
        const low = Math.max(...limits.filter(t => t <= origin))
        const high = Math.min(...limits.filter(t => t >= origin))
        const a = snap(origin, low, high, limits, event.altKey)
        const b = snap(minute(event.clientY), low, high, limits, event.altKey)
        const draft = { start: Math.min(a, b), end: Math.max(a, b), title: '', billable: false }
        proposal = a === b ? null : draft
        setDragPreview({ dayIndex, guide: b, drawing: proposal, before: occupied })
        return
      } else if (!entry.key) {
        const rect = grid.current.querySelector('.actual').getBoundingClientRect()
        if (edge === 'plan' && event.clientX >= rect.left && event.clientX <= rect.right) {
          const { value } = planDraft(planDay, entry)
          proposal = value ? { key: 'gap', value, guide: entry.start } : null
        } else {
          const t = edge === 'plan' ? entry.start + minute(event.clientY) - origin : minute(event.clientY)
          proposal = dragPlan(source, entry, edge === 'plan' ? 'move' : edge, t, event.altKey)
        }
      } else {
        const t = origin + minute(event.clientY) - minute(clientY)
        proposal = dragLog(source, entry, edge, t, event.altKey, now)
      }
      setDragPreview({ dayIndex, guide: proposal?.guide ?? false, id: entry.id, before: occupied })
      showGesture(proposal)
    }
    function cancel(event) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopImmediatePropagation()
      finish({ pointerId, type: 'pointercancel' })
    }
    function finish(event) {
      if (event.pointerId !== pointerId) return
      window.removeEventListener('keydown', cancel, true)
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', finish)
      target.removeEventListener('pointercancel', finish)
      if (!moving) return
      skipClick.current = true
      setTimeout(() => {
        skipClick.current = false
      }, 0)
      setDragPreview(null)
      if (drawing) {
        if (proposal && event.type === 'pointerup') {
          const gap = asGap([...gapParts(source.gap), proposal].sort((a, b) => a.start - b.start))
          actions.changeLogs({ changes: { gap }, notice: 'Time entry added' })
        }
        return
      }
      showGesture(null)
      if (proposal && event.type === 'pointerup' && proposal.value !== source[proposal.key]) {
        if (proposal.key === 'plans' && JSON.stringify(proposal.value) === JSON.stringify(plansFor(source))) return
        actions.drop(proposal.key, proposal.value, proposal.pushed)
      }
    }
    window.addEventListener('keydown', cancel, true)
    const capture = drawing ? e.target.closest('.gap-outline') ?? e.currentTarget : e.currentTarget
    capture.setPointerCapture(pointerId)
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', finish)
    target.addEventListener('pointercancel', finish)
  }
  return (
    <div
      className={[
        'calendar',
        day.starter && 'starter',
        !planned && 'logs-only',
        week && 'week-calendar',
        stacked && 'stacked-logs',
        hints && 'suggesting',
        split && 'split-review',
        children && 'framed',
        children && beforeTimer && 'before-timer',
        hints && 'projecting',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="columns">
        <div className="zoom">
          <IconButton
            icon={IconMinus}
            label="Zoom out"
            size={17}
            disabled={zoom <= 0.8}
            onClick={() => setZoom(zoom - 0.2)}
          />
          <IconButton
            icon={IconPlus}
            label="Zoom in"
            size={17}
            disabled={zoom >= 1.8}
            onClick={() => setZoom(zoom + 0.2)}
          />
        </div>
        {week ? (
          <WeekHeader week={week} day={original} />
        ) : split ? (
          <>
            <span className="original-heading"><IconLock size={15} aria-hidden="true" /> Original</span>
            <span className="review-heading"><IconSparkles size={15} /> Review</span>
          </>
        ) : (
          <>
            {planned && (
              <span>
                <IconCalendar size={15} /> Planned
              </span>
            )}
            <span>
              <IconClock size={15} />
              Logged
            </span>
          </>
        )}
      </div>
      {resumeButton}
      <div className="grid-scroll">
        <div
          ref={grid}
          className={'grid' + (pointerPreview ? ' dragging' : '')}
          onClickCapture={(e) => {
            if (skipClick.current) e.stopPropagation()
          }}
          style={{
            '--zoom': zoom,
            '--frame-start': scale(frameStart),
            '--frame-end': scale(frameEnd),
            '--frame-hours': (frameEnd - frameStart) / 60,
          }}
        >
          <div className="gutter" />
          {hours.map((h) => (
            <div className="hour" key={h} style={{ top: scale(h) }}>
              <span>{week ? weekTime(h) : at(h)}</span>
            </div>
          ))}
          {week && (
            <div className="other-days">
              {weekDates.slice(1).map(({ name }, i) => (
                <DayLogs key={name} index={i + 1} schedule={week} day={original}
                  preview={pointerPreview?.dayIndex === i + 1 ? pointerPreview : null}
                  {...{ drag, scale, zoom, stopTimer }} />
              ))}
            </div>
          )}
          {otherDay ? (
            <DayLogs key={otherDay.index} index={otherDay.index} schedule={otherDay} day={original}
              preview={pointerPreview} {...{ drag, scale, zoom, stopTimer }} />
          ) : (
            <>
              {split && (
                <div className="original" role="group" aria-label="Original day, read only">
                  {planned && (
                    <div className="lane original-plans">
                      {plansFor(original).map((entry, i) => (
                        <Block key={i} placement={oldPlanLayout.get(entry)} entry={entry}
                          scale={scale} zoom={zoom} readOnly originalNow={originalNow} planned />
                      ))}
                    </div>
                  )}
                  <div className="lane original-logs">
                    {old.map(entry => (
                      <Block key={entry.id} placement={oldLayout.get(entry)} entry={entry}
                        mobileChange={mobileChange(entry)}
                        emphasized={mobileChange(entry) && highlighted && blockKey(highlighted) === blockKey(entry)}
                        scale={scale} zoom={zoom} readOnly originalNow={originalNow}
                        both={entry.key === 'overlap' && overlaps(original.overlap)}
                      />
                    ))}
                  </div>
                </div>
              )}
              {planned && (
                <div className="lane intended">
                  {plansFor(day).map((entry, i) => (
                    <Block
                      key={i}
                      placement={planLayout.get(entry)}
                      {...{ entry, scale, readOnly, drag, zoom }}
                      editor={editor && { ...editor, day: planDay }}
                      planned
                    />
                  ))}
                </div>
              )}
              <div className="lane actual" onPointerDown={editor && day.starter ? e => {
                if (e.target === e.currentTarget || e.target.closest('.gap-outline')) drag(e, null, 'create')
              } : undefined}>
                <Drawing preview={dragPreview} scale={scale} />
                {preview && !split &&
                  old.map((entry) => {
                    if (entry.end === null) return null
                    if (entry.key === 'overlap' && overlaps(original.overlap) && !both) return null
                    const replacement = styledItems.find(row => blockKey(row) === blockKey(entry))
                    if (replacement && replacement.start === entry.start && replacement.end === entry.end)
                      return null
                    return (
                      <div
                        className={
                          'former ' + (overlaps(original.overlap) && entry.key === 'overlap' ? entry.id : '')
                        }
                        key={'former-' + blockKey(entry)}
                        style={{
                          top: scale(entry.start),
                          height: scale(Math.min(1440, entry.end ?? 1440), entry.start),
                        }}
                      />
                    )
                  })}
                {items.map((entry, i) => (
                  <Block
                    key={blockKey(entry)}
                    mobileChange={mobileChange(entry)}
                    placement={logLayout.get(entry)}
                    emphasized={review?.highlight === entry.id}
                    status={hints && entryStatus(styledItems[i], original, old, day)}
                    {...{ entry, active, scale, readOnly, drag, editor, zoom }}
                    index={entry.key === 'gap' ? Number(entry.id.slice(4)) : undefined}
                    projected={
                      preview &&
                      !old.some(row => blockKey(row) === blockKey(entry) &&
                        JSON.stringify({ ...row, id: entry.id }) === JSON.stringify(styledItems[i]))
                    }
                    both={both && entry.key === 'overlap'}
                  />
                ))}
                {both && !readOnly && <div ref={overlapZone} className="stripe" style={{ top: scale(830), height: scale(850, 830) }} />}
                {gaps.map((gap) => (
                  <button
                    key={gap.start}
                    className={'gap-outline' + (initialGaps.some(g => g.start === gap.start && g.end === gap.end) ? '' : ' adjusted')}
                    aria-label={'Add time · ' + range(gap)}
                    title={(gap.title || 'Add time') + ' · ' + range(gap)}
                    onClick={() => fillGap(gap)}
                    style={{ top: scale(gap.start), height: 'max(1px, calc(' + scale(gap.end, gap.start) + ' - 3px))' }}
                  >
                    <IconPlus size={14} />
                    <span>Add time · {duration(gap.end - gap.start)}</span>
                  </button>
                ))}
                {typeof guide === 'number' && (
                  <div className="snap-line" style={{ top: scale(guide) }}>
                    <b>{week ? weekTime(guide) : at(guide)}</b>
                  </div>
                )}
              </div>
            </>
          )}
          {children}
        </div>
      </div>
    </div>
  )
}
