import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'

const STATUS_OPTIONS = [
  { value: 'pending', label: 'En attente' },
  { value: 'confirmed', label: 'Confirmée' },
  { value: 'picked_up', label: 'Ramassée' },
  { value: 'in_transit', label: 'En transit' },
  { value: 'delivered', label: 'Livrée' },
  { value: 'cancelled', label: 'Annulée' }
]

const TABS = [
  { id: 'overview', label: 'Vue d’ensemble', icon: '📊' },
  { id: 'schedule', label: 'Planning ramassage', icon: '📅' },
  { id: 'tariffs', label: 'Tarifs', icon: '💰' },
  { id: 'orders', label: 'Commandes', icon: '📦' },
  { id: 'messages', label: 'Messages', icon: '✉️' },
  { id: 'settings', label: 'Paramètres', icon: '⚙️' }
]

const FLAGS = { Italie: '🇮🇹', France: '🇫🇷', Espagne: '🇪🇸', Belgique: '🇧🇪' }
const flagOf = (c) => FLAGS[c] || '🌍'
const formatDateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      })
    : '—'

function waLink(phone, text) {
  const digits = String(phone || '').replace(/\D/g, '')
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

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

export default function Admin() {
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)

  const [tab, setTab] = useState('overview')
  const [data, setData] = useState({ orders: [], messages: [], schedule: [], tariffs: [], settings: {} })
  const [loadingData, setLoadingData] = useState(false)
  const [accessError, setAccessError] = useState('')

  const [scheduleForm, setScheduleForm] = useState(emptySchedule)
  const [editingScheduleId, setEditingScheduleId] = useState(null)
  const [tariffForm, setTariffForm] = useState(emptyTariff)
  const [orderSearch, setOrderSearch] = useState('')
  const [orderStatusFilter, setOrderStatusFilter] = useState('all')
  const [settingsForm, setSettingsForm] = useState({})
  const [uploadingHero, setUploadingHero] = useState(false)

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
      setAccessError(
        "Accès refusé : votre compte n'est pas dans la table admins. Ajoutez votre user_id dans Supabase."
      )
      setLoadingData(false)
      return
    }
    const [ordersRes, messagesRes, scheduleRes, tariffsRes, settingsRes] = await Promise.all([
      supabase.from('orders').select('*').order('created_at', { ascending: false }),
      supabase.from('messages').select('*').order('created_at', { ascending: false }),
      supabase.from('schedule').select('*').order('pickup_date', { ascending: true }),
      supabase.from('tariffs').select('*').order('direction').order('country'),
      supabase.from('settings').select('*')
    ])
    const firstError = [ordersRes, messagesRes, scheduleRes, tariffsRes, settingsRes]
      .map((r) => r.error)
      .find(Boolean)
    if (firstError) setAccessError('Erreur de chargement : ' + firstError.message)
    setData({
      orders: ordersRes.data || [],
      messages: messagesRes.data || [],
      schedule: scheduleRes.data || [],
      tariffs: tariffsRes.data || [],
      settings: Object.fromEntries((settingsRes.data || []).map((x) => [x.key, x.value]))
    })
    setLoadingData(false)
  }, [])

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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, () => loadAll())
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [session, loadAll])

  const settingsSnapshot = JSON.stringify(data.settings || {})
  useEffect(() => {
    if (tab === 'settings') setSettingsForm(data.settings || {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsSnapshot, tab])

  async function handleLogin(e) {
    e.preventDefault()
    setLoginError('')
    setLoginLoading(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setLoginLoading(false)
    if (error) {
      setLoginError(error.message === 'Invalid login credentials' ? 'Email ou mot de passe incorrect.' : error.message)
    }
  }

  async function logout() {
    await supabase.auth.signOut()
  }

  // ---------- HERO IMAGE UPLOAD ----------
  async function handleHeroUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      return alert('Veuillez choisir une image valide (JPG, PNG, WEBP).')
    }
    if (file.size > 3 * 1024 * 1024) {
      return alert('Image trop lourde (max 3 Mo). Compressez-la avant de l’envoyer.')
    }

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

    const { data: publicData } = supabase.storage
      .from('site-assets')
      .getPublicUrl(fileName)

    const publicUrl = publicData.publicUrl

    const { error: dbError } = await supabase
      .from('settings')
      .upsert({ key: 'hero_image_url', value: publicUrl }, { onConflict: 'key' })

    setUploadingHero(false)
    if (dbError) return alert('Erreur sauvegarde : ' + dbError.message)

    updateSetting('hero_image_url', publicUrl)
    alert('✅ Image de fond mise à jour avec succès !')
    loadAll()
  }

  // ---------- SCHEDULE ----------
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
    if (!confirm('Supprimer ce ramassage du planning ?')) return
    const { error } = await supabase.from('schedule').delete().eq('id', id)
    if (error) alert(error.message)
    else loadAll()
  }

  async function toggleSchedule(item) {
    const { error } = await supabase.from('schedule').update({ active: !item.active }).eq('id', item.id)
    if (error) alert(error.message)
    else loadAll()
  }

  // ---------- TARIFFS ----------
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
    setTariffForm((f) => ({
      ...f,
      direction: dir,
      currency: dir === 'eu_tn' ? 'EUR' : 'TND'
    }))
  }

  async function saveTariff(e) {
    e.preventDefault()
    const price = parseFloat(String(tariffForm.price_per_kg).replace(',', '.'))
    if (!tariffForm.country.trim() || !(price > 0)) {
      return alert('Pays et prix valide obligatoires.')
    }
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
    if (!confirm('Supprimer ce tarif ?')) return
    const { error } = await supabase.from('tariffs').delete().eq('id', id)
    if (error) alert(error.message)
    else loadAll()
  }

  async function toggleTariff(item) {
    const { error } = await supabase.from('tariffs').update({ active: !item.active }).eq('id', item.id)
    if (error) alert(error.message)
    else loadAll()
  }

  // ---------- ORDERS ----------
  async function updateOrderStatus(id, status) {
    const { error } = await supabase.from('orders').update({ status }).eq('id', id)
    if (error) alert(error.message)
    else loadAll()
  }

  async function deleteOrder(id) {
    if (!confirm('Supprimer cette commande ?')) return
    const { error } = await supabase.from('orders').delete().eq('id', id)
    if (error) alert(error.message)
    else loadAll()
  }

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase()
    return data.orders.filter((o) => {
      const matchStatus = orderStatusFilter === 'all' || o.status === orderStatusFilter
      const matchQ =
        !q ||
        `${o.tracking_code} ${o.customer_name} ${o.phone} ${o.from_city} ${o.to_city} ${o.country}`
          .toLowerCase()
          .includes(q)
      return matchStatus && matchQ
    })
  }, [data.orders, orderSearch, orderStatusFilter])

  // ---------- MESSAGES ----------
  async function toggleMessageRead(m) {
    const { error } = await supabase.from('messages').update({ read: !m.read }).eq('id', m.id)
    if (error) alert(error.message)
    else loadAll()
  }

  async function deleteMessage(id) {
    if (!confirm('Supprimer ce message ?')) return
    const { error } = await supabase.from('messages').delete().eq('id', id)
    if (error) alert(error.message)
    else loadAll()
  }

  // ---------- SETTINGS ----------
  async function saveSettings(e) {
    e.preventDefault()
    const rows = Object.entries(settingsForm).map(([key, value]) => ({
      key,
      value: String(value ?? '')
    }))
    const { error } = await supabase.from('settings').upsert(rows, { onConflict: 'key' })
    if (error) return alert('Erreur : ' + error.message)
    alert('Paramètres enregistrés ✅')
    loadAll()
  }

  function updateSetting(key, value) {
    setSettingsForm((f) => ({ ...f, [key]: value }))
  }

  const pendingOrders = data.orders.filter((o) => o.status === 'pending').length
  const unreadMessages = data.messages.filter((m) => !m.read).length
  const activeSchedule = data.schedule.filter((s) => s.active).length
  const totalWeight = data.orders.reduce((sum, o) => sum + Number(o.weight_kg || 0), 0)

  if (authLoading) return <div className="loading-screen">Chargement...</div>

  if (!session) {
    return (
      <div className="login-screen">
        <div className="login-card">
          <div className="logo login-logo">
            SUB<span>WAY</span>
          </div>
          <h2>Espace administrateur</h2>
          <p className="muted">Connectez-vous avec votre compte admin Supabase.</p>
          <form onSubmit={handleLogin}>
            <div className="field">
              <label>Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            </div>
            <div className="field">
              <label>Mot de passe</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
            {loginError && <div className="alert-error">⚠️ {loginError}</div>}
            <button className="btn btn-primary btn-block" type="submit" disabled={loginLoading}>
              {loginLoading ? 'Connexion...' : '🔐 Se connecter'}
            </button>
          </form>
          <a href="/" className="login-back">
            ← Retour au site
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          SUB<span>WAY</span> Admin
        </div>
        <nav>
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
              <span>{t.icon}</span> {t.label}
            </button>
          ))}
        </nav>
        <div className="admin-user">
          <small>{session.user.email}</small>
          <a href="/" className="btn btn-sm btn-outline-dark">
            🌐 Voir le site
          </a>
          <button className="btn btn-sm btn-danger" onClick={logout}>
            Déconnexion
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-header">
          <h1>{TABS.find((t) => t.id === tab)?.label}</h1>
          <button className="btn btn-outline-dark btn-sm" onClick={loadAll} disabled={loadingData}>
            {loadingData ? 'Chargement...' : '🔄 Actualiser'}
          </button>
        </header>

        {accessError && <div className="alert-error">⚠️ {accessError}</div>}

        {tab === 'overview' && (
          <>
            <div className="stat-grid">
              <div className="stat-card">
                <div>
                  <strong>{data.orders.length}</strong>
                  <span>Commandes totales</span>
                </div>
                <span>📦</span>
              </div>
              <div className="stat-card">
                <div>
                  <strong>{pendingOrders}</strong>
                  <span>En attente</span>
                </div>
                <span>🕒</span>
              </div>
              <div className="stat-card">
                <div>
                  <strong>{unreadMessages}</strong>
                  <span>Messages non lus</span>
                </div>
                <span>✉️</span>
              </div>
              <div className="stat-card">
                <div>
                  <strong>{activeSchedule}</strong>
                  <span>Villes actives</span>
                </div>
                <span>📅</span>
              </div>
            </div>

            <div className="admin-card">
              <h3>Dernières commandes</h3>
              {data.orders.length === 0 ? (
                <div className="empty-state">Aucune commande pour le moment.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Client</th>
                        <th>Trajet</th>
                        <th>Poids</th>
                        <th>Prix</th>
                        <th>Statut</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.orders.slice(0, 5).map((o) => (
                        <tr key={o.id}>
                          <td>
                            <strong>{o.tracking_code}</strong>
                          </td>
                          <td>
                            {o.customer_name}
                            <div className="small muted">{o.phone}</div>
                          </td>
                          <td>
                            {flagOf(o.country)} {o.from_city} ➔ {o.to_city}
                          </td>
                          <td>{Number(o.weight_kg)} kg</td>
                          <td>
                            {Number(o.estimated_price).toFixed(2)} {o.currency === 'TND' ? 'DT' : '€'}
                          </td>
                          <td>
                            <span className={`badge badge-${o.status}`}>
                              {STATUS_OPTIONS.find((s) => s.value === o.status)?.label || o.status}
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
              <h3>💡 Actions rapides</h3>
              <div className="quick-actions">
                <button className="btn btn-primary btn-sm" onClick={() => setTab('schedule')}>
                  📅 Modifier le planning
                </button>
                <button className="btn btn-outline-dark btn-sm" onClick={() => setTab('orders')}>
                  📦 Voir les commandes
                </button>
                <button className="btn btn-outline-dark btn-sm" onClick={() => setTab('messages')}>
                  ✉️ Lire les messages
                </button>
                <button className="btn btn-outline-dark btn-sm" onClick={() => setTab('settings')}>
                  ⚙️ Paramètres du site
                </button>
              </div>
              <p className="muted small" style={{ marginTop: 12 }}>
                Poids total des commandes enregistrées : <strong>{totalWeight.toFixed(1)} kg</strong>
              </p>
            </div>
          </>
        )}

        {tab === 'schedule' && (
          <>
            <div className="admin-card">
              <h3>{editingScheduleId ? '✏️ Modifier le ramassage' : '➕ Ajouter un ramassage'}</h3>
              <form className="admin-form" onSubmit={saveSchedule}>
                <div className="field">
                  <label>Pays</label>
                  <input
                    value={scheduleForm.country}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, country: e.target.value })}
                    placeholder="Italie"
                    required
                  />
                </div>
                <div className="field">
                  <label>Ville(s)</label>
                  <input
                    value={scheduleForm.city}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, city: e.target.value })}
                    placeholder="Como / Milan"
                    required
                  />
                </div>
                <div className="field">
                  <label>Date de ramassage</label>
                  <input
                    type="date"
                    value={scheduleForm.pickup_date}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, pickup_date: e.target.value })}
                    required
                  />
                </div>
                <div className="field">
                  <label>Date de fin (optionnel)</label>
                  <input
                    type="date"
                    value={scheduleForm.end_date}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, end_date: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Destination</label>
                  <input
                    value={scheduleForm.destination}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, destination: e.target.value })}
                    placeholder="Tunisie"
                  />
                </div>
                <div className="field">
                  <label>Notes</label>
                  <input
                    value={scheduleForm.notes}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, notes: e.target.value })}
                    placeholder="Détails, points de rendez-vous..."
                  />
                </div>
                <div className="field field-check">
                  <label>
                    <input
                      type="checkbox"
                      checked={scheduleForm.active}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, active: e.target.checked })}
                    />
                    Actif (visible sur le site)
                  </label>
                </div>
                <div className="form-actions">
                  <button type="submit" className="btn btn-primary btn-sm">
                    {editingScheduleId ? 'Enregistrer' : 'Ajouter'}
                  </button>
                  {editingScheduleId && (
                    <button type="button" className="btn btn-outline-dark btn-sm" onClick={resetScheduleForm}>
                      Annuler
                    </button>
                  )}
                </div>
              </form>
            </div>

            <div className="admin-card">
              <h3>Planning actuel ({data.schedule.length})</h3>
              {data.schedule.length === 0 ? (
                <div className="empty-state">Aucun ramassage enregistré.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Pays</th>
                        <th>Ville(s)</th>
                        <th>Destination</th>
                        <th>Notes</th>
                        <th>Statut</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.schedule.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <strong>{item.pickup_date}</strong>
                            {item.end_date && <div className="small muted">→ {item.end_date}</div>}
                          </td>
                          <td>{item.country}</td>
                          <td>{item.city}</td>
                          <td>{item.destination}</td>
                          <td className="small">{item.notes || '—'}</td>
                          <td>
                            <span className={`badge ${item.active ? 'badge-green' : 'badge-gray'}`}>
                              {item.active ? 'Actif' : 'Inactif'}
                            </span>
                          </td>
                          <td className="actions-cell">
                            <button className="btn btn-sm btn-outline-dark" onClick={() => editSchedule(item)}>
                              ✏️
                            </button>
                            <button className="btn btn-sm btn-outline-dark" onClick={() => toggleSchedule(item)}>
                              {item.active ? '⏸' : '▶️'}
                            </button>
                            <button className="btn btn-sm btn-danger" onClick={() => deleteSchedule(item.id)}>
                              🗑
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'tariffs' && (
          <>
            <div className="admin-card">
              <h3>{tariffForm.id ? '✏️ Modifier le tarif' : '➕ Ajouter un tarif'}</h3>
              <form className="admin-form" onSubmit={saveTariff}>
                <div className="field">
                  <label>Direction</label>
                  <select value={tariffForm.direction} onChange={(e) => changeTariffDirection(e.target.value)}>
                    <option value="eu_tn">Europe ➔ Tunisie</option>
                    <option value="tn_eu">Tunisie ➔ Europe</option>
                  </select>
                </div>
                <div className="field">
                  <label>Pays</label>
                  <input
                    value={tariffForm.country}
                    onChange={(e) => setTariffForm({ ...tariffForm, country: e.target.value })}
                    placeholder="Italie"
                    required
                  />
                </div>
                <div className="field">
                  <label>Prix par kg</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={tariffForm.price_per_kg}
                    onChange={(e) => setTariffForm({ ...tariffForm, price_per_kg: e.target.value })}
                    placeholder="4.00"
                    required
                  />
                </div>
                <div className="field">
                  <label>Devise</label>
                  <select
                    value={tariffForm.currency}
                    onChange={(e) => setTariffForm({ ...tariffForm, currency: e.target.value })}
                  >
                    <option value="EUR">EUR (€)</option>
                    <option value="TND">TND (DT)</option>
                  </select>
                </div>
                <div className="field field-check">
                  <label>
                    <input
                      type="checkbox"
                      checked={tariffForm.active}
                      onChange={(e) => setTariffForm({ ...tariffForm, active: e.target.checked })}
                    />
                    Actif
                  </label>
                </div>
                <div className="form-actions">
                  <button type="submit" className="btn btn-primary btn-sm">
                    {tariffForm.id ? 'Enregistrer' : 'Ajouter'}
                  </button>
                  {tariffForm.id && (
                    <button type="button" className="btn btn-outline-dark btn-sm" onClick={resetTariffForm}>
                      Annuler
                    </button>
                  )}
                </div>
              </form>
            </div>

            <div className="admin-card">
              <h3>Tarifs actuels ({data.tariffs.length})</h3>
              {data.tariffs.length === 0 ? (
                <div className="empty-state">Aucun tarif enregistré.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Direction</th>
                        <th>Pays</th>
                        <th>Prix / kg</th>
                        <th>Devise</th>
                        <th>Statut</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.tariffs.map((t) => (
                        <tr key={t.id}>
                          <td>{t.direction === 'eu_tn' ? 'Europe ➔ Tunisie' : 'Tunisie ➔ Europe'}</td>
                          <td>{t.country}</td>
                          <td>
                            <strong>{Number(t.price_per_kg).toFixed(2)}</strong>
                          </td>
                          <td>{t.currency}</td>
                          <td>
                            <span className={`badge ${t.active ? 'badge-green' : 'badge-gray'}`}>
                              {t.active ? 'Actif' : 'Inactif'}
                            </span>
                          </td>
                          <td className="actions-cell">
                            <button className="btn btn-sm btn-outline-dark" onClick={() => editTariff(t)}>
                              ✏️
                            </button>
                            <button className="btn btn-sm btn-outline-dark" onClick={() => toggleTariff(t)}>
                              {t.active ? '⏸' : '▶️'}
                            </button>
                            <button className="btn btn-sm btn-danger" onClick={() => deleteTariff(t.id)}>
                              🗑
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'orders' && (
          <div className="admin-card">
            <div className="toolbar">
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="🔍 Rechercher code, client, téléphone, ville..."
              />
              <select value={orderStatusFilter} onChange={(e) => setOrderStatusFilter(e.target.value)}>
                <option value="all">Tous les statuts</option>
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <span className="count-badge">{filteredOrders.length} commande(s)</span>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="empty-state">Aucune commande trouvée.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Client</th>
                      <th>Téléphone</th>
                      <th>Trajet</th>
                      <th>Poids</th>
                      <th>Prix estimé</th>
                      <th>Statut</th>
                      <th>Date</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <strong>{o.tracking_code}</strong>
                        </td>
                        <td>
                          {o.customer_name}
                          {o.notes && <div className="small muted">📝 {o.notes}</div>}
                        </td>
                        <td>
                          <a
                            href={waLink(
                              o.phone,
                              `Bonjour ${o.customer_name}, concernant votre commande ${o.tracking_code} (${o.from_city} ➔ ${o.to_city}).`
                            )}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {o.phone}
                          </a>
                        </td>
                        <td>
                          {flagOf(o.country)} {o.from_city} ➔ {o.to_city}
                        </td>
                        <td>{Number(o.weight_kg)} kg</td>
                        <td>
                          {Number(o.estimated_price).toFixed(2)} {o.currency === 'TND' ? 'DT' : '€'}
                        </td>
                        <td>
                          <select
                            className="status-select"
                            value={o.status}
                            onChange={(e) => updateOrderStatus(o.id, e.target.value)}
                          >
                            {STATUS_OPTIONS.map((s) => (
                              <option key={s.value} value={s.value}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="small">{formatDateTime(o.created_at)}</td>
                        <td className="actions-cell">
                          <a
                            className="btn btn-sm btn-wa"
                            href={waLink(o.phone, `Bonjour ${o.customer_name}, votre commande ${o.tracking_code} est en cours de traitement.`)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            💬
                          </a>
                          <button className="btn btn-sm btn-danger" onClick={() => deleteOrder(o.id)}>
                            🗑
                          </button>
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
            <h3>Messages reçus ({data.messages.length})</h3>
            {data.messages.length === 0 ? (
              <div className="empty-state">Aucun message pour le moment.</div>
            ) : (
              data.messages.map((m) => (
                <div className={`message-card ${!m.read ? 'unread' : ''}`} key={m.id}>
                  <div className="message-head">
                    <strong>{m.name}</strong>
                    <span className="small muted">{formatDateTime(m.created_at)}</span>
                  </div>
                  <div className="message-phone">📞 {m.phone || 'Non renseigné'}</div>
                  <p>{m.content}</p>
                  <div className="message-actions">
                    {m.phone && (
                      <a
                        className="btn btn-sm btn-wa"
                        href={waLink(m.phone, `Bonjour ${m.name}, merci pour votre message. `)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        💬 Répondre WhatsApp
                      </a>
                    )}
                    <button className="btn btn-sm btn-outline-dark" onClick={() => toggleMessageRead(m)}>
                      {m.read ? 'Marquer non lu' : 'Marquer lu'}
                    </button>
                    <button className="btn btn-sm btn-danger" onClick={() => deleteMessage(m.id)}>
                      Supprimer
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'settings' && (
          <div className="admin-card">
            <h3>Paramètres du site</h3>
            <form className="admin-form" onSubmit={saveSettings}>
              <div className="field">
                <label>Nom de l’entreprise</label>
                <input
                  value={settingsForm.company_name || ''}
                  onChange={(e) => updateSetting('company_name', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Numéro WhatsApp (sans +)</label>
                <input
                  value={settingsForm.whatsapp_number || ''}
                  onChange={(e) => updateSetting('whatsapp_number', e.target.value)}
                  placeholder="27688000000"
                />
              </div>
              <div className="field">
                <label>Email</label>
                <input
                  value={settingsForm.email || ''}
                  onChange={(e) => updateSetting('email', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Bannière d’information</label>
                <input
                  value={settingsForm.notice_banner || ''}
                  onChange={(e) => updateSetting('notice_banner', e.target.value)}
                />
              </div>

              {/* ✅ NOUVEAU : Image de fond (Hero) */}
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>🖼️ Image de fond (Hero) — URL ou Upload</label>
                <input
                  value={settingsForm.hero_image_url || ''}
                  onChange={(e) => updateSetting('hero_image_url', e.target.value)}
                  placeholder="https://..."
                />
                <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleHeroUpload}
                    disabled={uploadingHero}
                    style={{ maxWidth: 300, padding: 6, background: '#fff' }}
                  />
                  {uploadingHero && <span className="small muted">Téléversement en cours...</span>}
                </div>
                {settingsForm.hero_image_url && (
                  <div style={{ marginTop: 12 }}>
                    <img
                      src={settingsForm.hero_image_url}
                      alt="Aperçu fond"
                      style={{
                        width: '100%',
                        maxHeight: 180,
                        objectFit: 'cover',
                        borderRadius: 12,
                        border: '1px solid #e2e8f0'
                      }}
                    />
                  </div>
                )}
              </div>

              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>Titre principal (Hero)</label>
                <input
                  value={settingsForm.hero_title || ''}
                  onChange={(e) => updateSetting('hero_title', e.target.value)}
                />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>Sous-titre (Hero)</label>
                <textarea
                  rows="3"
                  value={settingsForm.hero_subtitle || ''}
                  onChange={(e) => updateSetting('hero_subtitle', e.target.value)}
                />
              </div>
              <div className="form-actions" style={{ gridColumn: '1 / -1' }}>
                <button type="submit" className="btn btn-primary btn-sm">
                  💾 Enregistrer les paramètres
                </button>
              </div>
            </form>
            <p className="muted small" style={{ marginTop: 14 }}>
              Pour ajouter un autre administrateur : créez l’utilisateur dans Supabase Auth puis exécutez
              <code>insert into public.admins (user_id) values ('SON_UID');</code>
            </p>
          </div>
        )}
      </main>
    </div>
  )
}
