import React from 'react'
import {
  IconClock,
  IconCalendar,
  IconArrowDown,
  IconDeviceMobile,
  IconLayersIntersect,
  IconPlus,
  IconMinus,
  IconCheck,
  IconChevronRight,
  IconCurrencyDollarOff,
} from '@tabler/icons-react'
import { at, duration, plans, project, range, records, totals, unresolved, client, sections } from './day'
import { IconButton } from './ui'

function Block({ entry, active, open, planned, both, scale, readOnly }) {
  const { id, key, title, start, end, billable } = entry
  const running = end === null
  const mins = (end ?? 1440) - start
  const long = mins >= 58,
    short = mins < 44 && !both
  const className = [
    'block',
    planned ? 'plan' : 'log',
    running ? 'running' : '',
    both ? id : '',
    active === key ? 'current' : '',
    long ? 'long' : short ? 'short' : '',
    mins < 18 ? 'tiny' : '',
  ].join(' ')
  const style = { top: scale(start), height: 'calc(' + scale(start + mins, start) + ' - 3px)' }
  const content = (
    <>
      <div className="block-name">
        {running && <i className="live" />}
        <b>{title}</b>
        {!planned && !billable && (
          <span title="Non-billable" className="unbilled">
            <IconCurrencyDollarOff size={15} aria-label="Non-billable" />
          </span>
        )}
        {planned ? (
          <IconCalendar size={15} />
        ) : id === 'call' && billable ? (
          <IconDeviceMobile size={16} />
        ) : null}
      </div>
      <div className="block-detail">
        <span>{running ? 'From ' + at(start) : range(entry)}</span>
        {!running && <> · {duration(mins)}</>}
      </div>
      {long && (
        <div className="block-project">
          <span>{project}</span>
          <span className="customer"> · {client}</span>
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
  return planned || readOnly ? (
    <div className={className} style={style}>
      {content}
    </div>
  ) : (
    <button
      className={className}
      style={style}
      onClick={() => open(key)}
      aria-label={'Edit ' + title + ', ' + range(entry) + (billable ? '' : ', non-billable')}
    >
      {content}
    </button>
  )
}
export function Calendar({
  day,
  active,
  open,
  zoom,
  setZoom,
  readOnly = false,
  mode = 'Split',
  preview = false,
}) {
  const { logged } = totals(day)
  const both = day.overlap.cut === null
  const from = 750,
    until = Math.max(1092, Math.min(1452, (day.call.end || 0) + 30))
  const span = until - from
  const scale = (n, base = from) => ((n - base) / span) * 100 + '%'
  const hours = Array.from({ length: Math.floor((until - 780) / 60) + 1 }, (_, i) => 780 + i * 60)
  return (
    <div className={'calendar ' + (mode === 'Calendar' ? 'combined' : '')}>
      <div className="columns">
        <div className="zoom">
          {!readOnly && (
            <>
              <IconButton
                icon={IconMinus}
                label="Zoom out"
                size={15}
                disabled={zoom <= 0.8}
                onClick={() => setZoom(zoom - 0.2)}
              />
              <IconButton
                icon={IconPlus}
                label="Zoom in"
                size={15}
                disabled={zoom >= 1.8}
                onClick={() => setZoom(zoom + 0.2)}
              />
            </>
          )}
        </div>
        <span>
          <IconClock size={15} />
          {preview ? 'Preview' : 'Logged'} <b>{duration(logged)}</b>
        </span>
        <span>
          <IconCalendar size={15} />
          Planned <b>4h</b>
        </span>
      </div>
      <div className="grid-scroll">
        <div
          className="grid"
          style={{ height: ((100 * span) / 342) * zoom + '%', minHeight: span * 1.6 * zoom + 'px' }}
        >
          <div className="gutter" />
          <div className="plan-bg" />
          {hours.map((h) => (
            <div className="hour" key={h} style={{ top: scale(h) }}>
              <span>{at(h)}</span>
            </div>
          ))}
          <div className="lane actual">
            {records(day).map((entry) => (
              <Block
                key={entry.id}
                {...{ entry, active, open, scale, readOnly }}
                both={both && entry.key === 'overlap'}
              />
            ))}
            {both && <div className="stripe" style={{ top: scale(830), height: scale(850, 830) }} />}
            {!readOnly && both && (
              <button
                className="overlap-dot"
                onClick={() => open('overlap')}
                style={{ top: scale(840) }}
                aria-label="Review 20 minute overlap"
              >
                <IconLayersIntersect size={15} />
                20m
              </button>
            )}
            {!readOnly && !day.gap?.end && (
              <button
                className={'blank ' + (active === 'gap' ? 'selected' : '')}
                style={{ top: scale(870), height: scale(990, 870) }}
                onClick={() => open('gap')}
              >
                <span>{day.gap?.empty ? <IconCheck size={15} /> : <IconPlus size={15} />}2h unlogged</span>
              </button>
            )}
          </div>
          <div className="lane intended">
            {plans.map((entry) => (
              <Block key={entry.start} {...{ entry, scale }} planned />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function LogList({ day, open, readOnly = false, report = false, preview = false }) {
  const { logged, billable } = totals(day)
  return (
    <div className="list">
      <div className="list-heading">
        <b>{preview ? 'Preview' : 'Yesterday, Dec 28'}</b>
        <span>
          {duration(logged)}
          {readOnly && billable !== logged && ' · ' + duration(billable) + ' billable'}
        </span>
      </div>
      {records(day)
        .slice()
        .reverse()
        .map((log) => (
          <button key={log.id} disabled={readOnly} onClick={() => open(log.key)} className="log-row">
            <span className="grow">
              <b>{log.title}</b>
              <small>
                {project} · {client}
              </small>
            </span>
            <span className="row-time">{range(log)}</span>
            <strong>
              {log.end === null ? <i className="live" /> : duration(Math.min(log.end, 1440) - log.start)}
            </strong>
            <span
              className={'currency ' + (log.billable ? '' : 'muted')}
              aria-label={log.billable ? 'Billable' : 'Non-billable'}
            >
              $
            </span>
            {!readOnly && <IconChevronRight size={15} />}
          </button>
        ))}
      {day.overlap.cut === null && <p className="overlap-note">Includes 20m counted twice</p>}
      {report && (
        <div className="report-total">
          <span>{client} · Billable</span>
          <strong>{duration(billable)}</strong>
        </div>
      )}
      {!readOnly && sections.some((k) => unresolved(day, k)) && (
        <button className="text" onClick={() => open(sections.find((k) => unresolved(day, k)))}>
          Review yesterday <IconChevronRight size={15} />
        </button>
      )}
    </div>
  )
}
