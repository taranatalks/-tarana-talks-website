import { useMemo } from 'react'
import { useAdmin } from './AdminContext.jsx'
import { resolveContent } from '../content/resolve.js'
import { NONE, sellables } from '../content/related.js'
import { FeatureCard } from '../templates/RelatedProduct.jsx'

/** Everything on sale now, except the page's own product. */
export function relatedChoices(content, collection, record) {
  const own = collection === 'batches' ? record.classId : record.id
  return sellables(resolveContent(content)).filter((s) => !own || s.owner !== own)
}

/** One dropdown, one choice. The list is read from the catalogue each time. */
export default function RelatedField({ id, value, onChange, error, record, collection }) {
  const { content } = useAdmin()
  const all = useMemo(() => relatedChoices(content, collection, record), [content, collection, record.id, record.classId])
  const list = all.filter((s) => !s.hidden || s.id === value)
  const chosen = all.find((s) => s.id === value)
  const gone = value && value !== NONE && !chosen
  const name = gone && Object.values(content).flat().find((r) => r.id === value)?.title
  const batch = collection === 'batches'
  return (
    <div className="field related-field">
      <label className="field__label" htmlFor={id}>Product to show</label>
      <select id={id} data-field="relatedId" value={value || ''} aria-describedby={`${id}-h`} aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">{batch ? 'Same as the class' : 'No related product'}</option>
        {batch && <option value={NONE}>No related product</option>}
        {gone && <option value={value}>{name || 'A deleted product'} (not on sale)</option>}
        {list.map((s) => <option key={s.id} value={s.id}>{s.title} — {s.kind}</option>)}
      </select>
      {error && <p className="field__error">{error}</p>}
      {gone && <p className="field__error" role="status">{name || 'This product'} is not on sale now, so the section is hidden on the page. {name ? 'It comes back by itself when the product does. ' : ''}You can also choose another one.</p>}
      <p className="field__help" id={`${id}-h`}>{value && value !== NONE ? 'Only this product appears under “Related” on the page.' : batch && !value ? 'This batch shows what you chose on the class.' : 'The related section is hidden on the page.'} The list has everything that is published, priced and can be bought now.</p>
      {chosen && <div className="related-field__preview" inert><FeatureCard entry={chosen} /></div>}
    </div>
  )
}
