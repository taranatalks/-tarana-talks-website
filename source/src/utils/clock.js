/**
 * The time everyone shares. Offers end at one moment set in the dashboard, and the countdown
 * follows the server's clock, so a phone with the wrong time still shows the right one.
 */
import { useEffect, useState } from 'react'
import { now, setOffset } from './time.js'
import { supabaseKey, supabaseUrl, backendConnected } from '../content/repositories/config.js'

let asked

export function syncClock() {
  asked ??= !backendConnected ? Promise.resolve() : (async () => {
    const before = Date.now()
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/server_now`, { method: 'POST', headers: { apikey: supabaseKey, 'content-type': 'application/json' }, body: '{}' })
    if (res.ok) setOffset(Date.parse(await res.json()) - (before + Date.now()) / 2)
  })().catch(() => { asked = undefined })
  return asked
}

/** Redraws once a second while `on`. All countdowns share one timer. */
const listeners = new Set()
let timer
export function useSecond(on = true) {
  const [, redraw] = useState(0)
  useEffect(() => {
    if (!on) return
    const tick = () => redraw((n) => n + 1)
    listeners.add(tick)
    timer ??= setInterval(() => listeners.forEach((f) => f()), 1000)
    return () => { listeners.delete(tick); if (!listeners.size) { clearInterval(timer); timer = undefined } }
  }, [on])
  return now()
}
