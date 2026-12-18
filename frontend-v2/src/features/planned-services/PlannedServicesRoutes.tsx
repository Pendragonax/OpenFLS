import { Route, Routes } from 'react-router-dom'
import { PlannedTakeOverPage } from './PlannedTakeOverPage'
import { PlannedCalendarPage } from './PlannedCalendarPage'
import { PlannedServiceFormPage } from './PlannedServiceFormPage'

/** Routen unter `/planned-services`: Kalender, Anlegen, Bearbeiten und Übernehmen. */
export function PlannedServicesRoutes() {
  return (
    <Routes>
      <Route index element={<PlannedCalendarPage />} />
      <Route path=":id/take-over" element={<PlannedTakeOverPage />} />
      <Route path="new" element={<PlannedServiceFormPage />} />
      <Route path=":id/edit" element={<PlannedServiceFormPage />} />
    </Routes>
  )
}
