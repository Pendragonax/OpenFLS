import { Route, Routes } from 'react-router-dom'
import { HourTypeEditPage } from './HourTypeEditPage'
import { HourTypesPage } from './HourTypesPage'

/** Routen unter `/hour_types`: Liste, Neu, Bearbeiten. */
export function HourTypesRoutes() {
  return (
    <Routes>
      <Route index element={<HourTypesPage />} />
      <Route path="new" element={<HourTypeEditPage />} />
      <Route path=":id" element={<HourTypeEditPage />} />
    </Routes>
  )
}
