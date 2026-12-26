import { asset } from '../utils/links.js'

/**
 * The finish on every button that leads to payment: the logo mark and a slow sweep of light.
 * Purely decorative. It ignores the pointer and has no script, so it can never delay a click.
 * Use it through <Button buy>, or inside any element with the class `btn--buy`.
 */
export default function BuyFx() {
  return <><span className="btn__fx" aria-hidden="true" /><img className="btn__mark" src={asset('/assets/logo/mark-color.svg')} width="24" height="22" alt="" /></>
}
