import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

function extractTikTokId(url) {
  if (!url) return null
  // يدعم /video/ و /photo/
  const m1 = url.match(/\/(?:video|photo)\/(\d+)/)
  if (m1) return m1[1]
  // يدعم ?video_id=
  const m2 = url.match(/[?&]video_id=(\d+)/)
  if (m2) return m2[1]
  // يدعم embed/v2/
  const m3 = url.match(/embed\/v2\/(\d+)/)
  if (m3) return m3[1]
  // يدعم embed/ مباشرة
  const m4 = url.match(/embed\/(\d+)/)
  if (m4) return m4[1]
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
            const src = toEmbedUrl(v.url)
            return (
              <div className="tiktok-card" key={i}>
                <div className="tiktok-frame">
                  {src ? (
                    <iframe
                      src={src}
                      title={v.title || `TikTok ${i + 1}`}
                      allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; fullscreen"
                      allowFullScreen
                      loading="lazy"
                      referrerPolicy="strict-origin-when-cross-origin"
                    />
                  ) : (
                    <a
                      href={v.url}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'grid',
                        placeItems: 'center',
                        textAlign: 'center',
                        padding: 16,
                        color: '#e2e8f0',
                        textDecoration: 'none',
                        background: 'linear-gradient(160deg, #0f172a, #1e3a8a)'
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '2rem', marginBottom: 8 }}>🎵</div>
                        <strong>{v.title || 'Voir sur TikTok'}</strong>
                        <div className="small muted" style={{ marginTop: 6 }}>
                          Cliquez pour ouvrir la vidéo
                        </div>
                      </div>
                    </a>
                  )}
                </div>

                {v.title && <div className="tiktok-caption">{v.title}</div>}

                <div style={{ marginTop: 8, textAlign: 'center' }}>
                  <a
                    href={v.url}
                    target="_blank"
                    rel="noreferrer"
                    className="small"
                    style={{ color: '#60a5fa', fontWeight: 600 }}
                  >
                    Ouvrir sur TikTok ↗
                  </a>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
