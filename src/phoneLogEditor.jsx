import React, { useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { IconArrowRight, IconCheck, IconClockFilled, IconPlayerPlayFilled, IconPlayerStopFilled, IconX } from '@tabler/icons-react'
import { clockMinutes, duration, elapsed, noDescription, two, weekTime } from './day'
import './phoneLogEditor.css'

function TimeField({ label, date, value, set, children }) {
  const [text, type] = useState(null)
  return (
    <div className="log-time-field">
      {children || <span>{date}</span>}
      <input aria-label={label} value={text ?? weekTime(Math.floor(value))}
        onFocus={e => e.target.select()}
        onChange={e => {
          type(e.target.value)
          e.target.setCustomValidity(clockMinutes(e.target.value) == null ? 'Enter a time like 5:15 PM.' : '')
        }}
        onBlur={() => {
          if (text == null) return
          const minutes = clockMinutes(text)
          if (minutes != null) {
            set(minutes)
            type(null)
          }
        }}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
        }} />
    </div>
  )
}

const round = value => Math.round(value / 5) * 5

function DurationDial({ start, end, setStart, setEnd, maxEnd }) {
  const dial = useRef(null)
  const drag = useRef(null)
  const seconds = Math.max(0, Math.round((end - start) * 60))
  const amount = elapsed(seconds).padStart(8, '0')
  const angle = minute => minute * Math.PI / 30
  function pointerMinute(e) {
    const rect = dial.current.getBoundingClientRect()
    return Math.atan2(e.clientX - rect.x - rect.width / 2, rect.y + rect.height / 2 - e.clientY) * 30 / Math.PI
  }
  function handle(isStart) {
    const minute = isStart ? start : end
    const radius = isStart && Math.cos(angle(end - start)) > 0.96 ? 97 : 128
    const Icon = isStart ? IconPlayerPlayFilled : IconPlayerStopFilled
    const min = isStart ? 0 : start + 1
    const max = isStart ? Math.min(1439, end - 1) : maxEnd
    function move(value) {
      if (max >= min) (isStart ? setStart : setEnd)(Math.max(Math.ceil(min), Math.min(max, Math.round(value))))
    }
    return (
      <button type="button" className={'dial-grip ' + (isStart ? 'begin' : 'finish')}
        style={{ left: (50 + radius * Math.sin(angle(minute)) / 3) + '%', top: (50 - radius * Math.cos(angle(minute)) / 3) + '%' }}
        aria-label={isStart ? 'Adjust start time' : 'Adjust end time'}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { angle: pointerMinute(e), minute }
        }}
        onPointerMove={e => {
          if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return
          const next = pointerMinute(e)
          drag.current.minute += (next - drag.current.angle + 90) % 60 - 30
          drag.current.angle = next
          move(drag.current.minute)
        }}
        onLostPointerCapture={() => { drag.current = null }}
        onKeyDown={e => {
          if (!['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'].includes(e.key)) return
          e.preventDefault()
          move(minute + (e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1))
        }}>
        <Icon size={16} />
      </button>
    )
  }
  return (
    <div className="log-dial" ref={dial}>
      <svg viewBox="0 0 300 300" aria-hidden="true">
        <circle cx="150" cy="150" r="128" fill="none" stroke="var(--line)" style={{ strokeWidth: 16 }} />
        <circle cx="150" cy="150" r="128" fill="none" className="dial-arc" pathLength="60"
          strokeDasharray={Math.min(seconds / 60, 60) + ' 60'} transform={'rotate(' + (start * 6 - 90) + ' 150 150)'} />
        {Array.from({ length: 60 }, (_, i) => <path key={i} d="M150 44v5" transform={'rotate(' + i * 6 + ' 150 150)'}
          stroke={i % 5 ? 'var(--stroke)' : 'var(--faint)'} style={{ strokeWidth: i % 5 ? 1 : 2 }} />)}
      </svg>
      {handle(true)}
      {handle(false)}
      <div className="dial-duration">
        <input aria-label="Duration in hours and minutes" key={amount} defaultValue={amount.slice(0, 5)}
          onFocus={e => e.target.select()}
          onChange={e => e.target.setCustomValidity(/^\d{1,2}:[0-5]\d$/.test(e.target.value) ? '' : 'Enter a duration like 01:30.')}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
          }}
          onBlur={e => {
            if (!e.target.validity.valid || e.target.value === amount.slice(0, 5)) return
            const [h, m] = e.target.value.split(':').map(Number)
            setEnd(start + h * 60 + m)
          }} />
        <span>:{two(seconds % 60)}</span>
      </div>
      <button type="button" className="dial-round" onClick={() => setEnd(start + Math.max(5, round(end - start)))}>
        Round duration
      </button>
    </div>
  )
}

export function PhoneLogEditor({ log, dayIndex, date, lastStop, stale, save, close }) {
  const [title, setTitle] = useState(log.title === noDescription ? '' : log.title || '')
  const [project, setProject] = useState(log.project || '')
  const [task, setTask] = useState(log.task || '')
  const [tag, setTag] = useState(log.tag || '')
  const [billable, setBillable] = useState(!!log.billable)
  const [picker, setPicker] = useState(null)
  const [start, updateStart] = useState(log.start)
  const [end, updateEnd] = useState(log.end)
  const [removing, ask] = useState(false)
  const [error, setError] = useState('')
  const overnight = log.id === 'call'
  const maxEnd = overnight ? 2879 : 1440
  const stopDay = Math.floor(end / 1440)
  const label = dayIndex === 0 ? 'Yesterday' : dayIndex === 1 ? 'Today' : date
  const seconds = Math.round((end - start) * 60)
  const invalid = seconds <= 0 || end > maxEnd
  const warning = stale ? 'This log changed. Reopen it to see the latest version.'
    : invalid ? 'Check the start and end times.' : error
  function setStart(value) {
    updateStart(value)
    setError('')
  }
  function setEnd(value) {
    updateEnd(value)
    setError('')
  }
  function commit(remove) {
    if (stale) return
    const fields = { start, end }
    if (billable !== !!log.billable) fields.billable = billable
    for (const [key, text] of Object.entries({ title, project, task, tag })) {
      const current = key === 'title' && log.title === noDescription ? '' : log[key] || ''
      if (text.trim() !== current) fields[key] = text.trim()
    }
    if (!remove && Object.entries(fields).every(([key, value]) => value === log[key])) return close()
    const problem = save(remove ? null : fields)
    if (problem) setError(problem)
    else close()
  }
  return (
    <Dialog.Root open onOpenChange={open => { if (!open) close() }}>
      <Dialog.Overlay className="phone-shade" />
      <Dialog.Content className="log-sheet" aria-describedby={undefined} onOpenAutoFocus={e => e.preventDefault()}>
        <form onSubmit={e => { e.preventDefault(); if (!invalid && !removing) commit(false) }}
          onChange={() => setError('')}>
          <header>
            <Dialog.Close type="button" aria-label="Cancel edit"><IconX size={24} /></Dialog.Close>
            <Dialog.Title>Edit time log</Dialog.Title>
            <button type="submit" className="save-log" aria-label="Save time log" disabled={stale || invalid || removing}>
              <IconCheck size={28} />
            </button>
          </header>
          <div className="phone-body">
            <div className="log-info">
              <strong>{seconds < 60 ? Math.max(0, seconds) + 's' : duration(Math.floor(seconds / 60))}</strong>
              <input aria-label="Description" value={title} onChange={e => setTitle(e.target.value)} placeholder="What are you working on?" />
              <div className="log-options">
                <button type="button" onClick={() => setPicker(picker === 'project' ? null : 'project')}>
                  {[project, task].filter(Boolean).join(' / ') || '+ Project or task'}
                </button>
                <button type="button" onClick={() => setPicker(picker === 'tag' ? null : 'tag')}># {tag || 'Add tags'}</button>
                <button type="button" aria-pressed={billable} onClick={() => setBillable(!billable)}>$ {billable ? 'Billable' : 'Make billable'}</button>
              </div>
              {picker === 'project' && <div className="log-picker">
                <input autoFocus aria-label="Project" placeholder="Project" value={project} onChange={e => setProject(e.target.value)} />
                <input aria-label="Task" placeholder="Task" value={task} onChange={e => setTask(e.target.value)} />
              </div>}
              {picker === 'tag' && <div className="log-picker">
                <input autoFocus aria-label="Tags" placeholder="Tags" value={tag} onChange={e => setTag(e.target.value)} />
              </div>}
            </div>
            <h3><IconClockFilled size={14} /> Edit duration</h3>
            <div className="log-duration">
              <div className="log-clocks">
                <TimeField label="Start time" date={label} value={start} set={setStart} />
                <IconArrowRight size={16} />
                <TimeField label="End time" date={stopDay ? '+1' : label} value={end}
                  set={minute => setEnd(minute + (overnight ? stopDay * 1440 : minute === 0 ? 1440 : 0))}>
                  {overnight && <select aria-label="End day" value={stopDay} onChange={e => setEnd(end % 1440 + Number(e.target.value) * 1440)}>
                    <option value="0">Yesterday</option>
                    <option value="1">Today</option>
                  </select>}
                </TimeField>
              </div>
              <div className="log-rounding">
                <button type="button" disabled={!Number.isFinite(lastStop) || lastStop >= end}
                  onClick={() => setStart(lastStop)}>Set to last stop time</button>
                <button type="button" onClick={() => setEnd(round(end))}>Round stop time</button>
              </div>
              <DurationDial {...{ start, end, maxEnd, setStart, setEnd }} />
            </div>
          </div>
          {warning && <small role="alert">{warning}</small>}
          <footer>
            {removing && <button type="button" onClick={() => ask(false)}>Cancel</button>}
            <button type="button" disabled={stale} onClick={() => removing ? commit(true) : ask(true)}>
              {removing ? 'Confirm delete' : 'Delete time log'}
            </button>
          </footer>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  )
}
