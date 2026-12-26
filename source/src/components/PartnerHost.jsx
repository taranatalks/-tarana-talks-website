import { late } from '../utils/late.jsx'
import { Suspense, useEffect, useState } from 'react'
import { onPartnerForm } from '../utils/partner.js'

const PartnerForm = late(() => import('./PartnerForm.jsx'))
/** Sits once in the page frame. The form is downloaded only when someone asks for it. */
export default function PartnerHost() {
  const [open, setOpen] = useState(false)
  useEffect(() => onPartnerForm(() => setOpen(true)), [])
  return open ? <Suspense fallback={null}><PartnerForm onClose={() => setOpen(false)} /></Suspense> : null
}
