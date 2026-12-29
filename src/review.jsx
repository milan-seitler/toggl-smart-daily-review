import React, { useEffect, useState, useRef } from 'react'
import * as Slider from '@radix-ui/react-slider'
import {
  IconDeviceMobile,
  IconArrowNarrowRight,
  IconCheck,
  IconChevronRight,
  IconHistory,
  IconLayersIntersect,
  IconPencil,
  IconCircleCheck,
  IconClockPlus,
  IconArrowBackUp,
  IconChevronDown,
  IconSquare,
  IconSquareCheckFilled,
} from '@tabler/icons-react'
import {
  initial,
  at,
  duration,
  range,
  parseTime,
  validateGap,
  validateCall,
  sections,
  suggestions,
  plannedGap,
  unresolved,
  records,
  totals,
} from './day'
import { Amounts, ClockField, Billable, Close, IconButton, Status, Menu, Option } from './ui'

const headings = { call: 'Client call', overlap: '20m overlap', gap: '2h unlogged' }
const symbols = { call: IconDeviceMobile, overlap: IconLayersIntersect, gap: IconClockPlus }
const issue = { call: 'Running since 16:30', overlap: '13:50 – 14:10', gap: '14:30 – 16:30' }
export function summary(key, value) {
  if (key === 'call') return value.discarded ? 'Timer discarded' : range(value)
  if (key === 'overlap') return value.cut === null ? '20m overlap' : 'Switched at ' + at(value.cut)
  return !value ? '2h unlogged' : value.empty ? 'Left empty' : range(value)
}
// Do not re-publish an identical preview on every tick of the running timer.
function usePreview(preview, value) {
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
export function CallForm({ day, now, save, preview, cancel }) {
  const call = day.call
  const [start, setStart] = useState(at(call.start))
  const [end, setEnd] = useState(call.end === null || call.discarded ? '' : at(call.end))
  const [next, setNext] = useState(call.end >= 1440)
  const [billable, bill] = useState(call.billable)
  const [discard, ask] = useState(false)
  const [touched, touch] = useState(false)
  const from = parseTime(start),
    to = parseTime(end)
  const stop = to === null ? null : to + (next ? 1440 : 0)
  const error = validateCall(from, stop, now)
  const value = { start: from, end: stop, billable }
  usePreview(preview, error || discard ? null : value)
  if (discard)
    return (
      <div className="form">
        <h3>Discard this timer?</h3>
        <p>No time from this call will be logged. The two earlier logs stay as they are.</p>
        <div className="buttons">
          <button onClick={() => ask(false)}>Cancel</button>
          <button className="danger" onClick={() => save({ ...initial.call, discarded: true, end: 990 })}>
            Discard timer
          </button>
        </div>
      </div>
    )
  const running = call.end === null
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
      <h3>{running ? 'When did the call end?' : call.discarded ? 'Restore call time' : 'Edit call time'}</h3>
      <div className="times">
        <ClockField label="Start" value={start} onChange={setStart} />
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
      {!next && (
        <div className="presets">
          {[1020, 1035, 1050].map((t) => (
            <button type="button" key={t} aria-pressed={stop === t} onClick={() => setEnd(at(t))}>
              {at(t)}
              {t === 1020 && <small>Plan end</small>}
            </button>
          ))}
        </div>
      )}
      <ErrorText
        error={
          (touched && end.length > 0) || end.length === 5 || (from !== null && from < 990) ? error : null
        }
      />
      {!error && next && (
        <p>
          {duration(1440 - from)} yesterday · {duration(to)} today
        </p>
      )}
      <div className="between">
        <Billable value={billable} onChange={bill} />
        {!error && <strong>{duration(stop - from)}</strong>}
      </div>
      <div className="buttons">
        {running ? (
          <button type="button" className="quiet" onClick={() => ask(true)}>
            Discard timer
          </button>
        ) : (
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        )}
        <button className="primary" disabled={!!error}>
          {running ? 'Stop & save' : call.discarded ? 'Restore call' : 'Save changes'}
        </button>
      </div>
    </form>
  )
}

function OverlapForm({ day, save, preview, cancel }) {
  const [value, set] = useState(day.overlap)
  const { cut, first, second } = value
  const choose = (cut) => set({ ...value, cut })
  const active = cut !== null
  usePreview(preview, active ? value : null)
  return (
    <div className="form">
      <h3>When did you switch tasks?</h3>
      <p>
        {day.overlap.cut === null
          ? 'Both logs include the same 20 minutes. Pick a switch time to count them once.'
          : 'Moving the switch changes both logs. The total stays at 1h 30m.'}
      </p>
      <div className="choices">
        {records({ ...day, overlap: value })
          .slice(0, 2)
          .map((log, i) => (
            <div key={log.id} className="choice-row">
              <div>
                <strong>{log.title}</strong>
                <small>{range(log)}</small>
              </div>
              <span>{duration(log.end - log.start)}</span>
              <button
                aria-pressed={log.billable}
                className="dollar"
                aria-label={log.title + ' billable'}
                onClick={() => set(i ? { ...value, second: !second } : { ...value, first: !first })}
              >
                $
              </button>
            </div>
          ))}
      </div>
      <Slider.Root
        min={830}
        max={850}
        step={1}
        value={[cut ?? 840]}
        onValueChange={([v]) => choose(v)}
        className={'slider ' + (!active ? 'unset' : '')}
      >
        <Slider.Track className="track">
          <Slider.Range />
        </Slider.Track>
        <Slider.Thumb
          onClick={() => {
            if (!active) choose(840)
          }}
          aria-valuetext={at(cut ?? 840)}
          aria-label="Switch time"
        />
      </Slider.Root>
      <div className="presets thirds">
        {[830, 840, 850].map((t) => (
          <button key={t} aria-pressed={cut === t} onClick={() => choose(t)}>
            {at(t)}
          </button>
        ))}
      </div>
      <div className="buttons">
        <button onClick={cancel}>Cancel</button>
        <button className="primary" disabled={!active} onClick={() => save(value)}>
          Save times
        </button>
      </div>
    </div>
  )
}

function GapForm({ day, save, preview, cancel }) {
  const gap = day.gap
  const [picked, pick] = useState(() =>
    suggestions.map(
      (p) => !!gap?.parts || (gap?.title === p.title && gap.start === p.start && gap.end === p.end),
    ),
  )
  const [custom, edit] = useState(!!gap?.end && !picked.some(Boolean))
  const [start, from] = useState(at(gap?.start ?? 870)),
    [end, to] = useState(at(gap?.end ?? 990))
  const [title, name] = useState(gap?.title ?? '')
  const [billable, bill] = useState(gap?.billable ?? true)
  const a = parseTime(start),
    b = parseTime(end)
  const error = validateGap(a, b, title)
  const planned = plannedGap(picked, billable)
  const value = custom ? (error ? null : { title: title.trim(), start: a, end: b, billable }) : planned
  const minutes = value ? value.end - value.start : 0
  usePreview(preview, value)
  function customize() {
    if (planned) {
      from(at(planned.start))
      to(at(planned.end))
      name(planned.parts ? '' : planned.title)
    }
    edit(true)
  }
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        if (value) save(value)
      }}
    >
      {custom ? (
        <>
          <h3>What did you work on?</h3>
          <input
            className="title-field"
            maxLength={60}
            aria-label="Description"
            placeholder="Description"
            value={title}
            onChange={(e) => name(e.target.value)}
          />
          <div className="times">
            <ClockField label="Start" value={start} onChange={from} />
            <IconArrowNarrowRight size={17} />
            <ClockField label="End" value={end} onChange={to} />
          </div>
          <ErrorText
            error={title || a === null || b === null || a < 870 || b > 990 || b <= a ? error : null}
          />
          <button type="button" className="text custom-link" onClick={() => edit(false)}>
            Choose from plan
          </button>
        </>
      ) : (
        <>
          <h3>Did you work during this time?</h3>
          <p>Select any planned work you did.</p>
          <div className="plan-options">
            {suggestions.map((part, i) => (
              <button
                type="button"
                key={part.start}
                aria-pressed={picked[i]}
                onClick={() => pick(picked.map((p, j) => (j === i ? !p : p)))}
              >
                {picked[i] ? <IconSquareCheckFilled size={18} /> : <IconSquare size={18} />}
                <span>{part.title}</span>
                <small>{range(part)}</small>
              </button>
            ))}
          </div>
          <button type="button" className="text custom-link" onClick={customize}>
            <IconPencil size={14} />
            {planned && !planned.parts ? 'Edit times' : 'Enter custom time'}
          </button>
        </>
      )}
      {value && (
        <div className="between">
          <Billable value={billable} onChange={bill} />
          {minutes < 120 && <small>{duration(120 - minutes)} stays empty</small>}
        </div>
      )}
      <div className="buttons equal">
        {gap?.end ? (
          <button type="button" className="quiet" onClick={() => save({ empty: true })}>
            Remove time
          </button>
        ) : value || custom ? (
          <button type="button" className="outline" onClick={cancel}>
            Cancel
          </button>
        ) : (
          <button type="button" className="outline" onClick={() => save({ empty: true })}>
            Leave empty
          </button>
        )}
        <button className="primary" disabled={!value}>
          {gap?.end ? 'Save changes' : value ? 'Log ' + duration(minutes) : 'Log time'}
        </button>
      </div>
    </form>
  )
}

function Receipt({ day, open }) {
  const logs = records(day)
  const remaining = 120 - (day.gap?.end ? day.gap.end - day.gap.start : 0)
  return (
    <div className="receipt" tabIndex={-1} aria-label="Review complete">
      <p>
        <IconCircleCheck size={18} />
        No overlapping logs
      </p>
      <div className="receipt-project">
        Website redesign <span>· Forma</span>
      </div>
      {logs.map((log) => (
        <button key={log.id} className="receipt-row" onClick={() => open(log.key)}>
          <span>
            <b>{log.title}</b>
            <small>
              {range(log)}
              {!log.billable && ' · Non-billable'}
            </small>
          </span>
          <b>{duration(Math.min(log.end, 1440) - log.start)}</b>
        </button>
      ))}
      {remaining > 0 && (
        <button className="receipt-row muted" onClick={() => open('gap')}>
          {duration(remaining)} unlogged between 14:30 and 16:30
          <IconPencil size={15} />
        </button>
      )}
      {day.call.start > 990 && (
        <button className="receipt-row muted" onClick={() => open('call')}>
          {duration(day.call.start - 990)} excluded before the call
          <IconPencil size={15} />
        </button>
      )}
      {day.call.discarded && (
        <button className="receipt-row muted" onClick={() => open('call')}>
          Call discarded
          <IconPencil size={15} />
        </button>
      )}
      {day.call.end > 1440 && <p>{duration(totals(day, true).logged)} of the call falls today.</p>}
    </div>
  )
}
const forms = { call: CallForm, overlap: OverlapForm, gap: GapForm }
export function Review({
  state,
  now,
  active,
  open,
  save,
  preview,
  view,
  close,
  showPhone,
  undo,
  history,
  setHistory,
}) {
  const { day } = state
  const done = sections.every((k) => !unresolved(day, k))
  const showing = view !== day
  const last = state.history.at(-1)
  const scroll = useRef(null)
  const previous = useRef(state.revision)
  useEffect(() => {
    const area = scroll.current
    if (previous.current !== state.revision) {
      const target = area.querySelector('.expanded button') || area.querySelector('.receipt')
      target?.focus({ preventScroll: true })
      previous.current = state.revision
    }
    const focus = area.querySelector('.expanded')
    if (!focus) area.scrollTop = 0
    else if (
      focus.getBoundingClientRect().bottom > area.getBoundingClientRect().bottom ||
      focus.getBoundingClientRect().top < area.getBoundingClientRect().top
    )
      focus.scrollIntoView({ block: 'nearest' })
  }, [active, history, state.revision])
  const final = done && !active
  return (
    <aside className="review" aria-label="Review yesterday">
      <div className="panel-title">
        <h2 aria-live="polite">
          {history ? 'Change history' : final ? 'Yesterday reviewed' : 'Review yesterday'}
        </h2>
        {!history && state.history.length > 0 && (
          <IconButton
            label="Change history"
            icon={IconHistory}
            onClick={() => {
              open(null)
              setHistory(true)
            }}
          />
        )}
        <Close
          onClick={history ? () => setHistory(false) : close}
          label={history ? 'Close history' : 'Close review'}
        />
      </div>
      <div className="review-body" ref={scroll}>
        {history ? (
          <div className="history">
            {state.history
              .slice()
              .reverse()
              .map(({ key, before, after, source }, i) => (
                <div key={i}>
                  <strong>
                    {key === 'overlap' ? 'Task switch' : key === 'gap' ? 'Unlogged time' : 'Client call'}
                  </strong>
                  <small>{source}</small>
                  <p>
                    {summary(key, before)} <IconArrowNarrowRight size={16} /> {summary(key, after)}
                  </p>
                  {['first', 'second', 'billable']
                    .filter((prop) => after?.[prop] !== undefined && before?.[prop] !== after[prop])
                    .map((prop) => (
                      <p key={prop}>
                        {prop === 'first'
                          ? 'Homepage concepts'
                          : prop === 'second'
                            ? 'Design review'
                            : after.title || 'Client call'}{' '}
                        · {after[prop] ? 'Billable' : 'Non-billable'}
                      </p>
                    ))}
                </div>
              ))}
          </div>
        ) : (
          <>
            {final ? (
              <Receipt day={day} open={open} />
            ) : (
              sections.map((key) => {
                const expanded = key === active,
                  resolved = !unresolved(day, key)
                const Icon = resolved ? IconCheck : symbols[key],
                  Form = forms[key]
                const label = resolved
                  ? {
                      call: 'Client call',
                      overlap: expanded ? 'Task switch' : 'Overlap removed',
                      gap: expanded ? '14:30 – 16:30' : day.gap?.empty ? '2h unlogged' : day.gap?.title,
                    }[key]
                  : headings[key]
                return (
                  <section
                    className={'item ' + (expanded ? 'expanded ' : '') + (resolved ? 'resolved' : '')}
                    key={key}
                  >
                    <button
                      className="item-head"
                      aria-expanded={expanded}
                      onClick={() => open(expanded ? null : key)}
                    >
                      <Icon size={19} />
                      <span>
                        <b>{label}</b>
                        <small>{resolved ? summary(key, day[key]) : issue[key]}</small>
                      </span>
                      {expanded ? null : resolved ? <IconPencil size={16} /> : <IconChevronRight size={16} />}
                    </button>
                    {expanded && (
                      <Form
                        key={state.revision}
                        day={day}
                        now={now}
                        save={(v) => save(key, v)}
                        preview={preview}
                        cancel={() => open(null)}
                      />
                    )}
                  </section>
                )
              })
            )}
          </>
        )}
      </div>
      <div className="panel-bottom">
        {showing ? (
          <div className="change-note">
            {duration(totals(day).logged)} logged now{' '}
            <button className="text" onClick={() => open(null)}>
              Discard changes
            </button>
          </div>
        ) : (
          last && (
            <div className="saved">
              <Status state={state} onClick={showPhone} full />
              {last.before?.end === null ? (
                <button
                  className="text"
                  onClick={() => {
                    setHistory(false)
                    open('call')
                  }}
                >
                  {day.call.discarded ? 'Restore call' : 'Edit end'}
                </button>
              ) : (
                <button className="text" onClick={undo}>
                  <IconArrowBackUp size={15} />
                  Undo
                </button>
              )}
            </div>
          )
        )}
        <Amounts day={view} preview={showing} />
        {view.overlap.cut === null && <small className="footnote">Includes 20m counted twice</small>}
        {state.revision !== state.received && !state.online && (
          <small className="footnote">Saved on web. Your phone will update when it reconnects.</small>
        )}
        {final && !history && (
          <button className="primary wide" onClick={showPhone}>
            <IconDeviceMobile size={17} />
            View on iPhone
          </button>
        )}
      </div>
    </aside>
  )
}
