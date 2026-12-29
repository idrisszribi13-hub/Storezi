import React, { useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { LanguageProvider } from './lib/i18n'
import './index.css'

function ThemeInit() {
  useEffect(() => {
    const saved = localStorage.getItem('subway_theme')
    if (saved === 'dark') document.documentElement.setAttribute('data-theme', 'dark')
    // مراقبة العناصر .reveal عند التمرير
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('visible')
            observer.unobserve(e.target)
          }
        })
      },
      { threshold: 0.12 }
    )
    const scan = () => document.querySelectorAll('.reveal:not(.visible)').forEach((el) => observer.observe(el))
    scan()
    const mo = new MutationObserver(scan)
    mo.observe(document.body, { childList: true, subtree: true })
    return () => { observer.disconnect(); mo.disconnect() }
  }, [])
  return null
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <LanguageProvider>
      <ThemeInit />
      <App />
    </LanguageProvider>
  </React.StrictMode>
)
