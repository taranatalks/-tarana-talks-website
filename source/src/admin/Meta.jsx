import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ExternalLink } from 'lucide-react'
import Button from '../components/Button.jsx'
import { useAdmin } from './AdminContext.jsx'
import { ConfirmDialog, PageHeader } from './ui.jsx'
import { crm } from './crm/api.js'
import { setTestCode, testCode } from '../utils/shop.js'
import './crm/crm.css'
import './meta.css'

const EVENTS_MANAGER = 'https://business.facebook.com/events_manager2'
const when = (t) => (t ? new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }) : 'Never')
const names = ['PageView', 'ViewContent', 'Search', 'Lead', 'InitiateCheckout', 'Purchase']
const meaning = { PageView: 'Any page opened', ViewContent: 'A product page opened', Search: 'A search on a listing page', Lead: 'Details left without paying', InitiateCheckout: 'Razorpay window opened', Purchase: 'Payment confirmed by Razorpay' }
const statuses = ['Waiting', 'Sending', 'Sent', 'Failed', 'Skipped', 'Browser only']
const isOn = (v) => v === 'true'

export function metaStatus(s) {
  if (!s.meta_pixel && !s.meta_token_end) return ['Not connected', 'Nothing is sent to Meta yet.']
  if (s.meta_problem) return ['Error', s.meta_problem]
  if (!s.meta_pixel || !s.meta_token_end || !s.meta_checked) return ['Configuration required', !s.meta_pixel ? 'Add your Pixel ID in step 1.' : !s.meta_token_end ? 'Add your access token in step 2.' : 'Test the connection in step 3.']
  if (!isOn(s.meta_pixel_on) && !isOn(s.meta_capi_on)) return ['Configuration required', 'The connection works. Switch it on in step 4.']
  return ['Connected', isOn(s.meta_pixel_on) && isOn(s.meta_capi_on) ? 'The Pixel and the Conversions API are both on.' : isOn(s.meta_pixel_on) ? 'Only the Pixel is on. Purchases are not sent until the Conversions API is on.' : 'Only the Conversions API is on.']
}

function Switch({ on, onChange, children, disabled }) {
  return <button type="button" className="switch" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}><i aria-hidden="true" /><span>{children}</span></button>
}
/** A saved token is never shown again. Only its last four characters are known here. */
function Token({ id, label, ending, value, onChange }) {
  const [edit, setEdit] = useState(false)
  if (ending && !edit) return <div className="field"><span className="field__label">{label}</span><p className="meta-token"><code>{'•'.repeat(12)}{ending}</code><button type="button" className="link-btn" onClick={() => setEdit(true)}>Replace</button></p></div>
  return <div className="field"><label className="field__label" htmlFor={id}>{label}</label><input id={id} type="password" autoComplete="off" spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} placeholder={ending ? 'Paste the new token' : 'Paste the token'} /></div>
}
function Step({ n, done, title, children }) {
  return <li className={`meta-step${done ? ' is-done' : ''}`}><span className="meta-step__n" aria-hidden="true">{done ? <Check size={18} /> : n}</span><div><h3>{title}{done && <span className="visually-hidden"> (done)</span>}</h3>{children}</div></li>
}

export default function Meta() {
  const { notify } = useAdmin()
  const [s, setS] = useState(null)
  const [error, setError] = useState('')
  const [days, setDays] = useState(7)
  const [form, setForm] = useState({})
  const [busy, setBusy] = useState('')
  const [result, setResult] = useState(null)
  const [ask, setAsk] = useState(null)
  const [here, setHere] = useState(Boolean(testCode()))
  const [log, setLog] = useState({ test: false, name: '', status: '', rows: null })
  const setup = useRef(null)

  const load = useCallback(() => crm.meta(days).then((v) => { setS(v); setError('') }, (e) => setError(e.message)), [days])
  const loadLog = useCallback(() => crm.metaEvents(log.test, log.name, log.status).then((rows) => setLog((l) => ({ ...l, rows })), (e) => setError(e.message)), [log.test, log.name, log.status])
  useEffect(() => { load() }, [load])
  useEffect(() => { loadLog() }, [loadLog])

  if (!s) return error ? <div className="panel" role="alert"><p>{error}</p><Button onClick={load}>Try again</Button></div> : <p className="loading" role="status">Loading</p>

  const [status, text] = metaStatus(s)
  const field = (k) => form[k] ?? s[k] ?? ''
  const put = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))
  const typed = Object.fromEntries(Object.entries(form).filter(([k, v]) => (k.endsWith('token') ? v.trim() : v !== (s[k] ?? ''))))
  const dirty = Object.keys(typed).length > 0
  const run = async (name, job) => {
    setBusy(name)
    try { await job() } catch (e) { notify(e.message, 'error') }
    setBusy('')
  }
  const save = async () => { if (dirty) { await crm.saveMeta(typed); setForm({}) } }
  const saveOnly = () => run('save', async () => { await save(); await load(); notify('Meta settings saved') })
  const test = (target) => run('test', async () => { setResult(null); await save(); try { setResult({ target, ...await crm.testMeta(target) }) } finally { await load() } })
  const flip = (k, on) => run(k, async () => { await save(); await crm.saveMeta({ [k]: on }); await load() })
  const saveButton = <Button size="sm" variant="outline" onClick={saveOnly} disabled={!dirty || Boolean(busy)}>{busy === 'save' ? 'Saving' : 'Save configuration'}</Button>
  const outcome = (target) => result?.target === target && (
    <p className={`meta-result${result.ok ? ' is-ok' : ''}`} role="status">
      {result.ok ? `Meta accepted the connection${result.name ? ` to "${result.name}"` : ''}.${result.sent ? ' A test event called ConnectionTest should appear in Events Manager, Test events.' : ''}` : result.message}
    </p>)

  const count = (n) => s.counts.find((c) => c.name === n) || {}
  const buys = count('Purchase')
  const canRetry = log.rows?.some((r) => r.status === 'Failed' && r.can_retry)
  const connected = Boolean(s.meta_pixel || s.meta_token_end)

  return (
    <div className="crm">
      <PageHeader title="Meta Pixel and Conversions API" text="Tells Meta what happens on your website after someone sees your ad.">
        <Button size="sm" variant="outline" href={EVENTS_MANAGER} icon={ExternalLink}>Open Events Manager</Button>
      </PageHeader>
      {error && <p className="field__error" role="alert">{error}</p>}

      <section className="panel">
        <div className="panel__head"><h2>{status}</h2>{!connected && <Button size="sm" variant="accent" onClick={() => setup.current.scrollIntoView({ behavior: 'smooth' })}>Connect Meta</Button>}</div>
        <p className="panel__text">{text}</p>
        <dl className="status-list">
          <div><dt>Pixel (browser)</dt><dd>{isOn(s.meta_pixel_on) ? 'On' : 'Off'}{s.meta_pixel && `, ID ${s.meta_pixel}`}</dd></div>
          <div><dt>Conversions API (server)</dt><dd>{isOn(s.meta_capi_on) ? 'On' : 'Off'}{s.meta_token_end ? `, token saved, ends in ${s.meta_token_end}` : ', no token yet'}</dd></div>
          <div><dt>Last answer from Meta</dt><dd>{when(s.meta_ok_at)}</dd></div>
          <div><dt>Test mode</dt><dd>{isOn(s.meta_test_on) ? 'On' : 'Off'}</dd></div>
        </dl>
        {connected && <Button size="sm" variant="outline" onClick={() => setAsk('off')}>Disconnect</Button>}
      </section>

      <section className="panel" ref={setup}>
        <h2>Set up</h2>
        <p className="panel__text">You need two things from Meta: a Pixel ID and an access token. No code. Meta sometimes renames its buttons, so yours may read slightly differently.</p>
        <ol className="meta-steps">
          <Step n={1} done={Boolean(s.meta_pixel)} title="Create a Pixel and copy its ID">
            <ol className="meta-how">
              <li>Open <a href={EVENTS_MANAGER} target="_blank" rel="noopener noreferrer">Meta Events Manager</a> and choose your business.</li>
              <li>Choose Connect data, then Web. Name it Tarana Talks and create it. If Meta asks how to install it, close that window. This website does it for you.</li>
              <li>Open the new Pixel, choose Settings, and copy the Dataset ID or Pixel ID.</li>
            </ol>
            <p className="field__help">Use a new Pixel for this website. One that already runs on another website would mix both sets of customers.</p>
            <div className="field"><label className="field__label" htmlFor="meta-pixel">Pixel ID</label><input id="meta-pixel" inputMode="numeric" autoComplete="off" value={field('meta_pixel')} onChange={(e) => put('meta_pixel')(e.target.value)} placeholder="Only digits" /></div>
          </Step>
          <Step n={2} done={Boolean(s.meta_token_end)} title="Create an access token">
            <ol className="meta-how">
              <li>In the same Pixel, stay in Settings and find Conversions API.</li>
              <li>Under Set up manually, choose Generate access token. You need developer access to the business to see it.</li>
              <li>Copy the whole token and paste it here. Do not send it to anyone.</li>
            </ol>
            <Token key={s.meta_token_end || 'new'} id="meta-token" label="Conversions API access token" ending={s.meta_token_end} value={form.meta_token || ''} onChange={put('meta_token')} />
            <p className="field__help">It is stored encrypted on the server and is never shown again, here or on the website.</p>
          </Step>
          <Step n={3} done={Boolean(s.meta_checked)} title="Test the connection">
            <p>In Events Manager, open the Pixel, choose Test events, and copy the code under server events, such as TEST12345.</p>
            <div className="field"><label className="field__label" htmlFor="meta-code">Test event code</label><input id="meta-code" autoComplete="off" value={field('meta_test_code')} onChange={(e) => put('meta_test_code')(e.target.value)} /></div>
            <div className="btn-row"><Button size="sm" onClick={() => test('main')} disabled={Boolean(busy)}>{busy === 'test' ? 'Asking Meta' : 'Connect and test'}</Button>{saveButton}</div>
            {outcome('main')}
          </Step>
          <Step n={4} done={isOn(s.meta_pixel_on) && isOn(s.meta_capi_on)} title="Switch it on">
            <div className="meta-switches">
              <Switch on={isOn(s.meta_pixel_on)} disabled={Boolean(busy)} onChange={(v) => flip('meta_pixel_on', v)}>Meta Pixel, in the visitor's browser</Switch>
              <Switch on={isOn(s.meta_capi_on)} disabled={Boolean(busy)} onChange={(v) => flip('meta_capi_on', v)}>Conversions API, from the server. Purchases need this one</Switch>
            </div>
            <div className="field"><label className="field__label" htmlFor="meta-consent">Visitor choice</label>
              <select id="meta-consent" value={s.meta_consent || 'ask'} disabled={Boolean(busy)} onChange={(e) => flip('meta_consent', e.target.value)}><option value="ask">Ask first. Send nothing until the visitor allows it</option><option value="notice">Show a notice. Send unless the visitor says no</option></select></div>
            <p className="field__help">Asking first is the safer choice under privacy law, and some visitors will say no, so Meta sees fewer events. The notice brings more data. Ask a legal adviser if you are unsure which one you may use.</p>
          </Step>
        </ol>
      </section>

      <section className="panel">
        <div className="panel__head"><h2>What was recorded</h2>
          <label className="meta-days"><span className="visually-hidden">Period</span><select value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={1}>Last 24 hours</option><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option></select></label></div>
        <p className="panel__text">Sent means Meta received the event. It does not mean Meta linked it to one of your ads. Ads Manager shows that. Test events are not counted here. The Pixel repeats an event with the same ID, so Meta counts it once.</p>
        <div className="table-wrap"><table className="data">
          <thead><tr><th scope="col">Event</th><th scope="col">Recorded</th><th scope="col">Pixel</th><th scope="col">Server, sent</th><th scope="col">Waiting</th><th scope="col">Failed</th><th scope="col">Not allowed</th></tr></thead>
          <tbody>{names.map((n) => { const c = count(n); return <tr key={n}><th scope="row">{n}<small>{meaning[n]}</small></th><td>{c.total || 0}</td><td>{c.browser || 0}</td><td>{c.sent || 0}</td><td>{c.waiting || 0}</td><td>{c.failed || 0}</td><td>{c.skipped || 0}</td></tr> })}</tbody>
        </table></div>
        <h3 className="meta-sub">Purchases</h3>
        <dl className="status-list">
          <div><dt>Confirmed by Razorpay</dt><dd>{s.verified}, including any from before Meta was connected</dd></div>
          <div><dt>Sent to Meta</dt><dd>{buys.sent || 0}{buys.waiting > 0 && `, ${buys.waiting} waiting`}{buys.failed > 0 && `, ${buys.failed} failed`}{buys.skipped > 0 && `, ${buys.skipped} not sent because the buyer did not allow it`}</dd></div>
          <div><dt>Repeats ignored</dt><dd>{s.counts.reduce((n, c) => n + Number(c.duplicates || 0), 0)} across all events. A repeated Razorpay notice is stopped before it gets this far.</dd></div>
          <div><dt>Last Purchase sent</dt><dd>{when(s.last_purchase)}</dd></div>
        </dl>
      </section>

      <section className="panel">
        <div className="panel__head"><h2>Delivery log</h2><Button size="sm" variant="outline" onClick={() => { load(); loadLog() }}>Refresh</Button></div>
        <div className="meta-filters">
          <label><span>Show</span><select value={log.test ? 'test' : 'real'} onChange={(e) => setLog({ ...log, test: e.target.value === 'test' })}><option value="real">Real events</option><option value="test">Test events</option></select></label>
          <label><span>Event</span><select value={log.name} onChange={(e) => setLog({ ...log, name: e.target.value })}><option value="">All</option>{names.map((n) => <option key={n}>{n}</option>)}</select></label>
          <label><span>Status</span><select value={log.status} onChange={(e) => setLog({ ...log, status: e.target.value })}><option value="">All</option>{statuses.map((n) => <option key={n}>{n}</option>)}</select></label>
          {canRetry && <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => run('retry', async () => { const n = await crm.retryMeta(); await Promise.all([load(), loadLog()]); notify(`${n} ${n === 1 ? 'event goes' : 'events go'} out again within 10 minutes`) })}>Retry all failed</Button>}
        </div>
        {!log.rows ? <p className="loading" role="status">Loading</p> : !log.rows.length ? <p className="panel__text">No events here yet.</p> : (
          <ul className="records meta-log">{log.rows.map((r) => (
            <li key={r.id}>
              <div><strong>{r.name}{r.value != null && `, ${r.currency} ${r.value}`}</strong><span>{when(r.event_time)}</span></div>
              <div><span>{[r.content_id, r.order, r.customer].filter(Boolean).join(', ') || 'No product'}</span><span>{r.browser ? 'Browser and server' : 'Server'}{r.duplicates > 0 && `, ${r.duplicates} repeat ignored`}</span><span className="meta-id">{r.event_id}</span></div>
              <div><span className={`badge${r.status === 'Failed' ? ' badge--bad' : ''}`}>{r.status}</span><span>{r.attempts > 0 && `${r.attempts} ${r.attempts === 1 ? 'attempt' : 'attempts'}. `}{r.reason}</span>{r.trace && r.status === 'Failed' && <span className="meta-id">Meta trace {r.trace}</span>}</div>
              {r.status === 'Failed' && (r.can_retry ? <button type="button" className="link-btn" disabled={Boolean(busy)} onClick={() => run('retry', async () => { await crm.retryMeta(r.id); await Promise.all([load(), loadLog()]); notify('It goes out again within 10 minutes, with the same ID') })}>Retry</button> : <span className="field__help">Too old to retry</span>)}
            </li>))}</ul>)}
        <p className="field__help">The newest 100. Names, emails and phone numbers are not kept in this log. Customer and order numbers open in <Link to="/admin/crm">CRM</Link>.</p>
      </section>

      <section className="panel">
        <h2>Test mode</h2>
        <p className="panel__text">Follows one visit, by you, from product page to test payment. Other visitors are not affected.</p>
        <p className="meta-note">Meta says events sent with a test code still count in its ad data. To keep tests fully apart, create a second Pixel called Tarana Talks Test and add it below. Take the test code from that Pixel.</p>
        <div className="fields">
          <div className="field field--half"><label className="field__label" htmlFor="meta-test-pixel">Test Pixel ID (recommended)</label><input id="meta-test-pixel" inputMode="numeric" autoComplete="off" value={field('meta_test_pixel')} onChange={(e) => put('meta_test_pixel')(e.target.value)} /></div>
          <div className="field--half"><Token key={s.meta_test_token_end || 'new'} id="meta-test-token" label="Its access token" ending={s.meta_test_token_end} value={form.meta_test_token || ''} onChange={put('meta_test_token')} /></div>
        </div>
        <div className="btn-row">{saveButton}{s.meta_test_pixel && s.meta_test_token_end && <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => test('test')}>Test this Pixel</Button>}</div>
        {outcome('test')}
        <div className="meta-switches">
          <Switch on={isOn(s.meta_test_on)} disabled={Boolean(busy)} onChange={(v) => flip('meta_test_on', v)}>Record test events</Switch>
          <Switch on={here} disabled={Boolean(busy)} onChange={(on) => run('here', async () => { setTestCode(on ? (await crm.setup()).test_code : ''); setHere(on) })}>Use this browser as the test visitor, with Razorpay in test mode</Switch>
        </div>
        <ol className="meta-how">
          <li>Turn on both switches, then open <a href="/ebooks/" target="_blank" rel="noopener">the website</a>. If it asks about ads, choose Allow.</li>
          <li>Open a product, choose Buy, and pay with Netbanking in Razorpay's test window.</li>
          <li>Watch Test events in Events Manager, and choose Test events in the delivery log above.</li>
          <li>Turn both switches off when you have finished.</li>
        </ol>
      </section>

      {ask === 'off' && <ConfirmDialog title="Disconnect Meta?" confirm="Disconnect" onClose={() => setAsk(null)} onConfirm={async () => { await crm.disconnectMeta(); setForm({}); setResult(null); setAsk(null); notify('Meta is disconnected'); load(); loadLog() }}>
        <p>The Pixel ID, access tokens and test code are deleted here, and nothing more is sent. Payments, orders and your CRM are not affected. To make a token useless everywhere, also remove it in Events Manager.</p></ConfirmDialog>}
    </div>
  )
}
