import React, { useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { LanguageProvider } from './lib/i18n'
import './index.css'

const REVEAL_SELECTOR = [
  '.section-head',
  '.feature-card',
  '.tariff-panel',
  '.trip-card',
  '.schedule-card',
  '.form-card',
  '.track-card',
  '.result-card',
  '.contact-info',
  '.footer-grid',
  '.admin-card',
  '.stat-card'
].join(', ')

function UiEffects() {
  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion) return

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    )

    const prepare = () => {
      document.querySelectorAll(REVEAL_SELECTOR).forEach((el) => {
        if (el.dataset.revealReady === '1') return
        el.dataset.revealReady = '1'
        el.classList.add('reveal')

        const rect = el.getBoundingClientRect()
        const inViewport = rect.top < window.innerHeight * 0.95 && rect.bottom > 0

        if (inViewport) {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => el.classList.add('visible'))
          })
        } else {
          observer.observe(el)
        }
      })
    }

    let scheduled = false
    const schedulePrepare = () => {
      if (scheduled) return
      scheduled = true
      requestAnimationFrame(() => {
        scheduled = false
        prepare()
      })
    }

    prepare()

    const mo = new MutationObserver(schedulePrepare)
    mo.observe(document.body, { childList: true, subtree: true })

    return () => {
      observer.disconnect()
      mo.disconnect()
    }
  }, [])

  return null
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <LanguageProvider>
      <UiEffects />
      <App />
    </LanguageProvider>
  </React.StrictMode>
)
