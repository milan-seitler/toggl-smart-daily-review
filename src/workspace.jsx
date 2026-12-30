import React, { useState } from 'react'
import {
  IconBug,
  IconPlus,
  IconHash,
  IconLayoutGrid,
  IconClock,
  IconSquare,
  IconCalendar,
  IconList,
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
  IconUser,
  IconUserSquare,
  IconCircleCheck,
  IconFileDollar,
  IconStarFilled,
  IconArrowUp,
  IconLayersIntersect,
  IconBell,
  IconDeviceMobile,
} from '@tabler/icons-react'
import { countsTwice, duration, plansFor } from './day'
import { weekDates } from './calendarLayout'
import { IconButton, Menu, Option, Toggle } from './ui'

function NavGlyph({ children }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

const navGroups = [
  ['Analyze', [
    { name: 'Reports', icon: <IconSquare size={18}><path d="M8 17v-4m4 4V7m4 10v-6" /></IconSquare> },
  ]],
  ['Plan', [
    { name: 'Projects', icon: <IconFolder size={18}><path d="M3 7h9" /></IconFolder> },
    { name: 'Tasks', icon: <IconList size={18} /> },
    { name: 'Timeline', icon: <NavGlyph>
      <rect x="3" y="4" width="18" height="6" rx="3" />
      <rect x="3" y="14" width="12" height="6" rx="3" />
    </NavGlyph>, starred: true },
  ]],
  ['Manage', [
    { name: 'Members', icon: <IconUser size={18} /> },
    { name: 'Approvals', icon: <IconCircleCheck size={18} />, starred: true },
    { name: 'Time off', icon: <NavGlyph>
      <path d="M2 21h20M8 21l5-9M4 7a10 10 0 0 1 17.32 10L4 7Z" />
      <path d="M9 10c3-5 6-8 9-6s1 6-1.5 10.2" />
    </NavGlyph>, starred: true },
    { name: 'Capacity', icon: <IconCalendar size={18}><path d="M8 16h8" /></IconCalendar>, starred: true },
  ]],
  ['Bill', [
    { name: 'Clients', icon: <IconUserSquare size={18} /> },
    { name: 'Invoices', icon: <IconFileDollar size={18} /> },
    { name: 'Expenses', icon: <NavGlyph>
      <path d="M4 10V9a2 2 0 0 1 1.2-1.85L16 2.5V8M16 14.5h.2" />
      <rect x="4" y="8" width="16" height="13" rx="2" />
    </NavGlyph>, starred: true },
  ]],
]

export function Sidebar({
  compact, collapse, playing, time, showReminder, timerStart, track,
  onConfirm, onTimer, onMobile, debugOptions, preferences,
}) {
  const [hiddenGroups, setHiddenGroups] = useState([])
  return (
    <nav className="sidebar" aria-label="Workspace">
      <div className="space">
        <span className="workspace">Freelance</span>
        <IconButton
          label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
          icon={IconLayoutSidebar}
          onClick={() => collapse(!compact)}
        />
      </div>
      {showReminder && (
        <div className="running-banner">
          <div className="between">
            <div>
              <div className="running-title">Still tracking?</div>
              <div className="running-time">{time}</div>
            </div>
            <button className="round stop" aria-label="Stop timer from sidebar" onClick={() => track()}>
              <IconPlayerStopFilled size={16} />
            </button>
          </div>
          <div className="running-since">Since yesterday, {timerStart}</div>
          {onConfirm && (
            <button className="confirm-tracking" onClick={onConfirm}>
              Yes, I’m still tracking
            </button>
          )}
        </div>
      )}
      <div className="nav-scroll">
        <div className="nav-timer">
          <button
            aria-label="Timer"
            aria-current="page"
            className="nav-link chosen"
            onClick={onTimer}
          >
            <IconClock size={18} />
            <span>Timer</span>
            {playing && !showReminder && <span className="elapsed">{time}</span>}
          </button>
          {!showReminder && (
            <button
              aria-label={playing ? 'Stop timer from sidebar' : 'Start timer from sidebar'}
              className="mini-play"
              onClick={() => track()}
            >
              {playing ? <IconPlayerStopFilled size={12} /> : <IconPlayerPlayFilled size={13} />}
            </button>
          )}
        </div>
        {navGroups.map(([group, items]) => (
          <div className="nav-group" key={group}>
            <button
              className="group-toggle"
              aria-expanded={!hiddenGroups.includes(group)}
              onClick={() =>
                setHiddenGroups(
                  hiddenGroups.includes(group)
                    ? hiddenGroups.filter((g) => g !== group)
                    : [...hiddenGroups, group],
                )
              }
            >
              {group}
              <IconChevronDown size={13} />
            </button>
            {(!hiddenGroups.includes(group) || compact) &&
              items.map(({ name, icon, starred }) => (
                <button
                  key={name}
                  aria-label={name}
                  title={name}
                  disabled
                  className="nav-link"
                >
                  {icon}
                  <span>{name}</span>
                  {starred && (
                    <span className="nav-star" aria-hidden="true">
                      <IconStarFilled size={12} />
                    </span>
                  )}
                </button>
              ))}
          </div>
        ))}
      </div>
      <div className="side-foot">
        <button className="nav-link" aria-label="Mobile app" title="Mobile app" onClick={onMobile}>
          <IconDeviceMobile size={18} />
          <span>Mobile app</span>
        </button>
        <Menu
          align="start"
          label="Debug menu"
          className="debug-menu"
          trigger={
            <button aria-label="Debug menu" className="nav-link" title="Debug menu">
              <IconBug size={18} />
              <span>Debug menu</span>
            </button>
          }
        >
          {debugOptions}
          <div className="debug-actions">{preferences}</div>
        </Menu>
        <div className="account">
          <span>JL</span>
          <b>Jamie Lee</b>
          <IconButton label="Activity" icon={IconBell} disabled />
        </div>
      </div>
    </nav>
  )
}

export function TimerBar({ playing, time, name, title, typeTitle, track, onOpen }) {
  return (
    <div className="timerbar">
      {playing ? (
        <button
          className="task-name"
          onClick={onOpen}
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
      <div className="timer-fields" aria-hidden="true">
        <span><IconPlus size={16} />Project or task</span>
        <span><IconHash size={16} />Tags</span>
        <IconCurrencyDollar size={19} />
      </div>
      <IconArrowUp className="count-up" size={16} />
      <button className="counter" onClick={onOpen}>
        {time}
      </button>
      <IconButton
        className={'round ' + (playing ? 'stop' : '')}
        icon={playing ? IconPlayerStopFilled : IconPlayerPlayFilled}
        label={playing ? 'Stop timer' : 'Start timer'}
        onClick={() => track()}
      />
    </div>
  )
}

export function CalendarToolbar({
  week, dayIndex, viewDay, viewWeek, showPlanned, setShowPlanned, debugOptions, preferences,
}) {
  return (
    <div className="toolbar">
      <div className={'period' + (week ? ' range-week' : '')}>
        {week ? <IconChevronLeft className="week-step" size={16} aria-hidden="true" /> : (
          <IconButton
            label="Previous day"
            disabled={dayIndex === 0}
            icon={IconChevronLeft}
            onClick={() => viewDay(dayIndex - 1)}
          />
        )}
        <Menu
          label="Date"
          align="start"
          trigger={
            <button className="date">
              <IconCalendar size={16} />
              {week ? (
                <>
                  This week <span>• W53</span>
                </>
              ) : (
                <>
                  {weekDates[dayIndex].label}
                  <span> · {weekDates[dayIndex].date}</span>
                </>
              )}
            </button>
          }
        >
          {weekDates.map(({ label, date }, index) => (
            <Option key={date} selected={index === dayIndex && !week} onClick={() => viewDay(index)}>
              {label}, {date}
            </Option>
          ))}
        </Menu>
        {week ? <IconChevronRight className="week-step" size={16} aria-hidden="true" /> : (
          <IconButton
            label="Next day"
            disabled={dayIndex === 6}
            icon={IconChevronRight}
            onClick={() => viewDay(dayIndex + 1)}
          />
        )}
      </div>
      <button className="today-btn outline" disabled={dayIndex === 1} onClick={() => viewDay(1)}>
        Today
      </button>
      <div className="toolbar-right">
        <Menu
          label="Calendar range"
          className="range-options"
          trigger={
            <button className="outline calendar-range">
              {week ? 'Week' : 'Day'}
              <IconChevronDown size={16} />
            </button>
          }
        >
          <Option selected={!week} onClick={() => viewDay(dayIndex)}>
            Day
          </Option>
          <Option selected={week} onClick={viewWeek}>
            Week
          </Option>
        </Menu>
        {dayIndex === 0 && (
          <div className="modes">
            <button aria-pressed="true" aria-label="Calendar"><IconCalendar size={17} /><span>Calendar</span></button>
            <button aria-label="List" title="List" disabled><IconList size={17} /></button>
            <span className="grid-mode" aria-hidden="true"><IconLayoutGrid size={18} /></span>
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
          <label className="between">
            <span>Show planned time</span>
            <Toggle label="Show planned time" checked={showPlanned} onChange={setShowPlanned} />
          </label>
          <div className="debug-narrow">{debugOptions}{preferences}</div>
        </Menu>
        <button type="button" className="icon" aria-label="Show side panel" disabled>
          <IconLayoutSidebarRight size={17} />
        </button>
      </div>
    </div>
  )
}

export function CalendarSummary({ day, dayIndex, week, planned, seconds, timerExcluded, reviewing }) {
  const loggedSeconds = week ? seconds.reduce((sum, n) => sum + n, 0) : seconds[dayIndex]
  const loggedMinutes = Math.floor(loggedSeconds / 60)
  const plannedMinutes = plansFor(day).reduce((sum, p) => sum + p.end - p.start, 0)

  return (
    <div className="summary-bar">
      {planned && (
        <>
          <span>Planned</span>
          <i className="meter" style={{ flex: plannedMinutes }} />
          <b>{duration(plannedMinutes)}</b>
        </>
      )}
      <span className={planned ? 'planned-label' : undefined}>Logged</span>
      {planned && <i className="meter" style={{ flex: loggedMinutes }} />}
      <span className="day-amount">
        {dayIndex === 0 && countsTwice(day) && <IconLayersIntersect size={15} />}
        <b>{loggedSeconds && !loggedMinutes ? '<1m' : duration(loggedMinutes)}</b>
        {timerExcluded && <small>timer excluded</small>}
      </span>
      {!reviewing && (
        <button
          className="to-report"
          disabled
          style={!planned ? { marginLeft: 'auto' } : undefined}
        >
          View reports
          <IconChevronRight size={14} />
        </button>
      )}
    </div>
  )
}
