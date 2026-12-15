import { Route, Routes } from 'react-router-dom'
import { SponsorDetailPage } from './SponsorDetailPage'
import { SponsorFormPage } from './SponsorFormPage'
import { SponsorsPage } from './SponsorsPage'

/** Routen unter `/sponsors`: Liste, Neu, Detail, Bearbeiten. */
export function SponsorsRoutes() {
  return (
    <Routes>
      <Route index element={<SponsorsPage />} />
      <Route path="new" element={<SponsorFormPage />} />
      <Route path=":id" element={<SponsorDetailPage />} />
      <Route path=":id/edit" element={<SponsorFormPage />} />
    </Routes>
  )
}
