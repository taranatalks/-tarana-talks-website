/**
 * Picks the rules a finished page needs from the full stylesheet. They go inside the page, so its first
 * drawing does not wait for a file. A rule is kept unless it names a class, an id or an element that the page
 * does not have, so what is left out could not have changed anything. The order never changes, and
 * the full stylesheet follows with every rule, so the design is the same with or without this step.
 */
import postcss from 'postcss'

export function firstStyles(css, html) {
  const markup = html.replace(/<script[\s\S]*?<\/script>/g, '')
  const has = new Set(['.is-ready', 'html', 'body', '#root'])
  for (const [, tag] of markup.matchAll(/<([a-z][\w-]*)/gi)) has.add(tag.toLowerCase())
  for (const [, list] of markup.matchAll(/\sclass="([^"]*)"/g)) list.split(/\s+/).forEach((c) => c && has.add(`.${c}`))
  for (const [, id] of markup.matchAll(/\sid="([^"]*)"/g)) has.add(`#${id}`)

  // What stands in brackets is a condition of its own (:not, :is, :has, attributes), so it never counts against a rule.
  const bare = (selector) => {
    let out = '', depth = 0
    for (const c of selector) {
      if (c === '(' || c === '[') depth++
      if (!depth) out += c
      if (c === ')' || c === ']') depth--
    }
    return out.replace(/::?[\w-]+/g, ' ')
  }
  const fits = (selector) => (bare(selector).match(/[.#]?-?[a-z_][\w-]*/gi) || []).every((n) => has.has(/^[.#]/.test(n) ? n : n.toLowerCase()))

  const root = postcss.parse(css)
  root.walkRules((rule) => {
    if (rule.parent.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return
    const kept = rule.selectors.filter(fits)
    if (!kept.length) rule.remove()
    else if (kept.length < rule.selectors.length) rule.selectors = kept
  })
  const used = new Set()
  root.walkDecls(/^animation(-name)?$/, (d) => { (d.value.match(/[a-z][\w-]*/gi) || []).forEach((w) => used.add(w)) })
  root.walkAtRules((rule) => {
    if (/keyframes$/.test(rule.name) ? !used.has(rule.params) : rule.nodes && !rule.nodes.length) rule.remove()
  })
  root.walkComments((c) => { c.remove() })
  return root.toString().replace(/<\//g, '<\\/')
}
