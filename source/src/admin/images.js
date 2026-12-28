/**
 * Prepares an uploaded picture in the browser: checks it, makes a smaller WebP for the
 * website, and keeps the original file untouched beside it.
 */
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_MB = 15
const LONGEST = 1800

export const accept = TYPES.join(',')

export const cleanName = (name) => (name || '').replace(/[^\p{L}\p{N}. _-]+/gu, '').slice(0, 120) || 'image'
export function checkFile(file) {
  if (!TYPES.includes(file.type)) throw new Error('Choose a JPG, PNG or WebP image.')
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`This image is larger than ${MAX_MB} MB. Choose a smaller one.`)
}

export async function prepareImage(file) {
  checkFile(file)
  const source = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = source
    try { await img.decode() } catch { throw new Error('This file could not be read as an image. Try saving it again as JPG or PNG.') }
    const scale = Math.min(1, LONGEST / Math.max(img.naturalWidth, img.naturalHeight))
    const width = Math.round(img.naturalWidth * scale)
    const height = Math.round(img.naturalHeight * scale)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, width, height)
    let optimised = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.88))
    // Browsers without WebP export return PNG. Keep the original when that is no smaller.
    if (!optimised || (scale === 1 && optimised.size >= file.size)) optimised = file
    return {
      pending: true, optimised, original: file, width, height,
      name: cleanName(file.name),
      previewUrl: URL.createObjectURL(optimised),
    }
  } finally {
    URL.revokeObjectURL(source)
  }
}

/** True when an image is noticeably different in shape from the frame it is shown in. */
export function willCrop(image, ratio) {
  if (!image?.width || !ratio) return false
  const [w, h] = ratio.split('/').map(Number)
  return Math.abs(image.width / image.height / (w / h) - 1) > 0.04
}
