export default function HowItWorks() {
  return (
    <section className="section alt reveal">
      <div className="section-head">
        <span className="eyebrow-pill">Comment ça marche</span>
        <h2>Vous commandez chez nous, <span className="grad-text">nous coordonnons tout</span></h2>
        <p>Le paiement se fait auprès de SUBWAY, le chauffeur ne s'occupe que du transport.</p>
      </div>
      <div className="features-grid">
        <div className="feature-card">
          <div className="feature-icon">1️⃣</div>
          <h3>Vous commandez</h3>
          <p>Vous remplissez le formulaire et payez SUBWAY (espèces, virement, D17).</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">2️⃣</div>
          <h3>Nous organisons le ramassage</h3>
          <p>Notre équipe contacte le chauffeur et fixe le passage à votre adresse.</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">3️⃣</div>
          <h3>Le chauffeur transporte</h3>
          <p>Le colis est acheminé vers la destination. Le chauffeur ne gère pas le paiement.</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">4️⃣</div>
          <h3>Vous suivez avec SUBWAY</h3>
          <p>Vous recevez un code de suivi et une confirmation WhatsApp à chaque étape.</p>
        </div>
      </div>
    </section>
  )
}
