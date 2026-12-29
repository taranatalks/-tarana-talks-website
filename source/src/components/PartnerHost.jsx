import { lateWindow } from '../utils/late.jsx'
import { useEffect, useState } from 'react'
import { loadPartnerForm, onPartnerForm } from '../utils/partner.js'

const PartnerForm = lateWindow(loadPartnerForm, 'Opening the form')
/** Sits once in the page frame. The form is downloaded only when someone asks for it. */
export default function PartnerHost() {
  const [open, setOpen] = useState(false)
  useEffect(() => onPartnerForm(() => setOpen(true)), [])
  return open ? <PartnerForm onClose={() => setOpen(false)} /> : null
}
