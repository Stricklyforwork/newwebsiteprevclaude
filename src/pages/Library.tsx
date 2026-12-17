import { FormInput, Image } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Segmented } from '../components/ui/Segmented'
import { Page, PageHeader } from '../layout/PageHeader'
import { SavedLibrary } from './SavedLibrary'

type View = 'forms' | 'files'

const formsConfig = {
  kind: 'form' as const, title: 'Library', summary: 'Forms, embeds and files you reuse across projects.', noun: 'form', icon: FormInput, tone: '#4285F4',
  categories: ['forms', 'embeds', 'feedback', 'communication'],
  emptyBody: 'Build a contact form, a multi-step form, a calendar or an embed once. Then drop it into any preview from the Studio.',
}

/** Forms and embeds plus files, in one place. */
export function LibraryPage() {
  const [params, setParams] = useSearchParams()
  const view: View = params.get('view') === 'files' ? 'files' : 'forms'
  const toggle = (
    <Segmented<View>
      label="Show forms or files"
      value={view}
      options={[
        ['forms', 'Forms & embeds'],
        ['files', 'Files'],
      ]}
      onChange={(v) => setParams(v === 'files' ? { view: 'files' } : {}, { replace: true })}
    />
  )
  if (view === 'forms') return <SavedLibrary key="form" config={formsConfig} toggle={toggle} />
  return (
    <Page>
      <PageHeader title="Library" summary="Forms, embeds and files you reuse across projects." />
      <div className="mt-4">{toggle}</div>
      <Card className="mt-6">
        <EmptyState icon={Image} tone="#34A853" title="Files are next" body="Logos, photos, videos and documents you upload once and reuse in any project. This part ships in a later build." />
      </Card>
    </Page>
  )
}
