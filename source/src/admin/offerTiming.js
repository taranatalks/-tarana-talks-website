import { offerRound } from '../content/resolve.js'
import { now } from '../utils/time.js'

/**
 * The dashboard asks only for hours: how long an offer runs and how long it rests. The start and
 * end that the website and the checkout use are worked out here when the product is saved.
 */
const HOUR = 36e5
const at = (iso) => (iso ? Date.parse(iso) : null)

/** The length shown in the form. 0 means no time limit. New offers begin with 1 hour. */
export function offerHours(r) {
  if (r.offerHours !== undefined) return r.offerHours
  const start = at(r.offerStartsAt), end = at(r.offerEndsAt)
  if (end) return Math.max(1, Math.round((end - (start ?? now())) / HOUR))
  return start ? 0 : 1
}
export const loops = (r) => Boolean(r.offerLoop) && offerHours(r) !== 0
/** Looping without a break: the price never goes back, so it is simply an offer that stays on. */
export const alwaysOn = (r) => loops(r) && Number(r.offerGap ?? 24) === 0

/** A running timer is left alone unless the length changes, so saving other details never restarts it. */
export function withTiming(record, before) {
  const { offerHours: typed, offerState: asked, ...r } = record
  if (!r.offerOn) return r
  const hours = Number(offerHours(record))
  r.offerLoop = loops(record)
  r.offerGap = Number(r.offerGap ?? 24)
  const was = before?.offerOn ? before : null
  const round = was && offerRound(was)
  const rhythm = was && (Boolean(was.offerLoop) !== r.offerLoop || Number(was.offerGap ?? 24) !== r.offerGap)
  const fresh = !was || asked === 'start' || (!r.offerStartsAt && !r.offerEndsAt) || (typed !== undefined && Number(typed) !== offerHours(was)) ||
    (r.status === 'published' && before.status !== 'published') || (rhythm && !round.running)
  if (fresh) {
    r.offerStartsAt = new Date(now()).toISOString()
    r.offerEndsAt = hours ? new Date(now() + hours * HOUR).toISOString() : null
  } else if (rhythm && round.end && !(was.offerLoop && Number(was.offerGap) === 0)) {
    r.offerStartsAt = new Date(round.start ?? now()).toISOString()
    r.offerEndsAt = new Date(round.end).toISOString()
  } else if (rhythm && was.offerLoop) {
    // Coming from "never", there was no countdown to keep. The first round starts now.
    r.offerStartsAt = new Date(now()).toISOString()
    r.offerEndsAt = new Date(now() + hours * HOUR).toISOString()
  }
  return r
}
