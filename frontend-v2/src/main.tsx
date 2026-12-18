import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { z } from 'zod'
import { App } from './App'
import './index.css'
import { registerPwa } from './lib/pwa'

// Validierungsmeldungen von zod auf Deutsch
z.config(z.locales.de())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD) registerPwa()
