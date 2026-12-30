import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

function extractTikTokId(url) {
  if (!url) return null
  // يدعم /video/ و /photo/
  const m = url.match(/\/(?:video|photo)\/(\d+)/)
  if (m) return m[1]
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
          const parsed = JSON.parse(data.value)
          if (Array.isArray(parsed)) setVideos(parsed)
        } catch {}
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
          <h2>Nos vidéos <span className="grad-text">TikTok</span></h2>
          <p>Suivez nos colis, voyages et coulisses en vidéo.</p>
        </div>

        <div className="tiktok-grid">
          {videos.map((v, i) => {
            const src = toEmbedUrl(v.url)
            if (!src) return null
            return (
              <div className="tiktok-card" key={i}>
                <div className="tiktok-frame">
                  <iframe
                    src={src}
                    title={v.title || `TikTok ${i + 1}`}
                    allow="autoplay; clipboard-write; encrypted-media; picture-in-picture"
                    allowFullScreen
                    loading="lazy"
                  />
                </div>
                {v.title && <div className="tiktok-caption">{v.title}</div>}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
