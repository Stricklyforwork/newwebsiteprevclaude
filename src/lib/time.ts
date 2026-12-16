/** "3 hours ago", "2 days ago" */
export function timeAgo(iso: string): string {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  const units: Array<[number, string]> = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [30, 'day'],
    [12, 'month'],
  ]
  let v = s
  for (const [n, name] of units) {
    if (v < n) return name === 'second' ? 'just now' : `${v} ${name}${v === 1 ? '' : 's'} ago`
    v = Math.floor(v / n)
  }
  return `${v} year${v === 1 ? '' : 's'} ago`
}
