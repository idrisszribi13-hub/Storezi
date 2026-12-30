import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

function extractTikTokId(url) {
  if (!url) return null
  const m1 = url.match(/\/(?:video|photo)\/(\d+)/)
  if (m1) return m1[1]
  const m2 = url.match(/[?&]video_id=(\d+)/)
  if (m2) return m2[1]
  const m3 = url.match(/embed\/v2\/(\d+)/)
  if (m3) return m3[1]
  return null
}

function toEmbedUrl(url) {
  const id = extractTikTokId(url)
  if (!id) return null
  return `https://www.tiktok.com/embed/v2/${id}?autoplay=0&loop=0`
}

export default function TikTokVideos() {
  const [videos, setVideos] = useState([])
  const [loading, setLoading] = useState(true)
  const [activeIndex, setActiveIndex] = useState(0)
  const trackRef = useRef(null)

  useEffect(() => {
    let mounted = true
    async function load() {
      const { data, error } = await supabase
        .from('settings')
        .select('value')
        .eq('key', 'tiktok_videos')
        .maybeSingle()

      if (!mounted) return
      if (!error && data?.value) {
        try {
          const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value
          if (Array.isArray(parsed)) {
            setVideos(parsed.filter((v) => v && v.url && toEmbedUrl(v.url)))
          }
        } catch {
          setVideos([])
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
  const next = () => scrollTo(Math.min(videos.length - 1, activeIndex + 1))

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

  if (loading || !videos.length) return null

  return (
    <section className="section tiktok-section">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow-pill">TikTok</span>
          <h2>
            Nos vidéos <span className="grad-text">TikTok</span>
          </h2>
          <p>Suivez nos colis, voyages et coulisses en vidéo.</p>
        </div>

        <div className="tiktok-wrap">
          {videos.length > 1 && (
            <button className="tiktok-arrow left" onClick={prev} aria-label="Précédent">
              ←
            </button>
          )}

          <div className="tiktok-track" ref={trackRef} onScroll={handleScroll}>
            {videos.map((v, i) => {
              const src = toEmbedUrl(v.url)
              return (
                <div
                  className={`tiktok-card ${i === activeIndex ? 'active' : ''}`}
                  key={i}
                >
                  <div className="tiktok-frame">
                    <iframe
                      src={src}
                      title={v.title || `TikTok ${i + 1}`}
                      allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; fullscreen"
                      allowFullScreen
                      loading="lazy"
                    />
                  </div>
                  {v.title && <div className="tiktok-caption">{v.title}</div>}
                </div>
              )
            })}
          </div>

          {videos.length > 1 && (
            <button className="tiktok-arrow right" onClick={next} aria-label="Suivant">
              →
            </button>
          )}
        </div>

        {videos.length > 1 && (
          <div className="tiktok-dots">
            {videos.map((_, i) => (
              <button
                key={i}
                className={i === activeIndex ? 'active' : ''}
                onClick={() => scrollTo(i)}
                aria-label={`Aller à la vidéo ${i + 1}`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
