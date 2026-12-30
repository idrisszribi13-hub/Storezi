import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

export default function Gallery() {
  const [images, setImages] = useState([])
  const [loading, setLoading] = useState(true)
  const [activeIndex, setActiveIndex] = useState(0)
  const trackRef = useRef(null)

  useEffect(() => {
    let mounted = true
    async function load() {
      const { data, error } = await supabase
        .from('settings')
        .select('value')
        .eq('key', 'gallery_images')
        .maybeSingle()

      if (!mounted) return
      if (!error && data?.value) {
        try {
          const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value
          if (Array.isArray(parsed)) setImages(parsed.filter(Boolean))
        } catch {
          setImages([])
        }
      }
      setLoading(false)
    }
    load()
    return () => {
      mounted = false
    }
  }, [])

  const scrollTo = (index) => {
    const track = trackRef.current
    if (!track) return
    const card = track.children[index]
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
      setActiveIndex(index)
    }
  }

  const prev = () => scrollTo(Math.max(0, activeIndex - 1))
  const next = () => scrollTo(Math.min(images.length - 1, activeIndex + 1))

  const handleScroll = () => {
    const track = trackRef.current
    if (!track) return
    const trackRect = track.getBoundingClientRect()
    const center = trackRect.left + trackRect.width / 2

    let closest = 0
    let minDist = Infinity
    Array.from(track.children).forEach((child, i) => {
      const rect = child.getBoundingClientRect()
      const childCenter = rect.left + rect.width / 2
      const dist = Math.abs(childCenter - center)
      if (dist < minDist) {
        minDist = dist
        closest = i
      }
    })
    setActiveIndex(closest)
  }

  if (loading || !images.length) return null

  return (
    <section className="section gallery-section">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow-pill">Nos actualités</span>
          <h2>
            Derniers <span className="grad-text">envois & mises à jour</span>
          </h2>
          <p>Photos réelles de nos colis, voyages et actualités.</p>
        </div>

        <div className="gallery-wrap">
          {images.length > 1 && (
            <button className="gallery-arrow left" onClick={prev} aria-label="Précédent">
              ←
            </button>
          )}

          <div className="gallery-track" ref={trackRef} onScroll={handleScroll}>
            {images.map((src, i) => (
              <div className={`gallery-card ${i === activeIndex ? 'active' : ''}`} key={i}>
                <img src={src} alt={`Actualité ${i + 1}`} loading="lazy" />
              </div>
            ))}
          </div>

          {images.length > 1 && (
            <button className="gallery-arrow right" onClick={next} aria-label="Suivant">
              →
            </button>
          )}
        </div>

        {images.length > 1 && (
          <div className="gallery-dots">
            {images.map((_, i) => (
              <button
                key={i}
                className={i === activeIndex ? 'active' : ''}
                onClick={() => scrollTo(i)}
                aria-label={`Aller à l'image ${i + 1}`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
