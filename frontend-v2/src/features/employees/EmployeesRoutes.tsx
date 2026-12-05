import { Route, Routes } from 'react-router-dom'
import { RequireRole } from '@/auth/RequireRole'
import { EmployeeArchivePage } from './EmployeeArchivePage'
import { ContingentFormPage } from './ContingentFormPage'
import { EmployeeDetailPage } from './EmployeeDetailPage'
import { EmployeeFormPage } from './EmployeeFormPage'
import { EmployeePermissionsPage } from './EmployeePermissionsPage'
import { EmployeeUnprofessionalsPage } from './EmployeeUnprofessionalsPage'
import { EmployeeRolePage } from './EmployeeRolePage'
import { EmployeesPage } from './EmployeesPage'

/** Routen unter `/employees`: Liste und Detail für alle; Kontingente ab Leitung; Neu, Bearbeiten, Rolle, Rechte, „keine Fachkraft“ und Archiv nur für Admins (Backend maßgeblich). */
export function EmployeesRoutes() {
  return (
    <Routes>
      <Route index element={<EmployeesPage />} />
      <Route path=":id" element={<EmployeeDetailPage />} />
      <Route element={<RequireRole minRole="leader" />}>
        <Route path=":id/contingents/new" element={<ContingentFormPage />} />
        <Route path=":id/contingents/:cid/edit" element={<ContingentFormPage />} />
      </Route>
      <Route element={<RequireRole minRole="admin" />}>
        <Route path="new" element={<EmployeeFormPage />} />
        <Route path=":id/edit" element={<EmployeeFormPage />} />
        <Route path=":id/role" element={<EmployeeRolePage />} />
        <Route path=":id/archive" element={<EmployeeArchivePage />} />
        <Route path=":id/permissions" element={<EmployeePermissionsPage />} />
        <Route path=":id/unprofessionals" element={<EmployeeUnprofessionalsPage />} />
      </Route>
    </Routes>
  )
}
