const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const dates = [28, 29, 30, 31, 1, 2, 3]
export const weekDates = days.map((name, i) => ({
  name,
  number: dates[i],
  label: i === 0 ? 'Yesterday' : i === 1 ? 'Today' : name,
  date: (i < 4 ? 'Dec ' : 'Jan ') + dates[i],
}))

// A copy can land on occupied time. Keep both blocks reachable.
export function copyLayout(entries, planned = false) {
  const layout = new Map()
  if (!planned && !entries.some(entry => entry.duplicate)) return layout
  const sorted = [...entries].sort((a, b) => a.start - b.start)
  for (let i = 0; i < sorted.length;) {
    const group = []
    let end = sorted[i].start
    do {
      const entry = sorted[i++]
      group.push(entry)
      end = Math.max(end, entry.end ?? 1440)
    } while (i < sorted.length && sorted[i].start < end)
    if (group.length < 2 || (!planned && !group.some(entry => entry.duplicate))) continue
    const columns = []
    for (const entry of group) {
      let col = columns.findIndex(last => last <= entry.start)
      if (col < 0) col = columns.length
      columns[col] = entry.end ?? 1440
      layout.set(entry, col)
    }
    const width = 100 / columns.length
    for (const entry of group) {
      const col = layout.get(entry)
      layout.set(entry, { left: 'calc(' + col * width + '% + 2px)', right: 'calc(' + (columns.length - col - 1) * width + '% + 2px)' })
    }
  }
  return layout
}
