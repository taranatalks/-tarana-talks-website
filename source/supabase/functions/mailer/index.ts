// TARANA TALKS: the "mailer" function. Sends customers' and owner's emails from contact@taranatalks.com.
// The database calls it as soon as an email is waiting, and every 5 minutes. Only the database knows the token.
// The mailbox password is MAIL_PASSWORD in Supabase > Edge Functions > Secrets, never in this file.
// While there is no working password, nothing is taken here and the Google Sheet sends the emails instead.
import nodemailer from 'npm:nodemailer@11.4.0'

const env = (name: string) => Deno.env.get(name)?.trim() || ''
const DB = env('SUPABASE_URL')
const DB_KEY = env('SUPABASE_SERVICE_ROLE_KEY')
const USER = env('MAIL_USER') || 'contact@taranatalks.com'
const PASSWORD = Deno.env.get('MAIL_PASSWORD') || ''
const HOST = env('MAIL_HOST') || 'smtp.hostinger.com'
const PORT = Number(env('MAIL_PORT') || 465) // Supabase blocks 25 and 587

async function db(name: string, args: Record<string, unknown> = {}) {
  const res = await fetch(`${DB}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: DB_KEY, authorization: `Bearer ${DB_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify(args), signal: AbortSignal.timeout(8000),
  })
  const text = await res.text()
  const data = text ? JSON.parse(text) : null
  if (!res.ok) throw new Error(`${name}: ${data?.code} ${data?.message}`)
  return data
}
function same(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
/** The server's own words, without the password if it ever repeats it. */
const words = (error: any) => {
  const text = `${error?.code || ''} ${error?.message || error}`.trim()
  return (PASSWORD ? text.replaceAll(PASSWORD, '[password]').replaceAll(btoa(unescape(encodeURIComponent(PASSWORD))), '[password]') : text).slice(0, 200)
}

async function run(test: string) {
  const mail = nodemailer.createTransport({ host: HOST, port: PORT, secure: true, auth: { user: USER, pass: PASSWORD || 'none' }, pool: true, maxConnections: 1, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000 })
  const letter = (m: any) => mail.sendMail({ from: { name: 'Tarana Talks', address: USER }, replyTo: USER, to: { name: '', address: m.to }, subject: m.subject, text: m.text, html: m.html, messageId: `<${m.id}@taranatalks.com>` })
  let sent = 0
  try {
    // Signing in comes first. If it fails, no email is taken, so the Sheet can still send them all.
    try { await mail.verify() } catch (error) {
      const why = PASSWORD ? words(error) : error && (error as any).code === 'EAUTH' ? 'No password yet. The mail server answers.' : words(error)
      await db('shop_mailer', { p_ok: false, p_problem: why })
      return { ok: false, why }
    }
    await db('shop_mailer', { p_ok: true, p_problem: '' })
    if (test) await letter({ id: crypto.randomUUID(), to: test, subject: 'Tarana Talks email is working', text: 'This email came from contact@taranatalks.com. Your customers will now get their emails from this address.', html: '<p>This email came from <b>contact@taranatalks.com</b>.</p><p>Your customers will now get their emails from this address.</p>' })
    for (let round = 0; round < 5; round++) {
      const list = await db('shop_mail_claim', { p_max: 10 })
      if (!list.length) break
      for (const m of list) {
        let result: Record<string, unknown> = { id: m.id, ok: true }
        try { await letter(m); sent++ } catch (error) {
          // A refusal for good starts with 5. Anything else, such as a daily limit, is tried again later.
          const code = Number((error as any).responseCode) || 0
          result = { id: m.id, ok: false, quota: code >= 400 && code < 500, error: words(error) }
        }
        await db('shop_mail_result', { p: result })
      }
    }
    return { ok: true, sent }
  } finally { mail.close() }
}

Deno.serve(async (req: Request) => {
  const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
  try {
    if (req.method !== 'POST') return answer(404, { error: 'Not found.' })
    const settings = await db('shop_settings')
    if (!same(req.headers.get('x-cron-token') || '', settings.cron_token)) return answer(401, { error: 'Not allowed.' })
    const body = await req.json().catch(() => ({}))
    return answer(200, await run(typeof body.test === 'string' ? body.test.slice(0, 200) : ''))
  } catch (error) {
    console.error(words(error))
    await db('shop_error', { p_area: 'sending email', p_message: words(error) }).catch(() => {})
    return answer(500, { error: 'Something went wrong.' })
  }
})
