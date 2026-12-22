/**
 * Read-only access for visitors. Plain fetch, so the public site does not download
 * the Supabase library. Database rules return published records only.
 * Also used by scripts/generate-static-pages.mjs at build time.
 */
import { collections, collectionNames, emptyContent } from '../model.js'
import { fromRow } from './rows.js'

const PAGE = 1000

export async function fetchPublished(url, key) {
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
