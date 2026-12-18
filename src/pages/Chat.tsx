import { ChatInbox } from '../chat/ChatInbox'
import { Page, PageHeader } from '../layout/PageHeader'

/** Live chat with customers on every preview link, across all brands. */
export function ChatPage() {
  return (
    <Page>
      <PageHeader title="Chat" summary="Talk with customers while they look at their website. They see the Chat option only while someone on your team is available." />
      <ChatInbox className="mt-6" />
    </Page>
  )
}
