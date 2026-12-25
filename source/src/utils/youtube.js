/** Finds the video in any YouTube address: watch, youtu.be, shorts, live or embed. Returns '' for anything else. */
export function youtubeId(link) {
  let url
  try { url = new URL(String(link || '').trim()) } catch { return '' }
  if (url.protocol !== 'https:') return ''
  const host = url.hostname.replace(/^(www|m|music)\./, '')
  const parts = url.pathname.split('/').filter(Boolean)
  const id = host === 'youtu.be' ? parts[0]
    : ['youtube.com', 'youtube-nocookie.com'].includes(host) ? (['shorts', 'live', 'embed'].includes(parts[0]) ? parts[1] : url.searchParams.get('v'))
    : ''
  return /^[\w-]{11}$/.test(id || '') ? id : ''
}
/** YouTube's privacy-enhanced player. */
export const youtubePlayer = (id) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`
