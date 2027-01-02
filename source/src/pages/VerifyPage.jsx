import { useEffect, useState } from 'react'
import { BadgeCheck, CircleAlert, CircleHelp, Clock, FlaskConical } from 'lucide-react'
import PageHero from '../components/PageHero.jsx'
import Button from '../components/Button.jsx'
import { supabaseKey, supabaseUrl } from '../content/repositories/config.js'
import { site } from '../data/site.js'

const date = (d) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))

/** Each status: its look, icon and plain words. */
const answers = {
  Valid: ['is-good', BadgeCheck, 'Tarana Talks issued this certificate. Compare these details with the one you have.'],
  Invalid: ['is-bad', CircleAlert, 'Tarana Talks has marked this certificate as invalid. Do not accept it as proof of completion.'],
  Expired: ['is-over', Clock, 'Tarana Talks issued this certificate, and it has since expired. It is no longer valid.'],
  Test: ['', FlaskConical, 'Tarana Talks made this certificate only to test its system. It was not awarded to a student and proves nothing.'],
}

/** Opened by the QR code on each certificate, or by typing its ID. The answer never includes an email, phone number or our notes. */
export default function VerifyPage() {
  const [id, setId] = useState('')
  const [busy, setBusy] = useState(false)
  const [r, setR] = useState(null)
  const check = async (code) => {
    setBusy(true)
    setR(null)
    try {
      const res = await fetch(`${supabaseUrl}/rest/v1/rpc/certificate_check`, { method: 'POST', headers: { apikey: supabaseKey, 'content-type': 'application/json' }, body: JSON.stringify({ p_code: code.trim() }) })
      setR(res.ok ? await res.json() : { error: true })
    } catch { setR({ error: true }) }
    setBusy(false)
  }
  const word = r?.found && (answers[r.status] ? r.status : r.valid ? 'Valid' : 'Invalid')
  const [look, Icon, text] = answers[word] || []
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('id')
    if (code) { setId(code.slice(0, 30)); check(code.slice(0, 30)) }
  }, [])
  return (
    <>
      <PageHero title="Check a certificate" text="Scan the QR code on a Tarana Talks certificate, or enter its ID here, to confirm that we issued it." />
      <section className="section">
        <div className="container verify">
          <form className="verify__form" onSubmit={(e) => { e.preventDefault(); check(id) }}>
            <label><span>Certificate ID</span><input name="id" required maxLength={30} autoComplete="off" autoCapitalize="characters" spellCheck="false" placeholder="TT-2027-XXXXXX" value={id} onChange={(e) => setId(e.target.value)} /></label>
            <Button type="submit" disabled={busy}>{busy ? 'Checking' : 'Check certificate'}</Button>
          </form>
          <div role="status">
            {r && (r.error || r.busy) && <div className="verify__result"><h2><CircleHelp size={28} aria-hidden="true" />This could not be checked</h2><p>{r.busy ? 'Too many checks came from your connection. Wait ten minutes, then try again.' : 'Check your connection, then try again.'}</p></div>}
            {r?.found === false && <div className="verify__result is-bad"><h2><CircleAlert size={28} aria-hidden="true" />Not Found</h2><p>Tarana Talks has issued no certificate with this ID. Compare each letter and number with the certificate. If it is the same, write to <a className="text-link" href={`mailto:${site.contact.email}`}>{site.contact.email}</a>.</p></div>}
            {r?.found && (
              <div className={`verify__result ${look}`}>
                <h2><Icon size={30} aria-hidden="true" />{word}</h2>
                <p>{text}</p>
                <dl>{[['Certificate ID', r.code], ['Student', r.name], ['Programme or course', r.course], ['Issued on', date(r.issued_on)], ['Issued by', 'Tarana Talks']].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
              </div>
            )}
          </div>
          <p className="verify__note">Certificates checked here are independent institutional certificates issued by Tarana Talks. They recognise a learner&rsquo;s completion or achievement in the stated programme. They are not government-issued qualifications, university degrees or government accreditation.</p>
        </div>
      </section>
    </>
  )
}
