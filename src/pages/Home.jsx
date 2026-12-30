import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'

export default function Home() {
  const { t } = useI18n()
  const [settings, setSettings] = useState({})
  const [loading, setLoading] = useState(true)

  const loadData = useCallback(async () => {
    const { data } = await supabase.from('settings').select('*')
    setSettings(Object.fromEntries((data || []).map((x) => [x.key, x.value])))
    setLoading(false)
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  if (loading) return <div className="loading-screen">{t('order_sending')}</div>

  const waNumber = String(settings.whatsapp_number || '27688000000').replace(/\D/g, '')

  return (
    <div className="site">
      <h1 style={{ padding: 30 }}>Home OK — {waNumber}</h1>
      <p style={{ padding: 30 }}>Langue active : {t('nav_order')}</p>
    </div>
  )
}
