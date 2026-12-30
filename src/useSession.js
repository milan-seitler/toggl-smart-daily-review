import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import { receive } from './day'
import { newExample } from './scenarios'

// Keep the in-page phone usable when a preview host blocks browser storage.
// Separate tabs can only communicate when the browser permits localStorage.
function demoStorage() {
  try {
    // Some browsers expose localStorage but reject the first write.
    window.localStorage.setItem(themeKey, window.localStorage.getItem(themeKey) || 'light')
    return window.localStorage
  } catch {
    const values = new Map()
    return {
      getItem: key => values.get(key),
      setItem: (key, value) => values.set(key, value),
    }
  }
}

const themeKey = 'toggl-calendar-starter-theme'
const storage = demoStorage()

export function useTheme() {
  const [theme, setTheme] = useState(() => storage.getItem(themeKey) || 'light')
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    storage.setItem(themeKey, theme)
  }, [theme])
  return [theme, setTheme]
}

export function useSession(scenario, reconnect, onChange, setMessage) {
  const key = scenario === 'split' ? 'toggl-calendar-starter' : 'toggl-calendar-' + scenario
  const load = useCallback(() => {
    try {
      return JSON.parse(storage.getItem(key) ?? 'null')
    } catch {
      return null
    }
  }, [key])
  const [state, setState] = useState(() => {
    // Desktop reload starts a demo. Companion tabs and scenario switches rejoin it.
    const current = reconnect && load()
    if (current) return current
    const fresh = newExample(scenario)
    storage.setItem(key, JSON.stringify(fresh))
    return fresh
  })
  const { started, online, revision, received } = state
  const read = () => load() ?? state

  const write = useCallback(next => {
    try {
      storage.setItem(key, JSON.stringify(next))
      setState(next)
      return true
    } catch {
      setMessage('Couldn’t save changes. Please try again.')
      return false
    }
  }, [key, setMessage])

  function incoming(updated) {
    onChange(updated)
    setState(updated)
  }

  // Read the latest revision instead of replaying queued, possibly stale events.
  const sync = useEffectEvent(event => {
    if (event.key !== key || !event.newValue) return
    const latest = load()
    if (!latest) return
    if (latest.started !== started || latest.revision !== revision) incoming(latest)
    else setState(latest)
  })
  useEffect(() => {
    const listen = event => sync(event)
    window.addEventListener('storage', listen)
    return () => window.removeEventListener('storage', listen)
  }, [])

  // Simulate delivery to the phone. A newer edit or reset invalidates this receipt.
  useEffect(() => {
    if (!online || received === revision) return
    const id = setTimeout(() => {
      const latest = load()
      if (latest?.started === started && latest.revision === revision &&
          latest.online && latest.received !== revision) {
        write(receive(latest, revision))
      }
    }, 700)
    return () => clearTimeout(id)
  }, [online, revision, received, started, load, write])

  return { state, read, write, incoming }
}
