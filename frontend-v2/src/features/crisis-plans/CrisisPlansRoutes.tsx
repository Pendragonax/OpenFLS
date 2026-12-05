import { Route, Routes } from 'react-router-dom'
import { CrisisPlansEditPage } from './CrisisPlansEditPage'
import { CrisisPlansPage } from './CrisisPlansPage'
import { CrisisPlanViewerPage } from './CrisisPlanViewerPage'

/** Routen unter `/crisis-plans`: Liste, Bearbeiten, Krisenplan ansehen. Hochladen liegt unter `/clients/:id/crisis_plan/edit`. */
export function CrisisPlansRoutes() {
  return (
    <Routes>
      <Route index element={<CrisisPlansPage />} />
      <Route path="edit" element={<CrisisPlansEditPage />} />
      <Route path=":clientId" element={<CrisisPlanViewerPage />} />
    </Routes>
  )
}
