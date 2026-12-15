import { Navigate, Route, Routes } from 'react-router-dom'
import { AssistancePlanExportsPage } from './AssistancePlanExportsPage'
import { AssistancePlanHoursPage } from './AssistancePlanHoursPage'
import { AssistancePlanPage } from './AssistancePlanPage'
import { EvaluationEditPage } from './EvaluationEditPage'
import { EvaluationsPage } from './EvaluationsPage'
import { PlanEditPage } from './PlanEditPage'
import { PlanHistoryPage } from './PlanHistoryPage'

/** Routen unter `/assistance_plans`: die Planseite ist unabhängig vom Einstieg (Klient:in, Bereich, Favoriten) erreichbar. */
export function AssistancePlansRoutes() {
  return (
    <Routes>
      <Route path=":id" element={<AssistancePlanPage />} />
      <Route path=":id/edit" element={<PlanEditPage />} />
      <Route path=":id/history" element={<PlanHistoryPage />} />
      <Route path=":id/hours" element={<AssistancePlanHoursPage />} />
      <Route path=":id/evaluations" element={<EvaluationsPage />} />
      <Route path=":id/evaluations/:goalId/:year/:month" element={<EvaluationEditPage />} />
      <Route path=":id/exports" element={<AssistancePlanExportsPage />} />
      <Route path="*" element={<Navigate to="/clients" replace />} />
    </Routes>
  )
}
