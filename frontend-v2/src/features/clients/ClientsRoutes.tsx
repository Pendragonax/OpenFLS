import { Route, Routes } from 'react-router-dom'
import { ClientPlansPage } from '../assistance-plans/ClientPlansPage'
import { PlanFormPage } from '../assistance-plans/PlanFormPage'
import { ClientArchivePage } from './ClientArchivePage'
import { ClientFormPage } from './ClientFormPage'
import { ClientHubPage } from './ClientHubPage'
import { ClientsPage } from './ClientsPage'
import { ClientTasksPage } from './ClientTasksPage'
import { TaskFormPage } from './TaskFormPage'
import { CrisisPlanFormPage } from '../crisis-plans/CrisisPlanFormPage'

/** Routen unter `/clients`: Liste, Hub, Anlegen, Stammdaten bearbeiten und Archiv. */
export function ClientsRoutes() {
  return (
    <Routes>
      <Route index element={<ClientsPage />} />
      <Route path="new" element={<ClientFormPage />} />
      <Route path=":id" element={<ClientHubPage />} />
      <Route path=":id/edit" element={<ClientFormPage />} />
      <Route path=":id/assistance_plans" element={<ClientPlansPage />} />
      <Route path=":id/assistance_plans/new" element={<PlanFormPage />} />
      <Route path=":id/tasks" element={<ClientTasksPage />} />
      <Route path=":id/tasks/new" element={<TaskFormPage mode="new" />} />
      <Route path=":id/tasks/:taskId/edit" element={<TaskFormPage mode="edit" />} />
      <Route path=":id/tasks/:taskId/complete" element={<TaskFormPage mode="complete" />} />
      <Route path=":id/crisis_plan/edit" element={<CrisisPlanFormPage />} />
      <Route path=":id/archive" element={<ClientArchivePage />} />
    </Routes>
  )
}
