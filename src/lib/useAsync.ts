import { useCallback, useEffect, useState } from 'react'

/** Load data on mount and whenever deps change. data is null while loading,
 * unless keep is set: then the last result stays on screen while it refreshes (for polling). */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[], opts?: { keep?: boolean }) {
  const keep = !!opts?.keep
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps)

  useEffect(() => {
    let live = true
    if (!keep) {
      setData(null)
      setError(null)
    }
    run()
      .then((d) => live && setData(d))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : 'Something went wrong'))
    return () => {
      live = false
    }
  }, [run, tick, keep])

  return { data, error, setData, reload: () => setTick((t) => t + 1) }
}
