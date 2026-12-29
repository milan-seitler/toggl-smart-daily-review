import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import * as Tooltip from '@radix-ui/react-tooltip'
import * as Dialog from '@radix-ui/react-dialog'
import {
  IconClock,
  IconChartBar,
  IconCalendar,
  IconList,
  IconCalendarPause,
  IconSettings,
  IconLayoutSidebar,
  IconLayoutSidebarRight,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconPlayerStopFilled,
  IconPlayerPlayFilled,
  IconCurrencyDollar,
  IconFolder,
  IconUsers,
  IconRotate,
  IconCircleCheck,
  IconBell,
  IconDeviceMobile,
  IconChecklist,
  IconCheck,
} from '@tabler/icons-react'
import { change, session, receive, client, project, sections, unresolved, elapsed, plans, range } from './day'
import { Status, IconButton, Menu, Option, Toggle } from './ui'
import { Review } from './review'
import { Phone, PhoneDialog, Today } from './phone'
import { LogList, Calendar } from './calendar'
import './style.css'

const key = 'toggl-afternoon-v1'
const params = new URLSearchParams(location.search)
function read() {
  const item = localStorage.getItem(key)
  if (item) return JSON.parse(item)
  const fresh = session()
  localStorage.setItem(key, JSON.stringify(fresh))
  return fresh
}
const firstIssue = (day) => sections.find((k) => unresolved(day, k)) ?? null
const media = matchMedia('(max-width: 700px)')
function App() {
  const [state, setState] = useState(read)
  const { day, online, revision, received } = state
  const [active, activate] = useState(() => firstIssue(day))
  const [panel, setPanel] = useState(true)
  const [draft, setDraft] = useState(null)
  const [history, setHistory] = useState(false)
  const [phone, show] = useState(false)
  const [compact, collapse] = useState(false)
  const [theme, setTheme] = useState(() => localStorage.getItem(key + '-theme') || 'dark')
  const [tab, setTab] = useState('Timer')
  const [mode, setMode] = useState('Split')
  const [zoom, setZoom] = useState(1)
  const [today, setToday] = useState(false)
  const [reset, askReset] = useState(false)
  const [narrow, setNarrow] = useState(media.matches)
  const [mobileReview, setReview] = useState(false)
  const [message, setMessage] = useState('')
  const [now, setNow] = useState(Date.now)
  const [title, typeTitle] = useState('')
  const [billable, bill] = useState(true)
  const running = day.call.end === null
  const live = state.today.at(-1)?.end === null ? state.today.at(-1) : null
  // Keep a reopened demo on the same simulated morning.
  const tick =
    (1440 + 9 * 60 + 12) * 60 + Math.min(10079, Math.max(0, Math.floor((now - state.started) / 1000)))
  const done = !firstIssue(day)
  const isPhone = params.has('phone') || (narrow && !phone)
  const asPhone = isPhone && !mobileReview
  const desktop = !isPhone
  const preview = !!draft && !!active && !history && JSON.stringify(day[active]) !== JSON.stringify(draft)
  const view = preview ? { ...day, [active]: draft } : day
  function write(next) {
    localStorage.setItem(key, JSON.stringify(next))
    setState(next)
  }
  useEffect(() => {
    const sync = (e) => {
      if (e.key === key && e.newValue) {
        const updated = JSON.parse(e.newValue)
        if (updated.revision !== revision || updated.started !== state.started) {
          setDraft(null)
          activate(firstIssue(updated.day))
          setMessage('Updated in another window.')
        }
        setState(updated)
      }
    }
    const resize = () => setNarrow(media.matches)
    window.addEventListener('storage', sync)
    media.addEventListener('change', resize)
    return () => {
      window.removeEventListener('storage', sync)
      media.removeEventListener('change', resize)
    }
  }, [revision, state.started])
  useEffect(() => {
    if (!online || received === revision) return
    const id = setTimeout(() => {
      const latest = read()
      if (
        latest.started === state.started &&
        latest.revision === revision &&
        latest.online &&
        latest.received !== revision
      )
        write(receive(latest, revision))
    }, 700)
    return () => clearTimeout(id)
  }, [online, revision, received, state.started])
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem(key + '-theme', theme)
  }, [theme])
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => setMessage(''), 3600)
      return () => clearTimeout(id)
    }
  }, [message])
  useEffect(() => {
    const esc = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !phone && !reset) {
        if (history) setHistory(false)
        else if (active) {
          activate(null)
          setDraft(null)
        } else if (!desktop) setReview(false)
        else setPanel(false)
      }
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [active, history, phone, reset, desktop])
  function open(k) {
    setDraft(null)
    activate(k)
    setHistory(false)
    setPanel(true)
    setToday(false)
    setTab('Timer')
    if (!desktop) setReview(true)
  }
  function close() {
    if (!desktop) setReview(false)
    setPanel(false)
    activate(null)
    setHistory(false)
    setDraft(null)
  }
  function save(k, value, source = 'Web') {
    const latest = read()
    if (latest.started !== state.started || latest.revision !== revision) {
      setState(latest)
      open(firstIssue(latest.day))
      setMessage('The record changed. Review the latest times.')
      return
    }
    if (JSON.stringify(latest.day[k]) === JSON.stringify(value)) {
      open(firstIssue(latest.day))
      return
    }
    const next = change(latest, k, value, source)
    write(next)
    open(firstIssue(next.day))
    if (source === 'iPhone') setReview(false)
  }
  function undo() {
    const latest = read()
    if (latest.revision !== revision || latest.started !== state.started) return
    const last = latest.history.at(-1)
    if (!last || last.before?.end === null) return
    const next = change(latest, last.key, last.before)
    next.history = latest.history.slice(0, -1)
    write(next)
    open(last.key)
  }
  function track(source = 'Web') {
    if (running) {
      open('call')
      return
    }
    const s = read()
    if (s.revision !== revision || s.started !== state.started) return
    const entries = s.today.slice()
    if (live) entries[entries.length - 1] = { ...live, end: Math.max(tick, live.start + 1) }
    else entries.push({ title: title.trim() || 'Website redesign', start: tick, end: null, billable })
    const next = { ...s, today: entries, revision: revision + 1 }
    write(source === 'iPhone' ? receive(next, next.revision) : next)
    typeTitle('')
    if (source === 'Web') viewToday()
  }
  function restart() {
    const fresh = session()
    write(fresh)
    setNow(fresh.started)
    open('call')
    setMode('Split')
    setZoom(1)
    askReset(false)
    setReview(false)
    typeTitle('')
    bill(true)
    show(false)
  }
  const phoneProps = {
    state,
    tick,
    online: (v) => write({ ...read(), online: v }),
    save,
    track,
    onReview: () => open(firstIssue(day)),
    setTheme,
    theme,
    restart,
  }
  function viewToday() {
    close()
    go('Timer')
    setToday(true)
  }
  const status = () => (desktop ? show(true) : close())
  const renderReview = (
    <Review
      {...{ state, active, open, save, close, history, setHistory, view, undo }}
      now={Math.floor(tick / 60)}
      preview={setDraft}
      showPhone={status}
    />
  )
  const go = (name) => {
    setTab(name)
    setToday(false)
    if (name !== 'Timer') close()
  }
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
  if (asPhone) return <Phone standalone {...phoneProps} />
  if (!desktop && mobileReview) return <div className="mobile-review-wrap">{renderReview}</div>
  const playing = running || live
  const time = playing ? elapsed(tick - (running ? 990 * 60 : live.start)) : '0:00:00'
  const name = running ? 'Client call' : live?.title
  const reviewName = done ? 'Yesterday reviewed' : 'Review yesterday'
  return (
    <div className={compact ? 'app collapsed' : 'app'}>
      <nav className="sidebar" aria-label="Workspace">
        <div className="space">
          <Menu
            label="Workspace"
            align="start"
            trigger={
              <button className="workspace">
                Freelance
                <IconChevronDown size={16} />
              </button>
            }
          >
            <div className="option">
              <IconCheck size={16} />
              Freelance
            </div>
            {preferences}
          </Menu>
          <IconButton
            label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            icon={IconLayoutSidebar}
            onClick={() => collapse(!compact)}
          />
        </div>
        <div className="nav-scroll">
          <div className="nav-timer">
            <button
              aria-label="Timer"
              className={'nav-link ' + (tab === 'Timer' ? 'chosen' : '')}
              onClick={() => go('Timer')}
            >
              <IconClock size={17} />
              <span>Timer</span>
            </button>
            <button
              aria-label={playing ? 'Stop timer from sidebar' : 'Start timer from sidebar'}
              className="mini-play"
              onClick={() => track()}
            >
              {playing ? <IconPlayerStopFilled size={12} /> : <IconPlayerPlayFilled size={13} />}
            </button>
          </div>
          {playing && (
            <button className="mini-status" onClick={() => (running ? open('call') : viewToday())}>
              <b>{time}</b>
              {name}
            </button>
          )}
          {[
            ['Analyze', [['Reports', IconChartBar]]],
            [
              'Plan',
              [
                ['Projects', IconFolder],
                ['Tasks', IconChecklist],
              ],
            ],
            ['Bill', [['Clients', IconUsers]]],
          ].map(([group, items]) => (
            <div className="nav-group" key={group}>
              <span>
                {group}
                <IconChevronDown size={13} />
              </span>
              {items.map(([name, Icon]) => (
                <button
                  key={name}
                  aria-label={name}
                  title={name}
                  onClick={() => go(name)}
                  className={'nav-link ' + (tab === name ? 'chosen' : '')}
                >
                  <Icon size={17} />
                  <span>{name}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="side-foot">
          <Menu
            align="start"
            label="Settings"
            trigger={
              <button aria-label="Settings" className="nav-link">
                <IconSettings size={17} />
                <span>Settings</span>
              </button>
            }
          >
            {preferences}
          </Menu>
          <div className="account">
            <span>JD</span>
            <b>Jamie Davis</b>
            <IconButton
              label="Activity"
              icon={IconBell}
              onClick={() => {
                open(null)
                setHistory(state.history.length > 0)
              }}
            />
          </div>
        </div>
      </nav>
      <main>
        <div className="timerbar">
          {playing ? (
            <button
              className="task-name"
              onClick={() => {
                if (running) open('call')
                else viewToday()
              }}
            >
              {name}
            </button>
          ) : (
            <input
              value={title}
              aria-label="What are you working on?"
              onChange={(e) => typeTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') track()
              }}
              maxLength={70}
              placeholder="What are you working on?"
            />
          )}
          <button className="project" onClick={() => go('Projects')}>
            <i />
            {project}
          </button>
          <IconButton
            label={playing ? 'View billable time' : 'Billable'}
            className={(running ? day.call.billable : (live?.billable ?? billable)) ? 'accent' : ''}
            icon={IconCurrencyDollar}
            size={19}
            onClick={() => (playing ? (running ? open('call') : go('Reports')) : bill(!billable))}
          />
          <button className="counter" onClick={() => (running ? open('call') : viewToday())}>
            {time}
          </button>
          <IconButton
            className={'round ' + (playing ? 'stop' : '')}
            icon={playing ? IconPlayerStopFilled : IconPlayerPlayFilled}
            label={playing ? 'Stop timer' : 'Start timer'}
            onClick={() => track()}
          />
        </div>
        <div className="toolbar">
          <div className="period">
            <IconButton
              label="Yesterday"
              disabled={!today}
              icon={IconChevronLeft}
              onClick={() => setToday(false)}
            />
            <Menu
              label="Day"
              align="start"
              trigger={
                <button className="date">
                  <IconCalendar size={16} />
                  {today ? 'Today' : 'Yesterday'}
                  <span> · Dec {today ? '29' : '28'}</span>
                </button>
              }
            >
              <Option selected={!today} onClick={() => setToday(false)}>
                Yesterday, Dec 28
              </Option>
              <Option selected={today} onClick={viewToday}>
                Today, Dec 29
              </Option>
            </Menu>
            <IconButton label="Today" disabled={today} icon={IconChevronRight} onClick={viewToday} />
          </div>
          <div className="toolbar-right">
            {!panel && (
              <button className="review-button" onClick={() => open(firstIssue(day))}>
                {done ? <IconCircleCheck size={16} /> : <IconClock size={16} />}
                <span>{reviewName}</span>
              </button>
            )}
            {!today && tab === 'Timer' && (
              <div className="modes">
                {[
                  ['Calendar', IconCalendar],
                  ['Split', IconCalendarPause],
                  ['List', IconList],
                ].map(([label, Icon]) => (
                  <button
                    key={label}
                    aria-label={label}
                    title={label}
                    aria-pressed={mode === label}
                    onClick={() => setMode(label)}
                  >
                    <Icon size={17} />
                    {mode === label && <span>{label}</span>}
                  </button>
                ))}
              </div>
            )}
            <Menu
              label="Display preferences"
              trigger={
                <button className="icon settings" aria-label="Display preferences">
                  <IconSettings size={18} />
                </button>
              }
            >
              {preferences}
            </Menu>
            <IconButton
              icon={IconLayoutSidebarRight}
              label={panel ? 'Hide review' : 'Show review'}
              className={panel ? 'active' : ''}
              onClick={() => (panel ? close() : open(firstIssue(day)))}
            />
            <div className="device-action">
              {panel && (state.online || state.history.length > 0) ? (
                <button className="status" onClick={status} aria-label="iPhone">
                  <IconDeviceMobile size={16} />
                  <span>iPhone</span>
                </button>
              ) : (
                <Status state={state} onClick={status} />
              )}
            </div>
          </div>
        </div>
        <div className="content">
          <div className="canvas">
            {today ? (
              <Today day={day} entries={state.today} />
            ) : tab !== 'Timer' ? (
              <Related tab={tab} day={day} open={open} />
            ) : mode === 'List' ? (
              <LogList day={view} open={open} preview={preview} />
            ) : (
              <Calendar day={view} {...{ active, open, zoom, setZoom, mode, preview }} />
            )}
          </div>
          {panel && renderReview}
        </div>
      </main>
      <PhoneDialog visible={phone} close={() => show(false)} {...phoneProps} />
      <Dialog.Root open={reset} onOpenChange={askReset}>
        <Dialog.Portal>
          <Dialog.Overlay className="veil" />
          <Dialog.Content className="reset">
            <Dialog.Title>Reset example?</Dialog.Title>
            <Dialog.Description>
              Restore the original logs and running timer on both screens.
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
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </div>
  )
}
function Related({ tab, day, open }) {
  return (
    <div className="related">
      <h2>{tab}</h2>
      <strong>{tab === 'Clients' ? client : project}</strong>
      {tab === 'Tasks' ? (
        plans.map((plan) => (
          <button className="log-row" key={plan.start} onClick={() => open(firstIssue(day))}>
            {plan.title}
            <span className="push">{range(plan)}</span>
          </button>
        ))
      ) : (
        <LogList day={day} open={open} report />
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(
  <Tooltip.Provider delayDuration={420}>
    <App />
  </Tooltip.Provider>,
)
