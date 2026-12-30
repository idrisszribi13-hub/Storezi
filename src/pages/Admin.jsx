import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useI18n, LANGS } from '../lib/i18n'
import { generateTripManifestPdf, generateFilteredOrdersManifestPdf } from '../lib/pdf'
import { sendStatusNotification, waLink } from '../lib/notifications'

const STATUS_OPTIONS = [
  { value: 'pending', labelKey: 'status_pending' },
  { value: 'confirmed', labelKey: 'status_confirmed' },
  { value: 'picked_up', labelKey: 'status_picked_up' },
  { value: 'in_transit', labelKey: 'status_in_transit' },
  { value: 'delivered', labelKey: 'status_delivered' },
  { value: 'cancelled', labelKey: 'status_cancelled' }
]

const TRIP_STATUS_OPTIONS = [
  { value: 'scheduled', labelKey: 'trips_status_scheduled' },
  { value: 'loading', labelKey: 'trips_status_loading' },
  { value: 'departed', labelKey: 'trips_status_departed' },
  { value: 'arrived', labelKey: 'trips_status_arrived' },
  { value: 'completed', labelKey: 'trips_status_completed' },
  { value: 'cancelled', labelKey: 'trips_status_cancelled' }
]

const TABS = [
  { id: 'overview', labelKey: 'admin_tab_overview', icon: '📊' },
  { id: 'schedule', labelKey: 'admin_tab_schedule', icon: '📅' },
  { id: 'trips', labelKey: 'admin_tab_trips', icon: '🚚' },
  { id: 'tariffs', labelKey: 'admin_tab_tariffs', icon: '💰' },
  { id: 'orders', labelKey: 'admin_tab_orders', icon: '📦' },
  { id: 'messages', labelKey: 'admin_tab_messages', icon: '✉️' },
  { id: 'settings', labelKey: 'admin_tab_settings', icon: '⚙️' }
]

const FLAGS = { Italie: '🇮🇹', France: '🇫🇷', Espagne: '🇪🇸', Belgique: '🇧🇪' }
const flagOf = (c) => FLAGS[c] || '🌍'

const emptySchedule = {
  id: null,
  country: 'Italie',
  city: '',
  pickup_date: '',
  end_date: '',
  destination: 'Tunisie',
  notes: '',
  active: true
}

const emptyTariff = {
  id: null,
  direction: 'eu_tn',
  country: '',
  price_per_kg: '',
  currency: 'EUR',
  active: true
}

const emptyTrip = {
  id: null,
  trip_code: '',
  country: 'Italie',
  origin_city: '',
  destination_port: 'Radès / Tunis',
  departure_date: '',
  arrival_eta: '',
  max_weight_kg: 1000,
  driver_name: '',
  driver_phone: '',
  vehicle_plate: '',
  status: 'scheduled',
  notes: '',
  active: true
}

export default function Admin() {
  const { lang, setLang, t } = useI18n()
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)

  const [tab, setTab] = useState('overview')
  const [data, setData] = useState({
    orders: [],
    messages: [],
    schedule: [],
    tariffs: [],
    trips: [],
    notifications: [],
    settings: {}
  })
  const [loadingData, setLoadingData] = useState(false)
  const [accessError, setAccessError] = useState('')

  const [scheduleForm, setScheduleForm] = useState(emptySchedule)
  const [editingScheduleId, setEditingScheduleId] = useState(null)
  const [tariffForm, setTariffForm] = useState(emptyTariff)
  const [tripForm, setTripForm] = useState(emptyTrip)
  const [editingTripId, setEditingTripId] = useState(null)
  const [orderSearch, setOrderSearch] = useState('')
  const [orderStatusFilter, setOrderStatusFilter] = useState('all')
  const [orderTripFilter, setOrderTripFilter] = useState('all')
  const [settingsForm, setSettingsForm] = useState({})
  const [uploadingHero, setUploadingHero] = useState(false)
  const [notifyingId, setNotifyingId] = useState(null)
  const [lastNotify, setLastNotify] = useState(null)

  const formatDateTime = (iso) => {
    if (!iso) return '—'
    const locale = lang === 'ar' ? 'ar-TN' : lang === 'it' ? 'it-IT' : 'fr-FR'
    return new Date(iso).toLocaleString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setAuthLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const loadAll = useCallback(async () => {
    setLoadingData(true)
    setAccessError('')
    const { data: adminFlag, error: adminError } = await supabase.rpc('is_admin')
    if (adminError || !adminFlag) {
      setAccessError(t('admin_access_denied'))
      setLoadingData(false)
      return
    }
    const [ordersRes, messagesRes, scheduleRes, tariffsRes, tripsRes, notificationsRes, settingsRes] = await Promise.all([
      supabase.from('orders').select('*').order('created_at', { ascending: false }),
      supabase.from('messages').select('*').order('created_at', { ascending: false }),
      supabase.from('schedule').select('*').order('pickup_date', { ascending: true }),
      supabase.from('tariffs').select('*').order('direction').order('country'),
      supabase.from('trips').select('*').order('departure_date', { ascending: true }),
      supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
      supabase.from('settings').select('*')
    ])
    const firstError = [ordersRes, messagesRes, scheduleRes, tariffsRes, tripsRes, notificationsRes, settingsRes]
      .map((r) => r.error)
      .find(Boolean)
    if (firstError) setAccessError(t('admin_load_error') + firstError.message)
    setData({
      orders: ordersRes.data || [],
      messages: messagesRes.data || [],
      schedule: scheduleRes.data || [],
      tariffs: tariffsRes.data || [],
      trips: tripsRes.data || [],
      notifications: notificationsRes.data || [],
      settings: Object.fromEntries((settingsRes.data || []).map((x) => [x.key, x.value]))
    })
    setLoadingData(false)
  }, [t])

  useEffect(() => {
    if (session) loadAll()
  }, [session, loadAll])

  useEffect(() => {
    if (!session) return
    const channel = supabase
      .channel('admin-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedule' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tariffs' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trips' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, () => loadAll())
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [session, loadAll])

  const settingsSnapshot = JSON.stringify(data.settings || {})
  useEffect(() => {
    if (tab === 'settings') setSettingsForm(data.settings || {})
  }, [settingsSnapshot, tab])

  async function handleLogin(e) {
    e.preventDefault()
    setLoginError('')
    setLoginLoading(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setLoginLoading(false)
    if (error) {
      setLoginError(error.message === 'Invalid login credentials' ? t('admin_login_error') : error.message)
    }
  }

  async function logout() {
    await supabase.auth.signOut()
  }

  async function handleHeroUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) return alert('Veuillez choisir une image valide.')
    if (file.size > 3 * 1024 * 1024) return alert('Image trop lourde (max 3 Mo).')

    setUploadingHero(true)
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
    const fileName = `hero-${Date.now()}.${ext}`
    const { error: uploadError } = await supabase.storage
      .from('site-assets')
      .upload(fileName, file, { upsert: true, cacheControl: '3600' })
    if (uploadError) {
      setUploadingHero(false)
      return alert('Erreur upload : ' + uploadError.message)
    }
    const { data: publicData } = supabase.storage.from('site-assets').getPublicUrl(fileName)
    const publicUrl = publicData.publicUrl
    const { error: dbError } = await supabase
      .from('settings')
      .upsert({ key: 'hero_image_url', value: publicUrl }, { onConflict: 'key' })
    setUploadingHero(false)
    if (dbError) return alert('Erreur sauvegarde : ' + dbError.message)
    updateSetting('hero_image_url', publicUrl)
    alert('✅ Image de fond mise à jour !')
    loadAll()
  }

  // ===== Gallery upload / remove =====
  async function handleGalleryUpload(e) {
    const files = Array.from(e.target.files || [])
    if (!files.length) return
    setUploadingHero(true)
    const uploadedUrls = []
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue
      if (file.size > 4 * 1024 * 1024) continue
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      const fileName = `gallery-${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
      const { error } = await supabase.storage
        .from('site-assets')
        .upload(fileName, file, { cacheControl: '3600', upsert: false })
      if (error) continue
      const { data: pub } = supabase.storage.from('site-assets').getPublicUrl(fileName)
      uploadedUrls.push(pub.publicUrl)
    }
    setUploadingHero(false)
    if (!uploadedUrls.length) return alert('Aucune image valide.')
    let current = []
    try {
      current = JSON.parse(settingsForm.gallery_images || '[]')
    } catch {
      current = []
    }
    const merged = [...current, ...uploadedUrls]
    const json = JSON.stringify(merged)
    updateSetting('gallery_images', json)
    const { error: dbError } = await supabase
      .from('settings')
      .upsert({ key: 'gallery_images', value: json }, { onConflict: 'key' })
    if (dbError) return alert('Erreur sauvegarde : ' + dbError.message)
    alert('✅ Images ajoutées au galerie.')
    loadAll()
  }

  async function removeGalleryImage(index) {
    let current = []
    try {
      current = JSON.parse(settingsForm.gallery_images || '[]')
    } catch {
      current = []
    }
    current.splice(index, 1)
    const json = JSON.stringify(current)
    updateSetting('gallery_images', json)
    const { error } = await supabase
      .from('settings')
      .upsert({ key: 'gallery_images', value: json }, { onConflict: 'key' })
    if (error) return alert(error.message)
    loadAll()
  }

  // ===== TikTok add / remove =====
  async function handleAddTikTok() {
    const url = prompt('Collez le lien TikTok (ex: https://www.tiktok.com/@user/video/123456789)')
    if (!url) return
    const title = prompt('Titre court (optionnel)') || ''
    let current = []
    try {
      current = JSON.parse(settingsForm.tiktok_videos || '[]')
    } catch {
      current = []
    }
    const next = [...current, { url: url.trim(), title: title.trim() }]
    const json = JSON.stringify(next)
    updateSetting('tiktok_videos', json)
    const { error } = await supabase
      .from('settings')
      .upsert({ key: 'tiktok_videos', value: json }, { onConflict: 'key' })
    if (error) return alert('Erreur : ' + error.message)
    alert('✅ Vidéo TikTok ajoutée.')
    loadAll()
  }

  async function removeTikTokVideo(index) {
    let current = []
    try {
      current = JSON.parse(settingsForm.tiktok_videos || '[]')
    } catch {
      current = []
    }
    current.splice(index, 1)
    const json = JSON.stringify(current)
    updateSetting('tiktok_videos', json)
    const { error } = await supabase
      .from('settings')
      .upsert({ key: 'tiktok_videos', value: json }, { onConflict: 'key' })
    if (error) return alert(error.message)
    loadAll()
  }

  // SCHEDULE
  function editSchedule(item) {
    setScheduleForm({
      id: item.id,
      country: item.country || 'Italie',
      city: item.city || '',
      pickup_date: item.pickup_date || '',
      end_date: item.end_date || '',
      destination: item.destination || 'Tunisie',
      notes: item.notes || '',
      active: !!item.active
    })
    setEditingScheduleId(item.id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function resetScheduleForm() {
    setScheduleForm(emptySchedule)
    setEditingScheduleId(null)
  }
  async function saveSchedule(e) {
    e.preventDefault()
    if (!scheduleForm.city.trim() || !scheduleForm.pickup_date) {
      return alert('Veuillez renseigner la ville et la date de ramassage.')
    }
    const payload = {
      country: scheduleForm.country.trim(),
      city: scheduleForm.city.trim(),
      pickup_date: scheduleForm.pickup_date,
      end_date: scheduleForm.end_date || null,
      destination: scheduleForm.destination.trim() || 'Tunisie',
      notes: scheduleForm.notes.trim() || null,
      active: !!scheduleForm.active
    }
    const res = editingScheduleId
      ? await supabase.from('schedule').update(payload).eq('id', editingScheduleId)
      : await supabase.from('schedule').insert(payload)
    if (res.error) return alert('Erreur : ' + res.error.message)
    resetScheduleForm()
    loadAll()
  }
  async function deleteSchedule(id) {
    if (!confirm(t('admin_confirm_delete_schedule'))) return
    const { error } = await supabase.from('schedule').delete().eq('id', id)
    if (error) alert(error.message)
    else loadAll()
  }
  async function toggleSchedule(item) {
    const { error } = await supabase.from('schedule').update({ active: !item.active }).eq('id', item.id)
    if (error) alert(error.message)
    else loadAll()
  }

  // TRIPS
  function editTrip(item) {
    setTripForm({
      id: item.id,
      trip_code: item.trip_code || '',
      country: item.country || 'Italie',
      origin_city: item.origin_city || '',
      destination_port: item.destination_port || 'Radès / Tunis',
      departure_date: item.departure_date || '',
      arrival_eta: item.arrival_eta || '',
      max_weight_kg: item.max_weight_kg || 1000,
      driver_name: item.driver_name || '',
      driver_phone: item.driver_phone || '',
      vehicle_plate: item.vehicle_plate || '',
      status: item.status || 'scheduled',
      notes: item.notes || '',
      active: !!item.active
    })
    setEditingTripId(item.id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function resetTripForm() {
    setTripForm(emptyTrip)
    setEditingTripId(null)
  }
  async function saveTrip(e) {
    e.preventDefault()
    if (!tripForm.trip_code.trim() || !tripForm.origin_city.trim() || !tripForm.departure_date) {
      return alert('Code voyage, ville d’origine et date de départ obligatoires.')
    }
    const payload = {
      trip_code: tripForm.trip_code.trim().toUpperCase(),
      country: tripForm.country.trim(),
      origin_city: tripForm.origin_city.trim(),
      destination_port: tripForm.destination_port.trim() || 'Radès / Tunis',
      departure_date: tripForm.departure_date,
      arrival_eta: tripForm.arrival_eta || null,
      max_weight_kg: parseFloat(tripForm.max_weight_kg) || 1000,
      driver_name: tripForm.driver_name.trim() || null,
      driver_phone: tripForm.driver_phone.trim() || null,
      vehicle_plate: tripForm.vehicle_plate.trim() || null,
      status: tripForm.status,
      notes: tripForm.notes.trim() || null,
      active: !!tripForm.active
    }
    const res = editingTripId
      ? await supabase.from('trips').update(payload).eq('id', editingTripId)
      : await supabase.from('trips').insert(payload)
    if (res.error) return alert('Erreur : ' + res.error.message)
    resetTripForm()
    loadAll()
  }
  async function deleteTrip(id) {
    if (!confirm(t('admin_confirm_delete_trip'))) return
    const { error } = await supabase.from('trips').delete().eq('id', id)
    if (error) alert(error.message)
    else loadAll()
  }
  async function toggleTrip(item) {
    const { error } = await supabase.from('trips').update({ active: !item.active }).eq('id', item.id)
    if (error) alert(error.message)
    else loadAll()
  }
  function updateTripStatusInline(id, status) {
    supabase
      .from('trips')
      .update({ status })
      .eq('id', id)
      .then(({ error }) => {
        if (error) alert(error.message)
        else loadAll()
      })
  }

  function tripBookedWeight(tripId) {
    return data.orders
      .filter((o) => o.trip_id === tripId && o.status !== 'cancelled')
      .reduce((sum, o) => sum + Number(o.weight_kg || 0), 0)
  }

  function exportTripManifest(trip) {
    const orders = data.orders.filter((o) => o.trip_id === trip.id)
    generateTripManifestPdf({ trip, orders, settings: data.settings })
  }

  // TARIFFS
  function editTariff(item) {
    setTariffForm({
      id: item.id,
      direction: item.direction,
      country: item.country,
      price_per_kg: String(item.price_per_kg),
      currency: item.currency,
      active: !!item.active
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function resetTariffForm() {
    setTariffForm(emptyTariff)
  }
  function changeTariffDirection(dir) {
    setTariffForm((f) => ({ ...f, direction: dir, currency: dir === 'eu_tn' ? 'EUR' : 'TND' }))
  }
  async function saveTariff(e) {
    e.preventDefault()
    const price = parseFloat(String(tariffForm.price_per_kg).replace(',', '.'))
    if (!tariffForm.country.trim() || !(price > 0)) return alert('Pays et prix valide obligatoires.')
    const payload = {
      direction: tariffForm.direction,
      country: tariffForm.country.trim(),
      price_per_kg: price,
      currency: tariffForm.currency,
      active: !!tariffForm.active
    }
    const res = tariffForm.id
      ? await supabase.from('tariffs').update(payload).eq('id', tariffForm.id)
      : await supabase.from('tariffs').insert(payload)
    if (res.error) return alert(res.error.message)
    resetTariffForm()
    loadAll()
  }
  async function deleteTariff(id) {
    if (!confirm(t('admin_confirm_delete_tariff'))) return
    const { error } = await supabase.from('tariffs').delete().eq('id', id)
    if (error) alert(error.message)
    else loadAll()
  }
  async function toggleTariff(item) {
    const { error } = await supabase.from('tariffs').update({ active: !item.active }).eq('id', item.id)
    if (error) alert(error.message)
    else loadAll()
  }

  // ORDERS
  async function handleStatusChange(order, newStatus) {
    const { error } = await supabase.from('orders').update({ status: newStatus }).eq('id', order.id)
    if (error) return alert(error.message)

    setNotifyingId(order.id)
    const trip = data.trips.find((tr) => tr.id === order.trip_id) || null
    const res = await sendStatusNotification({
      order: { ...order, status: newStatus },
      status: newStatus,
      trip,
      lang: 'fr',
      settings: data.settings
    })
    setNotifyingId(null)
    setLastNotify({ order, status: newStatus, ...res })
    loadAll()
  }

  async function updateOrderTrip(orderId, tripId) {
    const { error } = await supabase
      .from('orders')
      .update({ trip_id: tripId || null })
      .eq('id', orderId)
    if (error) alert(error.message)
    else loadAll()
  }

  async function deleteOrder(id) {
    if (!confirm(t('admin_confirm_delete_order'))) return
    const { error } = await supabase.from('orders').delete().eq('id', id)
    if (error) alert(error.message)
    else loadAll()
  }

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase()
    return data.orders.filter((o) => {
      const matchStatus = orderStatusFilter === 'all' || o.status === orderStatusFilter
      const matchTrip = orderTripFilter === 'all' || o.trip_id === orderTripFilter
      const matchQ =
        !q ||
        `${o.tracking_code} ${o.customer_name} ${o.phone} ${o.email || ''} ${o.from_city} ${o.to_city} ${o.country}`
          .toLowerCase()
          .includes(q)
      return matchStatus && matchTrip && matchQ
    })
  }, [data.orders, orderSearch, orderStatusFilter, orderTripFilter])

  function exportFilteredOrdersManifest() {
    generateFilteredOrdersManifestPdf({ orders: filteredOrders, settings: data.settings })
  }

  // MESSAGES
  async function toggleMessageRead(m) {
    const { error } = await supabase.from('messages').update({ read: !m.read }).eq('id', m.id)
    if (error) alert(error.message)
    else loadAll()
  }
  async function deleteMessage(id) {
    if (!confirm(t('admin_confirm_delete_message'))) return
    const { error } = await supabase.from('messages').delete().eq('id', id)
    if (error) alert(error.message)
    else loadAll()
  }

  // SETTINGS
  async function saveSettings(e) {
    e.preventDefault()
    const rows = Object.entries(settingsForm).map(([key, value]) => ({
      key,
      value: String(value ?? '')
    }))
    const { error } = await supabase.from('settings').upsert(rows, { onConflict: 'key' })
    if (error) return alert('Erreur : ' + error.message)
    alert(t('admin_settings_saved'))
    loadAll()
  }
  function updateSetting(key, value) {
    setSettingsForm((f) => ({ ...f, [key]: value }))
  }

  const pendingOrders = data.orders.filter((o) => o.status === 'pending').length
  const unreadMessages = data.messages.filter((m) => !m.read).length
  const activeTrips = data.trips.filter((tr) => tr.active).length

  if (authLoading) return <div className="loading-screen">{t('admin_loading')}</div>

  if (!session) {
    return (
      <div className="login-screen">
        <div className="login-card">
          <div className="logo login-logo">
            SUB<span>WAY</span>
          </div>
          <h2>{t('admin_login_title')}</h2>
          <p className="muted">{t('admin_login_sub')}</p>
          <form onSubmit={handleLogin}>
            <div className="field">
              <label>{t('admin_email')}</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="field">
              <label>{t('admin_password')}</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            {loginError && <div className="alert-error">⚠️ {loginError}</div>}
            <button className="btn btn-primary btn-block" type="submit" disabled={loginLoading}>
              {loginLoading ? t('admin_logging_in') : t('admin_login_btn')}
            </button>
          </form>
          <a href="/" className="login-back">
            {t('admin_back_site')}
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          SUB<span>WAY</span> {t('admin_brand')}
        </div>
        <nav>
          {TABS.map((tb) => (
            <button key={tb.id} className={tab === tb.id ? 'active' : ''} onClick={() => setTab(tb.id)}>
              <span>{tb.icon}</span> {t(tb.labelKey)}
            </button>
          ))}
        </nav>
        <div className="admin-user">
          <small>{session.user.email}</small>
          <div className="admin-lang">
            {LANGS.map((l) => (
              <button key={l.code} className={lang === l.code ? 'active' : ''} onClick={() => setLang(l.code)}>
                {l.label}
              </button>
            ))}
          </div>
          <a href="/" className="btn btn-sm btn-outline-dark">
            {t('admin_view_site')}
          </a>
          <button className="btn btn-sm btn-danger" onClick={logout}>
            {t('admin_logout')}
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-header">
          <h1>{t(TABS.find((tb) => tb.id === tab)?.labelKey || 'admin_tab_overview')}</h1>
          <button className="btn btn-outline-dark btn-sm" onClick={loadAll} disabled={loadingData}>
            {loadingData ? t('admin_loading_data') : t('admin_refresh')}
          </button>
        </header>

        {accessError && <div className="alert-error">⚠️ {accessError}</div>}

        {lastNotify && (
          <div className="notify-banner">
            <div>
              <strong>🔔 Notification ({lastNotify.order.tracking_code}) :</strong>{' '}
              {lastNotify.edgeOk ? t('admin_notify_sent') : t('admin_notify_edge_down')}
              <div className="small muted">{lastNotify.message}</div>
            </div>
            <div className="notify-actions">
              <a className="btn btn-sm btn-wa" href={lastNotify.waUrl} target="_blank" rel="noreferrer">
                {t('admin_notify_open_wa')}
              </a>
              <button className="btn btn-sm btn-outline-dark" onClick={() => setLastNotify(null)}>
                ✕
              </button>
            </div>
          </div>
        )}

        {tab === 'overview' && (
          <>
            <div className="stat-grid">
              <div className="stat-card">
                <div>
                  <strong>{data.orders.length}</strong>
                  <span>{t('admin_orders_count')}</span>
                </div>
                <span>📦</span>
              </div>
              <div className="stat-card">
                <div>
                  <strong>{pendingOrders}</strong>
                  <span>{t('admin_pending')}</span>
                </div>
                <span>🕒</span>
              </div>
              <div className="stat-card">
                <div>
                  <strong>{activeTrips}</strong>
                  <span>{t('admin_active_trips')}</span>
                </div>
                <span>🚚</span>
              </div>
              <div className="stat-card">
                <div>
                  <strong>{unreadMessages}</strong>
                  <span>{t('admin_unread_messages')}</span>
                </div>
                <span>✉️</span>
              </div>
            </div>

            <div className="admin-card">
              <h3>{t('admin_latest_orders')}</h3>
              {data.orders.length === 0 ? (
                <div className="empty-state">{t('admin_no_orders')}</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>{t('admin_th_code')}</th>
                        <th>{t('admin_th_client')}</th>
                        <th>{t('admin_th_route')}</th>
                        <th>{t('admin_th_weight')}</th>
                        <th>{t('admin_th_price')}</th>
                        <th>{t('admin_th_status')}</th>
                        <th>{t('admin_th_date')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.orders.slice(0, 5).map((o) => (
                        <tr key={o.id}>
                          <td><strong>{o.tracking_code}</strong></td>
                          <td>
                            {o.customer_name}
                            <div className="small muted">{o.phone}</div>
                          </td>
                          <td>{flagOf(o.country)} {o.from_city} ➔ {o.to_city}</td>
                          <td>{Number(o.weight_kg)} kg</td>
                          <td>{Number(o.estimated_price).toFixed(2)} {o.currency === 'TND' ? 'DT' : '€'}</td>
                          <td>
                            <span className={`badge badge-${o.status}`}>
                              {t(STATUS_OPTIONS.find((s) => s.value === o.status)?.labelKey || o.status)}
                            </span>
                          </td>
                          <td className="small">{formatDateTime(o.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="admin-card">
              <h3>{t('admin_latest_notifications')}</h3>
              {data.notifications.length === 0 ? (
                <div className="empty-state">{t('admin_no_notifications')}</div>
              ) : (
                data.notifications.slice(0, 6).map((n) => (
                  <div className="message-card" key={n.id}>
                    <div className="message-head">
                      <strong>{n.channel.toUpperCase()} — {n.status}</strong>
                      <span className="small muted">{formatDateTime(n.created_at)}</span>
                    </div>
                    <div className="small muted">{n.recipient}</div>
                    <p className="small">{n.body}</p>
                    {n.error && <div className="small" style={{ color: '#b91c1c' }}>Erreur: {n.error}</div>}
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {tab === 'schedule' && (
          <>
            <div className="admin-card">
              <h3>{editingScheduleId ? t('admin_edit_schedule') : t('admin_add_schedule')}</h3>
              <form className="admin-form" onSubmit={saveSchedule}>
                <div className="field">
                  <label>{t('admin_th_country')}</label>
                  <input value={scheduleForm.country} onChange={(e) => setScheduleForm({ ...scheduleForm, country: e.target.value })} required />
                </div>
                <div className="field">
                  <label>{t('admin_th_city')}</label>
                  <input value={scheduleForm.city} onChange={(e) => setScheduleForm({ ...scheduleForm, city: e.target.value })} required />
                </div>
                <div className="field">
                  <label>{t('admin_pickup_date')}</label>
                  <input type="date" value={scheduleForm.pickup_date} onChange={(e) => setScheduleForm({ ...scheduleForm, pickup_date: e.target.value })} required />
                </div>
                <div className="field">
                  <label>{t('admin_end_date')}</label>
                  <input type="date" value={scheduleForm.end_date} onChange={(e) => setScheduleForm({ ...scheduleForm, end_date: e.target.value })} />
                </div>
                <div className="field">
                  <label>{t('admin_th_destination')}</label>
                  <input value={scheduleForm.destination} onChange={(e) => setScheduleForm({ ...scheduleForm, destination: e.target.value })} />
                </div>
                <div className="field">
                  <label>{t('admin_th_notes')}</label>
                  <input value={scheduleForm.notes} onChange={(e) => setScheduleForm({ ...scheduleForm, notes: e.target.value })} />
                </div>
                <div className="field field-check">
                  <label>
                    <input type="checkbox" checked={scheduleForm.active} onChange={(e) => setScheduleForm({ ...scheduleForm, active: e.target.checked })} />
                    {t('admin_active')}
                  </label>
                </div>
                <div className="form-actions">
                  <button type="submit" className="btn btn-primary btn-sm">{editingScheduleId ? t('admin_save') : t('admin_add')}</button>
                  {editingScheduleId && (
                    <button type="button" className="btn btn-outline-dark btn-sm" onClick={resetScheduleForm}>{t('admin_cancel')}</button>
                  )}
                </div>
              </form>
            </div>

            <div className="admin-card">
              <h3>{t('admin_current_schedule')} ({data.schedule.length})</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t('admin_th_date')}</th>
                      <th>{t('admin_th_country')}</th>
                      <th>{t('admin_th_city')}</th>
                      <th>{t('admin_th_destination')}</th>
                      <th>{t('admin_th_notes')}</th>
                      <th>{t('admin_th_status')}</th>
                      <th>{t('admin_th_actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.schedule.map((item) => (
                      <tr key={item.id}>
                        <td><strong>{item.pickup_date}</strong></td>
                        <td>{item.country}</td>
                        <td>{item.city}</td>
                        <td>{item.destination}</td>
                        <td className="small">{item.notes || '—'}</td>
                        <td>
                          <span className={`badge ${item.active ? 'badge-green' : 'badge-gray'}`}>
                            {item.active ? t('admin_active') : t('admin_inactive')}
                          </span>
                        </td>
                        <td className="actions-cell">
                          <button className="btn btn-sm btn-outline-dark" onClick={() => editSchedule(item)}>✏️</button>
                          <button className="btn btn-sm btn-outline-dark" onClick={() => toggleSchedule(item)}>{item.active ? '⏸' : '▶️'}</button>
                          <button className="btn btn-sm btn-danger" onClick={() => deleteSchedule(item.id)}>🗑</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {tab === 'trips' && (
          <>
            <div className="admin-card">
              <h3>{editingTripId ? t('admin_edit_trip') : t('admin_add_trip')}</h3>
              <form className="admin-form" onSubmit={saveTrip}>
                <div className="field">
                  <label>{t('admin_trip_code')}</label>
                  <input value={tripForm.trip_code} onChange={(e) => setTripForm({ ...tripForm, trip_code: e.target.value })} placeholder="TRIP-IT-02" required />
                </div>
                <div className="field">
                  <label>{t('admin_th_country')}</label>
                  <input value={tripForm.country} onChange={(e) => setTripForm({ ...tripForm, country: e.target.value })} required />
                </div>
                <div className="field">
                  <label>{t('admin_origin_city')}</label>
                  <input value={tripForm.origin_city} onChange={(e) => setTripForm({ ...tripForm, origin_city: e.target.value })} placeholder="Civitavecchia" required />
                </div>
                <div className="field">
                  <label>{t('admin_dest_port')}</label>
                  <input value={tripForm.destination_port} onChange={(e) => setTripForm({ ...tripForm, destination_port: e.target.value })} />
                </div>
                <div className="field">
                  <label>{t('admin_departure_date')}</label>
                  <input type="date" value={tripForm.departure_date} onChange={(e) => setTripForm({ ...tripForm, departure_date: e.target.value })} required />
                </div>
                <div className="field">
                  <label>{t('admin_arrival_eta')}</label>
                  <input type="date" value={tripForm.arrival_eta} onChange={(e) => setTripForm({ ...tripForm, arrival_eta: e.target.value })} />
                </div>
                <div className="field">
                  <label>{t('admin_max_weight')}</label>
                  <input type="number" min="1" step="10" value={tripForm.max_weight_kg} onChange={(e) => setTripForm({ ...tripForm, max_weight_kg: e.target.value })} required />
                </div>
                <div className="field">
                  <label>{t('admin_driver_name')}</label>
                  <input value={tripForm.driver_name} onChange={(e) => setTripForm({ ...tripForm, driver_name: e.target.value })} />
                </div>
                <div className="field">
                  <label>{t('admin_driver_phone')}</label>
                  <input value={tripForm.driver_phone} onChange={(e) => setTripForm({ ...tripForm, driver_phone: e.target.value })} />
                </div>
                <div className="field">
                  <label>{t('admin_vehicle_plate')}</label>
                  <input value={tripForm.vehicle_plate} onChange={(e) => setTripForm({ ...tripForm, vehicle_plate: e.target.value })} />
                </div>
                <div className="field">
                  <label>{t('admin_th_status')}</label>
                  <select value={tripForm.status} onChange={(e) => setTripForm({ ...tripForm, status: e.target.value })}>
                    {TRIP_STATUS_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>{t(s.labelKey)}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>{t('admin_th_notes')}</label>
                  <input value={tripForm.notes} onChange={(e) => setTripForm({ ...tripForm, notes: e.target.value })} />
                </div>
                <div className="field field-check">
                  <label>
                    <input type="checkbox" checked={tripForm.active} onChange={(e) => setTripForm({ ...tripForm, active: e.target.checked })} />
                    {t('admin_active')}
                  </label>
                </div>
                <div className="form-actions">
                  <button type="submit" className="btn btn-primary btn-sm">{editingTripId ? t('admin_save') : t('admin_add')}</button>
                  {editingTripId && (
                    <button type="button" className="btn btn-outline-dark btn-sm" onClick={resetTripForm}>{t('admin_cancel')}</button>
                  )}
                </div>
              </form>
            </div>

            <div className="admin-card">
              <h3>{t('admin_trips_list')} ({data.trips.length})</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t('admin_th_code')}</th>
                      <th>{t('admin_th_route')}</th>
                      <th>{t('admin_th_date')}</th>
                      <th>{t('admin_th_capacity')}</th>
                      <th>{t('admin_th_driver')}</th>
                      <th>{t('admin_th_status')}</th>
                      <th>{t('admin_th_actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.trips.map((tr) => {
                      const booked = tripBookedWeight(tr.id)
                      const max = Number(tr.max_weight_kg || 0)
                      const pct = max > 0 ? Math.min(100, Math.round((booked / max) * 100)) : 0
                      return (
                        <tr key={tr.id}>
                          <td><strong>{tr.trip_code}</strong></td>
                          <td>{flagOf(tr.country)} {tr.origin_city} ➔ {tr.destination_port}</td>
                          <td>{tr.departure_date}<div className="small muted">ETA: {tr.arrival_eta || '—'}</div></td>
                          <td style={{ minWidth: 150 }}>
                            <div className="small">{booked.toFixed(1)} / {max.toFixed(0)} kg ({pct}%)</div>
                            <div className="capacity-bar">
                              <div className={`capacity-fill ${pct >= 100 ? 'full' : ''}`} style={{ width: `${pct}%` }} />
                            </div>
                          </td>
                          <td>{tr.driver_name || '—'}<div className="small muted">{tr.vehicle_plate || ''}</div></td>
                          <td>
                            <select
                              className="status-select"
                              value={tr.status}
                              onChange={(e) => updateTripStatusInline(tr.id, e.target.value)}
                            >
                              {TRIP_STATUS_OPTIONS.map((s) => (
                                <option key={s.value} value={s.value}>{t(s.labelKey)}</option>
                              ))}
                            </select>
                          </td>
                          <td className="actions-cell">
                            <button className="btn btn-sm btn-primary" onClick={() => exportTripManifest(tr)} title="Manifest PDF">{t('admin_pdf_manifest')}</button>
                            <button className="btn btn-sm btn-outline-dark" onClick={() => editTrip(tr)}>✏️</button>
                            <button className="btn btn-sm btn-outline-dark" onClick={() => toggleTrip(tr)}>{tr.active ? '⏸' : '▶️'}</button>
                            <button className="btn btn-sm btn-danger" onClick={() => deleteTrip(tr.id)}>🗑</button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {tab === 'tariffs' && (
          <>
            <div className="admin-card">
              <h3>{tariffForm.id ? t('admin_edit_tariff') : t('admin_add_tariff')}</h3>
              <form className="admin-form" onSubmit={saveTariff}>
                <div className="field">
                  <label>{t('admin_th_direction')}</label>
                  <select value={tariffForm.direction} onChange={(e) => changeTariffDirection(e.target.value)}>
                    <option value="eu_tn">{t('order_eu_tn')}</option>
                    <option value="tn_eu">{t('order_tn_eu')}</option>
                  </select>
                </div>
                <div className="field">
                  <label>{t('admin_th_country')}</label>
                  <input value={tariffForm.country} onChange={(e) => setTariffForm({ ...tariffForm, country: e.target.value })} required />
                </div>
                <div className="field">
                  <label>{t('admin_th_price_kg')}</label>
                  <input type="number" step="0.01" min="0.01" value={tariffForm.price_per_kg} onChange={(e) => setTariffForm({ ...tariffForm, price_per_kg: e.target.value })} required />
                </div>
                <div className="field">
                  <label>{t('admin_th_currency')}</label>
                  <select value={tariffForm.currency} onChange={(e) => setTariffForm({ ...tariffForm, currency: e.target.value })}>
                    <option value="EUR">EUR (€)</option>
                    <option value="TND">TND (DT)</option>
                  </select>
                </div>
                <div className="field field-check">
                  <label>
                    <input type="checkbox" checked={tariffForm.active} onChange={(e) => setTariffForm({ ...tariffForm, active: e.target.checked })} />
                    {t('admin_active')}
                  </label>
                </div>
                <div className="form-actions">
                  <button type="submit" className="btn btn-primary btn-sm">{tariffForm.id ? t('admin_save') : t('admin_add')}</button>
                  {tariffForm.id && (
                    <button type="button" className="btn btn-outline-dark btn-sm" onClick={resetTariffForm}>{t('admin_cancel')}</button>
                  )}
                </div>
              </form>
            </div>

            <div className="admin-card">
              <h3>{t('admin_tab_tariffs')} ({data.tariffs.length})</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t('admin_th_direction')}</th>
                      <th>{t('admin_th_country')}</th>
                      <th>{t('admin_th_price_kg')}</th>
                      <th>{t('admin_th_currency')}</th>
                      <th>{t('admin_th_status')}</th>
                      <th>{t('admin_th_actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.tariffs.map((tf) => (
                      <tr key={tf.id}>
                        <td>{tf.direction === 'eu_tn' ? t('order_eu_tn') : t('order_tn_eu')}</td>
                        <td>{tf.country}</td>
                        <td><strong>{Number(tf.price_per_kg).toFixed(2)}</strong></td>
                        <td>{tf.currency}</td>
                        <td>
                          <span className={`badge ${tf.active ? 'badge-green' : 'badge-gray'}`}>
                            {tf.active ? t('admin_active') : t('admin_inactive')}
                          </span>
                        </td>
                        <td className="actions-cell">
                          <button className="btn btn-sm btn-outline-dark" onClick={() => editTariff(tf)}>✏️</button>
                          <button className="btn btn-sm btn-outline-dark" onClick={() => toggleTariff(tf)}>{tf.active ? '⏸' : '▶️'}</button>
                          <button className="btn btn-sm btn-danger" onClick={() => deleteTariff(tf.id)}>🗑</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {tab === 'orders' && (
          <div className="admin-card">
            <div className="toolbar">
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder={t('admin_search_orders')}
              />
              <select value={orderStatusFilter} onChange={(e) => setOrderStatusFilter(e.target.value)}>
                <option value="all">{t('admin_all_statuses')}</option>
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>{t(s.labelKey)}</option>
                ))}
              </select>
              <select value={orderTripFilter} onChange={(e) => setOrderTripFilter(e.target.value)}>
                <option value="all">{t('admin_all_trips')}</option>
                {data.trips.map((tr) => (
                  <option key={tr.id} value={tr.id}>{tr.trip_code}</option>
                ))}
              </select>
              <span className="count-badge">{filteredOrders.length}</span>
              <button className="btn btn-primary btn-sm" onClick={exportFilteredOrdersManifest}>
                {t('admin_manifest_filtered')}
              </button>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="empty-state">{t('admin_no_orders_found')}</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t('admin_th_code')}</th>
                      <th>{t('admin_th_client')}</th>
                      <th>{t('admin_th_phone_email')}</th>
                      <th>{t('admin_th_route')}</th>
                      <th>{t('admin_th_trip')}</th>
                      <th>{t('admin_th_weight')}</th>
                      <th>{t('admin_th_price')}</th>
                      <th>{t('admin_th_status')}</th>
                      <th>{t('admin_th_actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((o) => (
                      <tr key={o.id}>
                        <td><strong>{o.tracking_code}</strong></td>
                        <td>
                          {o.customer_name}
                          {o.notes && <div className="small muted">📝 {o.notes}</div>}
                        </td>
                        <td>
                          <a href={waLink(o.phone, `Bonjour ${o.customer_name}, commande ${o.tracking_code}.`)} target="_blank" rel="noreferrer">
                            {o.phone}
                          </a>
                          {o.email && <div className="small muted">{o.email}</div>}
                        </td>
                        <td>{flagOf(o.country)} {o.from_city} ➔ {o.to_city}</td>
                        <td>
                          <select
                            className="status-select"
                            value={o.trip_id || ''}
                            onChange={(e) => updateOrderTrip(o.id, e.target.value)}
                          >
                            <option value="">{t('admin_none_trip')}</option>
                            {data.trips.map((tr) => (
                              <option key={tr.id} value={tr.id}>{tr.trip_code}</option>
                            ))}
                          </select>
                        </td>
                        <td>{Number(o.weight_kg)} kg</td>
                        <td>{Number(o.estimated_price).toFixed(2)} {o.currency === 'TND' ? 'DT' : '€'}</td>
                        <td>
                          <select
                            className="status-select"
                            value={o.status}
                            disabled={notifyingId === o.id}
                            onChange={(e) => handleStatusChange(o, e.target.value)}
                          >
                            {STATUS_OPTIONS.map((s) => (
                              <option key={s.value} value={s.value}>{t(s.labelKey)}</option>
                            ))}
                          </select>
                        </td>
                        <td className="actions-cell">
                          <a
                            className="btn btn-sm btn-wa"
                            href={waLink(o.phone, `Bonjour ${o.customer_name}, votre commande ${o.tracking_code} est en cours de traitement.`)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            💬
                          </a>
                          <button className="btn btn-sm btn-danger" onClick={() => deleteOrder(o.id)}>🗑</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'messages' && (
          <div className="admin-card">
            <h3>{t('admin_messages_received')} ({data.messages.length})</h3>
            {data.messages.length === 0 ? (
              <div className="empty-state">{t('admin_no_messages')}</div>
            ) : (
              data.messages.map((m) => (
                <div className={`message-card ${!m.read ? 'unread' : ''}`} key={m.id}>
                  <div className="message-head">
                    <strong>{m.name}</strong>
                    <span className="small muted">{formatDateTime(m.created_at)}</span>
                  </div>
                  <div className="message-phone">📞 {m.phone || t('admin_phone_not_set')}</div>
                  <p>{m.content}</p>
                  <div className="message-actions">
                    {m.phone && (
                      <a className="btn btn-sm btn-wa" href={waLink(m.phone, `Bonjour ${m.name}, merci pour votre message.`)} target="_blank" rel="noreferrer">
                        {t('admin_reply_wa')}
                      </a>
                    )}
                    <button className="btn btn-sm btn-outline-dark" onClick={() => toggleMessageRead(m)}>
                      {m.read ? t('admin_mark_unread') : t('admin_mark_read')}
                    </button>
                    <button className="btn btn-sm btn-danger" onClick={() => deleteMessage(m.id)}>{t('admin_delete')}</button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'settings' && (
          <div className="admin-card">
            <h3>{t('admin_site_settings')}</h3>
            <form className="admin-form" onSubmit={saveSettings}>
              <div className="field">
                <label>{t('admin_company_name')}</label>
                <input value={settingsForm.company_name || ''} onChange={(e) => updateSetting('company_name', e.target.value)} />
              </div>
              <div className="field">
                <label>{t('admin_whatsapp_num')}</label>
                <input value={settingsForm.whatsapp_number || ''} onChange={(e) => updateSetting('whatsapp_number', e.target.value)} placeholder="27688000000" />
              </div>
              <div className="field">
                <label>{t('admin_email')}</label>
                <input value={settingsForm.email || ''} onChange={(e) => updateSetting('email', e.target.value)} />
              </div>
              <div className="field">
                <label>{t('admin_company_phone')}</label>
                <input value={settingsForm.company_phone || ''} onChange={(e) => updateSetting('company_phone', e.target.value)} />
              </div>
              <div className="field">
                <label>{t('admin_company_address')}</label>
                <input value={settingsForm.company_address || ''} onChange={(e) => updateSetting('company_address', e.target.value)} />
              </div>
              <div className="field">
                <label>{t('admin_transit_days')}</label>
                <input type="number" value={settingsForm.default_transit_days || ''} onChange={(e) => updateSetting('default_transit_days', e.target.value)} />
              </div>
              <div className="field">
                <label>{t('admin_notice_banner')}</label>
                <input value={settingsForm.notice_banner || ''} onChange={(e) => updateSetting('notice_banner', e.target.value)} />
              </div>

              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>{t('admin_hero_image')}</label>
                <input
                  value={settingsForm.hero_image_url || ''}
                  onChange={(e) => updateSetting('hero_image_url', e.target.value)}
                  placeholder="https://..."
                />
                <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  <input type="file" accept="image/*" onChange={handleHeroUpload} disabled={uploadingHero} style={{ maxWidth: 300, padding: 6, background: '#fff' }} />
                  {uploadingHero && <span className="small muted">{t('admin_uploading')}</span>}
                </div>
                {settingsForm.hero_image_url && (
                  <div style={{ marginTop: 12 }}>
                    <img
                      src={settingsForm.hero_image_url}
                      alt="Aperçu"
                      style={{ width: '100%', maxHeight: 180, objectFit: 'cover', borderRadius: 12, border: '1px solid #e2e8f0' }}
                    />
                  </div>
                )}
              </div>

              {/* ===== GALLERY IMAGES ===== */}
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>🖼️ Galerie d’actualités (images multiples)</label>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleGalleryUpload}
                  disabled={uploadingHero}
                  style={{ maxWidth: 300, padding: 6, background: '#fff' }}
                />
                {uploadingHero && <span className="small muted">Téléversement...</span>}

                {(() => {
                  let imgs = []
                  try {
                    imgs = JSON.parse(settingsForm.gallery_images || '[]')
                  } catch {
                    imgs = []
                  }
                  if (!imgs.length) return <div className="small muted" style={{ marginTop: 8 }}>Aucune image.</div>
                  return (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                      {imgs.map((src, i) => (
                        <div key={i} style={{ position: 'relative' }}>
                          <img
                            src={src}
                            alt=""
                            style={{ width: 110, height: 80, objectFit: 'cover', borderRadius: 8, border: '1px solid #e2e8f0' }}
                          />
                          <button
                            type="button"
                            onClick={() => removeGalleryImage(i)}
                            style={{
                              position: 'absolute',
                              top: -6,
                              right: -6,
                              background: '#dc2626',
                              color: 'white',
                              border: 'none',
                              borderRadius: '50%',
                              width: 22,
                              height: 22,
                              cursor: 'pointer',
                              fontSize: 12
                            }}
                            title="Supprimer"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  )
                })()}
              </div>

              {/* ===== TIKTOK VIDEOS ===== */}
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>🎵 Vidéos TikTok</label>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleAddTikTok}>
                    ➕ Ajouter une vidéo TikTok
                  </button>
                  <span className="small muted">
                    Collez un lien complet de type tiktok.com/@.../video/...
                  </span>
                </div>

                {(() => {
                  let vids = []
                  try {
                    vids = JSON.parse(settingsForm.tiktok_videos || '[]')
                  } catch {
                    vids = []
                  }
                  if (!vids.length) return <div className="small muted" style={{ marginTop: 8 }}>Aucune vidéo.</div>
                  return (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
                      {vids.map((v, i) => (
                        <div
                          key={i}
                          style={{
                            width: 130,
                            padding: 8,
                            borderRadius: 10,
                            border: '1px solid #e2e8f0',
                            background: '#fff'
                          }}
                        >
                          <div className="small" style={{ wordBreak: 'break-all', fontWeight: 600 }}>
                            {v.title || `Vidéo ${i + 1}`}
                          </div>
                          <div className="small muted" style={{ wordBreak: 'break-all' }}>
                            {v.url.slice(0, 28)}...
                          </div>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            style={{ marginTop: 6, width: '100%' }}
                            onClick={() => removeTikTokVideo(i)}
                          >
                            Supprimer
                          </button>
                        </div>
                      ))}
                    </div>
                  )
                })()}
              </div>

              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>{t('admin_hero_title_fr')}</label>
                <input value={settingsForm.hero_title || ''} onChange={(e) => updateSetting('hero_title', e.target.value)} />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>{t('admin_hero_sub_fr')}</label>
                <textarea rows="2" value={settingsForm.hero_subtitle || ''} onChange={(e) => updateSetting('hero_subtitle', e.target.value)} />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>{t('admin_hero_title_ar')}</label>
                <input value={settingsForm.hero_title_ar || ''} onChange={(e) => updateSetting('hero_title_ar', e.target.value)} dir="rtl" />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>{t('admin_hero_sub_ar')}</label>
                <textarea rows="2" value={settingsForm.hero_subtitle_ar || ''} onChange={(e) => updateSetting('hero_subtitle_ar', e.target.value)} dir="rtl" />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>{t('admin_hero_title_it')}</label>
                <input value={settingsForm.hero_title_it || ''} onChange={(e) => updateSetting('hero_title_it', e.target.value)} />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>{t('admin_hero_sub_it')}</label>
                <textarea rows="2" value={settingsForm.hero_subtitle_it || ''} onChange={(e) => updateSetting('hero_subtitle_it', e.target.value)} />
              </div>

              <div className="form-actions" style={{ gridColumn: '1 / -1' }}>
                <button type="submit" className="btn btn-primary btn-sm">{t('admin_save_settings')}</button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  )
}
