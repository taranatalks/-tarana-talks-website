import { useEffect, useRef, useState } from 'react'
import Button from '../components/Button.jsx'

/** Confirmation dialog. `onConfirm` may be async; errors are shown inside the dialog. */
export function ConfirmDialog({ title, children, confirm, onConfirm, onClose, blocked, calm }) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { ref.current.showModal() }, [])
  const run = async () => {
    setBusy(true)
    setError('')
    try { await onConfirm() } catch (e) { setError(e.message); setBusy(false) }
  }
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="confirm-title" onClose={onClose}
      onCancel={(e) => busy && e.preventDefault()}>
      <div className="dialog__inner">
        <h2 id="confirm-title">{title}</h2>
        <div className="dialog__text">{children}</div>
        {error && <p className="field__error" role="alert">{error}</p>}
        <div className="btn-row">
          {!blocked && <Button variant={calm ? undefined : 'danger'} onClick={run} disabled={busy}>{busy ? 'Working' : confirm}</Button>}
          <Button variant="outline" onClick={() => ref.current.close()} disabled={busy}>{blocked ? 'Close' : 'Cancel'}</Button>
        </div>
      </div>
    </dialog>
  )
}

export const StatusBadge = ({ status, words }) => (
  <span className={`badge badge--${status}`}>{status === 'published' ? words?.on || 'Published' : words?.off || 'Draft'}</span>
)

export function PageHeader({ title, text, children }) {
  return (
    <div className="admin-head">
      <div><h1>{title}</h1>{text && <p>{text}</p>}</div>
      {children && <div className="btn-row">{children}</div>}
    </div>
  )
}
