import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Download, Trash2 } from 'lucide-react'
import Button from '../components/Button.jsx'
import { ConfirmDialog, PageHeader } from './ui.jsx'
import { useAdmin } from './AdminContext.jsx'
import { usage } from '../content/model.js'
import { plural } from '../utils/format.js'
import { asset } from '../utils/links.js'
import { site } from '../data/site.js'

const PAGE = 24

export default function Settings() {
  const { content, mode, removeImages, reset } = useAdmin()
  const [help, business] = ['payment-help', 'business-verification'].map((s) => content.pages.find((p) => p.slug === s))
  const [dialog, setDialog] = useState(null)
  const [shown, setShown] = useState(PAGE)
  const uses = new Map(content.media.map((m) => [m.id, usage(content, 'media', m.id)]))
  const uploaded = (m) => m.stored || m.path
  const unused = content.media.filter((m) => uploaded(m) && !uses.get(m.id).length)
  const images = [...content.media].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))

  const backup = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `tarana-talks-catalogue-${new Date().toISOString().slice(0, 10)}.json` })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const remove = (list, title) => setDialog(
    <ConfirmDialog title={title} confirm={list.length === 1 ? 'Delete image' : 'Delete images'} onClose={() => setDialog(null)} onConfirm={async () => { await removeImages(list); setDialog(null) }}>
      <p>The website version and the original upload are both deleted. This cannot be undone.</p>
    </ConfirmDialog>,
  )

  return (
    <>
      <PageHeader title="Settings" />
      <ul className="page-links settings-links">
        {help && <li><Link to="/admin/settings/upi-payment"><span><strong>UPI Payment Settings</strong><span>{help.manualOn === false ? 'UPI assistance is off' : [help.photoId ? 'QR code added' : 'No QR code yet', help.upiId || 'no UPI ID', help.upiNumber || 'no UPI number', help.markId ? 'brand mark added' : 'no brand mark'].join(', ')}</span></span><ChevronRight size={20} aria-hidden="true" /></Link></li>}
        {business && <li><Link to="/admin/settings/business-verification"><span><strong>Business Verification</strong><span>{business.on === false ? 'The Udyam section is off' : business.certificate ? 'Udyam section and certificate are on the website' : 'Udyam section is on. Upload the certificate to show the View button'}</span></span><ChevronRight size={20} aria-hidden="true" /></Link></li>}
        <li><Link to="/admin/settings/meta"><span><strong>Marketing Integrations</strong><span>Meta Pixel and Conversions API, for your Facebook and Instagram ads</span></span><ChevronRight size={20} aria-hidden="true" /></Link></li>
      </ul>
      <section className="panel">
        <h2>Instruments and categories</h2>
        <p className="panel__text">Used in the filters on every listing page and in the product forms.</p>
        <p className="tag-list">{[...content.categories].sort((a, b) => (a.position ?? 999) - (b.position ?? 999)).map((c) => <Link key={c.id} to={`/admin/categories/${c.id}`}>{c.name}</Link>)}</p>
        <div className="btn-row"><Button to="/admin/categories/new" variant="outline" size="sm">Add category</Button><Link className="text-link" to="/admin/categories">Manage all</Link></div>
      </section>

      <section className="panel">
        <h2>Image library</h2>
        <p className="panel__text">{plural(content.media.length, 'image')}, {unused.length} not used anywhere.</p>
        {unused.length > 0 && <Button variant="outline" size="sm" icon={Trash2} onClick={() => remove(unused, `Delete ${plural(unused.length, 'unused image')}?`)}>Delete unused images</Button>}
        <ul className="library">
          {images.slice(0, shown).map((m) => {
            const used = uses.get(m.id)
            return (
              <li key={m.id}>
                <img src={asset(m.url)} alt={m.alt || ''} loading="lazy" />
                <strong title={m.name}>{m.name}</strong>
                <span>{m.width && `${m.width} x ${m.height} px. `}{used.length ? `Used by ${used.map((u) => u.title).join(', ')}` : 'Not used'}</span>
                {uploaded(m) && !used.length && <button type="button" className="link-btn link-btn--danger" onClick={() => remove([m], `Delete ${m.name}?`)}>Delete</button>}
              </li>
            )
          })}
        </ul>
        {images.length > shown && <Button variant="outline" size="sm" onClick={() => setShown(shown + PAGE)}>Show more</Button>}
      </section>

      <section className="panel">
        <h2>Storage</h2>
        <dl className="status-list">
          <div><dt>Catalogue</dt><dd>{mode === 'backend' ? 'Supabase database' : 'This browser only (demo)'}</dd></div>
          <div><dt>Images</dt><dd>{mode === 'backend' ? 'Supabase storage, originals kept privately' : 'This browser only (demo)'}</dd></div>
          <div><dt>Sign-in</dt><dd>{mode === 'backend' ? 'Supabase Auth, checked by the server' : 'Not connected (demo has no password)'}</dd></div>
          <div><dt>WhatsApp number</dt><dd>{site.whatsapp.number ? `+${site.whatsapp.number}` : 'Not added'}</dd></div>
        </dl>
        <div className="btn-row">
          {!import.meta.env.VITE_HOSTED_PREVIEW && <Button variant="outline" size="sm" icon={Download} onClick={backup}>Download catalogue backup</Button>}
          {mode === 'demo' && <Button variant="outline" size="sm" onClick={() => setDialog(
            <ConfirmDialog title="Reset the demo?" confirm="Reset demo" onClose={() => setDialog(null)} onConfirm={async () => { await reset(); setDialog(null) }}>
              <p>Everything you added or changed in this browser is removed, and the starter catalogue returns.</p>
            </ConfirmDialog>)}>Reset demo</Button>}
        </div>
      </section>
      {dialog}
    </>
  )
}
