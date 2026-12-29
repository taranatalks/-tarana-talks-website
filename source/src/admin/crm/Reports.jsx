import { languageName } from '../../data/languages.js'
import { Link } from 'react-router-dom'
import { CircleCheck, MessageCircle, TriangleAlert } from 'lucide-react'
import { Bars, Columns, Tile } from './charts.jsx'
import { count, figures, methodNames, money, observations, percent, productTypes, ratio, roasOf, series, stages, statusNames, times } from './metrics.js'
import AdSpend from './AdSpend.jsx'

const less = (v) => (v > 0 ? `− ${money(v)}` : money(0))
const icons = { act: MessageCircle, watch: TriangleAlert, good: CircleCheck }

export function OverviewView({ report: r, previous, test }) {
  const f = figures(r)
  const notes = observations(r, previous)
  return (
    <>
      {r.mail_failed > 0 && <p className="demo-note" role="alert"><strong>{r.mail_failed === 1 ? 'One paid customer has' : `${r.mail_failed} paid customers have`} not received their email.</strong> Open <Link to="/admin/crm/transactions">Transactions</Link> and look for "Email failed".</p>}
      <dl className="tiles">
        <Tile label="Total leads" value={count(r.leads)} note="people who gave their details" />
        <Tile label="Total customers" value={count(r.customers)} note="people who paid" />
        <Tile label="Successful purchases" value={count(r.purchases)} />
        <Tile label="Failed payments" value={count(r.failed)} note="attempts" />
        <Tile label="Abandoned checkouts" value={count(r.abandoned)} />
        <Tile label="Total revenue" value={money(r.gross)} note={r.refunds > 0 ? `before ${money(r.refunds)} refunds` : 'confirmed payments'} strong />
        <Tile label="Advertising spend" value={money(r.ad_spend)} note="including GST" />
        <Tile label="Total net profit" value={money(f.afterAds)} note={f.afterNote} strong />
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
        <h2>How your net profit is worked out</h2>
        <table className="gst sums"><tbody>
          <tr><th scope="row">Total revenue</th><td>{money(r.gross)}</td></tr>
          <tr><th scope="row">Refunds</th><td>{less(r.refunds)}</td></tr>
          <tr><th scope="row"><Link to="/admin/crm/advertising">Meta ad spend</Link>, including {money(r.ad_gst)} GST</th><td>{less(r.ad_spend)}</td></tr>
          <tr><th scope="row">Razorpay charges{r.charge_on ? ', 2.5% + GST' : ' (switched off above)'}</th><td>{less(f.charge)}</td></tr>
          <tr><th scope="row">Total net profit</th><td>{money(f.afterAds)}</td></tr>
        </tbody></table>
        <p className="panel__text">Partner payouts, tax and other business costs are not recorded here, so take those off yourself.{test && ' You are looking at test sales with your real ad spend, so you can check the sums.'}</p>
      </section>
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
      <dl className="tiles tiles--five">
        <Tile label="Total orders" value={count(r.orders)} note="started in this period" />
        <Tile label="Successful orders" value={count(r.purchases)} note="paid in this period" />
        <Tile label="Pending payments" value={count((r.statuses.pending || 0) + (r.statuses.initiated || 0))} />
        <Tile label="Failed payments" value={count(r.failed)} note="attempts" />
        <Tile label="Abandoned checkouts" value={count(r.abandoned)} />
        <Tile label="Gross revenue" value={money(r.gross)} strong />
        <Tile label="Refunds" value={money(r.refunds)} />
        <Tile label="Net revenue" value={money(f.net)} strong />
        <Tile label="Razorpay charges" value={r.charge_on ? money(f.charge) : 'Not subtracted'} note={r.charge_on ? '2.5% + 18% GST' : 'switched off above'} />
        <Tile label="Net after charges" value={money(f.afterCharge)} strong />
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
        <p className="panel__text">See whether each customer has received their email, or send it again, under <Link to="/admin/crm/transactions">Transactions</Link>.</p>
        {purchases?.length ? (
          <ul className="records">{purchases.map((o) => (
            <li key={o.id}>
              <div><strong>{o.customer_name}</strong><span>{[o.customer_phone, o.customer_email].filter(Boolean).join(', ')}</span></div>
              <div><span>{o.product_title}{o.language && ` (${languageName(o.language)})`}</span><span>{o.code}, {new Date(o.paid_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}</span></div>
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
          <div><dt>Advertising spend</dt><dd>{money(r.ad_spend)}, including {money(r.ad_gst)} GST</dd></div>
          <div><dt>Razorpay charges</dt><dd>{r.charge_on ? <>{money(r.charge_base)} + {money(r.charge - r.charge_base)} GST = {money(r.charge)}</> : 'Switched off'}{r.fees > 0 && `. Razorpay itself reported ${money(r.fees)}`}</dd></div>
          <div><dt>Total net profit, before the costs below</dt><dd>{money(f.afterAds)}</dd></div>
          <div><dt>Partner payouts, tax and other costs</dt><dd>Not recorded here</dd></div>
          <div><dt>Final profit</dt><dd>Total net profit, less those costs</dd></div>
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

/** Combos as sales of their own, and what they moved. One combo is one purchase here and everywhere else. */
function ComboView({ report: r }) {
  const c = r.combos
  if (!c) return null
  const list = r.products.filter((p) => p.type === 'combos')
  if (!list.length && !c.purchases) return <section className="panel"><h2>Combo performance</h2><p className="panel__text">Your combo sales appear here. <Link to="/admin/combos">Create a combo offer</Link>.</p></section>
  const best = list.filter((p) => p.purchases > 0).sort((a, b) => b.purchases - a.purchases || b.gross - a.gross)[0]
  const moved = r.products.filter((p) => p.combo_units > 0).sort((a, b) => b.combo_units - a.combo_units)
  const rate = ratio(c.checkouts_paid, c.checkouts)
  return (
    <section className="panel">
      <h2>Combo performance</h2>
      <p className="panel__text">Each combo counts as one purchase and one payment. The products inside it are counted as units only, so no revenue is counted twice.</p>
      <dl className="tiles tiles--three">
        <Tile label="Combo purchases" value={count(c.purchases)} note={`${count(r.purchases - c.purchases)} individual purchases`} strong />
        <Tile label="Combo revenue" value={money(c.revenue)} note={c.refunds > 0 ? `before ${money(c.refunds)} refunds` : `${money(r.gross - c.revenue)} from individual purchases`} strong />
        <Tile label="Total revenue" value={money(r.gross)} note="combos and individual together" />
        <Tile label="Best-selling combo" value={best ? best.title : 'No sales yet'} note={best && `${best.purchases} sold, ${money(best.gross)}`} />
        <Tile label="Customers saved" value={money(c.savings)} note="against buying one by one" />
        <Tile label="Combo conversion" value={c.checkouts ? percent(rate) : 'No checkouts yet'} note={c.checkouts ? `${c.checkouts_paid} paid of ${c.checkouts} opened${c.checkouts < 20 ? '. Too few to rely on' : ''}` : null} />
      </dl>
      {moved.length > 0 && <Bars title="Products bought through combos" note={`${count(c.units)} units in ${count(c.purchases)} combo purchases.`} data={moved.map((p) => ({ label: p.title, value: p.combo_units }))} format={count} />}
    </section>
  )
}

export function ProductsView({ report: r, test }) {
  const best = (type) => r.products.filter((p) => p.type === type && p.purchases > 0).sort((a, b) => b.purchases - a.purchases || b.gross - a.gross)[0]
  return (
    <>
      <dl className="tiles tiles--three">
        {[['ebooks', 'Best-selling eBook'], ['courses', 'Best-selling course'], ['liveClasses', 'Best-performing live class']].map(([type, label]) => { const p = best(type); return <Tile key={type} label={label} value={p ? p.title : 'No sales yet'} note={p && `${p.purchases} sold, ${money(p.gross)}`} /> })}
      </dl>
      <ComboView report={r} />
      <section className="panel">
        <h2>Product performance</h2>
        <p className="panel__text"><strong>Units sold</strong> is a product's own purchases plus the ones inside combos. Conversion is the share of visitors to the product page who bought it online in this period.</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Product performance, scroll sideways">
          <table className="data"><thead><tr><th>Product</th><th>Views</th><th>Purchase clicks</th><th>Checkouts</th><th>Purchases</th><th>Through combos</th><th>Units sold</th><th>Failed</th><th>Abandoned</th><th>Revenue</th><th>Refunds</th><th>Conversion</th></tr></thead>
            <tbody>{r.products.map((p) => (
              <tr key={p.id}><th scope="row">{p.title}<small>{productTypes[p.type]}</small></th><td>{count(p.views)}</td><td>{count(p.clicks)}</td><td>{count(p.checkouts)}</td><td>{count(p.purchases)}</td><td>{p.type === 'combos' ? '' : count(p.combo_units)}</td><td>{p.type === 'combos' ? '' : count(p.purchases + (p.combo_units || 0))}</td><td>{count(p.failed)}</td><td>{count(p.abandoned)}</td><td>{money(p.gross)}</td><td>{money(p.refunds)}</td><td>{percent(ratio(p.buyers, p.visitors))}<small>{p.buyers} of {p.visitors}</small></td></tr>))}
            </tbody></table>
        </div>
      </section>
      <section className="panel">
        <h2>Advertising and return by product</h2>
        <p className="panel__text">ROAS uses sales that came from Meta ads. It says <strong>Blended</strong> when no ad visits were recorded, because it then has to use all sales. The last column is before other costs: partner payouts, tax and other costs still apply{r.charge_on ? '' : ', and Razorpay charges are switched off'}.</p>
        {test && <p className="panel__text">These are test sales with your real ad spend, so you can check the sums.</p>}
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Advertising by product, scroll sideways">
          <table className="data data--fit"><thead><tr><th>Product</th><th>Purchases</th><th>Gross revenue</th><th>Refunds</th><th>Net revenue</th><th>Ad spend, excl. GST</th><th>GST (18%)</th><th>Total ad spend</th><th>ROAS</th>{r.charge_on && <th>Razorpay charges</th>}<th>{r.charge_on ? 'Net after ads and charges' : 'Net after ad spend'}</th></tr></thead>
            <tbody>
              {r.products.map((p) => { const roas = roasOf(p); return (
                <tr key={p.id}><th scope="row">{p.title}<small>{productTypes[p.type]}</small></th><td>{count(p.purchases)}</td><td>{money(p.gross)}</td><td>{money(p.refunds)}</td><td>{money(p.gross - p.refunds)}</td><td>{money(p.ad_base)}</td><td>{money(p.ad_gst)}</td><td>{money(p.ad_spend)}</td><td>{times(roas.value)}{roas.value != null && <small>{roas.basis}</small>}</td>{r.charge_on && <td>{money(p.charge)}</td>}<td>{money(p.gross - p.refunds - p.ad_spend - (r.charge_on ? p.charge : 0))}</td></tr>) })}
              {r.ad_unlinked.total > 0 && <tr><th scope="row">No product chosen<small>Ad spend only</small></th><td /><td /><td /><td /><td>{money(r.ad_unlinked.base)}</td><td>{money(r.ad_unlinked.gst)}</td><td>{money(r.ad_unlinked.total)}</td><td />{r.charge_on && <td />}<td>{money(-r.ad_unlinked.total)}</td></tr>}
            </tbody>
            <tfoot><tr><th scope="row">All products</th><td>{count(r.purchases)}</td><td>{money(r.gross)}</td><td>{money(r.refunds)}</td><td>{money(r.gross - r.refunds)}</td><td>{money(r.ad_base)}</td><td>{money(r.ad_gst)}</td><td>{money(r.ad_spend)}</td><td>{times(roasOf(r).value)}</td>{r.charge_on && <td>{money(r.charge)}</td>}<td>{money(figures(r).afterAds)}</td></tr></tfoot>
          </table>
        </div>
        <p className="panel__text">Enter spend under <Link to="/admin/crm/advertising">Advertising</Link>, or on each product's own page.</p>
      </section>
    </>
  )
}

export function AdvertisingView({ report: r, ads, refresh, test }) {
  const f = figures(r)
  return (
    <>
      <dl className="tiles">
        <Tile label="Meta ad spend" value={money(r.ad_base)} note="excluding GST" />
        <Tile label="GST on ad spend" value={money(r.ad_gst)} />
        <Tile label="Total ad spend" value={money(r.ad_spend)} note="including GST" strong />
        <Tile label="Overall ROAS" value={times(f.roas.value)} note={f.roas.value == null ? null : f.roas.basis} strong />
        <Tile label="Revenue from Meta ads" value={money(r.ad_revenue)} note={`of ${money(r.gross)} total`} />
        <Tile label="Cost per purchase (CPA)" value={f.cpa == null ? (r.ad_spend > 0 ? 'No ad sales' : 'No spend') : money(f.cpa)} note={`${r.ad_purchases} purchases from ads`} />
        <Tile label="Net revenue" value={money(f.net)} note="all sales, after refunds" />
        <Tile label="Total net profit" value={money(f.afterAds)} note={f.afterNote} />
      </dl>
      {test && <p className="panel__text">These are test sales with your real ad spend, so you can check the sums.</p>}
      {ads ? <AdSpend entries={ads} onChange={refresh} /> : <p className="loading" role="status">Loading entries</p>}
      <div className="crm-grid crm-grid--even">
        <section className="panel"><Columns title="Ad spend, with GST" data={series(r.days, 'spend')} format={money} tone="accent" /></section>
        <section className="panel"><Columns title="Total revenue" data={series(r.days, 'revenue')} format={money} /></section>
      </div>
      <section className="panel">
        <h2>Campaigns</h2>
        <p className="panel__text">Purchases are matched when the advertisement link carries the same campaign name. The link text to use is under Connections. Spend includes GST.</p>
        {r.campaigns.length ? <div className="table-wrap"><table className="data"><thead><tr><th>Campaign</th><th>Spent</th><th>Link clicks</th><th>Purchases</th><th>Revenue</th><th>CPA</th><th>ROAS</th></tr></thead><tbody>{r.campaigns.map((c) => <tr key={c.name}><th scope="row">{c.name}</th><td>{money(c.spend)}</td><td>{c.clicks == null ? '' : count(c.clicks)}</td><td>{count(c.purchases)}</td><td>{money(c.revenue)}</td><td>{ratio(c.spend, c.purchases) == null ? 'None' : money(c.spend / c.purchases)}</td><td>{times(ratio(c.revenue, c.spend))}</td></tr>)}</tbody></table></div> : <p>No campaigns in this period.</p>}
      </section>
    </>
  )
}
