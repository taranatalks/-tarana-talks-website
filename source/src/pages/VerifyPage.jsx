import { useEffect, useState } from 'react'
import { BadgeCheck, CircleAlert, CircleHelp } from 'lucide-react'
import PageHero from '../components/PageHero.jsx'
import Button from '../components/Button.jsx'
import { supabaseKey, supabaseUrl } from '../content/repositories/config.js'
import { site } from '../data/site.js'

const date = (d) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))

/** Anyone can check a Certificate ID here. The answer never includes the student's name or email. */
export default function VerifyPage() {
  const [id, setId] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [r, setR] = useState(null)
  const check = async (code, who) => {
    setBusy(true)
    setR(null)
    try {
      const res = await fetch(`${supabaseUrl}/rest/v1/rpc/certificate_check`, { method: 'POST', headers: { apikey: supabaseKey, 'content-type': 'application/json' }, body: JSON.stringify({ p_code: code.trim(), p_name: who.trim() || null }) })
      setR(res.ok ? await res.json() : { error: true })
    } catch { setR({ error: true }) }
    setBusy(false)
  }
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('id')
    if (code) { setId(code.slice(0, 30)); check(code.slice(0, 30), '') }
  }, [])
  const mismatch = r?.found && r.valid && r.name_matches === false
  const good = r?.found && r.valid && !mismatch
  return (
    <>
      <PageHero title="Check a certificate" text="Enter the ID printed on a Tarana Talks certificate to confirm that we issued it." />
      <section className="section">
        <div className="container verify">
          <form className="verify__form" onSubmit={(e) => { e.preventDefault(); check(id, name) }}>
            <label><span>Certificate ID</span><input name="id" required maxLength={30} autoComplete="off" autoCapitalize="characters" spellCheck="false" placeholder="TT-2027-XXXXXX" value={id} onChange={(e) => setId(e.target.value)} /></label>
            <label><span>Name on the certificate (optional)</span><input name="name" maxLength={80} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /><small>We tell you whether it matches. To protect our students, we never show a name here.</small></label>
            <Button type="submit" disabled={busy}>{busy ? 'Checking' : 'Check certificate'}</Button>
          </form>
          <div role="status">
            {r && (r.error || r.busy) && <div className="verify__result"><h2><CircleHelp size={28} aria-hidden="true" />This could not be checked</h2><p>{r.busy ? 'Too many checks came from your connection. Wait ten minutes, then try again.' : 'Check your connection, then try again.'}</p></div>}
            {r?.found === false && <div className="verify__result is-bad"><h2><CircleAlert size={28} aria-hidden="true" />No certificate has this ID</h2><p>Compare each letter and number with the certificate. If it is the same, write to <a className="text-link" href={`mailto:${site.contact.email}`}>{site.contact.email}</a>.</p></div>}
            {r?.found && (
              <div className={`verify__result ${good ? 'is-good' : 'is-bad'}`}>
                <h2>{good ? <BadgeCheck size={30} aria-hidden="true" /> : <CircleAlert size={28} aria-hidden="true" />}{good ? 'This certificate is genuine' : mismatch ? 'The name does not match' : 'This certificate is no longer valid'}</h2>
                <p>{good ? `Issued by Tarana Talks.${r.name_matches ? ' The name you entered matches our record.' : ' To be sure it belongs to the person showing it, enter the name on it too.'}` : mismatch ? 'We issued a certificate with this ID, but to a different name. Check the spelling.' : 'Tarana Talks issued it and has since withdrawn it.'}</p>
                <dl>{[['Certificate ID', r.code], ['Course or class', r.course], ['Category', r.category], ['Completed on', date(r.completed_on)], ['Issued on', date(r.issued_on)]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  )
}
