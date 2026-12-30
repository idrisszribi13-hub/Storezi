export default function WhyUs() {
  const items = [
    { icon: '🚚', title: 'Suivi réel', text: 'Chaque colis est identifié et suivi de bout en bout.' },
    { icon: '💬', title: 'Support WhatsApp', text: 'Une équipe qui répond rapidement, 7j/7.' },
    { icon: '💰', title: 'Paiement sécurisé', text: 'Vous payez SUBWAY, pas le chauffeur.' },
    { icon: '🌍', title: 'Europe ↔ Tunisie', text: 'Italie, France, Espagne, Belgique et toutes les régions.' }
  ]

  return (
    <section className="section whyus-section reveal">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow-pill">Pourquoi nous choisir</span>
          <h2>
            Un partenaire <span className="grad-text">logistique engagé</span>
          </h2>
        </div>

        <div className="whyus-grid">
          {items.map((it) => (
            <div className="whyus-card" key={it.title}>
              <div className="whyus-icon">{it.icon}</div>
              <h3>{it.title}</h3>
              <p>{it.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
