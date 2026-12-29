import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// If the site is hosted in a sub-folder (a GitHub Pages project site, for example),
// build with BASE_PATH=/folder-name/ npm run build
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  // The manifest tells scripts/generate-static-pages.mjs which files each page needs. It is not published.
  build: {
    manifest: true,
    assetsInlineLimit: 5000, // the small paper texture sits in the stylesheet, so it never arrives late
  },
})
