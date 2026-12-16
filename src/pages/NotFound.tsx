import { Compass } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'

export function NotFound() {
  const navigate = useNavigate()
  return (
    <EmptyState
      icon={Compass}
      title="Page not found"
      body="That page does not exist or has moved."
      actions={<Button onClick={() => navigate('/dashboard')}>Go to dashboard</Button>}
    />
  )
}
