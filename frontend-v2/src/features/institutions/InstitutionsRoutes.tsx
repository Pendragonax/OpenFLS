import { Route, Routes } from 'react-router-dom'
import { RequireRole } from '@/auth/RequireRole'
import { AllocationHistoryPage } from '@/features/allocations/AllocationHistoryPage'
import { AllocationPage } from '@/features/allocations/AllocationPage'
import { AllocationSettingsPage } from '@/features/allocations/AllocationSettingsPage'
import { DocumentationErrorsPage } from './DocumentationErrorsPage'
import { InstitutionContingentsPage } from './InstitutionContingentsPage'
import { InstitutionHubPage } from './InstitutionHubPage'
import { InstitutionFormPage } from './InstitutionFormPage'
import { InstitutionPermissionsPage } from './InstitutionPermissionsPage'
import { InstitutionPlansPage } from './InstitutionPlansPage'
import { InstitutionsPage } from './InstitutionsPage'

/** Routen unter `/institutions`: Liste und Hub für die Leitung; Anlegen, Bearbeiten und Zugriffsrechte nur für Admins (Backend maßgeblich). */
export function InstitutionsRoutes() {
  return (
    <Routes>
      <Route index element={<InstitutionsPage />} />
      <Route path=":id" element={<InstitutionHubPage />} />
      <Route path=":id/plans" element={<InstitutionPlansPage />} />
      <Route path=":id/contingents" element={<InstitutionContingentsPage />} />
      <Route path=":id/documentation-errors" element={<DocumentationErrorsPage />} />
      <Route element={<RequireRole minRole="leader" />}>
        <Route path=":id/allocation" element={<AllocationPage />} />
        <Route path=":id/settings" element={<AllocationSettingsPage />} />
        <Route path=":id/allocation/plan/:planId/history" element={<AllocationHistoryPage />} />
      </Route>
      <Route element={<RequireRole minRole="admin" />}>
        <Route path="new" element={<InstitutionFormPage />} />
        <Route path=":id/edit" element={<InstitutionFormPage />} />
        <Route path=":id/permissions" element={<InstitutionPermissionsPage />} />
      </Route>
    </Routes>
  )
}
