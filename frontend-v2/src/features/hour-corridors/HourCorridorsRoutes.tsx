import { Route, Routes } from 'react-router-dom'
import { HourCorridorDetailPage } from './HourCorridorDetailPage'
import { HourCorridorEditPage } from './HourCorridorEditPage'
import { HourCorridorHistoryPage } from './HourCorridorHistoryPage'
import { HourCorridorsPage } from './HourCorridorsPage'

/** Routen unter `/hour_corridors`: Liste, Neu, Detail, Bearbeiten, Verlauf. */
export function HourCorridorsRoutes() {
  return (
    <Routes>
      <Route index element={<HourCorridorsPage />} />
      <Route path="new" element={<HourCorridorEditPage />} />
      <Route path=":id" element={<HourCorridorDetailPage />} />
      <Route path=":id/history" element={<HourCorridorHistoryPage />} />
      <Route path=":id/edit" element={<HourCorridorEditPage />} />
    </Routes>
  )
}
