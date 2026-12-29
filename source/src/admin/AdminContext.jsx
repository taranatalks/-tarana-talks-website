import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { syncClock } from '../utils/clock.js'
import { withTiming } from './offerTiming.js'
import { mode } from '../content/repositories/config.js'
import { emptyContent, imageIds, usage } from '../content/model.js'
import { useContent } from '../content/ContentProvider.jsx'
import { schemas } from './schemas.js'
import { languageProblem } from './fulfilment.js'

const AdminContext = createContext(null)
export const useAdmin = () => useContext(AdminContext)

/** The dashboard's copy of the catalogue, drafts included, and every action that changes it. */
export function AdminProvider({ repository, user, onSignOut, children }) {
  const { refresh: refreshSite } = useContent()
  const [content, setContent] = useState(emptyContent)
  const [status, setStatus] = useState('loading')
  const [notice, setNotice] = useState(() => (user?.warning ? { text: user.warning, tone: 'error' } : null))
  const timer = useRef()

  const notify = useCallback((text, tone = 'success') => {
    clearTimeout(timer.current)
    setNotice({ text, tone })
    if (tone === 'success') timer.current = setTimeout(() => setNotice(null), 4500)
  }, [])

  const reload = useCallback(async () => {
    try {
      setContent(await repository.loadAll())
      setStatus('ready')
    } catch (error) {
      console.error(error)
      setStatus((s) => (s === 'ready' ? s : 'error'))
      throw error
    }
  }, [repository])

  useEffect(() => {
    reload().catch(() => {})
    return () => clearTimeout(timer.current)
  }, [reload])

  const value = useMemo(() => {
    const after = async () => { await Promise.all([reload(), refreshSite()]) }
    /** Uploads any newly chosen images in the record, then swaps them for their ids. */
    const storeImages = async (record, alt) => {
      const store = async (v) => (v?.pending ? (await repository.uploadImage({ ...v, alt })).id : v)
      const out = { ...record }
      for (const key of ['coverId', 'photoId', 'markId', 'previewThumbId']) if (key in out) {
        const crop = out[key]?.pending && out[key].crop
        out[key] = await store(out[key])
        // How a photo was positioned is kept beside it, tied to that very picture.
        if (crop) out[key.replace(/Id$/, 'Crop')] = { ...crop, image: out[key] }
      }
      if (out.previewPages) {
        const pages = []
        for (const p of out.previewPages) pages.push({ ...p, imageId: await store(p.imageId) })
        out.previewPages = pages
      }
      const storeSample = async (pdf) => {
        if (!pdf?.pending) return pdf
        const pageIds = []
        for (const p of pdf.pages) pageIds.push(await store(p))
        return { name: pdf.name, total: pdf.total, pageIds } // the PDF itself is never uploaded
      }
      if (out.previewPdf) out.previewPdf = await storeSample(out.previewPdf)
      if (out.previewHi) out.previewHi = { ...out.previewHi, pdf: await storeSample(out.previewHi.pdf), thumbId: await store(out.previewHi.thumbId) }
      if (out.certificate?.pending) {
        const { file, name, size, pages } = out.certificate
        const pageIds = []
        for (const p of pages) pageIds.push((await repository.uploadImage({ ...p, alt: name })).id)
        out.certificate = { path: await repository.uploadDocument(file), name, size, pageIds, uploadedAt: new Date().toISOString() }
      }
      return out
    }
    return {
      content, status, user, mode, repository, notify, notice, closeNotice: () => setNotice(null), signOut: onSignOut,
      reload: () => { setStatus('loading'); return reload().catch(() => {}) },
      async reset() {
        await repository.reset()
        await after()
        notify('The starter catalogue is back')
      },
      async save(collection, record) {
        const stored = content[collection].find((r) => r.id === record.id)
        const before = stored?.certificate
        if ('offerOn' in record) { if (record.offerOn) await syncClock(); record = withTiming(record, stored) }
        const saved = await repository.save(collection, await storeImages(record, record.title || record.name))
        // A replaced certificate is taken off the internet, not just out of sight.
        if (before && before.path !== saved.certificate?.path) {
          try {
            await repository.removeDocument(before.path)
            for (const m of content.media.filter((x) => before.pageIds?.includes(x.id))) await repository.removeImage(m)
          } catch (error) { console.error(error) }
        }
        // Free pages that were taken away also leave the internet, unless another product shows them.
        const free = (r) => [r?.previewPdf, r?.previewHi?.pdf].flatMap((p) => p?.pageIds || [])
        const kept = new Set(free(saved))
        const gone = free(stored).filter((id) => !kept.has(id) && usage(content, 'media', id).every((u) => u.id === saved.id) && !imageIds(saved).includes(id))
        for (const m of content.media.filter((x) => gone.includes(x.id))) try { await repository.removeImage(m) } catch (error) { console.error(error) }
        await after()
        return saved
      },
      async change(collection, record, patch, message) {
        setNotice(null)
        try {
          const next = { ...record, ...patch }
          if (collection === 'ebooks' && patch.status === 'published' && mode === 'backend') {
            const s = await (await import('./crm/api.js')).crm.settings(record.id)
            const problem = languageProblem(s?.data || {})
            if (problem) throw new Error(`${record.title} is not published yet. ${problem}`)
          }
          await repository.save(collection, 'offerOn' in next ? withTiming(next, record) : next)
          await after()
          notify(message)
        } catch (error) { notify(error.message, 'error') }
      },
      async remove(collection, record) {
        setNotice(null)
        await repository.remove(collection, record.id)
        await after()
        notify(`${record.title || record.name} was deleted`)
      },
      async removeImages(list) {
        setNotice(null)
        for (const m of list) await repository.removeImage(m)
        await after()
        notify(list.length === 1 ? 'Image deleted' : `${list.length} images deleted`)
      },
      async duplicate(collection, record) {
        const taken = new Set(content[collection].map((r) => r.slug))
        let slug = `${record.slug}-copy`
        for (let n = 2; taken.has(slug); n++) slug = `${record.slug}-copy-${n}`
        const { id, createdAt, updatedAt, ...rest } = record
        try {
          const saved = await repository.save(collection, { ...rest, slug, title: `${record.title} (copy)`, status: 'draft', featured: false })
          if (collection === 'liveClasses') {
            for (const { id: _, createdAt: __, updatedAt: ___, ...b } of content.batches.filter((b) => b.classId === record.id)) {
              await repository.save('batches', { ...b, classId: saved.id, status: 'draft' })
            }
          }
          await after()
          notify(`Copied. The new ${schemas[collection].one} is a draft.`)
          return saved
        } catch (error) { notify(error.message, 'error') }
      },
    }
  }, [content, status, user, notice, repository, reload, refreshSite, notify, onSignOut])

  return <AdminContext value={value}>{children}</AdminContext>
}
