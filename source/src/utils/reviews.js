/** Customer reviews: reading the approved ones, and sending a new one with its photos and video. */
import { useCallback, useEffect, useState } from 'react'
import { supabaseUrl, supabaseKey, backendConnected } from '../content/repositories/config.js'
import { send, ShopError } from './shop.js'

export const limits = { photos: 4, videos: 1, seconds: 90 }

export function useReviews(product) {
  const [data, setData] = useState(null)
  const load = useCallback(async () => {
    if (!backendConnected || !product) return
    try {
      const res = await fetch(`${supabaseUrl}/rest/v1/rpc/reviews_for`, { method: 'POST', headers: { apikey: supabaseKey, 'content-type': 'application/json' }, body: JSON.stringify({ p_product: product }) })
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

/** Sends the words first, then each file, then says that everything has arrived. */
export async function sendReview(review, files, onProgress) {
  const { done, uploads, full } = await send('review', { ...review, consent: true, media: files.map((f) => ({ mime: f.type, bytes: f.size })) }, { tries: 2 })
  if (done) return {}
  const total = files.reduce((n, f) => n + f.size, 0) || 1
  let before = 0
  for (const [i, url] of uploads.entries()) {
    await upload(url, files[i], (sent) => onProgress((before + sent) / total))
    before += files[i].size
  }
  await send('review-done', { id: review.id }, { tries: 3 })
  return { full }
}
