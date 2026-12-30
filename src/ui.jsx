import React from 'react'
import * as Popover from '@radix-ui/react-popover'
import * as Switch from '@radix-ui/react-switch'
import * as Tooltip from '@radix-ui/react-tooltip'
import { IconX, IconCheck, IconClock } from '@tabler/icons-react'
import { at, parseTime } from './day'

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
          onKeyDown={(e) => {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
            const time = parseTime(value)
            if (time === null) return
            e.preventDefault()
            onChange(at((time + (e.shiftKey ? 5 : 1) * (e.key === 'ArrowUp' ? 1 : -1) + 1440) % 1440))
          }}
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
