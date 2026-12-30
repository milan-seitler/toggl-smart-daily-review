import React, { useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import {
  IconAlarm,
  IconPencil,
  IconArrowRight,
  IconChevronRight,
  IconCopy,
  IconLayersIntersect,
  IconPlayerPlay,
  IconClockFilled,
  IconCurrencyDollar,
  IconDeviceMobile,
  IconDotsVertical,
  IconFolder,
  IconInfoCircle,
  IconList,
  IconPlayerPlayFilled,
  IconPlus,
  IconSeparatorHorizontal,
  IconSparklesFilled,
  IconTag,
  IconTrash,
  IconX,
} from '@tabler/icons-react'
import { at, clockMinutes, duration, noDescription, parseTime, plansFor, records, weekTime } from './day'
import { propose } from './proposal'
import {
  canDuplicate,
  duplicateEntry,
  canDeleteLog,
  splitLog,
  deleteLogs,
  editLogs,
  logSelection,
  mergeLogs,
  logDraft,
  editPlan,
  planDraft,
  shorten,
} from './logEdits'
import { Close, Menu, Option, Tip } from './ui'

function SelectionActions({ day, ids, apply }) {
  const [field, setField] = useState(null)
  const [value, setValue] = useState('')
  const { logs, error, reason, gap, minutes, start, end } = logSelection(day, ids)
  if (error) return <div className="merge-note">{error}</div>
  const count = ids.length
  const heading = <div className="merge-note">{count} selected · {duration(minutes)}</div>
  if (field) {
    const label = field === 'title' ? 'Rename' : 'Set tag for'
    const text = value.trim()
    return (
      <form className="entry-picker" onSubmit={e => {
        e.preventDefault()
        if (text) apply(editLogs(day, ids, field, text))
      }}>
        {heading}
        <input autoFocus aria-label={field === 'title' ? 'Description' : 'Tag'}
          placeholder={field === 'title' ? 'New description' : 'Tag name'}
          value={value} onChange={e => setValue(e.target.value)} />
        <button className="option" disabled={!text || logs.every(log => log[field] === text)}>
          {label} {count} entries
        </button>
      </form>
    )
  }
  return (
    <>
      {heading}
      {!reason && (
        <button className="option merge-option" onClick={() => apply(mergeLogs(day, ids))}>
          <IconLayersIntersect size={16} />
          {gap ? 'Merge and log ' + duration(gap) + ' extra' : 'Merge entries'}
          {gap > 0 && <small>{duration(end - start)}</small>}
        </button>
      )}
      <button className="option" onClick={() => setField('title')}><IconPencil size={16} /> Rename</button>
      <button className="option" onClick={() => setField('tag')}><IconTag size={16} /> Set tag</button>
      <hr />
      <button className="option delete-option" onClick={() => apply(deleteLogs(day, ids))}>
        <IconTrash size={16} /> Delete
      </button>
    </>
  )
}

export function useLogSelection(day, proposal, view, onChange) {
  const [picked, pick] = useState(null)
  const current = picked && picked.proposal === proposal && picked.day === day ? picked : null
  React.useEffect(() => {
    if (!picked) return
    const clear = e => {
      if (!e.target.closest('[data-log-id], [role="dialog"]')) pick(null)
    }
    const escape = e => {
      if (e.key === 'Escape' && !picked.anchor) {
        if (picked.shift) e.preventDefault()
        pick(null)
      }
    }
    document.addEventListener('pointerdown', clear, true)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', clear, true)
      document.removeEventListener('keydown', escape, true)
    }
  }, [picked])
  const ids = current?.ids ?? []
  const selected = id => ids.includes(id)
  function select(e, id) {
    if (!e.shiftKey) {
      pick({ ids: [id], day, proposal })
      return false
    }
    e.preventDefault()
    const next = selected(id) ? ids.filter(item => item !== id) : [...ids, id]
    const anchor = next.length > 1 ? { current: e.currentTarget } : null
    pick(next.length ? { ids: next, day, proposal, shift: true, anchor } : null)
    return true
  }
  const menu = current?.anchor && (
    <Popover.Root key={ids.join(',')} open onOpenChange={open => !open && pick(null)}>
      <Popover.Anchor virtualRef={current.anchor} />
      <Popover.Portal>
        <Popover.Content className="pop entry-menu merge-menu" aria-label="Selected time logs"
          side={current.anchor.current.closest('.timeline-row') ? 'left' : 'right'}
          align="start" sideOffset={6} collisionPadding={12} hideWhenDetached
          onOpenAutoFocus={e => e.preventDefault()}
          onCloseAutoFocus={e => e.preventDefault()}
          onInteractOutside={e => {
            if (e.target.closest('[data-log-id]')) e.preventDefault()
          }}>
          <SelectionActions day={view} ids={ids} apply={result => { pick(null); onChange(result) }} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
  return { select, selected, menu, multiple: ids.length > 1 }
}

function Play({ onClick }) {
  return (
    <Tip label="Start logging time">
      <button type="button" className="entry-play" aria-label="Start logging time" onClick={onClick}>
        <IconPlayerPlayFilled size={16} />
      </button>
    </Tip>
  )
}

function OverlapActions({ entry, other, day, revise, quick }) {
  const overlap = Math.min(entry.end, other.end) - Math.max(entry.start, other.start)
  const merge = propose(day).values.overlap
  const logs = entry.id === 'second' ? [other, entry] : [entry, other]
  return (
    <>
      <div className="entry-menu-heading">
        <IconLayersIntersect size={16} /> Remove {duration(overlap)} overlap
      </div>
      {merge?.merge && (
        <Option onClick={() => revise('overlap', merge)}>
          <span>Merge entries</span>
          <span className="entry-suggested">
            <IconSparklesFilled size={12} aria-hidden="true" /> Suggested
          </span>
          <small>{duration(logs[1].end - logs[0].start)}</small>
        </Option>
      )}
      {logs.map(({ id, title }) => {
        const change = shorten(day, id)
        const target = quick ? (id === 'first' ? 'first log' : 'second log')
          : id === entry.id ? 'this time log' : '“' + (title || noDescription) + '”'
        return (
          <Option key={id} onClick={() => revise('overlap', change)}>
            <span className="grow">Shorten {target}</span>
            <small>{id === 'first' ? 'ends ' : 'starts '}{weekTime(change.cut)}</small>
          </Option>
        )
      })}
    </>
  )
}

export function Actions({ entry, day, review, index, other, log, start, close, revise, detail }) {
  const planned = !entry.key
  const canRemove = entry.key === 'gap' && !entry.uid && review.proposal?.selected.gap
  const canDelete = canDeleteLog(entry)
  const split = canDelete ? splitLog(day, entry) : null
  function commit(result) {
    close()
    review.changeLogs(result)
  }
  return (
    <>
      {!detail && <>
        <button type="button" className="option ai-option">
          <IconSparklesFilled size={14} /> Ask Toggl AI
          <IconChevronRight className="push" size={16} />
        </button>
        <hr />
      </>}
      {start && (
        <Option onClick={start}>
          <IconPlayerPlay size={16} /> Start logging time
        </Option>
      )}
      {planned && (log ? (
        <Option onClick={log}>
          <IconAlarm size={16} /> Create logged time
        </Option>
      ) : (
        <button className="option" disabled>
          <IconAlarm size={16} /> Create logged time
        </button>
      ))}
      {canDuplicate(entry) && (
        <button type="button" className="option" onClick={() => commit(duplicateEntry(day, entry))}>
          <IconCopy size={16} /> Duplicate
        </button>
      )}
      {split?.changes && (
        <button type="button" className="option" onClick={() => commit(split)}>
          <IconSeparatorHorizontal size={16} /> Split
        </button>
      )}
      {other && (
        <>
          <hr />
          <OverlapActions {...{ entry, other, day, revise }} />
        </>
      )}
      {(canDelete || planned) && <>
        <hr />
        <button type="button" className="option delete-option" onClick={() => {
          if (planned) return commit({ changes: { plans: plansFor(day).filter(p => p !== entry) }, notice: 'Planned time deleted' })
          if (!canRemove) return commit(deleteLogs(day, [entry.id]))
          close()
          review.removePart(index)
        }}>
          <IconTrash size={16} /> Delete
        </button>
      </>}
    </>
  )
}

function EntryField({ label, value, onChange, trigger, onTask }) {
  const [text, setText] = useState(value || '')
  const placeholder = onTask
    ? 'Search by project, task, or client'
    : label === 'Tag'
      ? 'Find tag…'
      : 'Task name'
  return (
    <Menu label={label} trigger={trigger} className="entry-picker" align="start">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
        }}
      >
        <input
          aria-label={label + ' name'}
          placeholder={placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Option onClick={() => onChange(text.trim())}>
          {text.trim() ? (
            <>
              <IconPlus size={16} />
              {value ? 'Update ' : 'Add '}
              {label.toLowerCase()}
            </>
          ) : (
            'No ' + label.toLowerCase()
          )}
        </Option>
        {onTask && text.trim() && (
          <Option
            onClick={() => {
              onTask(text.trim())
              setText(value)
            }}
          >
            <IconList size={16} />
            Create task
          </Option>
        )}
        {value && (
          <Option
            onClick={() => {
              setText('')
              onChange('')
            }}
          >
            Remove {label.toLowerCase()}
          </Option>
        )}
      </form>
    </Menu>
  )
}

function durationMinutes(text) {
  const match = /^(?:(\d+)h\s*)?(?:(\d+)m?)?$/i.exec(text.trim())
  return match ? Number(match[1] || 0) * 60 + Number(match[2] || 0) : parseTime(text)
}

export function OriginalDetails({ entry, label, planned, now }) {
  const running = entry.end === null
  const type = planned ? 'Planned' : running ? 'Running' : 'Logged'
  const project = [entry.project, entry.task].filter(Boolean).join(' / ')
  return (
    <Popover.Root>
      <Popover.Trigger className="entry-hit" aria-label={'Original ' + type + ' · ' + label} />
      <Popover.Portal>
        <Popover.Content className="pop entry-details" aria-label={'Original ' + type.toLowerCase() + ' entry'}
          side="right" align="start" sideOffset={8} collisionPadding={12} hideWhenDetached>
          <div className="entry-form original-details">
            <div className="entry-heading">
              <strong>Original · {type}</strong>
              <Popover.Close className="icon" aria-label="Close"><IconX size={17} /></Popover.Close>
            </div>
            <div className="entry-description">{entry.title || noDescription}</div>
            {project && <div className="entry-chips"><IconFolder size={16} />{project}</div>}
            {entry.tag && <div className="entry-chips"><IconTag size={16} />{entry.tag}</div>}
            <div className="entry-timing" data-overnight={entry.end >= 1440}>
              <span>Mon, Dec 28</span>
              <div>
                {weekTime(entry.start)} <IconArrowRight size={16} />
                {running ? 'Running' : weekTime(entry.end)}
                {entry.end >= 1440 && <sup>+1</sup>}
              </div>
              <div><IconClockFilled size={16} />{duration((entry.end ?? now) - entry.start)}</div>
            </div>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

export function EntryDetails({ entry, day, now, note, close, start, revise, review, index, other, log }) {
  const planned = !entry.key
  const mobileEnd = review?.proposal?.mobileEnds?.[entry.uid ?? entry.id]
  const running = entry.end === null
  const [title, setTitle] = useState(entry.title ?? '')
  const [project, setProject] = useState(entry.project || '')
  const [task, setTask] = useState(entry.task || '')
  const [tag, setTag] = useState(entry.tag || '')
  const [from, setFrom] = useState(weekTime(entry.start))
  const [to, setTo] = useState(running ? '' : weekTime(entry.end))
  const [amount, setAmount] = useState(null)
  const begin = clockMinutes(from)
  const finish = clockMinutes(to)
  const overnight =
    entry.key === 'call' && finish !== null && finish < begin && (entry.end >= 1440 || finish < 720)
  const end =
    amount !== null
      ? begin + durationMinutes(amount)
      : finish === null
        ? null
        : finish + (overnight || (planned && finish === 0 && begin > 0) ? 1440 : 0)
  const fields = { title: title.trim(), start: begin, end, project, task, tag }
  const dirty = Object.entries(fields).some(
    ([key, value]) => value !== (key === 'end' ? entry.end : (entry[key] ?? '')),
  )
  const invalid = begin === null || end === null || end <= begin || end >= (planned ? 1441 : 2880)
  const draft = invalid
    ? { error: 'Enter a start and a later end time.' }
    : planned
      ? dirty ? { value: editPlan(day, entry, fields) } : planDraft(day, entry)
      : logDraft(day, entry, fields, now)
  const repeated =
    !planned && title && records(day).filter((log) => log.id !== entry.id && log.title === title).length
  function submit(e) {
    e.preventDefault()
    if (draft.error || !draft.value || (!planned && !dirty)) return
    revise(entry.key || (dirty ? 'plans' : 'gap'), draft.value)
  }
  const select = (e) => e.target.select()
  return (
    <form className="entry-form" onSubmit={submit}>
      <div className="entry-heading">
        <strong>{planned ? 'Planned' : running ? 'Running' : 'Logged'}</strong>
        {start && <Play onClick={() => start(title)} />}
        <IconSparklesFilled className="entry-ai" size={18} role="img" aria-label="Toggl AI" aria-hidden={false} />
        <EntryField
          key={task}
          label="Task"
          value={task}
          onChange={setTask}
          trigger={
            <button type="button" className="icon" aria-label={task ? 'Task details' : 'Create task'}>
              <IconList size={20} />
            </button>
          }
        />
        {(planned || canDeleteLog(entry)) && <Menu
          label="More options"
          className="entry-menu detail-menu"
          trigger={
            <button type="button" className="icon" aria-label="More options">
              <IconDotsVertical size={18} />
            </button>
          }
        >
          <Actions detail {...{ entry, day, review, index, other, log, close, revise }} />
        </Menu>}
        <Close onClick={close} />
      </div>
      <input
        className="entry-description"
        aria-label="Description"
        placeholder="Add description"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <div className="entry-chips">
        <div className={'entry-project' + (project || task ? ' assigned' : '')}>
          <EntryField
            label="Project"
            value={project}
            onChange={setProject}
            onTask={setTask}
            trigger={
              <button type="button" aria-label="Project or task">
                {project || task ? <IconFolder size={18} /> : <IconPlus size={16} />}
                <span>{project || (task ? 'No project' : 'Project or task')}</span>
              </button>
            }
          />
          {task && (
            <button type="button" aria-label="Remove task" onClick={() => setTask('')}>
              <span>{task}</span>
              <IconX size={15} />
            </button>
          )}
        </div>
        <EntryField
          label="Tag"
          value={tag}
          onChange={setTag}
          trigger={
            <button type="button" aria-label="Tags">
              <IconTag size={18} />
              <span>{tag || 'Tags'}</span>
            </button>
          }
        />
        <button type="button" disabled aria-label="Non-billable" title="No billing rate set">
          <IconCurrencyDollar size={18} />
        </button>
      </div>
      <div className="entry-timing" data-overnight={end >= 1440}>
        <span>{day.dateLabel ?? 'Mon, Dec 28'}</span>
        <div>
          <input
            aria-label="Start time"
            value={from}
            onFocus={select}
            onChange={(e) => setFrom(e.target.value)}
            onBlur={() => begin !== null && setFrom(weekTime(begin))}
          />
          <IconArrowRight size={16} />
          <input
            aria-label="End time"
            value={to}
            placeholder={running ? 'Running' : undefined}
            onFocus={select}
            onChange={(e) => {
              setAmount(null)
              setTo(e.target.value)
            }}
            onBlur={() => finish !== null && setTo(weekTime(finish))}
          />
          {end >= 1440 && <sup>+1</sup>}
        </div>
        <div>
          <IconClockFilled size={16} />
          <input
            aria-label="Duration"
            onFocus={select}
            value={amount ?? (invalid ? '–' : duration(end - begin))}
            onChange={(e) => setAmount(e.target.value)}
            onBlur={() => {
              if (amount === null || invalid || draft.error) return
              setTo(weekTime(end))
              setAmount(null)
            }}
          />
        </div>
      </div>
      {note && !dirty && <small>{note}</small>}
      {repeated > 0 && (
        <div className="entry-repeat">
          Logged {repeated} more {repeated === 1 ? 'time' : 'times'} on this day
          <Tip label="Other time entries have the same description.">
            <IconInfoCircle size={14} />
          </Tip>
        </div>
      )}
      {!planned && mobileEnd != null && mobileEnd !== end && (
        <MobileTimeNotice {...{ entry, day, review, now }} end={mobileEnd}
          apply={dirty ? () => { setAmount(null); setTo(weekTime(mobileEnd)) } : revise} />
      )}
      {(planned || dirty) && (
        <footer>
          <small role="status">
            {draft.error ||
              (planned && !dirty ? (draft.minutes ? duration(draft.minutes) + ' untracked' : 'Already logged') : '')}
          </small>
          <button className="outline" type="submit" disabled={!draft.value || !!draft.error}>
            {planned && !dirty ? 'Log time' : 'Done'}
          </button>
        </footer>
      )}
    </form>
  )
}

export function menuAnchor(e, beside = false) {
  const anchor = e.currentTarget
  if (!e.clientX) return { current: anchor }
  const box = anchor.getBoundingClientRect()
  const x = e.clientX - box.left
  const y = e.clientY - box.top
  return {
    current: {
      contextElement: anchor,
      getBoundingClientRect() {
        const rect = anchor.getBoundingClientRect()
        return new DOMRect(beside ? rect.left : rect.left + x, rect.top + y, beside ? rect.width : 1, 1)
      },
    },
  }
}

export function MobileTimeNotice({ entry, end, day, review, now, apply = review.drop }) {
  const time = at(end) + (end >= 1440 ? ' +1' : '')
  function useMobileTime() {
    const { error, value } = logDraft(day, entry, { start: entry.start, end }, now)
    if (error) return review.changeLogs({ error })
    apply(entry.key, value)
  }
  return (
    <small className="mobile-time-notice" role="status">
      <span><IconDeviceMobile size={14} aria-hidden="true" />Mobile end time <b>{time}</b></span>
      <button type="button" onClick={useMobileTime} aria-label={'Use mobile time ' + time + ' for ' + (entry.title || noDescription)}>
        Use mobile time
      </button>
    </small>
  )
}

export function EntryBox({
  entry,
  day,
  review,
  now,
  className,
  style,
  onPointerDown,
  grips,
  note,
  overlapZone,
  index,
  both,
  label,
  children,
}) {
  const [popup, setPopup] = useState(null)
  const hoverTimer = React.useRef(null)
  function cancelHover() {
    clearTimeout(hoverTimer.current)
    hoverTimer.current = null
  }
  React.useEffect(() => cancelHover, [])
  function close() {
    cancelHover()
    setPopup(null)
  }
  function hover(e) {
    if (e.shiftKey || review.pair.multiple || e.buttons || e.pointerType === 'touch' || (popup && !popup.quick)) return
    const { top, bottom, left, right } = overlapZone.current.getBoundingClientRect()
    if (e.clientY < top || e.clientY >= bottom || e.clientX < left || e.clientX >= right) return leave()
    if (popup?.quick) return cancelHover()
    if (hoverTimer.current !== null) return
    hoverTimer.current = setTimeout(() => {
      hoverTimer.current = null
      setPopup({ anchor: overlapZone, side: 'right', quick: true })
    }, 200)
  }
  function leave() {
    if (!popup?.quick) return cancelHover()
    if (hoverTimer.current === null) hoverTimer.current = setTimeout(close, 180)
  }
  const planned = !entry.key
  const other = both && records(day).find((log) => log.key === 'overlap' && log.id !== entry.id)
  const plan = planned && popup && planDraft(day, entry).value
  const start = entry.end === null || !!review.proposal ? null : (title = entry.title) => {
    close()
    review.start(title)
  }
  function revise(key, value) {
    close()
    review.drop(key, value)
  }
  const actionProps = { entry, day, review, index, other, close, revise, log: plan && (() => revise('gap', plan)) }
  function show(e, menu) {
    cancelHover()
    e.preventDefault()
    const box = e.currentTarget.getBoundingClientRect()
    const anchor = menu || entry.end > 1440 ? menuAnchor(e, true) : { current: e.currentTarget }
    const side = !menu && (box.right + 408 > window.innerWidth && box.left < 408) ? 'bottom' : 'right'
    setPopup({ anchor, side, menu })
  }
  const target = (
    <button
      className="entry-hit"
      aria-label={(planned ? 'Planned ' : 'Logged ') + label}
      aria-haspopup="dialog"
      aria-expanded={!!popup}
      onPointerMove={other ? hover : undefined}
      onPointerLeave={other ? leave : undefined}
      onPointerDown={e => { if (!e.shiftKey) onPointerDown?.(e) }}
      data-log-id={planned ? undefined : entry.id}
      data-picked={!planned && review.pair.selected(entry.id)}
      onClick={e => {
        if (!planned && review.pair.select(e, entry.id)) return
        show(e, false)
      }}
    >
      {grips}
    </button>
  )
  return (
    <div
      className={className + ' entry-box'}
      style={style}
      data-open={!!popup && !popup.quick}
      onContextMenu={e => {
        if (e.currentTarget.contains(e.target)) show(e, planned || canDeleteLog(entry))
      }}
      onPointerDownCapture={cancelHover}
    >
      {children}
      {target}
      {start && <Play onClick={() => start()} />}
      {popup && (!popup.quick || other) && (
        <Popover.Root key={popup.quick ? "overlap" : "entry"} open onOpenChange={(visible) => !visible && close()}>
          <Popover.Anchor virtualRef={popup.anchor} />
          <Popover.Portal>
            <Popover.Content
              side={popup.side}
              align={popup.quick ? 'center' : 'start'}
              sideOffset={8}
              onPointerEnter={popup.quick ? cancelHover : undefined}
              onPointerLeave={popup.quick ? leave : undefined}
              collisionPadding={12}
              hideWhenDetached
              className={popup.quick || popup.menu ? 'pop entry-menu' : 'pop entry-details'}
              aria-label={popup.quick ? 'Resolve overlap' : popup.menu ? 'Entry options' : planned ? 'Planned entry' : 'Logged entry'}
              onOpenAutoFocus={(e) => {
                e.preventDefault()
                if (!popup.quick) e.currentTarget.focus({ preventScroll: true })
              }}
              onCloseAutoFocus={(e) => e.preventDefault()}
              onEscapeKeyDown={() => popup.anchor.current.focus?.({ preventScroll: true })}
            >
              {popup.quick ? (
                <OverlapActions {...{ entry, other, day, revise }} quick />
              ) : popup.menu ? (
                <Actions {...actionProps} start={start && (() => start())} />
              ) : (
                <EntryDetails {...actionProps} now={now} note={note} start={start} />
              )}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
    </div>
  )
}
