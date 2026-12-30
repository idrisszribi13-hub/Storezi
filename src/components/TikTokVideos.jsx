import { useEffect, useState } from 'react'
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
  const [activeVideo, setActiveVideo] = useState(null)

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
            setVideos(parsed.filter((v) => v && v.url))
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

  if (loading || !videos.length) return null

  return (
    <>
      <section className="section tiktok-section">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow-pill">TikTok</span>
            <h2>
              Nos vidéos <span className="grad-text">TikTok</span>
            </h2>
            <p>Suivez nos colis, voyages et coulisses en vidéo.</p>
          </div>

          <div className="tiktok-grid">
            {videos.map((v, i) => {
              const embed = toEmbedUrl(v.url)
              return (
                <button
                  type="button"
                  className="tiktok-card"
                  key={i}
                  onClick={() => {
                    if (embed) setActiveVideo(v)
                    else window.open(v.url, '_blank', 'noreferrer')
                  }}
                >
                  <div className="tiktok-thumb">
                    <div className="tiktok-play">▶</div>
                    <div className="tiktok-tag">TikTok</div>
                  </div>
                  <div className="tiktok-meta">
                    <strong>{v.title || `Vidéo ${i + 1}`}</strong>
                    <span>Voir la vidéo ↗</span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {activeVideo && (
        <div
          className="tiktok-modal"
          onClick={() => setActiveVideo(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="tiktok-modal-box" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="tiktok-modal-close"
              onClick={() => setActiveVideo(null)}
              aria-label="Fermer"
            >
              ✕
            </button>
            <div className="tiktok-modal-frame">
              <iframe
                src={toEmbedUrl(activeVideo.url)}
                title={activeVideo.title || 'TikTok'}
                allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            </div>
            <div className="tiktok-modal-footer">
              <a
                href={activeVideo.url}
                target="_blank"
                rel="noreferrer"
              >
                Ouvrir sur TikTok ↗
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
