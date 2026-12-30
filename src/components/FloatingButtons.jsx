import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

const getInitialTheme = () => {
  try {
    return localStorage.getItem('subway_theme') === 'dark'
  } catch {
    return false
  }
}

export default function FloatingButtons() {
  const { pathname } = useLocation()
  const [dark, setDark] = useState(getInitialTheme)
  const [showTop, setShowTop] = useState(() =>
    typeof window !== 'undefined' ? window.scrollY > 400 : false
  )

  useEffect(() => {
    const theme = dark ? 'dark' : 'light'
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem('subway_theme', theme)
    } catch {
      // تجاهل أخطاء التخزين
    }
  }, [dark])

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 400)
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // إخفاء الأزرار داخل لوحة الإدارة
  if (pathname.startsWith('/admin')) return null

  return (
    <>
      <button
        type="button"
        className="fab fab-theme"
        onClick={() => setDark((d) => !d)}
        title={dark ? 'Mode clair' : 'Mode sombre'}
        aria-label={dark ? 'Activer le mode clair' : 'Activer le mode sombre'}
      >
        {dark ? '☀️' : '🌙'}
      </button>

      {showTop && (
        <button
          type="button"
          className="fab fab-top"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          title="Haut de page"
          aria-label="Retour en haut de page"
        >
          ↑
        </button>
      )}
    </>
  )
}
