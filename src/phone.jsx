import React, { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  IconClock,
  IconCalendar,
  IconChartBar,
  IconWifi,
  IconWifiOff,
  IconBattery3,
  IconAntennaBars5,
  IconPlayerStopFilled,
  IconPlayerPlayFilled,
  IconExternalLink,
  IconArrowLeft,
  IconCheck,
  IconSettings,
} from '@tabler/icons-react'
import { Arc } from 'loading-dev'
import { at, duration, elapsed, project, totals } from './day'
import { Close, Menu, Toggle } from './ui'
import { Calendar, LogList } from './calendar'
import { CallForm } from './review'

const ignore = () => {}
export function Phone({
  state,
  tick,
  online,
  save,
  standalone,
  close,
  onReview,
  track,
  theme,
  setTheme,
  restart,
}) {
  const [confirm, ask] = useState(false)
  const [tab, select] = useState('Timer')
  const [editing, edit] = useState(false)
  const [today, setToday] = useState(false)
  const day = state.phone
  const running = day.call.end === null
  const pending = state.received !== state.revision
  const ready = state.online && !pending
  const live = state.phoneToday?.at(-1)?.end === null ? state.phoneToday.at(-1) : null
  const { billable, logged } = totals(day)
  const tools = (
    <Menu
      label="Connection"
      trigger={
        <button aria-label="Phone settings" className="icon">
          <IconSettings size={19} />
        </button>
      }
    >
      <label className="between">
        Internet connection <Toggle label="Internet connection" checked={state.online} onChange={online} />
      </label>
      {!standalone && (
        <a href="?phone" target="_blank" rel="noreferrer" className="option">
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
          <a className="option" href="./">
            <IconArrowLeft size={16} />
            Timer
          </a>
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
      {!standalone && (
        <div className="statusbar">
          <span>{at(Math.floor(tick / 60))}</span>
          <i />
          <span>
            <IconAntennaBars5 size={18} />
            {state.online ? <IconWifi size={16} /> : <IconWifiOff size={16} />}
            <IconBattery3 size={22} />
          </span>
        </div>
      )}
      <div className="phone-title">
        {editing ? (
          <button className="back" onClick={() => edit(false)}>
            <IconArrowLeft size={17} />
            Timer
          </button>
        ) : (
          <strong>{tab === 'Timer' ? 'Freelance' : tab}</strong>
        )}
        {tools}
        {!standalone && <Close label="Close iPhone" onClick={close} />}
      </div>
      {!ready ? (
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
      ) : (
        state.revision > 0 && (
          <div className="phone-synced">
            <IconCheck size={14} />
            Synced with web
          </div>
        )
      )}
      {editing && ready ? (
        <div className="phone-body call-sheet">
          <h2>Client call</h2>
          <p>{project} · Forma</p>
          <CallForm
            key={state.revision}
            day={day}
            now={Math.floor(tick / 60)}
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
          {tab === 'Calendar' ? (
            <>
              <div className="week">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, i) => (
                  <button
                    key={day}
                    disabled={i > 1}
                    aria-pressed={i === Number(today)}
                    onClick={() => setToday(i === 1)}
                  >
                    {day}
                    <b>{[28, 29, 30, 31, 1, 2, 3][i]}</b>
                  </button>
                ))}
              </div>
              {today ? (
                <Today day={day} entries={state.phoneToday} />
              ) : (
                <Calendar day={day} readOnly zoom={1} />
              )}
            </>
          ) : (
            <div className="phone-body">
              {tab === 'Reports' && (
                <div className="phone-report">
                  <small>Forma · Yesterday</small>
                  <h2>{duration(billable)} billable</h2>
                  <p>{duration(logged)} logged</p>
                </div>
              )}
              {tab === 'Timer' && <Today day={day} entries={state.phoneToday} hideEmpty />}
              <LogList day={day} readOnly />
              {standalone && ready && (
                <button className="primary wide mobile-review" onClick={onReview}>
                  {day.call.end !== null && day.gap && day.overlap.cut
                    ? 'View yesterday’s review'
                    : 'Review yesterday'}
                </button>
              )}
            </div>
          )}
          <button
            className="mobile-timer"
            aria-label={running ? 'Edit running call' : live ? 'Stop timer' : 'Start timer'}
            disabled={!ready}
            onClick={() => (running ? edit(true) : track('iPhone'))}
          >
            <div>
              <strong>{running ? 'Client call' : live ? live.title : 'Start timer'}</strong>
              {(running || live) && <small>{project}</small>}
            </div>
            {(running || live) && <b>{elapsed(tick - (running ? 990 * 60 : live.start))}</b>}
            <span className={'round ' + (running || live ? 'stop' : '')}>
              {running || live ? <IconPlayerStopFilled size={17} /> : <IconPlayerPlayFilled size={17} />}
            </span>
          </button>
          <div className="phone-nav">
            {[
              ['Timer', IconClock],
              ['Calendar', IconCalendar],
              ['Reports', IconChartBar],
            ].map(([name, Icon]) => (
              <button key={name} onClick={() => select(name)} aria-pressed={tab === name}>
                <Icon size={22} />
                {name}
              </button>
            ))}
          </div>
          {!standalone && <div className="home-line" />}
        </>
      )}
    </div>
  )
}

export function Today({ day, entries = [], hideEmpty = false }) {
  const afterMidnight = totals(day, true).logged
  if (!entries.length && !afterMidnight && hideEmpty) return null
  return (
    <div className="today-list">
      <strong>Today, Dec 29</strong>
      {!entries.length && !afterMidnight && <p>No time logged today</p>}
      {entries
        .slice()
        .reverse()
        .map(({ title, start, end }, i) => (
          <div className="today-entry" key={i}>
            <b>{title}</b>
            <span>
              {at(Math.floor(start / 60))} – {end ? at(Math.floor(end / 60)) : 'Running'}
            </span>
            {end && <b>{elapsed(end - start)}</b>}
          </div>
        ))}
      {afterMidnight > 0 && (
        <div className="today-entry">
          <b>Client call</b>
          <span>00:00 – {at(day.call.end)}</span>
          <b>{duration(afterMidnight)}</b>
        </div>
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
          <Dialog.Title className="sr">iPhone</Dialog.Title>
          <Phone {...props} close={close} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
