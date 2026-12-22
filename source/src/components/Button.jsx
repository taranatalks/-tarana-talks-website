import { Link } from 'react-router-dom'

/** Renders a router link (`to`), an external link (`href`) or a button (`onClick`). */
export default function Button({ to, href, variant = 'primary', size, icon: Icon, children, className = '', ...rest }) {
  const cls = ['btn', `btn--${variant}`, size && `btn--${size}`, className].filter(Boolean).join(' ')
  const inner = <>{Icon && <Icon size={18} strokeWidth={2} aria-hidden="true" />}<span>{children}</span></>
  if (to) return <Link to={to} className={cls} {...rest}>{inner}</Link>
  if (href) return <a href={href} className={cls} target="_blank" rel="noopener noreferrer" {...rest}>{inner}</a>
  return <button type="button" className={cls} {...rest}>{inner}</button>
}
