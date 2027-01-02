// TARANA TALKS: the "certificates" function. Emails one issued certificate, with its stored PDF attached, from contact@taranatalks.com.
// Called by the dashboard with the admin's own sign-in, which the database checks. It uses the same mailbox secrets as "mailer".
import nodemailer from 'npm:nodemailer@11.4.0'

const env = (name: string) => Deno.env.get(name)?.trim() || ''
const DB = env('SUPABASE_URL')
const DB_KEY = env('SUPABASE_SERVICE_ROLE_KEY')
const USER = env('MAIL_USER') || 'contact@taranatalks.com'
const PASSWORD = Deno.env.get('MAIL_PASSWORD') || ''
const HOST = env('MAIL_HOST') || 'smtp.hostinger.com'
const PORT = Number(env('MAIL_PORT') || 465)
const DNS = env('DNS_API') || 'https://cloudflare-dns.com/dns-query'
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'POST' }

class Told extends Error {} // words the admin may see
async function db(name: string, args: Record<string, unknown>, token = DB_KEY) {
  const res = await fetch(`${DB}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: DB_KEY, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(8000) })
  const text = await res.text()
  const data = text ? JSON.parse(text) : null
  if (res.ok) return data
  if (data?.code === 'P0400') throw new Told(data.message)
  if (data?.code === '42501' || res.status === 401) throw new Told('Your session has ended. Sign in again.')
  throw new Error(`${name}: ${data?.code} ${data?.message}`)
}
const words = (error: any) => {
  const text = `${error?.message || error}`.trim()
  return (PASSWORD ? text.replaceAll(PASSWORD, '[password]').replaceAll(btoa(unescape(encodeURIComponent(PASSWORD))), '[password]') : text).slice(0, 180)
}
/** True when the part after the @ does not exist at all, such as gmail.con. Any doubt counts as existing. */
async function nowhere(domain: string) {
  try {
    const res = await fetch(`${DNS}?name=${encodeURIComponent(domain)}&type=MX`, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000) })
    return res.ok && (await res.json()).Status === 3
  } catch { return false }
}

/** Sends it, and says what the mail server answered. */
async function deliver(letter: any): Promise<[string, string]> {
  const domain = letter.to.split('@').pop()
  if (await nowhere(domain)) return ['Failed', `${domain} does not exist, so this address cannot receive email. Check its spelling.`]
  const file = await fetch(`${DB}/storage/v1/object/certificates/${letter.path}`, { headers: { apikey: DB_KEY, authorization: `Bearer ${DB_KEY}` }, signal: AbortSignal.timeout(15000) }).catch(() => null)
  const pdf = file?.ok ? new Uint8Array(await file.arrayBuffer()) : null
  if (!pdf || new TextDecoder().decode(pdf.slice(0, 5)) !== '%PDF-') return ['Retry required', 'The stored PDF could not be read. Nothing was sent.']
  if (!PASSWORD) return ['Retry required', 'The mailbox password is missing in Supabase. Nothing was sent.']
  const mail = nodemailer.createTransport({ host: HOST, port: PORT, secure: true, auth: { user: USER, pass: PASSWORD }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 30000 })
  try {
    const info = await mail.sendMail({
      from: { name: 'Tarana Talks', address: USER }, replyTo: USER, to: { name: '', address: letter.to }, subject: letter.subject, text: letter.text, html: letter.html,
      messageId: `<${letter.key}@taranatalks.com>`, attachments: [{ filename: letter.file, content: pdf as any, contentType: 'application/pdf' }],
    })
    return info.accepted?.length ? ['Sent', ''] : ['Failed', 'The mail server did not accept this address.']
  } catch (error: any) {
    const code = Number(error?.responseCode) || 0
    // A refusal for good starts with 5. A problem with our own mailbox is not the address's fault, so that is tried again.
    if (code >= 500 && error?.code !== 'EAUTH') return ['Failed', `The mail server refused it: ${words(error)}`]
    return ['Retry required', error?.code === 'EAUTH' ? 'Our mailbox could not sign in. Check its password in Supabase.' : `The mail server could not take it just now: ${words(error)}`]
  } finally { mail.close() }
}

Deno.serve(async (req: Request) => {
  const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } })
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  try {
    if (req.method !== 'POST') return answer(404, { error: 'Not found.' })
    const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '')
    const { id, email } = await req.json().catch(() => ({}))
    if (!token || token === DB_KEY || !/^[0-9a-f-]{36}$/.test(id || '')) return answer(401, { error: 'Not allowed.' })
    const letter = await db('cert_send_start', { p_id: id, p_email: typeof email === 'string' ? email.slice(0, 200) : null }, token)
    let result: [string, string]
    try { result = await deliver(letter) } catch (error) { result = ['Retry required', words(error)] }
    const report = () => db('cert_send_result', { p_id: id, p_key: letter.key, p_status: result[0], p_error: result[1] })
    return answer(200, await report().catch(report))
  } catch (error) {
    if (error instanceof Told) return answer(400, { error: error.message })
    console.error(words(error))
    return answer(500, { error: 'The email could not be sent. Try again in a moment.' })
  }
})
