/**
 * Makes smaller WebP copies of every picture on the site, so a phone never downloads one meant for a large screen.
 * Runs inside the build. A picture that cannot be read is left as it is: the page then shows the original.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import sharp from 'sharp'

const WIDTHS = [160, 320, 480, 640, 800, 1100]
const FOLDERS = ['scene', 'live-classes', 'courses', 'ebooks', 'achievement']

export async function makeCopies(dist, media) {
  const out = join(dist, 'assets/m')
  await mkdir(out, { recursive: true })
  const list = []
  for (const folder of FOLDERS) {
    for (const file of await readdir(join(dist, 'assets', folder))) {
      if (file.endsWith('.webp') && !file.startsWith('number-')) list.push({ src: `/assets/${folder}/${file}`, name: `${folder}-${basename(file, '.webp')}`, read: () => readFile(join(dist, 'assets', folder, file)) })
    }
  }
  for (const m of media) {
    if (!/^https?:/.test(m.url || '')) continue
    list.push({ src: m.url, name: basename(new URL(m.url).pathname).replace(/\.\w+$/, ''), read: async () => { const res = await fetch(m.url, { signal: AbortSignal.timeout(20000) }); if (!res.ok) throw new Error(res.status); return Buffer.from(await res.arrayBuffer()) } })
  }
  const copies = {}
  let failed = 0
  const work = async () => {
    for (let item; (item = list.pop());) {
      try {
        const source = await item.read()
        const { width, height, pages } = await sharp(source).metadata()
        if ((pages || 1) > 1) continue // an animation stays as it is
        const made = []
        for (const w of WIDTHS) {
          if (w > width * 0.86) break
          const copy = await sharp(source).resize({ width: w }).webp({ quality: 80, alphaQuality: 90, effort: 5, smartSubsample: true }).toBuffer()
          if (copy.length > source.length * 0.88) break
          await writeFile(join(out, `${item.name}-${w}.webp`), copy)
          made.push(w)
        }
        if (made.length) copies[item.src] = { n: item.name, w: made, full: width, h: height }
      } catch (error) { failed++; console.warn(`No smaller copies of ${item.src}: ${error.message}`) }
    }
  }
  await Promise.all([1, 2, 3, 4].map(work))
  console.log(`Smaller copies of ${Object.keys(copies).length} pictures${failed ? `, ${failed} left as they are` : ''}`)
  // In a fixed order, so an unchanged site builds to unchanged files.
  return Object.fromEntries(Object.entries(copies).sort(([a], [b]) => a.localeCompare(b)).map(([k, { h, ...v }]) => [k, v]))
}
