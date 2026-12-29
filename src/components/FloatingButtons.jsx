import { useEffect, useState } from 'react'

export default function FloatingButtons() {
  const [dark, setDark] = useState(() => localStorage.getItem('subway_theme') === 'dark')
  const [showTop, setShowTop] = useState(false)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
    localStorage.setItem('subway_theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 400)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <>
      <button className="fab fab-theme" onClick={() => setDark((d) => !d)} title="Mode sombre / clair">
        {dark ? '☀️' : '🌙'}
      </button>
      {showTop && (
        <button className="fab fab-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} title="Haut de page">
          ↑
        </button>
      )}
    </>
  )
}
