import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleCheck, MessageCircle, Pencil, Trash2, TriangleAlert } from 'lucide-react'
import Button from '../../components/Button.jsx'
import { useAdmin } from '../AdminContext.jsx'
import { ConfirmDialog } from '../ui.jsx'
import { Bars, Columns, Tile } from './charts.jsx'
import { count, dayText, figures, methodNames, midnight, money, observations, percent, productTypes, ratio, series, stages, statusNames } from './metrics.js'
import { crm } from './api.js'
import { newId } from '../../content/model.js'

const icons = { act: MessageCircle, watch: TriangleAlert, good: CircleCheck }

export function OverviewView({ report: r, previous }) {
  const f = figures(r)
  const notes = observations(r, previous)
  return (
    <>
      <dl className="tiles">
        <Tile label="Total leads" value={count(r.leads)} note="people who gave their details" />
        <Tile label="Total customers" value={count(r.customers)} note="people who paid" />
        <Tile label="Successful purchases" value={count(r.purchases)} />
        <Tile label="Failed payments" value={count(r.failed)} note="attempts" />
        <Tile label="Abandoned checkouts" value={count(r.abandoned)} />
        <Tile label="Total revenue" value={money(r.gross)} note={r.refunds > 0 ? `before ${money(r.refunds)} refunds` : 'confirmed payments'} strong />
        <Tile label="Advertising spend" value={money(r.ad_spend)} />
        <Tile label="Net revenue after ad spend" value={money(f.afterAds)} note="not profit" strong />
      </dl>
      <div className="crm-grid">
        <section className="panel"><Columns title="Revenue over time" data={series(r.days, 'revenue')} format={money} /></section>
        <section className="panel">
          <h2>What to look at</h2>
          {notes.length ? (
            <ul className="notes">{notes.map((n) => { const Icon = icons[n.tone]; return <li key={n.text} className={`notes__${n.tone}`}><Icon size={18} aria-hidden="true" /><Link to={`/admin/crm/${n.to}`}>{n.text}</Link></li> })}</ul>
          ) : <p className="panel__text">Nothing stands out in this period. Observations appear when there is enough activity to be meaningful.</p>}
        </section>
      </div>
      <section className="panel">
        <h2>Rates</h2>
        <dl className="rates">
          <div><dt>Checkout conversion</dt><dd>{percent(f.checkoutRate)}</dd><p>{r.checkouts_paid} paid of {r.checkouts} opened</p></div>
          <div><dt>Leads who bought</dt><dd>{percent(f.leadRate)}</dd><p>{r.leads_bought} of {r.leads} new leads</p></div>
          <div><dt>Abandoned checkout rate</dt><dd>{percent(f.leftRate)}</dd><p>{r.checkouts_left} of {r.checkouts_settled} finished checkouts</p></div>
        </dl>
      </section>
    </>
  )
}

export function SalesView({ report: r, purchases }) {
  const f = figures(r)
  const types = Object.entries(productTypes).map(([type, label]) => { const list = r.products.filter((p) => p.type === type); return { label, value: list.reduce((n, p) => n + Number(p.gross), 0), extra: `${list.reduce((n, p) => n + p.purchases, 0)} sold` } })
  return (
    <>
      <dl className="tiles">
        <Tile label="Total orders" value={count(r.orders)} note="started in this period" />
        <Tile label="Successful orders" value={count(r.purchases)} note="paid in this period" />
        <Tile label="Pending payments" value={count((r.statuses.pending || 0) + (r.statuses.initiated || 0))} />
        <Tile label="Failed payments" value={count(r.failed)} note="attempts" />
        <Tile label="Abandoned checkouts" value={count(r.abandoned)} />
        <Tile label="Gross revenue" value={money(r.gross)} strong />
        <Tile label="Refunds" value={money(r.refunds)} />
        <Tile label="Net revenue" value={money(f.net)} strong />
      </dl>
      <div className="crm-grid crm-grid--even">
        <section className="panel"><Columns title="Revenue over time" data={series(r.days, 'revenue')} format={money} /></section>
        <section className="panel"><Columns title="Purchases" data={series(r.days, 'purchases')} format={count} /></section>
        <section className="panel"><Bars title="Orders by payment status" note="Orders started in this period, as they stand now." data={Object.entries(statusNames).filter(([k]) => r.statuses[k]).map(([k, label]) => ({ label, value: r.statuses[k] }))} format={count} /></section>
        <section className="panel"><Bars title="Sales by product type" data={types} format={money} /></section>
        <section className="panel"><Bars title="Sales by payment method" data={r.methods.map((m) => ({ label: methodNames[m.method] || m.method, value: Number(m.revenue), extra: `${m.n} sold` }))} format={money} /></section>
        <section className="panel"><Bars title="Sales by source" note="Where the buyer came from before the checkout." data={r.sources.map((m) => ({ label: m.source, value: Number(m.revenue), extra: `${m.n} sold` }))} format={money} /></section>
      </div>
      <section className="panel">
        <h2>Latest purchases</h2>
        <p className="panel__text">The site does not deliver files yet, so use this list to send each customer what they bought. The full record is in your Google Sheet.</p>
        {purchases?.length ? (
          <ul className="records">{purchases.map((o) => (
            <li key={o.id}>
              <div><strong>{o.customer_name}</strong><span>{[o.customer_phone, o.customer_email].filter(Boolean).join(', ')}</span></div>
              <div><span>{o.product_title}</span><span>{o.code}, {new Date(o.paid_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}</span></div>
              <strong className="records__amount">{money(o.amount_paid)}{o.amount_refunded > 0 && <small> {money(o.amount_refunded)} refunded</small>}</strong>
            </li>))}
          </ul>
        ) : <p>No purchases yet.</p>}
      </section>
      <section className="panel">
        <h2>From sales to profit</h2>
        <dl className="status-list">
          <div><dt>Gross sales</dt><dd>{money(r.gross)}</dd></div>
          <div><dt>Refunds</dt><dd>{money(r.refunds)}</dd></div>
          <div><dt>Net sales</dt><dd>{money(f.net)}</dd></div>
          <div><dt>Advertising spend</dt><dd>{money(r.ad_spend)}</dd></div>
          <div><dt>Razorpay fees</dt><dd>{money(r.fees)}, as reported by Razorpay</dd></div>
          <div><dt>Partner payouts, tax and other costs</dt><dd>Not recorded here</dd></div>
          <div><dt>Business profit</dt><dd>Cannot be worked out until those costs are included</dd></div>
        </dl>
      </section>
    </>
  )
}

export function FunnelView({ report: r }) {
  const list = r.funnel.map((s, i) => ({ ...s, name: stages[i], kept: i ? ratio(s.people, r.funnel[i - 1].people) : null, lost: i ? r.funnel[i - 1].people - s.people : 0 }))
  const worst = list.reduce((a, b) => (b.lost > (a?.lost || 0) ? b : a), null)
  const top = Math.max(...list.map((s) => s.people), 1)
  return (
    <section className="panel">
      <h2>Customer funnel</h2>
      <p className="panel__text">Each person is counted once per stage, by the furthest stage they reached in this period. Events count every time it happened. Direct UPI payments are not part of this journey.</p>
      <ol className="funnel">
        {list.map((s, i) => (
          <li key={s.name} className={worst === s && s.lost > 0 ? 'is-worst' : ''}>
            {i > 0 && <p className="funnel__step">{s.kept == null ? 'No one reached the stage above' : <>{percent(s.kept)} continued{s.lost > 0 && <>, {count(s.lost)} left here</>}</>}{worst === s && s.lost > 0 && <strong>Largest drop-off</strong>}</p>}
            <div className="funnel__row"><span>{s.name}</span><strong>{count(s.people)} <small>{s.people === 1 ? 'person' : 'people'}</small></strong><i style={{ width: `${(s.people / top) * 100}%` }} /><small>{count(s.events)} {s.events === 1 ? 'event' : 'events'}</small></div>
          </li>
        ))}
      </ol>
      <p className="panel__text">From first visit to purchase: <strong>{percent(ratio(list[5].people, list[0].people))}</strong> ({list[5].people} of {list[0].people} people)</p>
    </section>
  )
}

export function ProductsView({ report: r }) {
  const best = (type) => r.products.filter((p) => p.type === type && p.purchases > 0).sort((a, b) => b.purchases - a.purchases || b.gross - a.gross)[0]
  return (
    <>
      <dl className="tiles tiles--three">
        {[['ebooks', 'Best-selling eBook'], ['courses', 'Best-selling course'], ['liveClasses', 'Best-performing live class']].map(([type, label]) => { const p = best(type); return <Tile key={type} label={label} value={p ? p.title : 'No sales yet'} note={p && `${p.purchases} sold, ${money(p.gross)}`} /> })}
      </dl>
      <section className="panel">
        <h2>Product performance</h2>
        <p className="panel__text">Conversion is the share of visitors to the product page who bought it online in this period.</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Product performance, scroll sideways">
          <table className="data"><thead><tr><th>Product</th><th>Views</th><th>Purchase clicks</th><th>Checkouts</th><th>Purchases</th><th>Failed</th><th>Abandoned</th><th>Revenue</th><th>Refunds</th><th>Conversion</th></tr></thead>
            <tbody>{r.products.map((p) => (
              <tr key={p.id}><th scope="row">{p.title}<small>{productTypes[p.type]}</small></th><td>{count(p.views)}</td><td>{count(p.clicks)}</td><td>{count(p.checkouts)}</td><td>{count(p.purchases)}</td><td>{count(p.failed)}</td><td>{count(p.abandoned)}</td><td>{money(p.gross)}</td><td>{money(p.refunds)}</td><td>{percent(ratio(p.buyers, p.visitors))}<small>{p.buyers} of {p.visitors}</small></td></tr>))}
            </tbody></table>
        </div>
      </section>
    </>
  )
}

const adFields = [
  ['spend_date', 'Date', 'date', true], ['campaign', 'Campaign name', 'text', true], ['amount', 'Amount spent (₹)', 'number', true], ['product_title', 'Product promoted', 'product'],
  ['ad_set', 'Ad set', 'text'], ['ad_name', 'Advertisement name', 'text'], ['impressions', 'Impressions', 'number'], ['reach', 'Reach', 'number'], ['link_clicks', 'Link clicks', 'number'],
  ['landing_views', 'Landing page views', 'number'], ['checkouts', 'Initiate checkout', 'number'], ['purchases', 'Purchases', 'number'], ['purchase_value', 'Reported purchase value (₹)', 'number'],
]

export function AdvertisingView({ report: r, ads, refresh }) {
  const { content, notify } = useAdmin()
  const f = figures(r)
  const [editing, setEditing] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [error, setError] = useState('')
  const products = ['ebooks', 'courses', 'liveClasses'].flatMap((t) => content[t].map((p) => p.title))
  const save = async (e) => {
    e.preventDefault()
    const form = Object.fromEntries(new FormData(e.currentTarget))
    const row = { id: editing.id || newId() }
    for (const [key, , type] of adFields) row[key] = form[key]?.trim() ? (type === 'number' ? Number(form[key]) : form[key].trim()) : null
    setError('')
    try { await crm.saveAd(row); setEditing(null); notify('Ad spend saved'); refresh() } catch (err) { setError(err.message) }
  }
  return (
    <>
      <dl className="tiles">
        <Tile label="Advertising spend" value={money(r.ad_spend)} />
        <Tile label="Revenue from Meta ads" value={money(r.ad_revenue)} note={`of ${money(r.gross)} total`} />
        <Tile label="ROAS" value={f.roas == null ? 'No spend' : `${f.roas.toFixed(2)}x`} note="ad revenue divided by ad spend" strong />
        <Tile label="Cost per purchase (CPA)" value={f.cpa == null ? (r.ad_spend > 0 ? 'No ad sales' : 'No spend') : money(f.cpa)} note={`${r.ad_purchases} purchases from ads`} strong />
        <Tile label="Net revenue" value={money(f.net)} note="all sales, after refunds" />
        <Tile label="Net revenue after ad spend" value={money(f.afterAds)} note="not profit" />
      </dl>
      <div className="crm-grid crm-grid--even">
        <section className="panel"><Columns title="Ad spend" data={series(r.days, 'spend')} format={money} tone="accent" /></section>
        <section className="panel"><Columns title="Total revenue" data={series(r.days, 'revenue')} format={money} /></section>
      </div>
      <section className="panel">
        <h2>Campaigns</h2>
        <p className="panel__text">Purchases are matched when the advertisement link carries the same campaign name. The link text to use is under Connections.</p>
        {r.campaigns.length ? <div className="table-wrap"><table className="data"><thead><tr><th>Campaign</th><th>Spent</th><th>Link clicks</th><th>Purchases</th><th>Revenue</th><th>CPA</th><th>ROAS</th></tr></thead><tbody>{r.campaigns.map((c) => <tr key={c.name}><th scope="row">{c.name}</th><td>{money(c.spend)}</td><td>{c.clicks == null ? '' : count(c.clicks)}</td><td>{count(c.purchases)}</td><td>{money(c.revenue)}</td><td>{ratio(c.spend, c.purchases) == null ? 'None' : money(c.spend / c.purchases)}</td><td>{ratio(c.revenue, c.spend) == null ? 'No spend' : `${(c.revenue / c.spend).toFixed(2)}x`}</td></tr>)}</tbody></table></div> : <p>No campaigns in this period.</p>}
      </section>
      <section className="panel">
        <div className="panel__head"><h2>Ad spend entries</h2>{!editing && <Button size="sm" onClick={() => setEditing({ spend_date: dayText(midnight()) })}>Add ad spend</Button>}</div>
        <p className="panel__text">Copy these from Meta Ads Manager. You can also type them into the Google Sheet.</p>
        {editing && (
          <form className="crm-form" onSubmit={save} key={editing.id || 'new'}>
            {adFields.map(([key, label, type, required]) => (
              <label key={key}><span>{label}{required && ' (required)'}</span>
                {type === 'product' ? <select name={key} defaultValue={editing[key] || ''}><option value="">Not chosen</option>{[...new Set([...products, editing[key]].filter(Boolean))].map((p) => <option key={p}>{p}</option>)}</select>
                  : <input name={key} type={type} defaultValue={editing[key] ?? ''} required={required} min={type === 'number' ? 0 : undefined} step={type === 'number' ? (/amount|value/.test(key) ? '0.01' : '1') : undefined} max={type === 'date' ? dayText(midnight()) : undefined} />}
              </label>
            ))}
            {error && <p className="field__error" role="alert">{error}</p>}
            <div className="btn-row"><button type="submit" className="btn btn--primary btn--sm">Save</button><Button variant="outline" size="sm" onClick={() => setEditing(null)}>Cancel</Button></div>
          </form>
        )}
        {ads?.length > 0 && <ul className="records">{ads.map((a) => (
          <li key={a.id}>
            <div><strong>{a.campaign}</strong><span>{[a.ad_set, a.ad_name, a.product_title].filter(Boolean).join(', ')}</span></div>
            <div><span>{new Date(a.spend_date).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })}</span></div>
            <strong className="records__amount">{money(a.amount)}</strong>
            <span className="row-actions"><button type="button" className="icon-btn" aria-label={`Edit ${a.campaign}`} onClick={() => setEditing(a)}><Pencil size={17} /></button><button type="button" className="icon-btn" aria-label={`Delete ${a.campaign}`} onClick={() => setRemoving(a)}><Trash2 size={17} /></button></span>
          </li>))}
        </ul>}
      </section>
      {removing && <ConfirmDialog title="Delete this ad spend entry?" confirm="Delete entry" onClose={() => setRemoving(null)} onConfirm={async () => { const { id, spend_date, campaign, amount } = removing; await crm.saveAd({ id, spend_date, campaign, amount, deleted: true }); setRemoving(null); notify('Entry deleted'); refresh() }}><p>{removing.campaign}, {money(removing.amount)}. Your totals will no longer include it.</p></ConfirmDialog>}
    </>
  )
}
