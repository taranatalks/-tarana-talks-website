import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { ContentProvider } from './content/ContentProvider.jsx'
import { routes } from './routes.jsx'
import './styles/index.css'

const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'
const router = createBrowserRouter(routes, { basename })

createRoot(document.getElementById('root')).render(
  <StrictMode><ContentProvider><RouterProvider router={router} /></ContentProvider></StrictMode>,
)
