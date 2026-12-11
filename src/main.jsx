import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './storage-shim.js'
import './index.css'
import App from './App.jsx'
import AuthGate from './components/AuthGate.jsx'
import AppErrorBoundary from './components/AppErrorBoundary.jsx'
import ProspectPreview from './components/ProspectPreview.jsx'
import { initMonitoring } from './lib/monitoring.js'
import { isCoachProspectPreview } from './lib/prospectPreview.js'

initMonitoring()

// Service worker : nécessaire aux rappels push (iPhone : app ajoutée à l'écran d'accueil).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {}); });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppErrorBoundary>
      <AuthGate>
        {(session, profileId, nutritionProfile, accessContext, setNutritionProfile) => (
          isCoachProspectPreview(window.location.search, accessContext)
            ? <ProspectPreview />
            : <App session={session} accountProfileId={profileId} nutritionProfile={nutritionProfile} accessContext={accessContext} onProfileUpdate={setNutritionProfile} />
        )}
      </AuthGate>
    </AppErrorBoundary>
  </StrictMode>,
)
