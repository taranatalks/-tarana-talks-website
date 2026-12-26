import { Link } from 'react-router-dom'
import BuyFx from './BuyFx.jsx'

/** Renders a router link (`to`), an external link (`href`) or a button (`onClick`). `buy` is only for buttons that lead to payment. */
export default function Button({ to, href, variant = 'primary', size, icon: Icon, buy, children, className = '', ...rest }) {
  const cls = ['btn', `btn--${variant}`, size && `btn--${size}`, buy && 'btn--buy', className].filter(Boolean).join(' ')
  const inner = <>{buy && <BuyFx />}{Icon && <Icon size={18} strokeWidth={2} aria-hidden="true" />}<span>{children}</span></>
  if (to) return <Link to={to} className={cls} {...rest}>{inner}</Link>
  if (href) return <a href={href} className={cls} target="_blank" rel="noopener noreferrer" {...rest}>{inner}</a>
  return <button type="button" className={cls} {...rest}>{inner}</button>
}
