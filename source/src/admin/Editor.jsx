import { late } from '../utils/late.jsx'
import { useLeaveGuard } from './useLeaveGuard.js'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Eye, Trash2 } from 'lucide-react'
import Button from '../components/Button.jsx'
import Field from './Fields.jsx'
import DeleteDialog from './DeleteDialog.jsx'
import { ComboDelivery } from './ComboFields.jsx'
import { BatchList } from './ItemList.jsx'
import { ConfirmDialog, StatusBadge } from './ui.jsx'
import { useAdmin } from './AdminContext.jsx'
import { byPath, nameOf, schemas } from './schemas.js'
import { suggestions, tidy, validate } from './validate.js'
import { blankFulfilment, kinds, languageProblem, languagesOf, tidyFulfilment } from './fulfilment.js'
import { slugify } from '../content/model.js'

const Fulfilment = late(() => import('./Fulfilment.jsx'))
const ProductAdSpend = late(() => import('./crm/ProductAdSpend.jsx'))

/** Fields that stay hidden from visitors while their example label is on the record. */
const hiddenBy = { previewPages: 'preview pages', contents: 'contents', curriculum: 'curriculum', structure: 'batch details', bio: 'biography', days: 'schedule' }

/** One editor for every collection. What it shows comes from schemas.js. */
export default function Editor({ collection: fixed, slug }) {
  const { path, id, classId } = useParams()
  const { content } = useAdmin()
  const collection = fixed || byPath(path)
  const record = id === 'new' ? null : content[collection]?.find((r) => (slug ? r.slug === slug : r.id === id))
  const parent = classId && content.liveClasses.find((c) => c.id === classId)
  if (!collection || (classId && !parent)) return <Navigate to="/admin" replace />
  if (schemas[collection].fixed && !record) return <Navigate to={slug ? '/admin/settings' : '/admin/pages'} replace />
  if (id !== 'new' && !record) {
    return <div className="panel panel--empty"><h1>This {schemas[collection].one} no longer exists</h1><Button to={`/admin/${schemas[collection].path}`} variant="outline">Back to the list</Button></div>
  }
  return <Form key={`${collection}-${slug || id}`} collection={collection} record={record} parent={parent} />
}

function Form({ collection, record, parent }) {
  const schema = schemas[collection]
  const { content, save, notify, closeNotice, mode } = useAdmin()
  const navigate = useNavigate()
  const initial = useMemo(() => record || { ...structuredClone(schema.blank), ...(schema.publishable && { status: 'draft' }), ...(schema.featurable && { featured: false }), ...(parent && { classId: parent.id }) }, []) // eslint-disable-line
  const [form, setForm] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [errors, setErrors] = useState({})
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const delivers = mode === 'backend' && kinds[collection]
  const [after, setAfter] = useState(delivers && !record ? blankFulfilment(collection) : null) // what happens after payment
  const [afterDirty, setAfterDirty] = useState(false)
  const slugTouched = useRef(Boolean(record))
  const leaving = useRef(false)

  useEffect(() => {
    if (!delivers || !record) return
    import('./crm/api.js').then(({ crm }) => crm.settings(record.id)).then((s) => setAfter(s || blankFulfilment(collection))).catch((e) => setProblem(`The delivery settings could not be loaded. ${e.message}`))
  }, []) // eslint-disable-line

  const guard = useLeaveGuard(dirty, leaving)

  const set = (key, value) => {
    setDirty(true)
    setErrors(({ [key]: _, ...rest }) => rest)
    setForm((f) => {
      const next = { ...f, [key]: value }
      const slugField = schema.groups[0].fields.find((x) => x.type === 'slug')
      if (key === 'slug') slugTouched.current = true
      if (key === slugField?.from && !slugTouched.current) next.slug = slugify(value)
      // A price you typed yourself is no longer a sample.
      if (key === 'price' && f.placeholders) next.placeholders = f.placeholders.filter((p) => p !== 'price')
      if (['days', 'startTime'].includes(key) && f.placeholders) next.placeholders = f.placeholders.filter((p) => p !== 'schedule')
      // Once every preview page is your own upload, there is no example left to hide.
      const own = (p) => p.imageId?.pending || content.media.find((m) => m.id === p.imageId)?.path
      if (key === 'previewPages' && f.placeholders && value.length && value.every(own)) next.placeholders = f.placeholders.filter((p) => p !== 'preview pages')
      return next
    })
  }

  const setting = { 'payment-help': 'UPI Payment Settings', 'business-verification': 'Business Verification' }[collection === 'pages' && form.slug]
  const listPath = parent ? `/admin/live-classes/${parent.id}` : setting ? '/admin/settings' : `/admin/${schema.path}`
  const submit = async (status) => {
    const clean = tidy(collection, { ...form, ...(status && { status }) })
    const found = validate(collection, clean, content)
    // The link that buyers receive must never be the free sample.
    const paid = after?.data?.drive_link?.trim(), file = (v) => v.match(/[-\w]{25,}/)?.[0] || v.replace(/\/$/, '')
    if (paid && clean.previewLink && file(paid) === file(clean.previewLink)) found.previewLink = 'This is the link buyers receive after paying. Use a separate sample.'
    let delivery = ''
    if (collection === 'ebooks' && after) {
      const versions = Object.values(languagesOf(after.data)).map((l) => ({ paid: l.drive_link?.trim(), free: l.preview_link?.trim() }))
      const secret = new Set(versions.filter((l) => l.paid).map((l) => file(l.paid)))
      if (clean.previewLink && secret.has(file(clean.previewLink))) found.previewLink = 'This is a link buyers receive after paying. Use a separate sample.'
      if (versions.some((l) => l.free && secret.has(file(l.free)))) delivery = 'A preview link is the same file as a delivery link. Everyone could read the whole eBook for free. Use a separate sample.'
      else if (clean.status === 'published') delivery = languageProblem(after.data)
    }
    setErrors(found)
    setProblem('')
    const first = Object.keys(found)[0]
    if (first) {
      setProblem(Object.keys(found).length === 1 ? 'One field needs attention.' : `${Object.keys(found).length} fields need attention.`)
      document.querySelector(`[data-field="${first}"]`)?.focus()
      return
    }
    let rules
    try { if (delivery) throw new Error(delivery); rules = afterDirty && tidyFulfilment(after, collection) } catch (error) { setProblem(error.message); document.getElementById('delivery')?.scrollIntoView({ block: 'start' }); return }
    setBusy(true)
    closeNotice()
    try {
      const saved = await save(collection, clean)
      if (rules) {
        try { setAfter(await (await import('./crm/api.js')).crm.saveSettings(saved.id, rules)); setAfterDirty(false) } catch (error) {
          if (record) { setForm(saved); setProblem(`The page is saved, but not its delivery settings: ${error.message}`); setBusy(false); return }
          notify(`Saved, but not its delivery settings: ${error.message}`, 'error')
          leaving.current = true
          navigate(parent ? `${listPath}/batches/${saved.id}` : `${listPath}/${saved.id}`, { replace: true })
          return
        }
      }
      setForm(saved)
      setDirty(false)
      const live = saved.status === 'published'
      notify(!schema.publishable ? `${setting || nameOf(collection, saved)} ${setting === 'UPI Payment Settings' ? 'are' : 'is'} saved` : live ? `${saved.title} ${schema.words?.live || 'is saved and on the website'}` : `${saved.title} ${schema.words?.draft || 'is saved as a draft'}`)
      if (!record) {
        leaving.current = true
        navigate(parent ? `${listPath}/batches/${saved.id}` : `${listPath}/${saved.id}`, { replace: true })
      }
    } catch (error) { setProblem(error.message) }
    setBusy(false)
  }

  const hiddenNote = (f) => {
    const label = hiddenBy[f.key]
    if (!label || !form.placeholders?.includes(label)) return null
    return <div className="hidden-note" key={`${f.key}-note`}><p><strong>Visitors cannot see this yet.</strong> It started as an example. Check that everything here is yours, then show it and save.</p><Button size="sm" variant="outline" onClick={() => set('placeholders', form.placeholders.filter((p) => p !== label))}>Show on the page</Button></div>
  }
  const drawGroup = (g) => (!g.when || g.when(form)) && (
    <section className="panel" key={g.title}>
      <h2>{g.title}</h2>
      <div className="fields">
        {g.fields.filter((f) => !f.when || f.when(form)).flatMap((f) => [hiddenNote(f), <Field key={f.key} field={f} collection={collection} record={form} value={form[f.key]} error={errors[f.key]} onChange={(v) => set(f.key, v)} />])}
      </div>
    </section>
  )
  // Delivery sits right after the price and offer, where it is easy to find.
  const main = schema.groups.filter((g) => !g.side)
  const cut = main.findIndex((g) => /^(Offer|Profile)/.test(g.title)) + 1 || main.length
  const live = form.status === 'published'
  const words = schema.words || {}
  const tips = suggestions(collection, form, content)
  if (after && ['ebooks', 'courses'].includes(collection) && !(after.enabled && after.data.drive_link?.trim())) tips.push(after.data.drive_link?.trim() ? 'Switch on delivery, or buyers get no email' : 'Add the Google Drive link and switch on delivery')
  const previewTo = record && schema.publishable && (parent ? `/admin/preview/live-classes/${parent.id}/${record.id}` : `/admin/preview/${schema.path}/${record.id}`)

  return (
    <form className="editor" noValidate onSubmit={(e) => { e.preventDefault(); submit() }}>
      <div className="editor__head">
        <Link to={listPath} className="back"><ChevronLeft size={18} aria-hidden="true" />{parent ? parent.title : setting ? 'Settings' : schema.label}</Link>
        <h1>{setting || (record ? nameOf(collection, form) : schema.addLabel || `Add ${/^[aeiou]/i.test(schema.one) ? 'an' : 'a'} ${schema.one}`)}</h1>
      </div>
      <div className="editor__body">
        <div className="editor__main">
          {main.slice(0, cut).map(drawGroup)}
          {after && <Suspense fallback={null}><Fulfilment collection={collection} record={record} value={after} onChange={(v) => { setAfter(v); setAfterDirty(true); setDirty(true) }} /></Suspense>}
          {main.slice(cut).map(drawGroup)}
          {collection === 'combos' && <ComboDelivery record={record} productIds={form.productIds || []} />}
          {collection === 'liveClasses' && (
            <section className="panel">
              <h2>Batches</h2>
              <p className="panel__text">Each batch has its own days, time, price, places and enrolment link, and can be published separately.</p>
              {record ? <BatchList parent={record} onDelete={(r) => setDeleting({ collection: 'batches', record: r })} /> : <p className="field__help">Save this class first, then add its batches here.</p>}
            </section>
          )}
          {record && mode === 'backend' && ['ebooks', 'courses', 'liveClasses', 'combos'].includes(collection) && <Suspense fallback={null}><ProductAdSpend product={record} /></Suspense>}
        </div>
        <div className="editor__side">
          <section className="panel panel--save">
            {schema.publishable && <div className="save-status"><h2>Status</h2><StatusBadge status={form.status} words={schema.words} /></div>}
            {schema.featurable && <button type="button" className="switch" role="switch" aria-checked={!!form.featured} onClick={() => set('featured', !form.featured)}><i aria-hidden="true" /><span>Featured on the homepage</span></button>}
            {problem && <p className="field__error" role="alert">{problem}</p>}
            <div className="save-buttons">
              {!schema.publishable && <button type="submit" className="btn btn--primary" disabled={busy}>{busy ? 'Saving' : 'Save'}</button>}
              {schema.publishable && live && <><button type="submit" className="btn btn--primary" disabled={busy}>{busy ? 'Saving' : 'Save changes'}</button><Button variant="outline" disabled={busy} onClick={() => submit('draft')}>{words.turnOff || 'Unpublish'}</Button></>}
              {schema.publishable && !live && <><Button variant="accent" disabled={busy} onClick={() => submit('published')}>{busy ? 'Saving' : words.turnOn || 'Publish'}</Button><button type="submit" className="btn btn--outline" disabled={busy}>{words.saveOff || 'Save draft'}</button></>}
            </div>
            <p className="field__help" aria-live="polite">{dirty ? 'You have unsaved changes.' : record ? 'All changes are saved.' : collection === 'combos' ? 'Choose the products and the price, then activate it.' : 'Only the title and slug are required.'}</p>
            {record && (
              <div className="save-links">
                {previewTo && <Link to={previewTo} className="link-btn"><Eye size={16} aria-hidden="true" />Preview page</Link>}
                {collection === 'pages' && form.slug !== 'payment-help' && <a href={{ founder: '/founder', tribute: '/ebooks' }[form.slug] || '/'} target="_blank" rel="noopener" className="link-btn"><Eye size={16} aria-hidden="true" />See it on the website</a>}
                {!schema.fixed && <button type="button" className="link-btn link-btn--danger" onClick={() => setDeleting({ collection, record })}><Trash2 size={16} aria-hidden="true" />Delete</button>}
              </div>
            )}
          </section>
          {(schema.publishable || schema.fixed) && tips.length > 0 && <section className="panel"><h2>To finish</h2><ul className="tips">{tips.map((t) => <li key={t}>{t}</li>)}</ul></section>}
          {schema.groups.filter((g) => g.side).map(drawGroup)}
        </div>
      </div>
      {deleting && <DeleteDialog {...deleting} onClose={() => setDeleting(null)} onDeleted={() => { if (deleting.record.id === record?.id) { leaving.current = true; navigate(listPath, { replace: true }) } }} />}
      {guard.asking && (
        <ConfirmDialog title="Leave without saving?" confirm="Leave" onConfirm={guard.leave} onClose={guard.stay}>
          <p>Your changes to {record ? nameOf(collection, form) : `this ${schema.one}`} will be lost.</p>
        </ConfirmDialog>
      )}
    </form>
  )
}
