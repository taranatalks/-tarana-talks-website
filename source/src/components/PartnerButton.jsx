import { Handshake } from 'lucide-react'
import Button from './Button.jsx'
import WhatsAppButton from './WhatsAppButton.jsx'
import { backendConnected } from '../content/repositories/config.js'
import { fetchEarly } from '../utils/late.jsx'
import { loadPartnerForm, openPartnerForm } from '../utils/partner.js'

/** Opens the partner form. Where nothing can be saved, it goes straight to WhatsApp instead. */
export default function PartnerButton({ children = 'Become a Partner', variant = 'accent', ...rest }) {
  if (!backendConnected) return <WhatsAppButton variant={variant} {...rest}>{children}</WhatsAppButton>
  return <Button variant={variant} icon={Handshake} aria-haspopup="dialog" onPointerDown={() => fetchEarly(loadPartnerForm)} onClick={openPartnerForm} {...rest}>{children}</Button>
}
