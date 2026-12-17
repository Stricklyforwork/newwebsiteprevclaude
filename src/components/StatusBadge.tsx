import type { ProjectStatus } from '../lib/database.types'

const styles: Record<ProjectStatus, [string, string, string, string]> = {
  draft: ['Draft', '#F1F3F4', '#3C4043', '✏️'],
  in_review: ['In review', '#FEF7E0', '#7A4D00', '👀'],
  sent: ['Sent', '#D3E3FD', '#0B57D0', '📨'],
  negotiating: ['Negotiating', '#F3E8FD', '#6A1B9A', '🤝'],
  won: ['Won', '#C4EED0', '#0D652D', '🎉'],
  lost: ['Lost', '#FCE8E6', '#B3261E', '✖️'],
  archived: ['Archived', '#F1F3F4', '#5F6368', '📦'],
}

export function StatusBadge({ status }: { status: ProjectStatus }) {
  const [label, bg, fg, emoji] = styles[status]
  return (
    <span className="inline-flex items-center gap-1 rounded-full py-0.5 pr-2.5 pl-1.5 text-xs font-semibold whitespace-nowrap" style={{ backgroundColor: bg, color: fg }}>
      <span aria-hidden className="text-[11px]">{emoji}</span>
      {label}
    </span>
  )
}
