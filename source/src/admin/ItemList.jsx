import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Copy, Pencil, Plus, Search, Star, Trash2 } from 'lucide-react'
import Button from '../components/Button.jsx'
import DeleteDialog from './DeleteDialog.jsx'
import { PageHeader, StatusBadge } from './ui.jsx'
import { useAdmin } from './AdminContext.jsx'
import { byPath, nameOf, schemas } from './schemas.js'
import { formatPrice, plural, unitLabel } from '../utils/format.js'
import { priceNow, resolveContent, scheduleText, zoneName } from '../content/resolve.js'
import { usage } from '../content/model.js'
import { comboState } from '../content/combos.js'
import { comboGoods } from './comboGoods.js'
import { asset } from '../utils/links.js'
import ComboCover from '../components/ComboCover.jsx'

const PAGE = 25

/** Published switch, shared by the lists and the batch panel. */
export function PublishSwitch({ collection, record }) {
  const { change } = useAdmin()
  const [busy, setBusy] = useState(false)
  const on = record.status === 'published'
  const name = nameOf(collection, record)
  const w = schemas[collection].words || { on: 'Published', off: 'Draft', stopped: 'is no longer on the website', started: 'is published' }
  return (
    <button type="button" className="switch" role="switch" aria-checked={on} aria-label={`${name}: ${w.on}`} disabled={busy}
      onClick={async () => {
        setBusy(true)
        await change(collection, record, { status: on ? 'draft' : 'published' }, on ? `${name} ${w.stopped}` : `${name} ${w.started}`)
        setBusy(false)
      }}>
      <i aria-hidden="true" /><span>{on ? w.on : w.off}</span>
    </button>
  )
}

function Thumb({ media, ratio }) {
  return <span className="thumb" style={{ aspectRatio: ratio }}>{media?.url && <img src={asset(media.url)} alt="" loading="lazy" />}</span>
}

export function RowActions({ collection, record, editTo, onDelete, copyTo }) {
  const { duplicate } = useAdmin()
  const navigate = useNavigate()
  const name = nameOf(collection, record)
  return (
    <span className="row-actions">
      <Link className="icon-btn" to={editTo} aria-label={`Edit ${name}`} title="Edit"><Pencil size={18} /></Link>
      {copyTo && <button type="button" className="icon-btn" aria-label={`Duplicate ${name}`} title="Duplicate" onClick={async () => { const saved = await duplicate(collection, record); if (saved) navigate(copyTo(saved)) }}><Copy size={18} /></button>}
      <button type="button" className="icon-btn" aria-label={`Delete ${name}`} title="Delete" onClick={() => onDelete(record)}><Trash2 size={18} /></button>
    </span>
  )
}

/** Batches of one class, managed independently of each other. */
export function BatchList({ parent, onDelete }) {
  const { content } = useAdmin()
  const batches = content.batches.filter((b) => b.classId === parent.id).sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
  const base = `/admin/live-classes/${parent.id}/batches`
  return (
    <div className="batch-list">
      {batches.map((b) => (
        <div className="batch-row" key={b.id}>
          <div><Link to={`${base}/${b.id}`}>{b.title}</Link><span>{scheduleText({ ...b, zone: zoneName(b.timezone) })}</span></div>
          <span>{b.price == null ? 'No price' : `${formatPrice(priceNow(b).price, b.currency)} ${unitLabel(b.priceUnit)}${priceNow(b).offer ? ', offer' : ''}`}</span>
          <PublishSwitch collection="batches" record={b} />
          <RowActions collection="batches" record={b} editTo={`${base}/${b.id}`} copyTo={(s) => `${base}/${s.id}`} onDelete={onDelete} />
        </div>
      ))}
      <Link className="add-btn" to={`${base}/new`}><Plus size={16} aria-hidden="true" />Add batch</Link>
    </div>
  )
}

/** What is in a combo, what it costs, and why it is not on sale when it should be. */
function ComboLine({ combo, gap }) {
  const { content } = useAdmin()
  const found = comboState(combo, comboGoods(content))
  const s = { ...found, problem: found.problem || gap } // the server also knows about missing links
  const money = (n) => formatPrice(n, combo.currency)
  return (
    <>
      <span>{s.items.map((i) => i.title).join(' + ') || 'No products yet'}</span>
      {s.saved > 0 && <span><s>{money(s.original)}</s> <strong>{money(s.price)}</strong>, saves {money(s.saved)}</span>}
      {combo.status === 'published' && (s.problem ? <span className="combo-off">Not on sale: {s.problem}</span> : combo.endsAt && <span>Ends {new Date(combo.endsAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}</span>)}
    </>
  )
}

export default function ItemList() {
  const { path } = useParams()
  const collection = byPath(path)
  if (!collection || collection === 'batches') return <Navigate to="/admin" replace />
  return <List key={collection} collection={collection} />
}

function List({ collection }) {
  const { content, change, mode } = useAdmin()
  const [gaps, setGaps] = useState({})
  useEffect(() => { if (collection === 'combos' && mode === 'backend') import('./crm/api.js').then(({ crm }) => crm.combos()).then((g) => setGaps(g || {})).catch(() => {}) }, [collection, mode, content.combos])
  const schema = schemas[collection]
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [shown, setShown] = useState(PAGE)
  const [deleting, setDeleting] = useState(null)
  const media = new Map(content.media.map((m) => [m.id, m]))
  const resolved = new Map((resolveContent(content, { includeDrafts: true })[collection] || []).map((r) => [r.id, r]))

  const all = [...content[collection]].sort(collection === 'categories'
    ? (a, b) => (a.position ?? 999) - (b.position ?? 999)
    : (a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
  const results = all.filter((r) => {
    const text = [nameOf(collection, r), r.slug, r.role, resolved.get(r.id)?.person?.name, resolved.get(r.id)?.category].join(' ').toLowerCase()
    return text.includes(query.trim().toLowerCase()) && (!status || r.status === status) && (!category || r.categoryId === category)
  })
  const add = <Button to={`/admin/${schema.path}/new`} icon={Plus}>{schema.addLabel || `Add ${schema.one}`}</Button>

  return (
    <>
      <PageHeader title={schema.publishable ? `Manage ${schema.label}` : schema.label}>{add}</PageHeader>
      {all.length > 0 && (
        <div className="filters">
          <label className="search"><Search size={18} aria-hidden="true" /><span className="visually-hidden">Search</span><input type="search" placeholder="Search" value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE) }} /></label>
          {schema.publishable && (
            <>
              <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any status</option><option value="published">{schema.words?.on || 'Published'}</option><option value="draft">{schema.words?.off || 'Draft'}</option></select>
              {!schema.noCategory && <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{content.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
            </>
          )}
        </div>
      )}
      <p className="filters__count" aria-live="polite">{plural(results.length, schema.one, collection === 'categories' ? 'categories' : `${schema.one}${schema.one.endsWith('s') ? 'es' : 's'}`)}</p>
      <ul className="items">
        {results.slice(0, shown).map((r) => {
          const view = resolved.get(r.id)
          const edit = `/admin/${schema.path}/${r.id}`
          const used = collection === 'instructors' || collection === 'categories' ? usage(content, collection, r.id).length : 0
          return (
            <li key={r.id} className="item">
              <div className="item__row">
                {collection === 'combos' ? <span className="thumb thumb--combo">{view?.items.length > 0 && <ComboCover item={view} sizes="60px" />}</span> : schema.ratio && <Thumb media={media.get(r.coverId || r.photoId)} ratio={schema.ratio} />}
                <div className="item__name">
                  <Link to={edit}>{nameOf(collection, r)}</Link>
                  {collection === 'combos' ? <ComboLine combo={r} gap={gaps[r.id]} /> : <span>{schema.publishable ? [view?.category || 'No category', r.classType, r.level, view?.person?.name].filter(Boolean).join(', ') : collection === 'instructors' ? [r.role, plural(used, 'item')].filter(Boolean).join(', ') : `Used by ${plural(used, 'item')}`}</span>}
                </div>
                {schema.priced && <span className="item__price">{r.price == null ? 'No price' : formatPrice(r.price, r.currency)}</span>}
                {schema.featurable && (
                  <button type="button" className={`icon-btn star ${r.featured ? 'is-on' : ''}`} aria-pressed={!!r.featured} aria-label={`Feature ${r.title} on the homepage`} title={r.featured ? 'Featured' : 'Not featured'}
                    onClick={() => change(collection, r, { featured: !r.featured }, r.featured ? `${r.title} is no longer featured` : `${r.title} is featured`)}><Star size={19} /></button>
                )}
                {schema.publishable && <PublishSwitch collection={collection} record={r} />}
                <RowActions collection={collection} record={r} editTo={edit} copyTo={schema.publishable ? (s) => `/admin/${schema.path}/${s.id}` : null} onDelete={(record) => setDeleting({ collection, record })} />
              </div>
              {collection === 'liveClasses' && <BatchList parent={r} onDelete={(record) => setDeleting({ collection: 'batches', record })} />}
            </li>
          )
        })}
      </ul>
      {!results.length && (
        <div className="panel panel--empty">
          <h2>{all.length ? 'Nothing matches those filters' : `No ${schema.label.toLowerCase().replace('ebooks', 'eBooks')} yet`}</h2>
          <p>{all.length ? 'Try a different search or status.' : `Add your first ${schema.one} to see it here.`}</p>
        </div>
      )}
      {results.length > shown && <Button variant="outline" onClick={() => setShown(shown + PAGE)}>Show more</Button>}
      {deleting && <DeleteDialog {...deleting} onClose={() => setDeleting(null)} />}
    </>
  )
}
