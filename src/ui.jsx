import React from 'react'
import * as Popover from '@radix-ui/react-popover'
import * as Switch from '@radix-ui/react-switch'
import * as Tooltip from '@radix-ui/react-tooltip'
import {
  IconX,
  IconCheck,
  IconDeviceMobile,
  IconWifiOff,
  IconClock,
  IconCurrencyDollar,
} from '@tabler/icons-react'
import { Arc } from 'loading-dev'
import { at, parseTime, duration, totals } from './day'

export function Tip({ label, children }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="tip" sideOffset={6}>
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
export function IconButton({ icon: Icon, label, size = 17, className = '', ...rest }) {
  return (
    <Tip label={label}>
      <button type="button" className={'icon ' + className} aria-label={label} {...rest}>
        <Icon size={size} />
      </button>
    </Tip>
  )
}
export const Close = ({ onClick, label = 'Close' }) => (
  <IconButton label={label} icon={IconX} onClick={onClick} />
)
export function Menu({ label, trigger, children, align = 'end', className = '' }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label={label}
          align={align}
          sideOffset={6}
          collisionPadding={10}
          className={'pop ' + className}
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
export function Option({ children, selected, onClick }) {
  return (
    <Popover.Close asChild>
      <button className={'option ' + (selected ? 'chosen' : '')} onClick={onClick}>
        {children}
        {selected && <IconCheck className="push" size={16} />}
      </button>
    </Popover.Close>
  )
}
export function Toggle({ label, checked, onChange }) {
  return (
    <Switch.Root className="switch" aria-label={label} checked={checked} onCheckedChange={onChange}>
      <Switch.Thumb />
    </Switch.Root>
  )
}
export function Billable({ value, onChange, label = 'Billable' }) {
  return (
    <label className="bill">
      <IconCurrencyDollar size={15} />
      {label}
      <Toggle label={label} checked={value} onChange={onChange} />
    </label>
  )
}
export function ClockField({ label, value, onChange, invalid = false, placeholder = 'hh:mm' }) {
  return (
    <label className="clock-field">
      {label}
      <span>
        <IconClock size={16} />
        <input
          autoComplete="off"
          type="text"
          inputMode="text"
          maxLength={5}
          placeholder={placeholder}
          value={value}
          aria-label={label}
          aria-invalid={invalid}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => {
            const time = parseTime(value)
            if (time !== null) onChange(at(time))
          }}
        />
      </span>
    </label>
  )
}
export function Status({ state, onClick, full = false }) {
  const waiting = state.received !== state.revision
  const label = !state.online
    ? waiting
      ? 'Waiting for iPhone'
      : 'iPhone offline'
    : waiting
      ? 'Syncing…'
      : state.revision
        ? 'Synced to iPhone'
        : 'iPhone'
  return (
    <button
      className={'status ' + (!state.online ? 'warn' : '') + (full ? ' full' : '')}
      onClick={onClick}
      aria-label={label}
    >
      {!state.online ? (
        <IconWifiOff size={16} />
      ) : waiting ? (
        <Arc size={15} />
      ) : (
        <IconDeviceMobile size={16} />
      )}
      <span aria-live="polite">{label}</span>
      {state.online && !waiting && state.revision > 0 && <IconCheck size={14} className="success" />}
    </button>
  )
}
export function Amounts({ day, preview = false }) {
  const { logged, billable } = totals(day)
  return (
    <div className="amounts" aria-live="polite">
      <span>
        {preview ? 'After saving' : 'Logged'}
        <b>{duration(logged)}</b>
      </span>
      <span>
        Billable<b>{duration(billable)}</b>
      </span>
    </div>
  )
}
