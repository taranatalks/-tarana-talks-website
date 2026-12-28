import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, CircleAlert, CircleCheck, Mail } from 'lucide-react'
import Button from '../components/Button.jsx'
import { useAdmin } from './AdminContext.jsx'
import { schemas } from './schemas.js'
import { comboGoods } from './comboGoods.js'
import { comboState, comboTypes } from '../content/combos.js'
import ComboCover from '../components/ComboCover.jsx'
import { resolveContent } from '../content/resolve.js'
import { formatPrice } from '../utils/format.js'
import { asset } from '../utils/links.js'

// Needs the database, so it is loaded only when it is opened.
const EmailPreview = lazy(() => import('./Fulfilment.jsx').then((m) => ({ default: m.EmailPreview })))

const priceOf = (p) => (p.price == null ? 'No price' : formatPrice(p.price, p.currency))

/** The products as the website draws them, in the order chosen. */
export function useComboItems(productIds = []) {
  const { content } = useAdmin()
  const all = useMemo(() => { const r = resolveContent(content, { includeDrafts: true }); return new Map([...r.ebooks, ...r.courses].map((p) => [p.id, p])) }, [content])
  return productIds.map((id) => all.get(id)).filter(Boolean)
}

/** The picture customers will see. It is drawn again with every tick, by the same code as on the website. */
export function ComboArt({ productIds }) {
  const items = useComboItems(productIds)
  return (
    <div className="combo-art">
      <p className="field__label">Combo picture</p>
      {items.length ? <ComboCover item={{ items }} alt={`Preview: ${items.map((i) => i.title).join(', ')}`} eager />
        : <div className="combo-art__empty">Tick the products below. Their covers appear here as floating 3D books and screens.</div>}
      <p className="field__help">Made by itself from the covers of the products. There is nothing to upload. If you change a cover on a product, this picture changes too.</p>
      {items.some((i) => !i.image) && <p className="field__error">{items.filter((i) => !i.image).map((i) => i.title).join(', ')} has no cover yet, so its name is shown instead.</p>}
    </div>
  )
}

/** Tick any number of products. The ticked ones can be put in the order customers see. */
export function ProductPicker({ field, value = [], onChange, error }) {
  const { content } = useAdmin()
  const goods = comboGoods(content)
  const media = new Map(content.media.map((m) => [m.id, m]))
  const move = (from, to) => { const next = [...value]; next.splice(to, 0, ...next.splice(from, 1)); onChange(next) }
  return (
    <fieldset className="field picker" data-field={field.key} tabIndex={-1}>
      <legend className="field__label">{field.label} <span className="field__required">(required)</span></legend>
      <p className="field__help">{field.help}</p>
      {comboTypes.map((type) => content[type].length > 0 && (
        <div key={type} className="picker__group">
          <h3>{schemas[type].label}</h3>
          <ul>{[...goods.values()].filter((p) => p.type === type).sort((a, b) => a.title.localeCompare(b.title)).map((p) => {
            const on = value.includes(p.id)
            const image = media.get(p.coverId)?.url
            return (
              <li key={p.id}><label className={on ? 'is-on' : ''}>
                <input type="checkbox" checked={on} onChange={() => onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id])} />
                <span className="picker__thumb">{image && <img src={asset(image)} alt="" loading="lazy" />}</span>
                <span className="picker__name">{p.title}{p.status !== 'published' && <small>Not on the website, so a combo with it cannot be sold</small>}</span>
                <strong>{priceOf(p)}</strong>
              </label></li>
            )
          })}</ul>
        </div>
      ))}
      <button type="button" className="link-btn" onClick={() => onChange([...value, ...[...goods.values()].filter((p) => p.status === 'published' && !value.includes(p.id)).map((p) => p.id)])}>Select every product</button>
      {value.length > 1 && (
        <div className="picker__order"><p className="field__label">Order shown to customers</p>
          <ol>{value.map((id, i) => { const name = goods.get(id)?.title || 'A deleted product'; return (
            <li key={id}><span>{i + 1}. {name}</span><span className="row-buttons">
              <button type="button" aria-label={`Move ${name} up`} disabled={!i} onClick={() => move(i, i - 1)}><ArrowUp size={16} /></button>
              <button type="button" aria-label={`Move ${name} down`} disabled={i === value.length - 1} onClick={() => move(i, i + 1)}><ArrowDown size={16} /></button>
            </span></li>) })}</ol>
        </div>
      )}
      {error && <p className="field__error" role="alert">{error}</p>}
    </fieldset>
  )
}

/** The sums, worked out again with every change in the form. */
export function ComboSum({ record }) {
  const { content } = useAdmin()
  const s = comboState(record, comboGoods(content))
  if (!s.items.length) return <p className="field__help">Choose the products first. The sums appear here.</p>
  const good = s.saved > 0
  return (
    <div className={`combo-box ${s.price == null ? '' : good ? 'is-good' : 'is-bad'}`} role="status">
      <table><tbody>
        {s.items.map((i) => <tr key={i.id}><th scope="row">{i.title}</th><td>{priceOf(i)}</td></tr>)}
        <tr className="combo-box__total"><th scope="row">Original combined price</th><td>{s.original == null ? 'A product has no price' : formatPrice(s.original, record.currency)}</td></tr>
        <tr><th scope="row">Combo selling price</th><td>{s.price == null ? 'Not entered' : formatPrice(s.price, record.currency)}</td></tr>
        {good && <><tr className="combo-box__save"><th scope="row">Customer saves</th><td>{formatPrice(s.saved, record.currency)}</td></tr><tr className="combo-box__save"><th scope="row">Discount</th><td>{((s.saved / s.original) * 100).toFixed(1).replace(/\.0$/, '')}%</td></tr></>}
      </tbody></table>
      {s.price != null && s.original != null && !good && <p className="field__error">Enter less than {formatPrice(s.original, record.currency)}. Otherwise customers save nothing.</p>}
      <p className="field__help">These are today's prices, with any offer on each product. If a product's price changes, the saving changes with it.</p>
    </div>
  )
}

/** Where each product's link comes from, and whether every one is there. Nothing is typed here. */
export function ComboDelivery({ record, productIds }) {
  const { content, mode } = useAdmin()
  const goods = comboGoods(content)
  const [ready, setReady] = useState(null)
  const [preview, setPreview] = useState(false)
  const ids = productIds.join()
  useEffect(() => {
    if (mode !== 'backend' || !ids) return
    let on = true
    import('./crm/api.js').then(({ crm }) => Promise.all(ids.split(',').map((id) => crm.settings(id).then((s) => [id, Boolean(s?.enabled && /^https:\/\//i.test(s.data?.drive_link || ''))])))).then((l) => on && setReady(Object.fromEntries(l))).catch(() => on && setReady({}))
    return () => { on = false }
  }, [ids, mode])
  const missing = ready && productIds.filter((id) => ready[id] === false)
  return (
    <section className="panel" id="delivery">
      <h2>What buyers receive</h2>
      <p className="panel__text">One email with every product's own Google Drive link. The links come from the products themselves, so there is nothing to enter here. Change a link on its product and the next email has the new one.</p>
      {productIds.length > 0 && <ul className="combo-links">{productIds.map((id) => { const p = goods.get(id); if (!p) return null; const ok = mode !== 'backend' || ready?.[id]; return (
        <li key={id}>{ready && !ok ? <CircleAlert size={18} aria-hidden="true" className="is-bad" /> : <CircleCheck size={18} aria-hidden="true" />}
          <Link to={`/admin/${schemas[p.type].path}/${id}`}>{p.title}</Link><span>{!ready && mode === 'backend' ? 'Checking' : ok ? 'Link ready' : 'No link, or delivery is switched off'}</span></li>) })}</ul>}
      {missing?.length > 0 && <p className="field__error" role="alert">This combo cannot be sold until {missing.length === 1 ? 'this product has its link' : 'these products have their links'}. Open {missing.length === 1 ? 'it' : 'each one'}, add the Google Drive link and switch on delivery.</p>}
      {mode === 'backend' && <div className="btn-row"><Button size="sm" variant="outline" icon={Mail} disabled={!record} onClick={() => setPreview(true)}>Preview email</Button>{!record && <span className="field__help">Save once to preview the email.</span>}</div>}
      {preview && <Suspense fallback={null}><EmailPreview collection="combos" id={record.id} value={{ data: {} }} onClose={() => setPreview(false)} /></Suspense>}
    </section>
  )
}
