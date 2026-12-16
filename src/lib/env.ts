const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** Demo mode runs the whole app with sample data and no sign-in. */
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true' || !url || !key

export const SUPABASE_URL = url ?? ''
export const SUPABASE_KEY = key ?? ''
