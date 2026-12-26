import { asset } from '../utils/links.js'

const sizes = { horizontal: [288, 55], vertical: [215, 110], mark: [121, 110] }

/** variant: horizontal | vertical | mark. tone: color | black | white */
export default function Logo({ variant = 'horizontal', tone = 'color', height = 44, lazy }) {
  const [w, h] = sizes[variant]
  const file = variant === 'mark' ? `mark-${tone}` : `logo-${variant}-${tone}`
  return (
    <img className="logo" src={asset(`/assets/logo/${file}.svg`)} alt="Tarana Talks" loading={lazy ? 'lazy' : undefined}
      height={height} width={Math.round((height * w) / h)} />
  )
}
