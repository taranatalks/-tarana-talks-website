import { useCallback, useEffect, useState } from 'react'
import { crm } from './api.js'
import AdSpend from './AdSpend.jsx'
import './crm.css'

/** The advertising part of a product's page. Uses the same records as CRM > Advertising. */
export default function ProductAdSpend({ product }) {
  const [entries, setEntries] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(() => crm.list('ads').then((l) => { setEntries(l); setError('') }).catch((e) => setError(e.message)), [])
  useEffect(() => { load() }, [load])
  if (error) return <section className="panel"><h2>Meta advertising</h2><p className="field__error" role="alert">{error}</p></section>
  return entries && <AdSpend entries={entries} product={product} onChange={load} />
}
