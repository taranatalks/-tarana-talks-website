import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import Logo from '../components/Logo.jsx'
import Button from '../components/Button.jsx'

export default function SignIn({ mode, initialError = '', onSignIn, onOpenDemo }) {
  const [error, setError] = useState(initialError)
  const [busy, setBusy] = useState(false)
  const [shown, setShown] = useState(false)
  const [pinWrong, setPinWrong] = useState(false)
  const ready = mode === 'backend'

  const submit = async (e) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try { await onSignIn(form.get('email').trim(), form.get('password'), form.get('pin').trim()) } catch (err) { setError(err.message); setPinWrong(err.code === 'pin'); setBusy(false) }
  }

  return (
    <main className="admin sign-in">
      <div className="sign-in__panel">
        <Link to="/" aria-label="Tarana Talks, home"><Logo height={46} /></Link>
        <h1>Staff sign in</h1>
        <form onSubmit={submit}>
          <fieldset disabled={!ready || busy}>
            <div className="field">
              <label className="field__label" htmlFor="email">Email</label>
              <input id="email" name="email" type="email" autoComplete="username" required />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="password">Password</label>
              <div className="with-button">
                <input id="password" name="password" type={shown ? 'text' : 'password'} autoComplete="current-password" required aria-describedby={error && !pinWrong ? 'sign-in-error' : undefined} />
                <button type="button" className="icon-btn" aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}>{shown ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </div>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="login-pin">Permanent Login PIN (Optional)</label>
              <input id="login-pin" name="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={60} placeholder="Enter your permanent login PIN" aria-invalid={pinWrong || undefined} aria-describedby={pinWrong ? 'sign-in-error pin-help' : 'pin-help'} data-1p-ignore data-lpignore="true" />
              <p className="field__help" id="pin-help">With the PIN you stay signed in on this device until you log out. Leave it empty on a phone or computer that is not yours: you are signed out when the browser closes.</p>
            </div>
            {error && <p className="field__error" id="sign-in-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn--primary">{busy ? 'Signing in' : 'Sign in'}</button>
          </fieldset>
        </form>
        {!ready && (
          <div className="sign-in__note">
            <h2>Sign-in is not connected yet</h2>
            <p>Passwords must be checked by a server. This form switches on once the backend is set up, as described in docs/BACKEND-SETUP.md.</p>
            {mode === 'demo' && (
              <>
                <p>Until then you can try the dashboard in demo mode. It has no password, and changes stay in this browser only.</p>
                <Button variant="outline" onClick={onOpenDemo}>Open the demo dashboard</Button>
              </>
            )}
          </div>
        )}
      </div>
    </main>
  )
}
