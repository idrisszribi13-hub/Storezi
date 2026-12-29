import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

const fmtDate = (d) => {
  if (!d) return '—'
  const dt = new Date(d + 'T00:00:00')
  return dt.toLocaleDateString('fr-FR')
}

export function generateTripManifestPdf({ trip, orders, settings = {} }) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const company = settings.company_name || 'SUBWAY Transport'
  const address = settings.company_address || ''
  const phone = settings.company_phone || settings.whatsapp_number || ''

  // Header
  doc.setFillColor(10, 47, 107)
  doc.rect(0, 0, 297, 24, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text(company, 14, 12)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text('MANIFESTE DE TRANSPORT / BORDEREAU DE CHARGEMENT', 14, 19)

  if (trip?.trip_code) {
    doc.setFontSize(12)
    doc.setFont('helvetica', 'bold')
    doc.text(`VOYAGE : ${trip.trip_code}`, 283, 12, { align: 'right' })
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.text(`Émis le : ${new Date().toLocaleDateString('fr-FR')}`, 283, 19, { align: 'right' })
  }

  doc.setTextColor(15, 23, 42)

  // Infos voyage
  let y = 32
  doc.setFontSize(9)
  const leftLines = [
    `Origine : ${trip?.origin_city || '—'} (${trip?.country || '—'})`,
    `Destination : ${trip?.destination_port || 'Radès / Tunis'}`,
    `Départ : ${fmtDate(trip?.departure_date)}   |   ETA : ${fmtDate(trip?.arrival_eta)}`
  ]
  const rightLines = [
    `Chauffeur : ${trip?.driver_name || '—'}  ${trip?.driver_phone || ''}`,
    `Véhicule : ${trip?.vehicle_plate || '—'}`,
    `Capacité max : ${trip?.max_weight_kg ? Number(trip.max_weight_kg).toFixed(0) + ' kg' : '—'}`
  ]
  leftLines.forEach((line, i) => doc.text(line, 14, y + i * 6))
  rightLines.forEach((line, i) => doc.text(line, 283, y + i * 6, { align: 'right' }))

  if (address || phone) {
    y += 20
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text(`${address} ${phone ? '— ' + phone : ''}`, 14, y)
    doc.setTextColor(15, 23, 42)
  }

  const activeOrders = (orders || []).filter((o) => o.status !== 'cancelled')
  const totalWeight = activeOrders.reduce((s, o) => s + Number(o.weight_kg || 0), 0)

  const rows = activeOrders.map((o, idx) => [
    idx + 1,
    o.tracking_code || '',
    o.customer_name || '',
    o.phone || '',
    `${o.from_city || ''} ➔ ${o.to_city || ''}`,
    o.parcel_type || 'Colis',
    Number(o.weight_kg || 0).toFixed(2),
    Number(o.estimated_price || 0).toFixed(2) + ' ' + (o.currency === 'TND' ? 'DT' : '€'),
    o.notes || '',
    o.status || ''
  ])

  autoTable(doc, {
    startY: y + 8,
    head: [[
      '#', 'Code Suivi', 'Client', 'Téléphone', 'Trajet', 'Type',
      'Poids (kg)', 'Montant', 'Notes', 'Statut'
    ]],
    body: rows,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [10, 47, 107], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [244, 247, 251] },
    columnStyles: {
      0: { cellWidth: 10 },
      1: { cellWidth: 32, fontStyle: 'bold' },
      2: { cellWidth: 36 },
      3: { cellWidth: 30 },
      4: { cellWidth: 42 },
      5: { cellWidth: 26 },
      6: { cellWidth: 20, halign: 'right' },
      7: { cellWidth: 24, halign: 'right' },
      8: { cellWidth: 35 },
      9: { cellWidth: 20 }
    }
  })

  const finalY = doc.lastAutoTable.finalY + 10

  // Totaux
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text(`Nombre de colis : ${activeOrders.length}`, 14, finalY)
  doc.text(`Poids total : ${totalWeight.toFixed(2)} kg`, 14, finalY + 6)
  doc.text(`Capacité restante : ${Math.max(0, Number(trip?.max_weight_kg || 0) - totalWeight).toFixed(2)} kg`, 14, finalY + 12)

  // Signatures
  const sigY = finalY + 26
  doc.setFontSize(9)
  doc.text('Signature Chauffeur :', 14, sigY)
  doc.line(55, sigY, 100, sigY)

  doc.text('Contrôle / Douane :', 120, sigY)
  doc.line(160, sigY, 205, sigY)

  doc.text('Responsable Transport :', 225, sigY)
  doc.line(265, sigY, 283, sigY)

  // Footer
  doc.setFontSize(7.5)
  doc.setTextColor(100, 116, 139)
  doc.text(
    `Manifeste généré automatiquement par ${company} — ${new Date().toLocaleString('fr-FR')}`,
    148,
    202,
    { align: 'center' }
  )

  const name = `Manifest-${trip?.trip_code || 'ORDERS'}-${new Date().toISOString().slice(0, 10)}.pdf`
  doc.save(name)
}

export function generateFilteredOrdersManifestPdf({ orders, settings = {} }) {
  return generateTripManifestPdf({
    trip: {
      trip_code: 'SELECTION',
      country: 'Multi',
      origin_city: 'Europe',
      destination_port: 'Radès / Tunis',
      departure_date: null,
      arrival_eta: null,
      max_weight_kg: 0
    },
    orders,
    settings
  })
}
