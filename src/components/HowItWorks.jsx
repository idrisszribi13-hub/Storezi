import { useI18n } from '../lib/i18n'

export default function HowItWorks() {
  const { t } = useI18n()

  const steps = [
    {
      icon: '1️⃣',
      title: 'Vous commandez',
      text: 'Vous remplissez le formulaire et payez SUBWAY (espèces, virement, D17).'
    },
    {
      icon: '2️⃣',
      title: 'Nous organisons le ramassage',
      text: 'Notre équipe contacte le chauffeur et fixe le passage à votre adresse.'
    },
    {
      icon: '3️⃣',
      title: 'Le chauffeur transporte',
      text: 'Le colis est acheminé vers la destination. Le chauffeur ne gère pas le paiement.'
    },
    {
      icon: '4️⃣',
      title: 'Vous suivez avec SUBWAY',
      text: 'Vous recevez un code de suivi et une confirmation WhatsApp à chaque étape.'
    }
  ]

  return (
    <section className="section alt reveal">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow-pill">Comment ça marche</span>
          <h2>
            Vous commandez chez nous,{' '}
            <span className="grad-text">nous coordonnons tout</span>
          </h2>
          <p>Le paiement se fait auprès de SUBWAY, le chauffeur ne s'occupe que du transport.</p>
        </div>

        <div className="features-grid">
          {steps.map((step) => (
            <div className="feature-card" key={step.title}>
              <div className="feature-icon">{step.icon}</div>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
