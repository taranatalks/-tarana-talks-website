/**
 * DEMO STORAGE, NOT FOR PRODUCTION
 * Keeps the catalogue and uploaded images in this browser (IndexedDB) so the dashboard
 * can be tried without a backend. Nobody else sees the changes, there is no sign-in,
 * and clearing browser data removes everything.
 */
import seed from '../seed.json'
import { emptyContent, newId } from '../model.js'
import { asset } from '../../utils/links.js'

const DB = 'tarana-talks-demo'
const memory = { state: new Map(), files: new Map() }
let dbPromise

function open() {
  dbPromise ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1)
      req.onupgradeneeded = () => { req.result.createObjectStore('state'); req.result.createObjectStore('files') }
      req.onsuccess = () => resolve(req.result)
      req.onerror = req.onblocked = () => resolve(null)
    } catch { resolve(null) }
  })
  return dbPromise
}
async function run(store, modeName, work) {
  const db = await open()
  if (!db) return undefined
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, modeName)
    const req = work(tx.objectStore(store))
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = tx.onabort = () => reject(tx.error || new Error('This browser could not save the change. Its storage may be full.'))
  })
}
const get = async (store, key) => ((await open()) ? run(store, 'readonly', (s) => s.get(key)) : memory[store].get(key))
const put = async (store, key, value) => ((await open()) ? run(store, 'readwrite', (s) => s.put(value, key)) : void memory[store].set(key, value))
const del = async (store, key) => ((await open()) ? run(store, 'readwrite', (s) => s.delete(key)) : void memory[store].delete(key))

const urls = new Map()
const read = async () => ({ ...emptyContent(), ...((await get('state', 'content')) || structuredClone(seed)) })

// Saves run one after another, so two quick changes cannot overwrite each other.
let queue = Promise.resolve()
const change = (work) => {
  const next = queue.then(async () => {
    const content = await read()
    const result = await work(content)
    await put('state', 'content', content)
    return result
  })
  queue = next.catch(() => {})
  return next
}

export const demoRepository = {
  persistent: async () => Boolean(await open()),

  async loadAll() {
    const content = await read()
    content.media = await Promise.all(content.media.map(async (m) => {
      if (!m.stored) return m
      if (!urls.has(m.id)) {
        const file = await get('files', m.id)
        urls.set(m.id, file ? URL.createObjectURL(file.optimised) : '')
      }
      return { ...m, url: urls.get(m.id) }
    }))
    return content
  },

  save: (collection, record) => change((content) => {
    const now = new Date().toISOString()
    const list = content[collection]
    const i = list.findIndex((r) => r.id === record.id)
    const saved = { ...record, id: record.id || newId(), createdAt: record.createdAt || now, updatedAt: now }
    if (i < 0) list.push(saved)
    else list[i] = saved
    return saved
  }),

  remove: (collection, id) => change((content) => {
    content[collection] = content[collection].filter((r) => r.id !== id)
    if (collection === 'liveClasses') content.batches = content.batches.filter((b) => b.classId !== id)
  }),

  async uploadImage({ optimised, original, name, alt, width, height }) {
    const id = newId()
    await put('files', id, { optimised, original })
    try {
      return await demoRepository.save('media', { id, stored: true, url: '', name, alt, width, height })
    } catch (error) {
      await del('files', id)
      throw error
    }
  },

  async loadOriginal(media) {
    return (await get('files', media.id))?.original || (await fetch(asset(media.url))).blob()
  },

  async removeImage(media) {
    await demoRepository.remove('media', media.id)
    await del('files', media.id)
    if (urls.get(media.id)) URL.revokeObjectURL(urls.get(media.id))
    urls.delete(media.id)
  },

  async reset() {
    await queue
    await del('state', 'content')
    if (await open()) await run('files', 'readwrite', (s) => s.clear())
    memory.files.clear()
    urls.forEach((u) => u && URL.revokeObjectURL(u))
    urls.clear()
  },
}
