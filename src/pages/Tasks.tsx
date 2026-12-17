import { TaskList } from '../components/TaskList'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

export function Tasks() {
  const { current } = useWorkspace()
  return (
    <Page>
      <PageHeader title="Tasks" summary="Your team to-do list." />
      <div className="mt-6 max-w-3xl">
        <TaskList workspaceId={current?.id} />
      </div>
    </Page>
  )
}
