import { useCallback, useEffect, useState } from 'react'
import { CircleCheck, Circle } from 'lucide-react'
import Button from '../../components/Button.jsx'
import { useAdmin } from '../AdminContext.jsx'
import { ConfirmDialog } from '../ui.jsx'
import { crm } from './api.js'
import { supabaseUrl } from '../../content/repositories/config.js'
import { setTestCode, testCode } from '../../utils/shop.js'

const when = (t) => new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
const adLink = 'utm_source=facebook&utm_medium=paid_social&utm_campaign={{campaign.name}}'

function Copy({ text, label }) {
  const [done, setDone] = useState(false)
  return <div className="copy"><code>{text}</code><Button size="sm" variant="outline" aria-label={`Copy ${label}`} onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000) } catch { /* select it by hand */ } }}>{done ? 'Copied' : 'Copy'}</Button></div>
}
const Check = ({ ok, children }) => <li className={ok ? 'is-ok' : ''}>{ok ? <CircleCheck size={19} aria-label="Done" /> : <Circle size={19} aria-label="Not done" />}<span>{children}</span></li>

export default function Connections({ showTest }) {
  const { notify } = useAdmin()
  const [s, setS] = useState(null)
  const [error, setError] = useState('')
  const [ask, setAsk] = useState(null)
  const [key, setKey] = useState('')
  const [testing, setTesting] = useState(Boolean(testCode()))
  const load = useCallback(() => crm.setup().then((v) => { setS(v); setError('') }).catch((e) => setError(e.message)), [])
  useEffect(() => { load() }, [load])
  if (!s) return error ? <div className="panel" role="alert"><p>{error}</p><Button onClick={load}>Try again</Button></div> : <p className="loading" role="status">Loading</p>
  const seen = s.keys_seen ? JSON.parse(s.keys_seen) : {}
  const live = s.live_enabled === 'true'
  const recent = s.last_sync && Date.now() - Date.parse(s.last_sync) < 36e5

  return (
    <>
      <section className="panel">
        <h2>Razorpay</h2>
        <ul className="checks">
          <Check ok={seen.test}>Test keys added</Check>
          <Check ok={seen.live}>Live keys added</Check>
          <Check ok={seen.webhook}>Webhook secret added</Check>
          <Check ok={s.webhooks > 0}>{s.webhooks > 0 ? `Payment notices arriving, last ${when(s.last_webhook)}` : 'No payment notice received yet'}</Check>
          <Check ok={live && seen.live}>{live && seen.live ? 'Taking real payments' : 'Real payments are off. Customers can leave their details and message you.'}</Check>
        </ul>
        <p className="panel__text">Keys are kept in Supabase and are never shown here. This list updates within 10 minutes{s.last_check ? `. Last checked ${when(s.last_check)}` : ''}.</p>
        <p className="field__label">Webhook address</p>
        <Copy text={`${supabaseUrl}/functions/v1/shop/webhook`} label="webhook address" />
        <div className="btn-row">
          {live ? <Button variant="outline" size="sm" onClick={() => setAsk('off')}>Stop taking payments</Button>
            : <Button variant="accent" size="sm" disabled={!seen.live || !seen.webhook} onClick={() => setAsk('on')}>Start taking real payments</Button>}
        </div>
      </section>

      <section className="panel" id="test" ref={(el) => { if (el && window.location.hash === '#test') { window.history.replaceState(window.history.state, '', window.location.pathname); el.scrollIntoView({ block: 'center' }) } }}>
        <h2>Test checkout</h2>
        <p className="panel__text">Uses Razorpay's test mode in this browser only. Other visitors are not affected, and test orders never mix with real figures.</p>
        <button type="button" className="switch" role="switch" aria-checked={testing} onClick={() => { const on = !testing; setTestCode(on ? s.test_code : ''); setTesting(on); showTest(on) }}><i aria-hidden="true" /><span>Test checkout in this browser</span></button>
        {testing && seen.test && <p className="panel__text">Test checkout is on. Open a product and buy it. In Razorpay choose Netbanking, any bank, then Success or Failure. <a className="link-btn" href="/ebooks/" target="_blank" rel="noopener">Open the website</a></p>}
        {testing && !seen.test && <p className="field__error">Add your Razorpay test keys first.</p>}
        <div className="btn-row"><Button variant="outline" size="sm" onClick={() => setAsk('clear')}>Archive test transactions</Button></div>
      </section>

      <section className="panel">
        <h2>Google Sheet and customer emails</h2>
        <ul className="checks">
          <Check ok={s.sheets_key}>Sheet key created</Check>
          <Check ok={Number(s.sheet_version) >= 3 && s.mail_sent}>{s.mail_sent ? `Last customer email sent ${when(s.mail_sent)}` : 'No customer email sent yet'}{s.mail_waiting > 0 && `. ${s.mail_waiting} waiting`}</Check>
          <Check ok={recent}>{s.last_sync ? `Last updated ${when(s.last_sync)}` : 'The Sheet has not connected yet'}</Check>
        </ul>
        {s.last_sync && !recent && <p className="field__error">The Sheet has not updated for over an hour. Nothing is lost. Open the Sheet and choose Tarana Talks, then Update now.</p>}
        {Number(s.sheet_version) >= 3 && Number(s.sheet_version) < 5 && <p className="panel__text">Your Sheet shows the language after the eBook name. Paste in the newest script to get a separate Purchased Language column.</p>}
        {s.last_sync && !(Number(s.sheet_version) >= 3) && <p className="field__error">Your Sheet uses the older script, so customer emails are not being sent yet. Paste in the new one, then choose Tarana Talks, Send me a test email. Waiting emails go out by themselves after that.</p>}
        {key ? <><p className="panel__text">Copy this key now. It is shown only once. In the Sheet, choose <strong>Tarana Talks, then Connect</strong>, and paste it there.</p><Copy text={key} label="Sheet key" /></> : (
          <div className="btn-row">
            {s.sheet_url && <Button size="sm" href={s.sheet_url}>Open the Google Sheet</Button>}
            <Button variant="outline" size="sm" onClick={() => (s.sheets_key ? setAsk('key') : crm.newSheetsKey().then(setKey, (e) => notify(e.message, 'error')))}>{s.sheets_key ? 'Create a new key' : 'Create Sheet key'}</Button>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Meta advertisement links</h2>
        <p className="panel__text">In Meta Ads Manager, paste this into <strong>URL parameters</strong> for each advertisement. Purchases can then be matched to campaigns. Type campaign names exactly the same in your ad spend entries.</p>
        <Copy text={adLink} label="advertisement parameters" />
      </section>

      {s.errors.length > 0 && <section className="panel"><h2>Problems in the last 7 days</h2><ul className="todo">{s.errors.map((e) => <li key={e.at}><strong>{e.action.replace('error: ', '')}</strong><span>{e.message}. {when(e.at)}</span></li>)}</ul></section>}

      {ask === 'on' && <ConfirmDialog title="Start taking real payments?" confirm="Start" onClose={() => setAsk(null)} onConfirm={async () => { await crm.setLive(true); setAsk(null); notify('Your website now takes real payments'); load() }}><p>Every published product with a price can be bought straight away. Check first that prices are final, a test purchase worked, and you are ready to send customers what they buy.</p></ConfirmDialog>}
      {ask === 'off' && <ConfirmDialog title="Stop taking payments?" confirm="Stop payments" onClose={() => setAsk(null)} onConfirm={async () => { await crm.setLive(false); setAsk(null); notify('Payments are off'); load() }}><p>Customers can still leave their details. Payments already started are still recorded.</p></ConfirmDialog>}
      {ask === 'clear' && <ConfirmDialog title="Archive all test transactions?" confirm="Archive test transactions" onClose={() => setAsk(null)} onConfirm={async () => { const { rows } = await crm.latest(100000, true); const n = rows.length ? await crm.archive(rows.map((o) => o.id), 'Test purchase') : 0; setAsk(null); notify(n ? `${n} test ${n === 1 ? 'transaction' : 'transactions'} archived` : 'There are no test transactions to archive') }}><p>They leave the test figures but are kept under Transactions, Archived. Real customers and orders are not touched.</p></ConfirmDialog>}
      {ask === 'key' && <ConfirmDialog title="Create a new Sheet key?" confirm="Create new key" onClose={() => setAsk(null)} onConfirm={async () => { setKey(await crm.newSheetsKey()); setAsk(null) }}><p>The current key stops working. You will need to paste the new one into the Sheet.</p></ConfirmDialog>}
    </>
  )
}
