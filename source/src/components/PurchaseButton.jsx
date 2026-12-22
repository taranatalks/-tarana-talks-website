import { useRef } from 'react'
import { X } from 'lucide-react'
import Button from './Button.jsx'
import WhatsAppButton from './WhatsAppButton.jsx'
import { enquiryMessage } from '../utils/links.js'
import { isWebLink } from '../content/model.js'
import { formatPrice, unitLabel } from '../utils/format.js'

/**
 * `enquire` opens WhatsApp instead, for full batches and classes without a batch.
 * Goes straight to `item.paymentUrl` when it is set.
 * MISSING INTEGRATION: while it is empty, a dialog explains that checkout is not connected.
 */
export default function PurchaseButton({ item, enquire, children, ...rest }) {
  const dialog = useRef(null)
  if (enquire) return <WhatsAppButton message={enquiryMessage(item.title)} {...rest}>{children}</WhatsAppButton>
  if (isWebLink(item.paymentUrl)) return <Button href={item.paymentUrl} variant="accent" {...rest}>{children}</Button>
  const close = () => dialog.current.close()
  return (
    <>
      <Button variant="accent" aria-haspopup="dialog" onClick={() => dialog.current.showModal()} {...rest}>{children}</Button>
      <dialog ref={dialog} className="dialog" aria-label={`Get ${item.title}`}
        onClick={(e) => e.target === dialog.current && close()}>
        <div className="dialog__inner">
          <button type="button" className="dialog__close" onClick={close} aria-label="Close"><X size={20} /></button>
          <h2>Online checkout opens soon</h2>
          <p>
            You chose <strong>{item.title}</strong> at {item.price == null ? 'a price to be confirmed' : formatPrice(item.price, item.currency)}
            {item.price != null && item.priceUnit && ` ${unitLabel(item.priceUnit)}`}. A payment link has not been added yet.
            You can ask us about it on WhatsApp in the meantime.
          </p>
          <div className="btn-row">
            <WhatsAppButton message={enquiryMessage(item.title)} variant="primary">Ask on WhatsApp</WhatsAppButton>
            <Button variant="outline" onClick={close}>Keep browsing</Button>
          </div>
        </div>
      </dialog>
    </>
  )
}
