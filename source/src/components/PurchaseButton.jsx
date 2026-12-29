import { fetchEarly, lateWindow } from '../utils/late.jsx'
import { useState } from 'react'
import Button from './Button.jsx'
import WhatsAppButton from './WhatsAppButton.jsx'
import { enquiryMessage } from '../utils/links.js'
import { isWebLink } from '../content/model.js'
import { shopEnabled, track } from '../utils/shop.js'

export const loadCheckout = () => import('./CheckoutDialog.jsx')
const CheckoutDialog = lateWindow(loadCheckout, 'Opening checkout')

/**
 * Opens the checkout. `enquire` opens WhatsApp instead, for full batches and classes without one.
 * A product's own `paymentUrl` is used only when the checkout is not connected, because
 * payments made on another page cannot be tracked.
 */
export default function PurchaseButton({ item, enquire, children, ...rest }) {
  const [open, setOpen] = useState(false)
  const clicked = () => track('purchase_click', item.classId || item.id)
  if (enquire) return <WhatsAppButton message={enquiryMessage(item.title)} onClick={clicked} {...rest}>{children}</WhatsAppButton>
  if (!shopEnabled) {
    return isWebLink(item.paymentUrl)
      ? <Button href={item.paymentUrl} variant="accent" buy {...rest}>{children}</Button>
      : <WhatsAppButton message={enquiryMessage(item.title)} {...rest}>{children}</WhatsAppButton>
  }
  return (
    <>
      <Button variant="accent" buy aria-haspopup="dialog" onPointerDown={() => fetchEarly(loadCheckout)} onClick={() => { clicked(); setOpen(true) }} {...rest}>{children}</Button>
      {open && <CheckoutDialog item={item} onClose={() => setOpen(false)} />}
    </>
  )
}
