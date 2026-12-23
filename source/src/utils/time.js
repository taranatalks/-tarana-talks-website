/** The shared time. utils/clock.js corrects it with the server's clock. Also used at build time. */
let offset = 0
export const now = () => Date.now() + offset
export const setOffset = (ms) => { offset = ms }
