import { useSearchParams } from 'react-router-dom'
import { Segmented } from '../components/ui/Segmented'
import { Orders } from './Orders'
import { Proposals } from './Proposals'

type View = 'proposals' | 'orders'

/** Proposals and orders share one page with a switch at the top. */
export function Deals() {
  const [params, setParams] = useSearchParams()
  const view: View = params.get('view') === 'orders' ? 'orders' : 'proposals'
  const toggle = (
    <Segmented<View>
      label="Show proposals or orders"
      value={view}
      options={[
        ['proposals', 'Proposals'],
        ['orders', 'Orders'],
      ]}
      onChange={(v) => setParams(v === 'orders' ? { view: 'orders' } : {}, { replace: true })}
    />
  )
  return view === 'orders' ? <Orders toggle={toggle} /> : <Proposals toggle={toggle} />
}
