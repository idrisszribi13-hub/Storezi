import { supabase } from './supabase'

const statusMessages = {
  pending: {
    fr: (o) => `Votre commande ${o.tracking_code} est en attente de confirmation.`,
    ar: (o) => `طلبك رقم ${o.tracking_code} في انتظار التأكيد.`,
    it: (o) => `Il tuo ordine ${o.tracking_code} è in attesa di conferma.`
  },
  confirmed: {
    fr: (o) => `✅ Votre commande ${o.tracking_code} est confirmée. Nous vous contacterons pour le ramassage.`,
    ar: (o) => `✅ تم تأكيد طلبك رقم ${o.tracking_code}. سنتواصل معك لتنظيم عملية الجمع.`,
    it: (o) => `✅ Il tuo ordine ${o.tracking_code} è confermato. Ti contatteremo per il ritiro.`
  },
  picked_up: {
    fr: (o) => `📦 Votre colis ${o.tracking_code} a été ramassé.`,
    ar: (o) => `📦 تم جمع الطرد الخاص بك ${o.tracking_code}.`,
    it: (o) => `📦 Il tuo pacco ${o.tracking_code} è stato ritirato.`
  },
  in_transit: {
    fr: (o, trip) =>
      `🚚 Votre colis ${o.tracking_code} est en transit${trip ? ` (voyage ${trip.trip_code})` : ''}.` +
      (trip?.arrival_eta ? ` Arrivée estimée : ${trip.arrival_eta}.` : ''),
    ar: (o, trip) =>
      `🚚 الطرد ${o.tracking_code} في الطريق${trip ? ` (رحلة ${trip.trip_code})` : ''}.` +
      (trip?.arrival_eta ? ` الوصول المتوقع: ${trip.arrival_eta}.` : ''),
    it: (o, trip) =>
      `🚚 Il tuo pacco ${o.tracking_code} è in transito${trip ? ` (viaggio ${trip.trip_code})` : ''}.` +
      (trip?.arrival_eta ? ` Arrivo stimato: ${trip.arrival_eta}.` : '')
  },
  delivered: {
    fr: (o) => `🏠 Votre colis ${o.tracking_code} a été livré. Merci de votre confiance !`,
    ar: (o) => `🏠 تم تسليم الطرد ${o.tracking_code}. شكراً لثقتكم بنا!`,
    it: (o) => `🏠 Il tuo pacco ${o.tracking_code} è stato consegnato. Grazie per la fiducia!`
  },
  cancelled: {
    fr: (o) => `❌ Votre commande ${o.tracking_code} a été annulée. Contactez-nous pour plus d'informations.`,
    ar: (o) => `❌ تم إلغاء الطلب ${o.tracking_code}. تواصل معنا لمزيد من المعلومات.`,
    it: (o) => `❌ Il tuo ordine ${o.tracking_code} è stato annullato. Contattaci per informazioni.`
  }
}

export function buildStatusMessage(order, status, trip, lang = 'fr') {
  const fn = statusMessages[status]?.[lang] || statusMessages[status]?.fr
  return fn ? fn(order, trip) : `Statut de ${order.tracking_code} : ${status}`
}

export function waLink(phone, text) {
  const digits = String(phone || '').replace(/\D/g, '')
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

export async function logNotification({ orderId, channel, recipient, subject, body, status = 'sent', error = null }) {
  try {
    await supabase.from('notifications').insert({
      order_id: orderId,
      channel,
      recipient,
      subject,
      body,
      status,
      error
    })
  } catch (e) {
    console.warn('logNotification failed', e)
  }
}

export async function sendStatusNotification({ order, status, trip, lang = 'fr', settings = {} }) {
  const message = buildStatusMessage(order, status, trip, lang)
  const subject = `SUBWAY Transport — ${order.tracking_code} — ${status}`
  const waUrl = waLink(order.phone, message)

  let edgeOk = false
  let edgeError = null

  try {
    const { data, error } = await supabase.functions.invoke('notify-customer', {
      body: {
        order,
        status,
        trip,
        message,
        subject,
        settings: {
          company_name: settings.company_name || 'SUBWAY Transport',
          whatsapp_number: settings.whatsapp_number || ''
        }
      }
    })
    if (error) edgeError = error.message
    else edgeOk = true
  } catch (e) {
    edgeError = e.message
  }

  // تسجيل السجل دائماً
  await logNotification({
    orderId: order.id,
    channel: edgeOk ? 'system' : 'whatsapp',
    recipient: order.phone || order.email || '',
    subject,
    body: message,
    status: edgeOk ? 'sent' : 'pending',
    error: edgeError
  })

  return { message, waUrl, edgeOk, edgeError }
}
