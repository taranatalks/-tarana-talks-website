import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import Button from './Button.jsx'
import WhatsAppButton from './WhatsAppButton.jsx'
import { plural } from '../utils/format.js'
import { metaSearch } from '../utils/meta.js'
import { useContent } from '../content/ContentProvider.jsx'

const sorters = {
  featured: (a, b) => Number(!!b.featured) - Number(!!a.featured),
  low: (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity),
  high: (a, b) => (b.price ?? -1) - (a.price ?? -1),
  title: (a, b) => a.title.localeCompare(b.title),
}
const PAGE = 12

function CatalogueStatus({ status, nounPlural }) {
  const { refresh } = useContent()
  if (status === 'loading') return <p className="loading" role="status">Loading {nounPlural}</p>
  return (
    <div className="empty" role="alert">
      <h3>The {nounPlural} could not be loaded</h3>
      <p>Check your connection, then try again.</p>
      <Button onClick={refresh}>Try again</Button>
    </div>
  )
}

/**
 * Filters, search, sorting and paging for any list of products.
 * filters: [{ key, label, options }] where `key` is a field on the items.
 * Choices are kept in the URL, so a filtered view can be shared.
 */
export default function Catalogue({ items, filters, noun, nounPlural, renderItem, layout = 'grid', status = 'ready' }) {
  const [params, setParams] = useSearchParams()
  const [shown, setShown] = useState(PAGE)
  const query = params.get('q') || ''
  const sort = sorters[params.get('sort')] ? params.get('sort') : 'featured'

  // Counted once typing stops, not for every letter.
  useEffect(() => {
    if (query.trim().length < 2) return
    const wait = setTimeout(() => metaSearch(query.trim()), 1500)
    return () => clearTimeout(wait)
  }, [query])

  const set = (key, value) => {
    setShown(PAGE)
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (value) next.set(key, value)
      else next.delete(key)
      return next
    }, { replace: true, preventScrollReset: true })
  }

  const matches = (item, skip) => {
    const text = [item.title, item.description, item.category, item.person?.name].join(' ').toLowerCase()
    return text.includes(query.trim().toLowerCase())
      && filters.every((f) => f.key === skip || !params.get(f.key) || item[f.key] === params.get(f.key))
  }
  const results = useMemo(() => items.filter((i) => matches(i)).sort(sorters[sort]), [items, params]) // eslint-disable-line
  if (status !== 'ready' && !items.length) return <CatalogueStatus status={status} nounPlural={nounPlural} />
  const active = filters.map((f) => params.get(f.key)).filter(Boolean)
  const reset = () => { setShown(PAGE); setParams({}, { replace: true, preventScrollReset: true }) }

  return (
    <div className="catalogue">
      <div className="catalogue__bar">
        <label className="search">
          <Search size={18} aria-hidden="true" />
          <span className="visually-hidden">Search {nounPlural}</span>
          <input id="catalogue-search" type="search" placeholder={`Search ${nounPlural}`} value={query} onChange={(e) => set('q', e.target.value)} />
        </label>
        <label className="select">
          <span>Sort by</span>
          <select id="catalogue-sort" value={sort} onChange={(e) => set('sort', e.target.value === 'featured' ? '' : e.target.value)}>
            <option value="featured">Featured</option>
            <option value="low">Price, low to high</option>
            <option value="high">Price, high to low</option>
            <option value="title">Title</option>
          </select>
        </label>
      </div>
      {/* A filter appears once there is something to choose between. */}
      {filters.map((f) => ({ ...f, options: f.options.filter((o) => items.some((i) => i[f.key] === o)) })).filter((f) => f.options.length > 1).map((f) => (
        <fieldset className="chips" key={f.key}>
          <legend>{f.label}</legend>
          <div className="chips__row">
            <button type="button" className="chip" aria-pressed={!params.get(f.key)} onClick={() => set(f.key, '')}>All</button>
            {f.options.map((option) => {
              const count = items.filter((i) => matches(i, f.key) && i[f.key] === option).length
              const on = params.get(f.key) === option
              return (
                <button type="button" key={option} className={`chip ${count ? '' : 'chip--empty'}`} aria-pressed={on}
                  onClick={() => set(f.key, on ? '' : option)}>
                  {option} <span>{count}</span>
                </button>
              )
            })}
          </div>
        </fieldset>
      ))}
      <p className="catalogue__count" aria-live="polite">{plural(results.length, noun, nounPlural)}</p>
      {results.length ? (
        <div className={`cards cards--${layout}`}>{results.slice(0, shown).map(renderItem)}</div>
      ) : (
        <div className="empty">
          <h3>No {[...active].join(', ')} {nounPlural} {query ? `matching “${query}”` : 'yet'}</h3>
          <p>We add new material as educators join. If you teach this, we would like to hear from you.</p>
          <div className="btn-row">
            <Button variant="outline" onClick={reset}>Show all {nounPlural}</Button>
            <WhatsAppButton variant="primary">Become a Partner</WhatsAppButton>
          </div>
        </div>
      )}
      {results.length > shown && <Button variant="outline" onClick={() => setShown(shown + PAGE)}>Show more</Button>}
    </div>
  )
}
