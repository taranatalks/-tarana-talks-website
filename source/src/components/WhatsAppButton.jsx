import { MessageCircle } from 'lucide-react'
import Button from './Button.jsx'
import { whatsappLink } from '../utils/links.js'

/** Opens WhatsApp with a prefilled message. Defaults to the partnership message. */
export default function WhatsAppButton({ message, children = 'Connect on WhatsApp', variant = 'accent', ...rest }) {
  return <Button href={whatsappLink(message)} variant={variant} icon={MessageCircle} {...rest}>{children}</Button>
}
