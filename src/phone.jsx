import React, { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  IconCalendarFilled,
  IconBellOff,
  IconWifiOff,
  IconFolderFilled,
  IconChevronDown,
  IconPlus,
  IconStopwatch,
  IconX,
  IconPlayerStopFilled,
  IconPlayerPlayFilled,
  IconExternalLink,
  IconArrowLeft,
  IconSettingsFilled,
} from '@tabler/icons-react'
import { Arc } from 'loading-dev'
import {
  at,
  duration,
  elapsed,
  noDescription,
  phoneEntries,
  plansFor,
  sameContext,
  records,
  timerTitle,
  weekTime,
} from './day'
import { Menu, Toggle } from './ui'
import { copyLayout, weekDates } from './calendarLayout'
import { CallForm } from './review'
import { PhoneLogEditor } from './phoneLogEditor'

const ignore = () => {}

function StatusBar({ tick, online }) {
  return (
    <div className="statusbar" aria-hidden="true">
      <span>{at(Math.floor(tick / 60)).replace(/^0/, '')}<IconBellOff size={15} /></span>
      <span>
        <svg width="19" height="13" viewBox="0 0 19 13" fill="currentColor">
          {[5, 7, 9.5, 12].map((h, i) => <rect key={h} x={i * 5} y={12.5 - h} width="3.5" height={h} rx="1" />)}
        </svg>
        {online ? (
          <svg width="17" height="13" viewBox="0 0 17 13" fill="currentColor">
            <path d="M0 4a12 12 0 0 1 17 0l-2 2A9.2 9.2 0 0 0 2 6zm3.1 3.2a7.6 7.6 0 0 1 10.8 0l-2 2a4.8 4.8 0 0 0-6.8 0zm3.1 3.2a3.3 3.3 0 0 1 4.6 0L8.5 13z" />
          </svg>
        ) : <IconWifiOff size={17} />}
        <b>66</b>
      </span>
    </div>
  )
}

function TabIcon({ name }) {
  if (name === 'Calendar') return <IconCalendarFilled size={24} aria-hidden="true" />
  const paths = {
    Timer: 'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20M11 6v6q0 1.2 1.2 1.2h4a1.2 1.2 0 0 0 0-2.4h-2.8V6A1.2 1.2 0 0 0 11 6',
    Tasks: 'M3 5a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0m0 13a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0',
    'Toggl AI': 'M7 3q.7 4.5 5 5-4.3.8-5 5-.8-4.2-5-5Q6.2 7.5 7 3M13 1q.5 2.3 2.8 2.8Q13.5 4.3 13 6.6q-.6-2.3-2.8-2.8Q12.4 3.3 13 1m2.5 6q.9 6.5 7 7.5-6.1 1-7 7.5-1-6.5-7.5-7.5 6.5-1 7.5-7.5',
  }
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {paths[name] && <path d={paths[name]} fillRule="evenodd" />}
      {name === 'Tasks' && <path d="M10 5h10M12 11.5h8M10 18h10M3 11.5l1.5 1.6L8 9.6" stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ strokeWidth: 2.3 }} />}
      {name === 'Reports' && [12, 20, 7].map((h, i) => <rect key={h} x={3 + i * 6.5} y={22 - h} width="5" height={h} rx="2.5" />)}
    </svg>
  )
}

const seconds = log => log.end === null ? 0 : Math.round((log.end - log.start) * 60)
function totalTime(logs) {
  const time = logs.reduce((sum, log) => sum + seconds(log), 0)
  const minutes = Math.floor(time / 60)
  if (!minutes) return time + 's'
  return duration(minutes) + (time % 60 ? ' ' + time % 60 + 's' : '')
}

function canEdit(log) {
  return !log.planned && !log.running && !log.locked && !log.approved && !['before', 'shared'].includes(log.id)
}

function PhoneRow({ log, time, play, open, count, expanded }) {
  const unnamed = !log.title || log.title === noDescription
  return (
    <div className="phone-entry">
      <button aria-expanded={expanded} disabled={!open} onClick={open}>
        {count && <span className="phone-count">{count}</span>}
        <span className="grow">
          <span className={unnamed ? 'unnamed' : ''}>{unnamed ? '+ Add description' : log.title}</span>
          <small><IconFolderFilled size={14} />{log.project || log.task || 'No project'}</small>
        </span>
        <b>{time}</b>
        {!count && <span className="sr">{weekTime(Math.floor(log.start))} – {weekTime(Math.floor(log.end))}</span>}
      </button>
      <button className="phone-play" aria-label={'Start timer for ' + (log.title || noDescription)}
        disabled={!play} onClick={() => play(unnamed ? '' : log.title)}>
        <IconPlayerPlayFilled size={16} />
      </button>
    </div>
  )
}

function TimeGroup({ logs, play, edit }) {
  const [expanded, toggle] = useState(false)
  const grouped = logs.length > 1
  const open = log => edit && canEdit(log) ? () => edit(log) : undefined
  return (
    <div className="phone-card">
      {grouped && <PhoneRow log={logs[0]} count={logs.length} time={totalTime(logs)} play={play}
        expanded={expanded} open={() => toggle(!expanded)} />}
      {(!grouped || expanded) && logs.map(log => (
        <PhoneRow key={log.uid ?? log.id ?? log.todayIndex} log={log} time={totalTime([log])}
          play={play} open={open(log)} />
      ))}
    </div>
  )
}

function TimerList({ week, play, edit }) {
  const days = week.map(logs => logs.filter(log => log.end !== null).sort((a, b) => b.start - a.start))
  return (
    <div className="phone-body phone-list">
      {days.map((logs, index) => {
        if (!logs.length) return null
        const groups = []
        for (const log of logs) {
          const group = groups.find(items => sameContext(items[0], log))
          if (group) group.push(log)
          else groups.push([log])
        }
        const { name, date } = weekDates[index]
        return (
          <section key={index}>
            <h2 className="between">
              {index === 1 ? 'Today' : name.slice(0, 3) + ', ' + date}
              <b>{totalTime(logs)}</b>
            </h2>
            {groups.map(group => (
              <TimeGroup key={group[0].uid ?? group[0].id ?? group[0].todayIndex} logs={group} play={play} edit={edit} />
            ))}
          </section>
        )
      }).reverse()}
    </div>
  )
}

function CalendarDate({ index, choose, logs, plans }) {
  const { name, date } = weekDates[index]
  return (
    <>
      <div className="phone-date between">
        {name}, {date}
        <b>
          <span className="phone-logged">{totalTime(logs)}</span>
          <span className="sr"> logged</span>
          {plans && (
            <>
              <span aria-hidden="true"> / </span>
              {totalTime(plans)}<span className="sr"> planned</span>
            </>
          )}
        </b>
      </div>
      <div className="phone-week">
        {weekDates.map(({ name, number, date }, i) => (
          <button key={name} onClick={() => choose(i)} aria-pressed={i === index}
            aria-label={name + ', ' + date} aria-current={i === 1 ? 'date' : undefined}>
            {name[0]}<b>{number}</b>
          </button>
        ))}
      </div>
    </>
  )
}

const hourHeight = 56
function PhoneLane({ items, edit }) {
  const layout = copyLayout(items, true)
  return (
    <div className="phone-lane">
      {items.map((item, i) => {
        const { start, end, title, planned, running } = item
        const Type = planned ? IconCalendarFilled : IconStopwatch
        const length = running ? 'Running' : totalTime([item])
        const type = running ? '' : planned ? 'planned' : 'logged'
        const time = weekTime(Math.floor(start)) + ' – ' + (running ? 'Running' : weekTime(Math.floor(end)))
        const editable = edit && canEdit(item)
        const Block = editable ? 'button' : 'div'
        return (
          <Block key={i} className={'phone-block' + (planned ? ' planned' : '') + (running ? ' active' : '')}
            onClick={editable ? () => edit(item) : undefined}
            style={{ ...layout.get(item), top: start * hourHeight / 60, height: (end - start) * hourHeight / 60 }}
            title={time} aria-label={(title || noDescription) + ', ' + time + ', ' + length + ' ' + type}>
            {end - start >= 24 && (
              <span className={!title || title === noDescription ? 'unnamed' : ''}>{title || noDescription}</span>
            )}
            {end - start >= 48 && <small><Type size={14} />{length}<span>{type}</span></small>}
          </Block>
        )
      })}
    </div>
  )
}

function PhoneCalendar({ index, plans, logs, tick, add, split, edit }) {
  const scroll = useRef(null)
  const current = tick / 60 - 1440
  const planned = plans.map(item => ({ ...item, planned: true }))
  const logged = logs.map(item => item.end === null ? { ...item, running: true, end: index === 0 ? 1440 : current } : item)
  const items = [...planned, ...logged]
  const first = items.length ? Math.min(...items.map(item => item.start)) : current
  const scrollToStart = useEffectEvent(() => {
    const node = scroll.current
    // Keep yesterday's work in view and start other days near their first entry.
    const start = index === 1 && items.some(item => item.running && !item.start) ? current : first
    node.scrollTop = start / 60 * hourHeight - Math.min(120, node.clientHeight / 4)
  })
  useLayoutEffect(() => { scrollToStart() }, [index])
  return (
    <div className="phone-agenda">
      <div className="phone-body" ref={scroll}>
        <div className="phone-grid" style={{ height: 24 * hourHeight }}>
          {Array.from({ length: 25 }, (_, hour) => (
            <div className="phone-hour" key={hour} style={{ top: hour * hourHeight }}><span>{weekTime(hour * 60)}</span></div>
          ))}
          <PhoneLane items={split ? logged : items} edit={edit} />
          {split && <PhoneLane items={planned} />}
          {index === 1 && <div className="phone-now" style={{ top: current * hourHeight / 60 }} />}
        </div>
      </div>
      {add && <button className="phone-add round" aria-label="Add time" onClick={add}><IconPlus size={26} /></button>}
    </div>
  )
}
export function Phone({
  state,
  tick,
  online,
  save,
  savePhoneLog,
  standalone,
  track,
  theme,
  setTheme,
  restart,
  phoneLink,
}) {
  const [confirm, ask] = useState(false)
  const [tab, select] = useState('Timer')
  const [editing, edit] = useState(false)
  const [sheet, setSheet] = useState(null)
  const [index, choose] = useState(0)
  const [split, setSplit] = useState(false)
  const [description, type] = useState('')
  const input = useRef(null)
  const day = state.phone
  const running = day.call.end === null
  const pending = state.received !== state.revision
  const ready = state.online && !pending
  const live = state.phoneToday?.at(-1)?.end === null ? state.phoneToday.at(-1) : null
  const active = running || !!live
  const calendar = tab === 'Calendar'
  const plans = index === 0 ? plansFor(day) : []
  const week = weekDates.map((_, i) => phoneEntries(state, i, !calendar))
  function openLog(item) {
    const log = item.id === 'call' ? records(day).find(row => row.id === 'call') : item
    const dayIndex = log.weekDay ?? (log.todayIndex != null ? 1 : 0)
    const previous = phoneEntries(state, dayIndex, true).filter(row => row.start < log.start && row.end !== null)
    const lastStop = Math.max(...previous.map(row => row.end))
    setSheet({ log, dayIndex, lastStop, revision: state.revision, started: state.started })
  }
  useEffect(() => {
    if (!ready || !running) edit(false)
  }, [ready, running])
  function play(title) {
    track('iPhone', title)
    type('')
  }
  function focusTimer() {
    select('Timer')
    requestAnimationFrame(() => input.current?.focus())
  }
  const tools = (
    <Menu
      label="Connection"
      trigger={
        <button aria-label="Phone settings" className="phone-action">
          <IconSettingsFilled size={24} />
        </button>
      }
    >
      <label className="between">
        Internet connection <Toggle label="Internet connection" checked={state.online} onChange={online} />
      </label>
      {!standalone && (
        <a href={phoneLink} target="_blank" rel="noreferrer" className="option">
          <IconExternalLink size={16} />
          Open in a new tab
        </a>
      )}
      {standalone && (
        <>
          <label className="between">
            Dark mode
            <Toggle
              label="Dark mode"
              checked={theme === 'dark'}
              onChange={(v) => setTheme(v ? 'dark' : 'light')}
            />
          </label>
          {confirm ? (
            <div className="buttons">
              <button onClick={() => ask(false)}>Cancel</button>
              <button
                className="primary"
                onClick={() => {
                  restart()
                  ask(false)
                  edit(false)
                }}
              >
                Reset both screens
              </button>
            </div>
          ) : (
            <button className="option" onClick={() => ask(true)}>
              Reset example
            </button>
          )}
        </>
      )}
    </Menu>
  )
  return (
    <div className={'device ' + (standalone ? 'standalone' : '')}>
      <StatusBar tick={tick} online={state.online} />
      <header className="phone-header">
        <div className="phone-title">
          {editing ? (
            <button className="back" onClick={() => edit(false)}>
              <IconArrowLeft size={17} /> Timer
            </button>
          ) : tab === 'Timer' ? (
            <>
              <div className="phone-workspace">
                <small>Freelance</small>
                <strong>Freelance <IconChevronDown size={16} /></strong>
              </div>
              <button className="phone-action" aria-label="Add time" disabled={!ready || active} onClick={focusTimer}>
                <IconPlus size={27} />
              </button>
            </>
          ) : (
            <>
              <strong>{tab}</strong>
              {calendar && (
                <button className="phone-action" aria-label={split ? 'Switch to calendar view' : 'Switch to split view'}
                  onClick={() => setSplit(!split)}>
                  <IconCalendarFilled size={26} aria-hidden="true">
                    {!split && <path fill="currentColor" d="M11 9h2v12h-2z" />}
                  </IconCalendarFilled>
                </button>
              )}
            </>
          )}
          {tools}
        </div>
        {!editing && tab === 'Timer' && (
          <div className="phone-segment">
            <b>List</b>
            <span>Pomodoro</span>
          </div>
        )}
        {!editing && calendar && <CalendarDate index={index} choose={choose} logs={week[index]} plans={split ? plans : null} />}
      </header>
      {!ready && (
        <button className="connection" disabled={state.online} onClick={() => online(true)}>
          {state.online ? (
            <>
              <Arc size={14} />
              Syncing…
            </>
          ) : (
            <>
              <IconWifiOff size={15} />
              Offline · Showing last sync <b>Reconnect</b>
            </>
          )}
        </button>
      )}
      {editing && ready ? (
        <div className="phone-body call-sheet">
          <h2>Timer</h2>
          <CallForm
            key={state.revision}
            day={day}
            now={Math.floor(tick / 60)}
            nextStart={state.phoneToday.length ? Math.floor(state.phoneToday[0].start / 60) : undefined}
            preview={ignore}
            save={(value) => {
              save('call', value, 'iPhone')
              edit(false)
            }}
            cancel={() => edit(false)}
          />
        </div>
      ) : (
        <>
          {calendar ? (
            <PhoneCalendar index={index} split={split} plans={plans} logs={week[index]}
              tick={tick} add={ready && !active && focusTimer} edit={ready && openLog} />
          ) : (
            <TimerList week={week} play={ready && !active && play} edit={ready && openLog} />
          )}
          {(!calendar || active) && (
            <form className="mobile-timer" onSubmit={event => {
              event.preventDefault()
              if (ready) play(description)
            }}>
              {active ? (
                <button type="button" className="phone-timer-label" disabled={!ready}
                  aria-label={running ? 'Edit running timer' : 'Stop ' + live.title}
                  onClick={() => running ? edit(true) : track('iPhone')}>
                  <strong>{running ? timerTitle(day) : live.title}</strong>
                  <b>{elapsed(tick - (running ? day.call.start * 60 : live.start))}</b>
                </button>
              ) : (
                <input ref={input} value={description} onChange={event => type(event.target.value)} disabled={!ready}
                  placeholder="What are you working on?" aria-label="What are you working on?" />
              )}
              <button type="submit" className={'round' + (active ? ' stop' : '')}
                disabled={!ready} aria-label={active ? 'Stop timer' : 'Start timer'}>
                {active ? <IconPlayerStopFilled size={21} /> : <IconPlayerPlayFilled size={25} />}
              </button>
            </form>
          )}
          <nav className="phone-nav" aria-label="Mobile app">
            {['Timer', 'Calendar', 'Tasks', 'Reports', 'Toggl AI'].map(name => (
              <button key={name} onClick={() => select(name)} aria-pressed={tab === name}
                disabled={name !== 'Timer' && name !== 'Calendar'}>
                <TabIcon name={name} />
                {name}
              </button>
            ))}
          </nav>
        </>
      )}
      {sheet && (
        <PhoneLogEditor {...sheet} date={weekDates[sheet.dayIndex].date}
          stale={!ready || sheet.started !== state.started || sheet.revision !== state.revision}
          save={fields => savePhoneLog(sheet.log, fields)} close={() => setSheet(null)} />
      )}
    </div>
  )
}

export function PhoneDialog({ visible, close, ...props }) {
  return (
    <Dialog.Root
      open={visible}
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content className="phone-frame" aria-describedby={undefined}>
          <Dialog.Title className="sr">Mobile app</Dialog.Title>
          <Dialog.Close className="phone-close" aria-label="Close mobile app"><IconX size={20} /></Dialog.Close>
          <Phone {...props} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
