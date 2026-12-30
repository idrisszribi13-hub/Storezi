import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useI18n, LANGS } from '../lib/i18n'
import Gallery from '../components/Gallery'
import TikTokVideos from '../components/TikTokVideos'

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
  pending: { icon: '🕒' },
  confirmed: { icon: '✅' },
  picked_up: { icon: '📦' },
  in_transit: { icon: '🚚' },
  delivered: { icon: '🏠' },
  cancelled: { icon: '❌' }
}
const TRACK_STEPS = ['pending', 'confirmed', 'picked_up', 'in_transit', 'delivered']

export default function Home() {
  const { t } = useI18n()
  const [settings, setSettings] = useState({})
  const [tariffs, setTariffs] = useState([])
  const [schedule, setSchedule] = useState([])
  const [trips, setTrips] = useState([])
  const [loading, setLoading] = useState(true)

  const loadData = useCallback(async () => {
    const [settingsRes, tariffsRes, scheduleRes, tripsRes] = await Promise.all([
      supabase.from('settings').select('*'),
      supabase.from('tariffs').select('*').eq('active', true).order('country', { ascending: true }),
      supabase.from('schedule').select('*').eq('active', true).order('pickup_date', { ascending: true }),
      supabase.rpc('get_public_trips')
    ])
    setSettings(Object.fromEntries((settingsRes.data || []).map((x) => [x.key, x.value])))
    setTariffs(tariffsRes.data || [])
    setSchedule(scheduleRes.data || [])
    setTrips(tripsRes.data || [])
    setLoading(false)
  }, [])

  useEffect(() => {
    loadData()
    const channel = supabase
      .channel('public-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedule' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tariffs' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trips' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, loadData)
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [loadData])

  if (loading) return <div className="loading-screen">{t('order_sending')}</div>

  const waNumber = String(settings.whatsapp_number || '27688000000').replace(/\D/g, '')

  return (
    <div className="site">
      <Navbar waNumber={waNumber} />
      <Hero settings={settings} tariffs={tariffs} />
      <main>
        <Features />
        <TripsSection trips={trips} />
        <TariffsSection tariffs={tariffs} />
        <Gallery />
        <TikTokVideos />
        <OrderSection tariffs={tariffs} trips={trips} settings={settings} />
        <ScheduleSection schedule={schedule} trips={trips} />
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

function LangSwitcher() {
  const { lang, setLang } = useI18n()
  return (
    <div className="lang-switcher">
      {LANGS.map((l) => (
        <button
          key={l.code}
          className={lang === l.code ? 'active' : ''}
          onClick={() => setLang(l.code)}
          type="button"
        >
          {l.label}
        </button>
      ))}
    </div>
  )
}

function Navbar({ waNumber }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <a href="#top" className="logo" onClick={() => setOpen(false)}>
          <img
            src="https://zi-store.online/subway_header_logo.png"
            alt="SUBWAY Transport"
            className="logo-img"
          />
        </a>

        <button
          className="burger"
          onClick={() => setOpen(!open)}
          aria-label="Menu"
          type="button"
        >
          ☰
        </button>

        <nav
          className={`nav-links ${open ? 'open' : ''}`}
          onClick={() => setOpen(false)}
        >
          <a href="#tarifs">{t('nav_tariffs')}</a>
          <a href="#commander">{t('nav_order')}</a>
          <a href="#voyages">{t('nav_trips')}</a>
          <a href="#planning">{t('nav_schedule')}</a>
          <a href="#suivi">{t('nav_track')}</a>
          <a href="#contact">{t('nav_contact')}</a>
          <LangSwitcher />
          <a
            className="nav-wa"
            href={`https://wa.me/${waNumber}`}
            target="_blank"
            rel="noreferrer"
          >
            WhatsApp
          </a>
        </nav>
      </div>
    </header>
  )
}
function Hero({ settings, tariffs }) {
  const { t, lang } = useI18n()
  const euMin = tariffs
    .filter((x) => x.direction === 'eu_tn')
    .reduce((m, x) => Math.min(m, Number(x.price_per_kg)), Infinity)
  const tnMin = tariffs
    .filter((x) => x.direction === 'tn_eu')
    .reduce((m, x) => Math.min(m, Number(x.price_per_kg)), Infinity)

  const defaultBg = 'https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=1600&q=80'
  const bgUrl = (settings.hero_image_url || '').trim() || defaultBg

  const title =
    (lang === 'ar' && settings.hero_title_ar) ||
    (lang === 'it' && settings.hero_title_it) ||
    settings.hero_title ||
    t('order_title')

  const subtitle =
    (lang === 'ar' && settings.hero_subtitle_ar) ||
    (lang === 'it' && settings.hero_subtitle_it) ||
    settings.hero_subtitle ||
    t('order_sub')

  return (
    <section className="hero" id="top">
      <div
        className="hero-overlay"
        style={{
          background: `linear-gradient(120deg, rgba(10, 47, 107, 0.50), rgba(10, 47, 107, 0.15)), url("${bgUrl}") center/cover no-repeat`
        }}
      />
      <div className="container hero-content">
        <div className="hero-flags">
          🇮🇹 🇫🇷 🇪🇸 🇧🇪 <span>⇄</span> 🇹🇳
        </div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
        <div className="hero-badges">
          <span>✅ {t('hero_badge1')}</span>
          <span>⚖️ {t('hero_badge2')}</span>
          <span>🚚 {t('hero_badge3')}</span>
          <span>🔒 {t('hero_badge4')}</span>
        </div>
        <div className="hero-actions">
          <a className="btn btn-primary" href="#commander">
            {t('hero_order')}
          </a>
          <a className="btn btn-outline" href="#planning">
            {t('hero_planning')}
          </a>
        </div>
        <div className="hero-stats">
          <div className="stat">
            <strong>{isFinite(euMin) ? euMin.toFixed(2) : '4.00'} €</strong>
            <span>{t('stat_eu')}</span>
          </div>
          <div className="stat">
            <strong>{isFinite(tnMin) ? tnMin.toFixed(0) : '12'} DT</strong>
            <span>{t('stat_tn')}</span>
          </div>
          <div className="stat">
            <strong>4+</strong>
            <span>{t('stat_countries')}</span>
          </div>
          <div className="stat">
            <strong>24/7</strong>
            <span>{t('stat_support')}</span>
          </div>
        </div>
      </div>
    </section>
  )
}

function Features() {
  const { t } = useI18n()
  const items = [
    { icon: '🚚', title: t('feature1_title'), text: t('feature1_text') },
    { icon: '⚖️', title: t('feature2_title'), text: t('feature2_text') },
    { icon: '🔄', title: t('feature3_title'), text: t('feature3_text') },
    { icon: '📲', title: t('feature4_title'), text: t('feature4_text') }
  ]
  return (
    <section className="section reveal">
      <div className="container">
        <div className="section-head">
          <h2>{t('features_title')}</h2>
        </div>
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

function TripsSection({ trips }) {
  const { t, formatDate } = useI18n()
  const upcoming = trips.filter((tr) => tr.status !== 'cancelled')

  return (
    <section className="section alt reveal" id="voyages">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow">{t('trips_eyebrow')}</span>
          <h2>{t('trips_title')}</h2>
          <p>{t('trips_sub')}</p>
        </div>
        {upcoming.length === 0 ? (
          <div className="empty-state">{t('schedule_empty')}</div>
        ) : (
          <div className="trips-grid">
            {upcoming.map((trip) => {
              const booked = Number(trip.booked_weight || 0)
              const max = Number(trip.max_weight_kg || 0)
              const remaining = Math.max(0, max - booked)
              const pct = max > 0 ? Math.min(100, Math.round((booked / max) * 100)) : 0
              const full = remaining <= 0
              return (
                <div className="trip-card" key={trip.id}>
                  <div className="trip-head">
                    <span className="trip-code">{trip.trip_code}</span>
                    <span className={`badge badge-trip-${trip.status}`}>{t(`trips_status_${trip.status}`)}</span>
                  </div>
                  <div className="trip-route">
                    <div>
                      <small>{t('trips_from')}</small>
                      <strong>
                        {flagOf(trip.country)} {trip.origin_city}
                      </strong>
                    </div>
                    <span className="trip-arrow">➔</span>
                    <div>
                      <small>{t('trips_to')}</small>
                      <strong>{trip.destination_port}</strong>
                    </div>
                  </div>
                  <div className="trip-dates">
                    <div>
                      <small>{t('trips_departure')}</small>
                      <strong>{formatDate(trip.departure_date)}</strong>
                    </div>
                    <div>
                      <small>{t('trips_eta')}</small>
                      <strong>{formatDate(trip.arrival_eta)}</strong>
                    </div>
                  </div>
                  <div className="capacity-box">
                    <div className="capacity-labels">
                      <span>
                        {t('trips_capacity')}: {booked.toFixed(1)} / {max.toFixed(0)} kg
                      </span>
                      <strong>{full ? t('trips_full') : `${t('trips_remaining')}: ${remaining.toFixed(1)} kg`}</strong>
                    </div>
                    <div className="capacity-bar">
                      <div className={`capacity-fill ${full ? 'full' : ''}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  {trip.notes && <p className="small muted">{trip.notes}</p>}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

function TariffsSection({ tariffs }) {
  const { t } = useI18n()
  const eu = tariffs.filter((x) => x.direction === 'eu_tn')
  const tn = tariffs.filter((x) => x.direction === 'tn_eu')

  return (
    <section className="section reveal" id="tarifs">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow">{t('tariffs_eyebrow')}</span>
          <h2>{t('tariffs_title')}</h2>
          <p>{t('tariffs_sub')}</p>
        </div>
        <div className="tariff-columns">
          <div className="tariff-panel eu">
            <h3>🇪🇺 {t('tariffs_eu_tn')}</h3>
            <div className="tariff-grid">
              {eu.map((x) => (
                <div className="tariff-item" key={x.id}>
                  <span>
                    {flagOf(x.country)} {x.country}
                  </span>
                  <strong>
                    {Number(x.price_per_kg).toFixed(2)} {symbolOf(x.currency)} / kg
                  </strong>
                </div>
              ))}
            </div>
          </div>
          <div className="tariff-panel tn">
            <h3>🇹🇳 {t('tariffs_tn_eu')}</h3>
            <div className="tariff-grid">
              {tn.map((x) => (
                <div className="tariff-item" key={x.id}>
                  <span>
                    {flagOf(x.country)} {x.country}
                  </span>
                  <strong>
                    {Number(x.price_per_kg).toFixed(2)} {symbolOf(x.currency)} / kg
                  </strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function OrderSection({ tariffs, trips, settings }) {
  const { t, formatDate } = useI18n()
  const [direction, setDirection] = useState('eu_tn')
  const [country, setCountry] = useState('')
  const [weight, setWeight] = useState(5)
  const [parcelType, setParcelType] = useState('Colis / Carton')
  const [tripId, setTripId] = useState('')
  const [form, setForm] = useState({ name: '', phone: '', email: '', fromCity: '', toCity: '', notes: '' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState(null)

  const countries = useMemo(() => tariffs.filter((x) => x.direction === direction), [tariffs, direction])

  useEffect(() => {
    if (countries.length && !countries.some((c) => c.country === country)) {
      setCountry(countries[0].country)
    }
    if (!countries.length) setCountry('')
  }, [countries, country])

  const matchingTrips = useMemo(() => {
    return trips.filter((tr) => {
      if (tr.status === 'cancelled' || tr.status === 'completed') return false
      if (direction === 'eu_tn') return tr.country === country && tr.origin_city
      return tr.destination_port
    })
  }, [trips, country, direction])

  const selectedTrip = matchingTrips.find((tr) => tr.id === tripId) || null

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
    if (!country || !selected) return setError(t('required_fields'))
    if (!form.name.trim() || !form.phone.trim()) return setError(t('required_fields'))
    if (!form.fromCity.trim() || !form.toCity.trim()) return setError(t('required_fields'))
    if (!(numericWeight > 0)) return setError(t('invalid_weight'))

    setSubmitting(true)
    const tracking = 'SUB-' + Date.now().toString().slice(-6) + Math.floor(10 + Math.random() * 90)
    const payload = {
      tracking_code: tracking,
      customer_name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim() || null,
      direction,
      country,
      from_city: form.fromCity.trim(),
      to_city: form.toCity.trim(),
      weight_kg: numericWeight,
      parcel_type: parcelType,
      estimated_price: Number(estimated.toFixed(2)),
      currency,
      status: 'pending',
      trip_id: tripId || null,
      notes: form.notes.trim() || null
    }
    const { data, error: insertError } = await supabase.from('orders').insert(payload).select().single()
    setSubmitting(false)
    if (insertError) return setError(t('sending_error') + insertError.message)
    setResult(data)
  }

  if (result) {
    const waMsg = `Bonjour, je viens de passer une commande.
📦 Code: ${result.tracking_code}
🌍 ${result.country}
⚖️ ${result.weight_kg} kg
💰 ${Number(result.estimated_price).toFixed(2)} ${symbolOf(result.currency)}
📍 ${result.from_city} ➔ ${result.to_city}`
    const waUrl = `https://wa.me/${waNumber}?text=${encodeURIComponent(waMsg)}`

    return (
      <section className="section alt reveal" id="commander">
        <div className="container">
          <div className="result-card">
            <div className="result-icon">🎉</div>
            <h2>{t('order_success_title')}</h2>
            <p>{t('order_success_text')}</p>
            <div className="tracking-big">{result.tracking_code}</div>
            <p className="muted">{t('order_success_contact')}</p>
            <div className="result-actions">
              <a className="btn btn-wa" href={waUrl} target="_blank" rel="noreferrer">
                {t('order_wa_confirm')}
              </a>
              <button
                className="btn btn-outline-dark"
                onClick={() => {
                  setResult(null)
                  setForm({ name: '', phone: '', email: '', fromCity: '', toCity: '', notes: '' })
                }}
              >
                {t('order_new')}
              </button>
            </div>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="section alt reveal" id="commander">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow">{t('order_eyebrow')}</span>
          <h2>{t('order_title')}</h2>
          <p>{t('order_sub')}</p>
        </div>
        <div className="order-layout">
          <form className="form-card" onSubmit={submitOrder}>
            <h3>{t('order_step1')}</h3>
            <div className="form-grid">
              <div className="field">
                <label>{t('order_direction')}</label>
                <select value={direction} onChange={(e) => setDirection(e.target.value)}>
                  <option value="eu_tn">{t('order_eu_tn')}</option>
                  <option value="tn_eu">{t('order_tn_eu')}</option>
                </select>
              </div>
              <div className="field">
                <label>{t('order_country')}</label>
                <select value={country} onChange={(e) => setCountry(e.target.value)}>
                  {countries.map((c) => (
                    <option key={c.id} value={c.country}>
                      {flagOf(c.country)} {c.country}
                    </option>
                  ))}
                  {!countries.length && <option value="">—</option>}
                </select>
              </div>
              <div className="field">
                <label>{t('order_weight')}</label>
                <input type="number" min="0.5" step="0.5" value={weight} onChange={(e) => setWeight(e.target.value)} required />
              </div>
              <div className="field">
                <label>{t('order_type')}</label>
                <select value={parcelType} onChange={(e) => setParcelType(e.target.value)}>
                  <option value="Colis / Carton">{t('order_type_colis')}</option>
                  <option value="Valise">{t('order_type_valise')}</option>
                  <option value="Pièces auto">{t('order_type_auto')}</option>
                  <option value="Électroménager / Électronique">{t('order_type_electro')}</option>
                  <option value="Documents">{t('order_type_docs')}</option>
                  <option value="Autre">{t('order_type_other')}</option>
                </select>
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>{t('order_trip')}</label>
                <select value={tripId} onChange={(e) => setTripId(e.target.value)}>
                  <option value="">{t('order_trip_none')}</option>
                  {matchingTrips.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.trip_code} — {tr.origin_city} ➔ {tr.destination_port} ({formatDate(tr.departure_date)}) — ETA {formatDate(tr.arrival_eta)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <h3>{t('order_step2')}</h3>
            <div className="form-grid">
              <div className="field">
                <label>{t('order_name')}</label>
                <input value={form.name} onChange={update('name')} required />
              </div>
              <div className="field">
                <label>{t('order_phone')}</label>
                <input value={form.phone} onChange={update('phone')} placeholder="+216 ..." required />
              </div>
              <div className="field">
                <label>{t('order_email')}</label>
                <input type="email" value={form.email} onChange={update('email')} placeholder="email@exemple.com" />
              </div>
              <div className="field">
                <label>{t('order_from')}</label>
                <input value={form.fromCity} onChange={update('fromCity')} placeholder="Como" required />
              </div>
              <div className="field">
                <label>{t('order_to')}</label>
                <input value={form.toCity} onChange={update('toCity')} placeholder="Sousse" required />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>{t('order_notes')}</label>
                <textarea rows="2" value={form.notes} onChange={update('notes')} />
              </div>
            </div>
            {error && <div className="alert-error">⚠️ {error}</div>}
            <button className="btn btn-primary btn-block" type="submit" disabled={submitting}>
              {submitting ? t('order_sending') : t('order_submit')}
            </button>
          </form>

          <aside className="summary-card">
            <h3>{t('order_summary')}</h3>
            <div className="summary-row">
              <span>{t('order_sum_trip')}</span>
              <strong>{direction === 'eu_tn' ? t('order_eu_tn') : t('order_tn_eu')}</strong>
            </div>
            <div className="summary-row">
              <span>{t('order_sum_country')}</span>
              <strong>{country ? `${flagOf(country)} ${country}` : '—'}</strong>
            </div>
            <div className="summary-row">
              <span>{t('order_sum_weight')}</span>
              <strong>{numericWeight || 0} kg</strong>
            </div>
            <div className="summary-row">
              <span>{t('order_sum_rate')}</span>
              <strong>{pricePerKg ? `${pricePerKg.toFixed(2)} ${symbol} / kg` : '—'}</strong>
            </div>
            <div className="summary-row">
              <span>{t('order_sum_eta')}</span>
              <strong>
                {selectedTrip?.arrival_eta
                  ? formatDate(selectedTrip.arrival_eta)
                  : matchingTrips[0]?.arrival_eta
                    ? formatDate(matchingTrips[0].arrival_eta)
                    : '—'}
              </strong>
            </div>
            <div className="summary-total">
              <span>{t('order_sum_total')}</span>
              <strong>{estimated ? `${estimated.toFixed(2)} ${symbol}` : '—'}</strong>
            </div>
            <div className="summary-note">
              ⚠️ Le paiement se fait directement auprès de <strong>SUBWAY Transport</strong>. Le chauffeur ne collecte aucun montant.
            </div>
            <p className="muted small">{t('order_disclaimer')}</p>
          </aside>
        </div>
      </div>
    </section>
  )
}

function ScheduleSection({ schedule, trips }) {
  const { t, formatDate } = useI18n()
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

  function etaForItem(item) {
    const match = trips.find(
      (tr) =>
        tr.status !== 'cancelled' &&
        tr.country?.toLowerCase() === item.country?.toLowerCase() &&
        tr.departure_date >= item.pickup_date
    )
    return match?.arrival_eta || null
  }

  return (
    <section className="section reveal" id="planning">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow">{t('schedule_eyebrow')}</span>
          <h2>{t('schedule_title')}</h2>
          <p>{t('schedule_sub')}</p>
        </div>
        <div className="schedule-toolbar">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('schedule_search')} />
          <span className="count-badge">{filtered.length}</span>
        </div>
        {filtered.length === 0 ? (
          <div className="empty-state">{t('schedule_empty')}</div>
        ) : (
          <div className="schedule-grid">
            {filtered.map((item) => {
              const info = dateInfo(item.pickup_date)
              const eta = etaForItem(item)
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
                      ➜ {t('schedule_destination')} : <strong>{item.destination}</strong>
                    </p>
                    {eta && (
                      <p className="small eta-line">
                        🚚 {t('schedule_eta_trip')} : <strong>{formatDate(eta)}</strong>
                      </p>
                    )}
                    {item.notes && <p className="small muted">{item.notes}</p>}
                  </div>
                </div>
              )
            })}
          </div>
        )}
        <div className="schedule-note">📌 {t('schedule_note')}</div>
      </div>
    </section>
  )
}

function TrackSection() {
  const { t, formatDate } = useI18n()
  const [code, setCode] = useState('')
  const [loadingTrack, setLoadingTrack] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  async function search(e) {
    e.preventDefault()
    if (!code.trim()) return setError(t('required_fields'))
    setLoadingTrack(true)
    setError('')
    setResult(null)
    const { data, error: rpcError } = await supabase.rpc('track_order', { p_code: code.trim() })
    setLoadingTrack(false)
    if (rpcError) return setError(t('sending_error') + rpcError.message)
    if (!data || data.length === 0) return setError(t('track_not_found'))
    setResult(data[0])
  }

  const meta = result ? STATUS_META[result.status] || STATUS_META.pending : null
  const activeIndex = result ? TRACK_STEPS.indexOf(result.status) : -1
  const cancelled = result?.status === 'cancelled'

  return (
    <section className="section reveal" id="suivi">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow">{t('track_eyebrow')}</span>
          <h2>{t('track_title')}</h2>
          <p>{t('track_sub')}</p>
        </div>
        <div className="track-card">
          <form className="track-form" onSubmit={search}>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="SUB-12345678" />
            <button className="btn btn-primary" type="submit" disabled={loadingTrack}>
              {loadingTrack ? t('track_searching') : t('track_search')}
            </button>
          </form>
          {error && <div className="alert-error" style={{ marginTop: 14 }}>⚠️ {error}</div>}
          {result && (
            <div className="track-result">
              <div className="track-status-banner">
                <span>{meta.icon}</span>
                <div>
                  <small>{t('track_current')}</small>
                  <strong>{t(`status_${result.status}`)}</strong>
                </div>
              </div>
              {cancelled ? (
                <div className="alert-error">{t('track_cancelled')}</div>
              ) : (
                <div className="timeline">
                  {TRACK_STEPS.map((step, idx) => {
                    const sm = STATUS_META[step]
                    const done = activeIndex >= idx
                    const current = activeIndex === idx
                    return (
                      <div className={`timeline-step ${done ? 'done' : ''} ${current ? 'current' : ''}`} key={step}>
                        <div className="step-circle">{sm.icon}</div>
                        <span>{t(`status_${step}`)}</span>
                      </div>
                    )
                  })}
                </div>
              )}
              {result.trip_code && (
                <div className="trip-track-box">
                  🚚 {t('track_trip')} : <strong>{result.trip_code}</strong>
                  {result.trip_departure && ` — ${t('trips_departure')}: ${formatDate(result.trip_departure)}`}
                  {result.trip_eta && ` — ${t('trips_eta')}: ${formatDate(result.trip_eta)}`}
                </div>
              )}
              <div className="details-grid">
                <div>
                  <span>Code</span>
                  <strong>{result.tracking_code}</strong>
                </div>
                <div>
                  <span>{t('order_sum_trip')}</span>
                  <strong>
                    {result.from_city} ➔ {result.to_city}
                  </strong>
                </div>
                <div>
                  <span>{t('order_sum_country')}</span>
                  <strong>
                    {flagOf(result.country)} {result.country}
                  </strong>
                </div>
                <div>
                  <span>{t('order_sum_weight')}</span>
                  <strong>{Number(result.weight_kg)} kg</strong>
                </div>
                <div>
                  <span>{t('order_type')}</span>
                  <strong>{result.parcel_type || '—'}</strong>
                </div>
                <div>
                  <span>Date</span>
                  <strong>{formatDate(result.created_at?.slice(0, 10))}</strong>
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
  const { t } = useI18n()
  const [form, setForm] = useState({ name: '', phone: '', content: '' })
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const waNumber = String(settings.whatsapp_number || '27688000000').replace(/\D/g, '')

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!form.name.trim() || !form.content.trim()) return setError(t('required_fields'))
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
    <section className="section alt reveal" id="contact">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow">{t('contact_eyebrow')}</span>
          <h2>{t('contact_title')}</h2>
          <p>{t('contact_sub')}</p>
        </div>
        <div className="contact-layout">
          {status === 'sent' ? (
            <div className="form-card">
              <div className="result-icon">✅</div>
              <h3>{t('contact_sent_title')}</h3>
              <p>{t('contact_sent_text')}</p>
              <button className="btn btn-outline-dark" onClick={() => setStatus('idle')}>
                {t('contact_again')}
              </button>
            </div>
          ) : (
            <form className="form-card" onSubmit={submit}>
              <div className="form-grid">
                <div className="field">
                  <label>{t('contact_name')}</label>
                  <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                </div>
                <div className="field">
                  <label>{t('contact_phone')}</label>
                  <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
              </div>
              <div className="field">
                <label>{t('contact_msg')}</label>
                <textarea rows="4" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} required />
              </div>
              {error && <div className="alert-error">⚠️ {error}</div>}
              <button className="btn btn-primary" type="submit" disabled={status === 'sending'}>
                {status === 'sending' ? t('order_sending') : t('contact_send')}
              </button>
            </form>
          )}
          <div className="contact-info">
            <h3>{t('contact_side_title')}</h3>
            <p>{t('contact_side_text')}</p>
            <a
              className="btn btn-wa btn-block"
              href={`https://wa.me/${waNumber}?text=${encodeURIComponent('Bonjour, je souhaite un devis pour un colis.')}`}
              target="_blank"
              rel="noreferrer"
            >
              {t('contact_side_btn')}
            </a>
            <ul>
              <li>✅ {t('hero_badge2')}</li>
              <li>✅ {t('hero_badge3')}</li>
              <li>✅ {t('hero_badge4')}</li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}

function Footer() {
  const { t } = useI18n()
  return (
    <footer className="footer">
      <div className="container footer-grid">
        <div>
          <div className="logo footer-logo">
            SUB<span>WAY</span>
          </div>
          <p>{t('footer_desc')}</p>
        </div>
        <div>
          <h4>{t('footer_nav')}</h4>
          <a href="#tarifs">{t('nav_tariffs')}</a>
          <a href="#voyages">{t('nav_trips')}</a>
          <a href="#commander">{t('nav_order')}</a>
          <a href="#planning">{t('nav_schedule')}</a>
          <a href="#suivi">{t('nav_track')}</a>
        </div>
        <div>
          <h4>{t('footer_contact')}</h4>
          <p>📲 WhatsApp 24/7</p>
        </div>
      </div>
      <div className="container footer-bottom">
        © {new Date().getFullYear()} SUBWAY Transport — {t('footer_rights')}
      </div>
    </footer>
  )
}
