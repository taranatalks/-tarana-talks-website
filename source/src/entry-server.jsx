/** Draws one page as HTML while the site is being built. */
import { renderToString } from 'react-dom/server'
import { StaticRouter, useRoutes } from 'react-router-dom'
import { StrictMode } from 'react'
import { ContentProvider } from './content/ContentProvider.jsx'
import { allReady, routes } from './routes.jsx'
import { holdTime } from './utils/time.js'
import { setCopies } from './utils/images.js'

const Pages = () => useRoutes(routes)
export { allReady }
export function draw(path, content, copies, at) {
  holdTime(at)
  setCopies(copies)
  return renderToString(<StrictMode><ContentProvider initial={content}><StaticRouter location={path}><Pages /></StaticRouter></ContentProvider></StrictMode>)
}
