import { useCallback, useEffect, useState } from 'react'
import { Navigate, NavLink, useParams } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import Button from '../../components/Button.jsx'
import { useAdmin } from '../AdminContext.jsx'
import { PageHeader } from '../ui.jsx'
import { before, dayText, midnight, rangeOf, ranges } from './metrics.js'
import { AdvertisingView, FunnelView, OverviewView, ProductsView, SalesView } from './Reports.jsx'
import { DirectView, FollowUpView } from './Records.jsx'
import { crm } from './api.js'
import { TransactionsView } from './Transactions.jsx'
import Students from './Students.jsx'
import Connections from './Connections.jsx'
import { setTestCode, testCode } from '../../utils/shop.js'
import './crm.css'

const tabs = [
  ['', 'Overview', OverviewView], ['sales', 'Sales', SalesView], ['transactions', 'Transactions', TransactionsView], ['students', 'Students', Students], ['funnel', 'Customer funnel', FunnelView], ['follow-up', 'Needs follow-up', FollowUpView],
  ['products', 'Products', ProductsView], ['advertising', 'Advertising', AdvertisingView], ['direct', 'Direct payments', DirectView], ['connections', 'Connections', Connections],
]
const withRange = new Set(['', 'sales', 'funnel', 'products', 'advertising'])
let kept = { key: '30', custom: {} }

export default function CrmPage() {
  const { tab = '' } = useParams()
  const { notify } = useAdmin()
  const current = tabs.find((t) => t[0] === tab)
  const [choice, setChoice] = useState(kept)
  const [test, setTest] = useState(Boolean(testCode()))
  const [data, setData] = useState({ status: 'loading' })
  const [round, setRound] = useState(0)
  const ranged = withRange.has(tab)
  const refresh = useCallback(() => setRound((n) => n + 1), [])
  kept = choice

  useEffect(() => {
    if (!ranged) return
    let on = true
    const range = rangeOf(choice.key, choice.custom)
    setData((d) => ({ ...d, busy: true }))
    Promise.all([crm.report(range, test), crm.report(before(range), test), tab === 'sales' ? crm.list('purchases', test) : null, tab === 'advertising' ? crm.list('ads') : null])
      .then(([report, previous, purchases, ads]) => on && setData({ status: 'ready', report, previous, purchases, ads, range }))
      .catch((error) => on && setData({ status: 'error', error: error.message }))
    return () => { on = false }
  }, [choice, test, round, ranged, tab])

  // Shown at once, then saved. If saving fails, the switch goes back.
  const flip = async () => {
    const on = !data.report.charge_on
    const show = (v, saving) => setData((d) => ({ ...d, saving, report: { ...d.report, charge_on: v }, previous: d.previous && { ...d.previous, charge_on: v } }))
    show(on, true)
    try { await crm.setCharge(on); show(on, false) } catch (e) { show(!on, false); notify(e.message, 'error') }
  }

  useEffect(() => { document.querySelector('.crm-tabs .active')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [tab])

  if (!current) return <Navigate to="/admin/crm" replace />
  const View = current[2]
  const custom = (key) => (e) => setChoice((c) => ({ key: 'custom', custom: { from: dayText(midnight(-29)), to: dayText(midnight()), ...c.custom, [key]: e.target.value } }))
  return (
    <div className="crm">
      <PageHeader title="CRM & Analytics" />
      <nav className="crm-tabs" aria-label="CRM sections">{tabs.map(([path, label]) => <NavLink key={path} to={path ? `/admin/crm/${path}` : '/admin/crm'} end>{label}</NavLink>)}</nav>
      {test && <p className="demo-note"><strong>Showing test data.</strong> These are test checkouts, kept apart from your real figures. <button type="button" className="link-btn" onClick={() => setTest(false)}>Show real figures</button> {testCode() && <button type="button" className="link-btn" onClick={() => { setTestCode(''); setTest(false) }}>Turn off test checkout here</button>}</p>}
      {ranged && (
        <div className="crm-range">
          <label><span className="visually-hidden">Period</span><select value={choice.key} onChange={(e) => setChoice({ ...choice, key: e.target.value, custom: e.target.value === 'custom' && !choice.custom.from ? { from: dayText(midnight(-29)), to: dayText(midnight()) } : choice.custom })}>{ranges.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          {choice.key === 'custom' && <><label><span>From</span><input type="date" value={choice.custom.from || ''} max={choice.custom.to} onChange={custom('from')} /></label><label><span>To</span><input type="date" value={choice.custom.to || ''} min={choice.custom.from} onChange={custom('to')} /></label></>}
          <button type="button" className="icon-btn" aria-label="Refresh figures" title="Refresh" onClick={refresh}><RefreshCw size={18} className={data.busy ? 'is-turning' : ''} /></button>
          {data.report && <button type="button" className="switch charge-switch" role="switch" aria-checked={data.report.charge_on} disabled={data.saving} onClick={flip}><i aria-hidden="true" /><span>Subtract Razorpay charges (2.5% + GST)</span></button>}
          <span className="crm-range__note">Days follow India time.</span>
        </div>
      )}
      {!ranged && <View key={tab === 'connections' ? tab : String(test)} test={test} showTest={setTest} />}
      {ranged && data.status === 'loading' && <p className="loading" role="status">Loading your figures</p>}
      {ranged && data.status === 'error' && <div className="panel" role="alert"><h2>The figures could not be loaded</h2><p className="panel__text">{data.error}</p><Button onClick={refresh}>Try again</Button></div>}
      {ranged && data.status === 'ready' && <View {...data} test={test} refresh={refresh} />}
    </div>
  )
}
