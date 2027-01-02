/** Customer reviews: reading the approved ones, and sending a new one with its photos and video. */
import { useCallback, useEffect, useState } from 'react'
import { supabaseUrl, supabaseKey, backendConnected } from '../content/repositories/config.js'
import { send, ShopError } from './shop.js'

export const limits = { photos: 4, videos: 1, seconds: 90 }

const rpc = (name, body) => fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: supabaseKey, 'content-type': 'application/json' }, body: JSON.stringify(body) })

/** '2026-10' as "October 2026". */
export const monthName = (m) => new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`))
/** This month in India and the ones before it, newest first. */
export function pastMonths(count = 36) {
  const [y, m] = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date()).split('-').map(Number)
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 7))
}
/** An eBook or course is bought, a live class is joined. */
export const monthWords = (type) => (type === 'liveClasses' ? { ask: 'When did you join?', show: 'Joined in' } : { ask: 'When did you buy it?', show: 'Purchased in' })

export function useReviews(product) {
  const [data, setData] = useState(null)
  const load = useCallback(async () => {
    if (!backendConnected || !product) return
    try {
      const res = await rpc('reviews_for', { p_product: product })
      if (res.ok) setData(await res.json())
    } catch { /* the page works without them */ }
  }, [product])
  useEffect(() => { setData(null); load() }, [load])
  return data
}

/** Photos and videos live in Google Drive. Approved ones can be viewed by anyone with the link. */
export const drivePhoto = (id, width) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${width}`
export const driveVideo = (id) => `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview`

function upload(url, file, onSent) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest()
    x.open('PUT', url)
    x.setRequestHeader('content-type', file.type)
    x.upload.onprogress = (e) => onSent(e.loaded)
    // 409: this file arrived on an earlier try.
    x.onload = () => (x.status < 300 || x.status === 409 ? resolve() : reject(new ShopError('A photo or video could not be sent. Try again.')))
    x.onerror = x.ontimeout = () => reject(new ShopError('The connection was lost while sending. Try again.'))
    x.send(file)
  })
}

/** Sent when the email is left empty, because the server asks for one. The database stores nothing for it (supabase/review-ratings.sql). */
const NO_EMAIL = 'no-email@review.invalid'
/** Sends the words first, then each file, then says that everything has arrived. */
export async function sendReview({ month, ...review }, files, onProgress) {
  const { done, uploads, full } = await send('review', { ...review, email: review.email || NO_EMAIL, consent: true, media: files.map((f) => ({ mime: f.type, bytes: f.size })) }, { tries: 2 })
  if (done) return {}
  // The month is asked only while it is switched on in the dashboard.
  const kept = !month || await rpc('review_month', { p_review: review.id, p_month: month }).then((r) => r.ok && r.json(), () => false)
  if (!kept) throw new ShopError('The month could not be saved. Check your connection and try again.')
  const total = files.reduce((n, f) => n + f.size, 0) || 1
  let before = 0
  for (const [i, url] of uploads.entries()) {
    await upload(url, files[i], (sent) => onProgress((before + sent) / total))
    before += files[i].size
  }
  await send('review-done', { id: review.id }, { tries: 3 })
  return { full }
}
