/**
 * WHICH STORAGE IS IN USE
 * With both VITE_SUPABASE_ values set, the site uses the real backend.
 * Without them it shows the starter catalogue. The browser-only demo dashboard is then
 * available while developing, or where VITE_ADMIN_DEMO is "true".
 * The publishable key is meant to be public. Access is decided by the database rules.
 */
const env = import.meta.env
export const supabaseUrl = (env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
export const supabaseKey = env.VITE_SUPABASE_PUBLISHABLE_KEY || ''

if (/^sb_secret_/.test(supabaseKey)) throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY contains a secret key. Use the publishable key, and replace the exposed secret in Supabase.')

export const backendConnected = Boolean(supabaseUrl && supabaseKey)
export const demoAllowed = !backendConnected && (env.DEV || env.VITE_ADMIN_DEMO === 'true')
/** 'backend', 'demo' or 'none' */
export const mode = backendConnected ? 'backend' : demoAllowed ? 'demo' : 'none'
