/**
 * The shared time. utils/clock.js corrects it with the server's clock. Also used at build time.
 * A page is written at build time and then taken over by the browser. For that one moment both must show the
 * same thing, so the time stands still at the moment of the build until the page is live.
 */
let offset = 0
let still = null
export const now = () => still ?? Date.now() + offset
export const setOffset = (ms) => { offset = ms }
export const holdTime = (ms) => { still = ms }
