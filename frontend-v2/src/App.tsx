import { useEffect, useState, type ReactElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, createRoutesFromElements, Navigate, Route, RouterProvider } from 'react-router-dom'
import { AppShell } from './app/AppShell'
import { homePath, navItems, settingsPath } from './app/navigation'
import { RequireAuth } from './auth/RequireAuth'
import { setSessionExpiredHandler } from './auth/session'
import { RequireRole } from './auth/RequireRole'
import { Toaster } from 'sonner'
import { useTheme } from '@/lib/theme'
import { AccountRoutes } from './features/account/AccountRoutes'
import { MyUtilisationPage } from './features/home/MyUtilisationPage'
import { AssistancePlansRoutes } from './features/assistance-plans/AssistancePlansRoutes'
import { CategoriesRoutes } from './features/categories/CategoriesRoutes'
import { HourReportsRoutes } from './features/hour-reports/HourReportsRoutes'
import { EmployeesRoutes } from './features/employees/EmployeesRoutes'
import { SponsorsRoutes } from './features/sponsors/SponsorsRoutes'
import { InstitutionsRoutes } from './features/institutions/InstitutionsRoutes'
import { CrisisPlansRoutes } from './features/crisis-plans/CrisisPlansRoutes'
import { HourCorridorsRoutes } from './features/hour-corridors/HourCorridorsRoutes'
import { SettingsRoutes } from './features/settings/SettingsRoutes'
import { ClientsRoutes } from './features/clients/ClientsRoutes'
import { PlannedServicesRoutes } from './features/planned-services/PlannedServicesRoutes'
import { ServicesRoutes } from './features/services/ServicesRoutes'
import { HourTypesRoutes } from './features/hour-types/HourTypesRoutes'
import { DesignPreviewPage } from './pages/DesignPreviewPage'
import { HomePage } from './features/home/HomePage'
import { LoginPage } from './pages/LoginPage'

/** Seiten je Navigationspfad (außer Start, siehe `homePath`). */
const pages: Record<string, ReactElement> = {
  '/hour_types': <HourTypesRoutes />,
  '/categories': <CategoriesRoutes />,
  '/sponsors': <SponsorsRoutes />,
  '/institutions': <InstitutionsRoutes />,
  '/hour_corridors': <HourCorridorsRoutes />,
  '/services': <ServicesRoutes />,
  '/planned-services': <PlannedServicesRoutes />,
  '/clients': <ClientsRoutes />,
  '/crisis-plans': <CrisisPlansRoutes />,
  '/employees': <EmployeesRoutes />,
  '/hour_reports': <HourReportsRoutes />,
}

const routes = (
  <>
    <Route path="/login" element={<LoginPage />} />
    {import.meta.env.DEV && <Route path="/design" element={<DesignPreviewPage />} />}
    <Route element={<RequireAuth />}>
      <Route element={<AppShell />}>
        <Route path={homePath} element={<HomePage />} />
        {navItems.filter((item) => item.path !== homePath && item.path in pages).map((item) => (
          <Route key={item.path} element={<RequireRole minRole={item.minRole} />}>
            <Route path={`${item.path}/*`} element={pages[item.path]} />
          </Route>
        ))}
        <Route element={<RequireRole minRole="user" />}>
          <Route path="/account/*" element={<AccountRoutes />} />
          <Route path="/utilisation" element={<MyUtilisationPage />} />
          <Route path="/assistance_plans/*" element={<AssistancePlansRoutes />} />
        </Route>
        <Route element={<RequireRole minRole="admin" />}>
          <Route path={`${settingsPath}/*`} element={<SettingsRoutes />} />
        </Route>
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </>
)

export function App() {
  const { resolved: theme } = useTheme()
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }))
  // Data-Router (statt BrowserRouter): noetig fuer `useBlocker` (ungespeicherte Aenderungen).
  const [router] = useState(() =>
    createBrowserRouter(createRoutesFromElements(routes), { basename: import.meta.env.BASE_URL.replace(/\/$/, '') }),
  )
  // Abgelaufene Sitzung (401): per Router zur Anmeldung, mit Hinweis und Rücksprung (statt harter Neuladevorgang).
  useEffect(() => {
    setSessionExpiredHandler((from) => {
      queryClient.clear()
      if (router.state.location.pathname !== '/login') void router.navigate('/login', { replace: true, state: { from, expired: true } })
    })
    return () => setSessionExpiredHandler(null)
  }, [router, queryClient])
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster position="top-center" richColors closeButton theme={theme} />
    </QueryClientProvider>
  )
}
