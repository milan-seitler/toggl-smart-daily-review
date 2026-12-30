import React, { useEffect, useState } from 'react'
import { IconArrowNarrowRight, IconChevronDown, IconDots, IconTrash } from '@tabler/icons-react'
import {
  initial,
  plans,
  plansFor,
  earliestTimerStart,
  starterDay,
  at,
  duration,
  range,
  parseTime,
  validateCall,
  gapParts,
  records,
} from './day'
import { ClockField, Menu, Option } from './ui'

export function summary(key, value) {
  if (key === 'plans') return duration((value ?? plans).reduce((sum, p) => sum + p.end - p.start, 0))
  if (key === 'call' && value.mergedInto) return 'Merged with previous entry'
  if (key === 'call')
    return value.discarded
      ? 'Timer discarded'
      : range(value) +
          (value.keepBefore
            ? ' · ' + duration(value.start - initial.call.start) + ' non-billable before'
            : '')
  if (key === 'overlap' && value.removed?.length) {
    const remaining = records({ ...starterDay, overlap: value }).filter(log => log.key === 'overlap')
    return remaining.length ? remaining.map(range).join(' · ') : 'Entries deleted'
  }
  if (key === 'overlap' && value.merge) return 'Merged · ' + (value.details?.merged ? range(value.details.merged) : '13:00 – 14:30')
  if (key === 'overlap' && value.restart != null)
    return records({ ...starterDay, overlap: value }).filter((log) => log.key === 'overlap').map(range).join(' · ')
  if (key === 'overlap')
    return value.keep
      ? value.exclude
        ? 'Shared time billed once'
        : 'Both logs kept'
      : value.cut === null
        ? '20m overlap'
        : 'Switched at ' + at(value.cut)
  return !value ? '2h unlogged' : value.empty ? 'Left empty' : gapParts(value).map(range).join(' · ')
}
// Do not re-publish an identical preview on every tick of the running timer.
export function usePreview(preview, value) {
  const encoded = JSON.stringify(value)
  useEffect(() => {
    preview(JSON.parse(encoded))
    return () => preview(null)
  }, [encoded, preview])
}
function ErrorText({ error }) {
  return error ? (
    <p className="error" role="alert">
      {error}
    </p>
  ) : null
}
export function CallForm({
  day,
  original = day,
  now,
  nextStart,
  save,
  preview,
  cancel,
  staged,
}) {
  const call = day.call
  const [start, setStart] = useState(at(call.start))
  const [end, setEnd] = useState(call.end === null || call.discarded || call.pending ? '' : at(call.end))
  const [next, setNext] = useState(!call.pending && call.end >= 1440)
  const planEnd = Math.max(...plansFor(day).map(plan => plan.end))
  const hasPlanEnd = planEnd > call.start && planEnd < 1440
  const [discard, ask] = useState(false)
  const [touched, touch] = useState(false)
  const from = parseTime(start),
    to = parseTime(end)
  const stop = to === null ? null : to + (next ? 1440 : 0)
  const earliest = earliestTimerStart(day)
  const error = validateCall(from, stop, now, nextStart, earliest)
  const before = from - original.call.start
  const { pending, discarded, keepBefore, ...entry } = call
  const value = { ...entry, start: from, end: stop }
  usePreview(preview, error || discard ? null : value)
  if (discard)
    return (
      <div className="form">
        <h3>{staged ? 'Remove this timer from the day?' : 'Discard this timer?'}</h3>
        <p>This removes the timer entry. Your earlier entries stay as they are.</p>
        <div className="buttons">
          <button onClick={() => ask(false)}>Cancel</button>
          <button
            className="danger"
            onClick={() => save({ ...entry, discarded: true, end: entry.start })}
          >
            {staged ? 'Discard on apply' : 'Discard timer'}
          </button>
        </div>
      </div>
    )
  const running = original.call.end === null
  return (
    <form
      className="form"
      onBlur={(e) => {
        if (e.target.getAttribute('aria-label') === 'End') touch(true)
      }}
      onSubmit={(e) => {
        e.preventDefault()
        if (!error) save(value)
      }}
    >
      <div className="call-question">
        <h3>
          {staged && hasPlanEnd
            ? 'Your plan ended at ' + at(planEnd) + '. Did you finish then?'
            : 'When did you finish?'}
        </h3>
        {running && (
          <Menu
            label="Timer options"
            trigger={
              <button type="button" aria-label="Timer options" className="icon">
                <IconDots size={17} />
              </button>
            }
          >
            <Option onClick={() => ask(true)}>
              <IconTrash size={15} />
              Discard timer
            </Option>
          </Menu>
        )}
      </div>
      {call.pending && (
        <p>
          Stopped at {at(call.end)} today. That’s {duration(call.end - call.start)} across two days.
        </p>
      )}
      <div className="times">
        <ClockField label="Start" value={start} onChange={setStart} invalid={from !== null && from < earliest} />
        <IconArrowNarrowRight size={17} />
        <ClockField label="End" value={end} onChange={setEnd} placeholder="– – : – –" />
        <Menu
          label="End day"
          trigger={
            <button
              type="button"
              className="day-toggle"
              aria-label={'End day: ' + (next ? 'Today' : 'Yesterday')}
            >
              {next ? 'Today' : 'Yesterday'}
              <IconChevronDown size={12} />
            </button>
          }
        >
          <Option selected={!next} onClick={() => setNext(false)}>
            Yesterday, Dec 28
          </Option>
          <Option selected={next} onClick={() => setNext(true)}>
            Today, Dec 29
          </Option>
        </Menu>
      </div>
      {!next && !staged && hasPlanEnd && (
        <div className="presets">
          {[0, 15, 30].map(offset => planEnd + offset).filter(t => t < 1440).map((t) => (
            <button
              type="button"
              key={t}
              aria-pressed={stop === t}
              onClick={() => setEnd(at(t))}
            >
              {at(t)}
              {t === planEnd && <small>Plan end</small>}
            </button>
          ))}
        </div>
      )}
      <ErrorText
        error={
          (touched && end.length > 0) || end.length === 5 || (from !== null && from < earliest) ? error : null
        }
      />
      {!error && next && (
        <p>
          {duration(1440 - from)} yesterday · {duration(to)} today
        </p>
      )}
      <div className="between">
        <small>{before > 0 ? duration(before) + ' excluded at the start' : 'Tracked time'}</small>
        {!error && <strong>{duration(stop - from)}</strong>}
      </div>
      <div className="buttons">
        {running && !staged ? (
          <button type="button" className="quiet" onClick={cancel}>
            Keep running
          </button>
        ) : original.call.pending ? (
          <button
            type="button"
            className="quiet"
            onClick={() => save({ ...original.call, pending: undefined })}
          >
            Keep {duration(original.call.end - original.call.start)}
          </button>
        ) : (
          <button type="button" className={staged ? 'quiet' : undefined} onClick={cancel}>
            Cancel
          </button>
        )}
        <button className="primary" disabled={!!error}>
          {staged ? 'Done' : running ? 'Stop & save' : call.discarded ? 'Restore timer' : 'Save changes'}
        </button>
      </div>
    </form>
  )
}

export function ChangeHistory({ entries }) {
  return (
    <div className="history">
      {entries
        .slice()
        .reverse()
        .map(({ key, before, after, source }, i) => (
          <div key={i}>
            <strong>
              {key === 'overlap' ? 'Overlapping entries' : key === 'plans' ? 'Planned time' : key === 'gap' ? 'Time logs' : 'Timer'}
            </strong>
            <small>{source}</small>
            <p>
              {summary(key, before)} <IconArrowNarrowRight size={16} /> {summary(key, after)}
            </p>
          </div>
        ))}
    </div>
  )
}
