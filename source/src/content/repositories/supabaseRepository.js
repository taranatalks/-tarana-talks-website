/**
 * REAL BACKEND (Supabase): database, sign-in and image storage.
 * Loaded only with the dashboard. Every read and write here is checked by the row level
 * security rules in supabase/schema.sql, whatever this code or a visitor's browser does.
 */
import { createClient } from '@supabase/supabase-js'
import { collections, collectionNames, emptyContent, newId } from '../model.js'
import { addLanguages, fromRow, toRow } from './rows.js'
import { supabaseUrl, supabaseKey } from './config.js'
import { session } from './session.js'
import { asset } from '../../utils/links.js'

/** Every request carries the token of the open sign-in. See session.js. */
export const client = createClient(supabaseUrl, supabaseKey, { accessToken: session.token })
export { session }
const PAGE = 1000
const extension = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' }

export function explain(error) {
  const text = error.message || ''
  if (error.code === 'P0400') return text
  if (error.code === '23505' && /reference/.test(text)) return 'This UPI reference is already recorded.'
  if (error.code === '23505') return 'That URL slug is already used. Choose a different one.'
  if (error.code === '23503') return 'Something else still uses this item, so it was not deleted.'
  if (error.code === '42501' || /row-level security/i.test(text)) return 'Your account is not allowed to make this change. Sign in again.'
  if (/session has ended/.test(text)) return 'Your session has ended. Sign in again.'
  if (/fetch|network/i.test(text)) return 'The server could not be reached. Check your connection and try again.'
  return text || 'The change was not saved. Try again.'
}
const check = ({ data, error }) => {
  if (error) throw new Error(explain(error))
  return data
}

export const supabaseRepository = {
  persistent: async () => true,

  async loadAll() {
    const content = emptyContent()
    const [languages] = await Promise.all([client.rpc('ebook_languages'), ...collectionNames.map(async (name) => {
      for (let from = 0; ; from += PAGE) {
        const rows = check(await client.from(collections[name].table).select('*').order('id').range(from, from + PAGE - 1))
        content[name].push(...rows.map((r) => fromRow(name, r, supabaseUrl)))
        if (rows.length < PAGE) break
      }
    })])
    addLanguages(content, languages.data)
    return content
  },

  async save(collection, record) {
    const row = toRow(collection, { ...record, id: record.id || newId() })
    return fromRow(collection, check(await client.from(collections[collection].table).upsert(row).select().single()), supabaseUrl)
  },

  async remove(collection, id) {
    const rows = check(await client.from(collections[collection].table).delete().eq('id', id).select('id'))
    if (!rows.length) throw new Error('Nothing was deleted. The item may already be gone, or your session has ended.')
  },

  /** `sourcePath`: the original is stored already, because this is the same photo positioned again. */
  async uploadImage({ optimised, original, sourcePath, name, alt, width, height }) {
    const id = newId()
    const path = `${id}.${extension[optimised.type]}`
    const originalPath = sourcePath || `${id}.${extension[original.type]}`
    const files = client.storage
    if (!sourcePath) check(await files.from('originals').upload(originalPath, original, { contentType: original.type }))
    try {
      check(await files.from('media').upload(path, optimised, { contentType: optimised.type, cacheControl: '31536000' }))
      return await supabaseRepository.save('media', { id, path, originalPath, name, alt, width, height })
    } catch (error) {
      await Promise.allSettled([files.from('media').remove([path]), !sourcePath && files.from('originals').remove([originalPath])])
      throw error
    }
  },

  /** Keeps a PDF exactly as it was chosen, in the public "documents" bucket. */
  async uploadDocument(file) {
    const path = `${newId()}.pdf`
    check(await client.storage.from('documents').upload(path, file, { contentType: 'application/pdf', cacheControl: '3600' }))
    return path
  },
  async removeDocument(path) { check(await client.storage.from('documents').remove([path])) },

  async removeImage(media) {
    await supabaseRepository.remove('media', media.id)
    if (media.path) await client.storage.from('media').remove([media.path])
    // Two positions of one photo share its original, so that goes only with the last of them.
    if (!media.originalPath) return
    const others = check(await client.from('media').select('id').eq('original_path', media.originalPath).limit(1))
    if (!others.length) await client.storage.from('originals').remove([media.originalPath])
  },

  /** The untouched upload. `cropped`: the website version is only a part of it, so it cannot stand in. */
  async loadOriginal(media, cropped) {
    const { data } = media.originalPath ? await client.storage.from('originals').download(media.originalPath) : {}
    if (data?.size) return data
    if (cropped) throw new Error('The original photo could not be loaded. Check your connection and try again, or press Replace.')
    const res = await fetch(asset(media.url)).catch(() => null)
    if (!res?.ok) throw new Error('The photo could not be loaded. Check your connection and try again.')
    return res.blob()
  },
}
