/**
 * Makes smaller AVIF copies of every picture on the site, so a phone never downloads one meant for a large screen.
 * AVIF needs about a third less data than WebP for the same look. A browser without it shows the original (index.html).
 * Copies from the last build are used again when the picture has not changed: they are in the website's own folder.
 * Runs inside the build. A picture that cannot be read is left as it is: the page then shows the original.
 */
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { basename, join } from 'node:path'
import sharp from 'sharp'

const WIDTHS = [160, 320, 480, 640, 800, 1100]
const QUALITY = 62
const MADE = `avif-${QUALITY}-1` // change this when copies must be made afresh
const LAST = fileURLToPath(new URL('../../assets/m/', import.meta.url))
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
  const marks = {}
  const before = await readFile(join(LAST, 'made.json'), 'utf8').then(JSON.parse, () => ({}))
  let failed = 0, again = 0
  const work = async () => {
    for (let item; (item = list.pop());) {
      try {
        const source = await item.read()
        const { width, height, pages } = await sharp(source).metadata()
        if ((pages || 1) > 1) continue // an animation stays as it is
        const mark = `${MADE}-${createHash('sha1').update(source).digest('hex').slice(0, 16)}`
        // The largest copy has the picture's own width, so every size comes from this website and not from storage elsewhere.
        const made = [...WIDTHS.filter((w) => w <= width * 0.86), Math.min(width, 1600)]
        for (const w of made) {
          const file = `${item.name}-${w}.avif`
          if (before[item.name] === mark && await copyFile(join(LAST, file), join(out, file)).then(() => true, () => false)) { again++; continue }
          await writeFile(join(out, file), await sharp(source).resize({ width: w }).avif({ quality: QUALITY, effort: 4 }).toBuffer())
        }
        marks[item.name] = mark
        copies[item.src] = { n: item.name, w: made, h: height }
      } catch (error) { failed++; console.warn(`No smaller copies of ${item.src}: ${error.message}`) }
    }
  }
  await Promise.all([1, 2, 3, 4].map(work))
  await writeFile(join(out, 'made.json'), JSON.stringify(Object.fromEntries(Object.entries(marks).sort(([a], [b]) => a.localeCompare(b)))))
  console.log(`Smaller copies of ${Object.keys(copies).length} pictures, ${again} files kept from the last build${failed ? `, ${failed} left as they are` : ''}`)
  // In a fixed order, so an unchanged site builds to unchanged files.
  return Object.fromEntries(Object.entries(copies).sort(([a], [b]) => a.localeCompare(b)).map(([k, { h, ...v }]) => [k, v]))
}
