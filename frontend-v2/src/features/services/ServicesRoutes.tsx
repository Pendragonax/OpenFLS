import { Navigate, Route, Routes } from 'react-router-dom'
import { ServiceDetailPage } from './ServiceDetailPage'
import { ServiceFormPage } from './ServiceFormPage'
import { ServicesPage } from './ServicesPage'

/** Routen unter `/services`: Liste (Meine/Alle), Neu, Detail, Bearbeiten. */
export function ServicesRoutes() {
  return (
    <Routes>
      <Route index element={<ServicesPage />} />
      <Route path="my" element={<Navigate to="/services" replace />} />
      <Route path="all" element={<Navigate to="/services?view=all" replace />} />
      <Route path="new" element={<ServiceFormPage />} />
      <Route path=":id" element={<ServiceDetailPage />} />
      <Route path=":id/edit" element={<ServiceFormPage />} />
    </Routes>
  )
}
