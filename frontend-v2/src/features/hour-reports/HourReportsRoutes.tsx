import { Route, Routes } from 'react-router-dom'
import { HourReportsPage } from './HourReportsPage'

/** Routen unter `/hour_reports`: eine Seite, Filter und Ansicht liegen in der Adresse. */
export function HourReportsRoutes() {
  return (
    <Routes>
      <Route index element={<HourReportsPage />} />
    </Routes>
  )
}
