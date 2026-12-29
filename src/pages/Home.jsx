import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'

const FLAGS = {
  Italie: '🇮🇹',
  France: '🇫🇷',
  Espagne: '🇪🇸',
  Belgique: '🇧🇪',
  Allemagne: '🇩🇪',
  Suisse: '🇨🇭',
  'Pays-Bas': '🇳🇱'
}
const flagOf = (country) => FLAGS[country] || '🌍'
const symbolOf = (currency) => (currency === 'TND' ? 'DT' : '€')

const STATUS_META = {
  pending: { label: 'En attente', icon: '🕒' },
  confirmed: { label: 'Confirmée', icon: '✅' },
  picked_up: { label: 'Ramassée', icon: '📦' },
  in_transit: { label: 'En transit', icon: '🚚' },
  delivered: { label: 'Livrée', icon: '🏠' },
  cancelled: { label: 'Annulée', icon: '❌' }
}
const TRACK_STEPS = ['pending', 'confirmed', 'picked_up', 'in_transit', 'delivered']

export default function Home() {
  const [settings, setSettings] = useState({})
  const [tariffs, setTariffs] = useState([])
  const [schedule, setSchedule] = useState([])
  const [loading, setLoading] = useState(true)

  const loadData = useCallback(async () => {
    const [settingsRes, tariffsRes, scheduleRes] = await Promise.all([
      supabase.from('settings').select('*'),
      supabase.from('tariffs').select('*').eq('active', true).order('country', { ascending: true }),
      supabase.from('schedule').select('*').eq('active', true).order('pickup_date', { ascending: true })
    ])
    setSettings(Object.fromEntries((settingsRes.data || []).map((x) => [x.key, x.value])))
    setTariffs(tariffsRes.data || [])
    setSchedule(scheduleRes.data || [])
    setLoading(false)
  }, [])

  useEffect(() => {
    loadData()
    const channel = supabase
      .channel('public-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedule' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tariffs' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, loadData)
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [loadData])

  if (loading) return <div className="loading-screen">Chargement du site...</div>

  const waNumber = String(settings.whatsapp_number || '27688000000').replace(/\D/g, '')

  return (
    <div className="site">
      <Navbar waNumber={waNumber} />
      <Hero settings={settings} tariffs={tariffs} />
      <main>
        <Features />
        <TariffsSection tariffs={tariffs} />
        <OrderSection tariffs={tariffs} settings={settings} />
        <ScheduleSection schedule={schedule} />
        <TrackSection />
        <ContactSection settings={settings} />
      </main>
      <Footer />
      <a
        className="wa-float"
        href={`https://wa.me/${waNumber}?text=${encodeURIComponent('Bonjour SUBWAY Transport, je souhaite des informations.')}`}
        target="_blank"
        rel="noreferrer"
        aria-label="WhatsApp"
      >
        💬
      </a>
    </div>
  )
}

function Navbar({ waNumber }) {
  const [open, setOpen] = useState(false)
  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <a href="#top" className="logo" onClick={() => setOpen(false)}>
          SUB<span>WAY</span>
          <small>Transport</small>
        </a>
        <button className="burger" onClick={() => setOpen(!open)} aria-label="Menu">
          ☰
        </button>
        <nav className={`nav-links ${open ? 'open' : ''}`} onClick={() => setOpen(false)}>
          <a href="#tarifs">Tarifs</a>
          <a href="#commander">Commander</a>
          <a href="#planning">Ramassage</a>
          <a href="#suivi">Suivi</a>
          <a href="#contact">Contact</a>
          <a className="nav-wa" href={`https://wa.me/${waNumber}`} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
        </nav>
      </div>
    </header>
  )
}

function Hero({ settings, tariffs }) {
  const euMin = tariffs.filter((t) => t.direction === 'eu_tn').reduce((m, t) => Math.min(m, Number(t.price_per_kg)), Infinity)
  const tnMin = tariffs.filter((t) => t.direction === 'tn_eu').reduce((m, t) => Math.min(m, Number(t.price_per_kg)), Infinity)

  const defaultBg = 'https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=1600&q=80'
  const bgUrl = (settings.hero_image_url || '').trim() || defaultBg

  const overlayStyle = {
    background: `linear-gradient(120deg, rgba(10, 47, 107, 0.90), rgba(10, 47, 107, 0.72)), url("${bgUrl}") center/cover no-repeat`
  }

  return (
    <section className="hero" id="top">
      <div className="hero-overlay" style={overlayStyle} />
      <div className="container hero-content">
        <div className="hero-flags">
          🇮🇹 🇫🇷 🇪🇸 🇧🇪 <span>⇄</span> 🇹🇳
        </div>
        <h1>{settings.hero_title || 'Transport de Marchandises Tunisie ⇄ Europe'}</h1>
        <p>
          {settings.hero_subtitle ||
            "Colis, valises et marchandises entre l'Europe et la Tunisie. Tarifs au kilo, ramassage à domicile selon planning."}
        </p>
        <div className="hero-badges">
          <span>✅ Aller-Retour</span>
          <span>⚖️ Tarif au kilo</span>
          <span>🚚 Ramassage à domicile</span>
          <span>🔒 Colis suivis</span>
        </div>
        <div className="hero-actions">
          <a className="btn btn-primary" href="#commander">
            📦 Commander maintenant
          </a>
          <a className="btn btn-outline" href="#planning">
            📅 Voir le planning
          </a>
        </div>
        <div className="hero-stats">
          <div className="stat">
            <strong>{isFinite(euMin) ? euMin.toFixed(2) : '4.00'} €</strong>
            <span>dès / kg Europe ➔ Tunisie</span>
          </div>
          <div className="stat">
            <strong>{isFinite(tnMin) ? tnMin.toFixed(0) : '12'} DT</strong>
            <span>dès / kg Tunisie ➔ Europe</span>
          </div>
          <div className="stat">
            <strong>4+</strong>
            <span>pays desservis</span>
          </div>
          <div className="stat">
            <strong>24/7</strong>
            <span>support WhatsApp</span>
          </div>
        </div>
      </div>
    </section>
  )
}
function Features() {
  const items = [
    { icon: '🚚', title: 'Ramassage à domicile', text: 'Nous récupérons vos colis selon le planning dans les principales villes européennes.' },
    { icon: '⚖️', title: 'Tarif transparent au kilo', text: 'Vous payez selon le poids réel de votre colis, sans frais cachés.' },
    { icon: '🔄', title: 'Aller-Retour', text: 'Europe ➔ Tunisie et Tunisie ➔ Europe : colis, valises, pièces auto et plus.' },
    { icon: '📲', title: 'Suivi & WhatsApp', text: 'Recevez un code de suivi et restez en contact direct avec nous sur WhatsApp.' }
  ]
  return (
    <section className="section">
      <div className="container">
        <div className="features-grid">
          {items.map((item) => (
            <div className="feature-card" key={item.title}>
              <div className="feature-icon">{item.icon}</div>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function TariffsSection({ tariffs }) {
  const eu = tariffs.filter((t) => t.direction === 'eu_tn')
  const tn = tariffs.filter((t) => t.direction === 'tn_eu')

  return (
    <section className="section alt" id="tarifs">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow">Nos tarifs</span>
          <h2>Des prix clairs au kilogramme</h2>
          <p>Tarifs indicatifs pouvant évoluer selon le pays et le type de marchandise. Contactez-nous pour un devis exact.</p>
        </div>
        <div className="tariff-columns">
          <div className="tariff-panel eu">
            <h3>🇪🇺 Europe ➔ 🇹🇳 Tunisie</h3>
            <div className="tariff-grid">
              {eu.length === 0 && <p>Tarifs en cours de mise à jour.</p>}
              {eu.map((t) => (
                <div className="tariff-item" key={t.id}>
                  <span>
                    {flagOf(t.country)} {t.country}
                  </span>
                  <strong>{Number(t.price_per_kg).toFixed(2)} € / kg</strong>
                </div>
              ))}
            </div>
          </div>
          <div className="tariff-panel tn">
            <h3>🇹🇳 Tunisie ➔ 🇪🇺 Europe</h3>
            <div className="tariff-grid">
              {tn.length === 0 && <p>Tarifs en cours de mise à jour.</p>}
              {tn.map((t) => (
                <div className="tariff-item" key={t.id}>
                  <span>
                    {flagOf(t.country)} {t.country}
                  </span>
                  <strong>{Number(t.price_per_kg).toFixed(2)} DT / kg</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function OrderSection({ tariffs, settings }) {
  const [direction, setDirection] = useState('eu_tn')
  const [country, setCountry] = useState('')
  const [weight, setWeight] = useState(5)
  const [parcelType, setParcelType] = useState('Colis / Carton')
  const [form, setForm] = useState({ name: '', phone: '', fromCity: '', toCity: '', notes: '' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState(null)

  const countries = useMemo(() => tariffs.filter((t) => t.direction === direction), [tariffs, direction])

  useEffect(() => {
    if (countries.length && !countries.some((c) => c.country === country)) {
      setCountry(countries[0].country)
    }
    if (!countries.length) setCountry('')
  }, [countries, country])

  const selected = countries.find((c) => c.country === country)
  const pricePerKg = selected ? Number(selected.price_per_kg) : 0
  const currency = selected ? selected.currency : direction === 'eu_tn' ? 'EUR' : 'TND'
  const symbol = symbolOf(currency)
  const numericWeight = parseFloat(weight) || 0
  const estimated = pricePerKg * numericWeight
  const waNumber = String(settings.whatsapp_number || '27688000000').replace(/\D/g, '')

  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  async function submitOrder(e) {
    e.preventDefault()
    setError('')
    if (!country || !selected) return setError('Veuillez choisir un pays et une direction disponibles.')
    if (!form.name.trim() || !form.phone.trim()) return setError('Veuillez renseigner votre nom et votre téléphone.')
    if (!form.fromCity.trim() || !form.toCity.trim()) return setError('Veuillez indiquer les villes de départ et d’arrivée.')
    if (!(numericWeight > 0)) return setError('Veuillez entrer un poids valide (kg).')

    setSubmitting(true)
    const tracking = 'SUB-' + Date.now().toString().slice(-6) + Math.floor(10 + Math.random() * 90)
    const payload = {
      tracking_code: tracking,
      customer_name: form.name.trim(),
      phone: form.phone.trim(),
      direction,
      country,
      from_city: form.fromCity.trim(),
      to_city: form.toCity.trim(),
      weight_kg: numericWeight,
      parcel_type: parcelType,
      estimated_price: Number(estimated.toFixed(2)),
      currency,
      status: 'pending',
      notes: form.notes.trim() || null
    }
    const { data, error: insertError } = await supabase.from('orders').insert(payload).select().single()
    setSubmitting(false)
    if (insertError) {
      setError("Erreur lors de l'envoi : " + insertError.message)
      return
    }
    setResult(data)
  }

  if (result) {
    const waMsg = `Bonjour, je viens de passer une commande.
📦 Code: ${result.tracking_code}
🌍 ${result.country} (${result.direction === 'eu_tn' ? 'Europe ➔ Tunisie' : 'Tunisie ➔ Europe'})
⚖️ ${result.weight_kg} kg
💰 ${Number(result.estimated_price).toFixed(2)} ${symbolOf(result.currency)}
📍 ${result.from_city} ➔ ${result.to_city}`
    const waUrl = `https://wa.me/${waNumber}?text=${encodeURIComponent(waMsg)}`

    return (
      <section className="section" id="commander">
        <div className="container">
          <div className="result-card">
            <div className="result-icon">🎉</div>
            <h2>Demande enregistrée !</h2>
            <p>Voici votre code de suivi, conservez-le précieusement :</p>
            <div className="tracking-big">{result.tracking_code}</div>
            <p className="muted">Notre équipe vous contactera sur WhatsApp pour confirmer le ramassage et le paiement.</p>
            <div className="result-actions">
              <a className="btn btn-wa" href={waUrl} target="_blank" rel="noreferrer">
                💬 Confirmer sur WhatsApp
              </a>
              <button
                className="btn btn-outline-dark"
                onClick={() => {
                  setResult(null)
                  setForm({ name: '', phone: '', fromCity: '', toCity: '', notes: '' })
                }}
              >
                ➕ Nouvelle commande
              </button>
            </div>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="section" id="commander">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow">Commander</span>
          <h2>Envoyez votre colis en quelques clics</h2>
          <p>Remplissez le formulaire ci-dessous. Le prix est calculé automatiquement selon le poids et le pays.</p>
        </div>
        <div className="order-layout">
          <form className="form-card" onSubmit={submitOrder}>
            <h3>1. Votre trajet & colis</h3>
            <div className="form-grid">
              <div className="field">
                <label>Direction</label>
                <select value={direction} onChange={(e) => setDirection(e.target.value)}>
                  <option value="eu_tn">Europe ➔ Tunisie</option>
                  <option value="tn_eu">Tunisie ➔ Europe</option>
                </select>
              </div>
              <div className="field">
                <label>Pays</label>
                <select value={country} onChange={(e) => setCountry(e.target.value)}>
                  {countries.map((c) => (
                    <option key={c.id} value={c.country}>
                      {flagOf(c.country)} {c.country}
                    </option>
                  ))}
                  {!countries.length && <option value="">Aucun tarif disponible</option>}
                </select>
              </div>
              <div className="field">
                <label>Poids (kg)</label>
                <input type="number" min="0.5" step="0.5" value={weight} onChange={(e) => setWeight(e.target.value)} required />
              </div>
              <div className="field">
                <label>Type de colis</label>
                <select value={parcelType} onChange={(e) => setParcelType(e.target.value)}>
                  <option>Colis / Carton</option>
                  <option>Valise</option>
                  <option>Pièces auto</option>
                  <option>Électroménager / Électronique</option>
                  <option>Documents</option>
                  <option>Autre</option>
                </select>
              </div>
            </div>
            <h3>2. Vos coordonnées</h3>
            <div className="form-grid">
              <div className="field">
                <label>Nom complet *</label>
                <input value={form.name} onChange={update('name')} placeholder="Ex: Mohamed Ben Ali" required />
              </div>
              <div className="field">
                <label>Téléphone / WhatsApp *</label>
                <input value={form.phone} onChange={update('phone')} placeholder="Ex: +216 12 345 678" required />
              </div>
              <div className="field">
                <label>Ville de départ *</label>
                <input value={form.fromCity} onChange={update('fromCity')} placeholder="Ex: Como" required />
              </div>
              <div className="field">
                <label>Ville d’arrivée *</label>
                <input value={form.toCity} onChange={update('toCity')} placeholder="Ex: Sousse" required />
              </div>
            </div>
            <div className="field">
              <label>Notes (optionnel)</label>
              <textarea rows="2" value={form.notes} onChange={update('notes')} placeholder="Détails supplémentaires, adresse de ramassage..." />
            </div>
            {error && <div className="alert-error">⚠️ {error}</div>}
            <button className="btn btn-primary btn-block" type="submit" disabled={submitting}>
              {submitting ? 'Envoi en cours...' : '📦 Envoyer ma demande'}
            </button>
          </form>

          <aside className="summary-card">
            <h3>Récapitulatif</h3>
            <div className="summary-row">
              <span>Trajet</span>
              <strong>{direction === 'eu_tn' ? 'Europe ➔ Tunisie' : 'Tunisie ➔ Europe'}</strong>
            </div>
            <div className="summary-row">
              <span>Pays</span>
              <strong>{country ? `${flagOf(country)} ${country}` : '—'}</strong>
            </div>
            <div className="summary-row">
              <span>Poids</span>
              <strong>{numericWeight || 0} kg</strong>
            </div>
            <div className="summary-row">
              <span>Tarif</span>
              <strong>{pricePerKg ? `${pricePerKg.toFixed(2)} ${symbol} / kg` : '—'}</strong>
            </div>
            <div className="summary-total">
              <span>Prix estimé</span>
              <strong>{estimated ? `${estimated.toFixed(2)} ${symbol}` : '—'}</strong>
            </div>
            <p className="muted small">Le prix final peut être ajusté après pesée réelle du colis. Le paiement est confirmé directement avec notre équipe.</p>
            <div className="summary-note">🔒 Aucun paiement en ligne. Nous vous contactons pour valider.</div>
          </aside>
        </div>
      </div>
    </section>
  )
}

function ScheduleSection({ schedule }) {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return schedule
    return schedule.filter((item) =>
      `${item.country} ${item.city} ${item.notes || ''} ${item.destination}`.toLowerCase().includes(q)
    )
  }, [schedule, query])

  function dateInfo(dateStr) {
    if (!dateStr) return { day: '--', month: '', tag: '', past: false }
    const d = new Date(dateStr + 'T00:00:00')
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const diff = Math.round((d - today) / 86400000)
    const day = d.getDate().toString().padStart(2, '0')
    const month = d.toLocaleDateString('fr-FR', { month: 'short' })
    let tag = ''
    if (diff === 0) tag = "Aujourd'hui"
    else if (diff === 1) tag = 'Demain'
    else if (diff < 0) tag = 'Passé'
    else if (diff <= 7) tag = `Dans ${diff} j`
    return { day, month, tag, past: diff < 0 }
  }

  return (
    <section className="section alt" id="planning">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow">Planning de ramassage</span>
          <h2>Quand passons-nous dans votre ville ?</h2>
          <p>Le planning est mis à jour régulièrement par notre équipe. Cherchez votre ville ou pays pour trouver la prochaine date.</p>
        </div>
        <div className="schedule-toolbar">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="🔍 Rechercher une ville ou un pays (ex: Como, Milan, Belgique...)"
          />
          <span className="count-badge">{filtered.length} ville(s)</span>
        </div>
        {filtered.length === 0 ? (
          <div className="empty-state">
            Aucune ville trouvée pour « {query} ». Contactez-nous sur WhatsApp pour organiser un ramassage.
          </div>
        ) : (
          <div className="schedule-grid">
            {filtered.map((item) => {
              const info = dateInfo(item.pickup_date)
              return (
                <div className={`schedule-card ${info.past ? 'past' : ''}`} key={item.id}>
                  <div className="date-badge">
                    <strong>{info.day}</strong>
                    <span>{info.month}</span>
                  </div>
                  <div className="schedule-info">
                    <div className="schedule-top">
                      <span className="country-pill">
                        {flagOf(item.country)} {item.country}
                      </span>
                      {info.tag && <span className={`tag ${info.past ? 'tag-past' : 'tag-soon'}`}>{info.tag}</span>}
                    </div>
                    <h3>{item.city}</h3>
                    <p>
                      ➜ Destination : <strong>{item.destination}</strong>
                    </p>
                    {item.end_date && (
                      <p className="small">
                        Jusqu’au {new Date(item.end_date + 'T00:00:00').toLocaleDateString('fr-FR')}
                      </p>
                    )}
                    {item.notes && <p className="small muted">{item.notes}</p>}
                  </div>
                </div>
              )
            })}
          </div>
        )}
        <div className="schedule-note">
          📌 Les dates peuvent changer selon les conditions de transport. Confirmez toujours avec nous sur WhatsApp avant de préparer votre colis.
        </div>
      </div>
    </section>
  )
}

function TrackSection() {
  const [code, setCode] = useState('')
  const [loadingTrack, setLoadingTrack] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  async function search(e) {
    e.preventDefault()
    if (!code.trim()) return setError('Veuillez entrer votre code de suivi.')
    setLoadingTrack(true)
    setError('')
    setResult(null)
    const { data, error: rpcError } = await supabase.rpc('track_order', { p_code: code.trim() })
    setLoadingTrack(false)
    if (rpcError) return setError('Erreur : ' + rpcError.message)
    if (!data || data.length === 0) return setError('Aucune commande trouvée avec ce code. Vérifiez le code ou contactez-nous.')
    setResult(data[0])
  }

  const meta = result ? STATUS_META[result.status] || STATUS_META.pending : null
  const activeIndex = result ? TRACK_STEPS.indexOf(result.status) : -1
  const cancelled = result?.status === 'cancelled'

  return (
    <section className="section" id="suivi">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow">Suivi de colis</span>
          <h2>Où est mon colis ?</h2>
          <p>Entrez votre code de suivi reçu lors de la commande pour connaître l’état de votre envoi.</p>
        </div>
        <div className="track-card">
          <form className="track-form" onSubmit={search}>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Ex: SUB-12345678" />
            <button className="btn btn-primary" type="submit" disabled={loadingTrack}>
              {loadingTrack ? 'Recherche...' : '🔍 Suivre'}
            </button>
          </form>
          {error && <div className="alert-error" style={{ marginTop: 14 }}>⚠️ {error}</div>}
          {result && (
            <div className="track-result">
              <div className="track-status-banner">
                <span>{meta.icon}</span>
                <div>
                  <small>Statut actuel</small>
                  <strong>{meta.label}</strong>
                </div>
              </div>
              {cancelled ? (
                <div className="alert-error">Cette commande a été annulée. Contactez-nous pour plus d'informations.</div>
              ) : (
                <div className="timeline">
                  {TRACK_STEPS.map((step, idx) => {
                    const sm = STATUS_META[step]
                    const done = activeIndex >= idx
                    const current = activeIndex === idx
                    return (
                      <div className={`timeline-step ${done ? 'done' : ''} ${current ? 'current' : ''}`} key={step}>
                        <div className="step-circle">{sm.icon}</div>
                        <span>{sm.label}</span>
                      </div>
                    )
                  })}
                </div>
              )}
              <div className="details-grid">
                <div>
                  <span>Code de suivi</span>
                  <strong>{result.tracking_code}</strong>
                </div>
                <div>
                  <span>Trajet</span>
                  <strong>
                    {result.from_city} ➔ {result.to_city}
                  </strong>
                </div>
                <div>
                  <span>Pays</span>
                  <strong>
                    {flagOf(result.country)} {result.country}
                  </strong>
                </div>
                <div>
                  <span>Poids</span>
                  <strong>{Number(result.weight_kg)} kg</strong>
                </div>
                <div>
                  <span>Type de colis</span>
                  <strong>{result.parcel_type || '—'}</strong>
                </div>
                <div>
                  <span>Date de création</span>
                  <strong>{new Date(result.created_at).toLocaleDateString('fr-FR')}</strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function ContactSection({ settings }) {
  const [form, setForm] = useState({ name: '', phone: '', content: '' })
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const waNumber = String(settings.whatsapp_number || '27688000000').replace(/\D/g, '')

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!form.name.trim() || !form.content.trim()) return setError('Veuillez remplir votre nom et votre message.')
    setStatus('sending')
    const { error: err } = await supabase.from('messages').insert({
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      content: form.content.trim(),
      read: false
    })
    if (err) {
      setStatus('idle')
      return setError(err.message)
    }
    setStatus('sent')
    setForm({ name: '', phone: '', content: '' })
  }

  return (
    <section className="section alt" id="contact">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow">Contact</span>
          <h2>Une question ? Écrivez-nous</h2>
          <p>Nous répondons rapidement sur WhatsApp ou directement via le formulaire.</p>
        </div>
        <div className="contact-layout">
          {status === 'sent' ? (
            <div className="form-card">
              <div className="result-icon">✅</div>
              <h3>Message envoyé !</h3>
              <p>Merci de nous avoir contactés. Nous vous répondrons dans les plus brefs délais.</p>
              <button className="btn btn-outline-dark" onClick={() => setStatus('idle')}>
                Envoyer un autre message
              </button>
            </div>
          ) : (
            <form className="form-card" onSubmit={submit}>
              <div className="form-grid">
                <div className="field">
                  <label>Nom complet *</label>
                  <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                </div>
                <div className="field">
                  <label>Téléphone / WhatsApp</label>
                  <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
              </div>
              <div className="field">
                <label>Votre message *</label>
                <textarea rows="4" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} required />
              </div>
              {error && <div className="alert-error">⚠️ {error}</div>}
              <button className="btn btn-primary" type="submit" disabled={status === 'sending'}>
                {status === 'sending' ? 'Envoi...' : '✉️ Envoyer le message'}
              </button>
            </form>
          )}
          <div className="contact-info">
            <h3>Parlons de votre colis</h3>
            <p>Notre équipe répond rapidement sur WhatsApp ou par message.</p>
            <a
              className="btn btn-wa btn-block"
              href={`https://wa.me/${waNumber}?text=${encodeURIComponent('Bonjour, je souhaite un devis pour un colis.')}`}
              target="_blank"
              rel="noreferrer"
            >
              💬 Discuter sur WhatsApp
            </a>
            <ul>
              <li>✅ Devis rapide au kilo</li>
              <li>✅ Ramassage selon planning</li>
              <li>✅ Suivi de colis</li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-grid">
        <div>
          <div className="logo footer-logo">
            SUB<span>WAY</span>
          </div>
          <p>Transport de marchandises et colis entre la Tunisie et l’Europe. Rapide, fiable et à prix transparent.</p>
        </div>
        <div>
          <h4>Navigation</h4>
          <a href="#tarifs">Tarifs</a>
          <a href="#commander">Commander</a>
          <a href="#planning">Planning ramassage</a>
          <a href="#suivi">Suivi de colis</a>
        </div>
        <div>
          <h4>Contact</h4>
          <p>📲 WhatsApp : disponible 24/7</p>
          <p>✉️ contact@subway-transport.tn</p>
          <a href="/admin" className="admin-link">
            🔐 Espace administrateur
          </a>
        </div>
      </div>
      <div className="container footer-bottom">© {new Date().getFullYear()} SUBWAY Transport — Tous droits réservés.</div>
    </footer>
  )
}
