import { Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import type { NavItem } from '../layout/nav'
import { Page, PageHeader } from '../layout/PageHeader'

/** Placeholder page for a navigation section that will be built in a later phase. */
export function SectionPage({ item }: { item: NavItem }) {
  const navigate = useNavigate()
  const action = item.empty.action
  const goesToNew = action === 'New preview'
  return (
    <Page>
      <PageHeader
        title={item.label}
        summary={item.summary}
        actions={
          action && (
            <Button onClick={() => goesToNew && navigate('/new')} disabled={!goesToNew} title={goesToNew ? undefined : 'Coming soon'}>
              <Plus size={18} /> {action}
            </Button>
          )
        }
      />
      <Card className="mt-6">
        <EmptyState
          icon={item.icon}
          tone={item.tone}
          title={item.empty.title}
          body={item.empty.body}
          actions={<span className="rounded-full bg-app px-3 py-1 text-xs font-medium text-ink-2">Coming in a later build</span>}
        />
      </Card>
    </Page>
  )
}
