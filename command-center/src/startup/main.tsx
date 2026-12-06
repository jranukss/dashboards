import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './startup.css'
import { StartupPage } from './StartupPage.tsx'
import { startupBridge, stateFromSearch } from './bridge.ts'

const bridge = startupBridge()

createRoot(document.getElementById('root')!).render(<StrictMode>{bridge ? <StartupPage initial={stateFromSearch(window.location.search)} bridge={bridge} /> : null}</StrictMode>)
