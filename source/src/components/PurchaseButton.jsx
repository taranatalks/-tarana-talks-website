import { fetchEarly, lateWindow } from '../utils/late.jsx'
import { useState } from 'react'
import Button from './Button.jsx'
import WhatsAppButton from './WhatsAppButton.jsx'
import { enquiryMessage } from '../utils/links.js'
import { isWebLink, productTypes } from '../content/model.js'
import { mustChoose } from '../data/languages.js'
import { shopEnabled, track } from '../utils/shop.js'

export const loadCheckout = () => import('./CheckoutDialog.jsx')
const CheckoutDialog = lateWindow(loadCheckout, 'Opening checkout')

/**
 * Opens the checkout. An eBook sold in two languages needs `item.language` first: see LanguagePicker. `enquire` opens WhatsApp instead, for full batches and classes without one.
 * A product's own `paymentUrl` is used only when the checkout is not connected, because
 * payments made on another page cannot be tracked.
 */
export default function PurchaseButton({ item, enquire, ask, children, ...rest }) {
  const [open, setOpen] = useState(false)
  const clicked = () => track('purchase_click', item.classId || item.id)
  const undecided = shopEnabled && !enquire && mustChoose(item) && !item.language
  // On the product's own page `ask` points to the choice. Anywhere else, the button leads to that page.
  if (undecided) return ask ? <Button variant="accent" buy {...rest} onClick={ask}>{children}</Button> : <Button variant="accent" {...rest} to={`${productTypes[item.type].base}/${item.slug}#language`}>Choose language</Button>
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
