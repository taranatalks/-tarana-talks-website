/**
 * Read-only access for visitors. Plain fetch, so the public site does not download
 * the Supabase library. Database rules return published records only.
 * Also used by scripts/generate-static-pages.mjs at build time.
 */
import { collections, collectionNames, emptyContent } from '../model.js'
import { addLanguages, fromRow } from './rows.js'

const PAGE = 1000

/** Everything in one request (supabase/catalogue.sql). Null when the database does not have it. */
async function together(url, key) {
  try {
    const res = await fetch(`${url}/rest/v1/rpc/catalogue`, { headers: { apikey: key } })
    const all = res.ok && await res.json()
    if (!all || !collectionNames.every((n) => n === 'combos' || Array.isArray(all[collections[n].table]))) return null
    const content = Object.fromEntries(collectionNames.map((n) => [n, (all[collections[n].table] || []).map((r) => fromRow(n, r, url))]))
    addLanguages(content, all.languages)
    content.ratings = all.ratings || {}
    return content
  } catch { return null }
}

export async function fetchPublished(url, key) {
  const all = await together(url, key)
  if (all) return { ...emptyContent(), ...all }
  const load = async (name) => {
    const rows = []
    for (let offset = 0; ; offset += PAGE) {
      const res = await fetch(`${url}/rest/v1/${collections[name].table}?select=*&order=id&limit=${PAGE}&offset=${offset}`, { headers: { apikey: key } })
      if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`)
      const page = await res.json()
      rows.push(...page)
      if (page.length < PAGE) break
    }
    return rows.map((r) => fromRow(name, r, url))
  }
  const content = emptyContent()
  await Promise.all(collectionNames.map(async (name) => { content[name] = await load(name) }))
  return content
}
