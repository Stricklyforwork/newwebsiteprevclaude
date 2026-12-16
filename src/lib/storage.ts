/** localStorage that never throws (private mode, sandboxed frames). */
export function readPref<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`nwp:${key}`)
    return raw == null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

export function writePref(key: string, value: unknown) {
  try {
    localStorage.setItem(`nwp:${key}`, JSON.stringify(value))
  } catch {
    /* ignore */
  }
}
