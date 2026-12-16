import type { ProjectStatus } from '../lib/database.types'

const styles: Record<ProjectStatus, [string, string, string]> = {
  draft: ['Draft', '#F1F3F4', '#5F6368'],
  in_review: ['In review', '#FEF7E0', '#8A5A00'],
  sent: ['Sent', '#E8F0FE', '#1967D2'],
  negotiating: ['Negotiating', '#F3E8FD', '#7627BB'],
  won: ['Won', '#E6F4EA', '#137333'],
  lost: ['Lost', '#FCE8E6', '#C5221F'],
  archived: ['Archived', '#F1F3F4', '#80868B'],
}

export function StatusBadge({ status }: { status: ProjectStatus }) {
  const [label, bg, fg] = styles[status]
  return (
    <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium" style={{ backgroundColor: bg, color: fg }}>
      {label}
    </span>
  )
}
