import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { isLoggedIn } from './tokenStorage'

export function RequireAuth() {
  const location = useLocation()
  return isLoggedIn() ? <Outlet /> : <Navigate to="/login" replace state={{ from: location }} />
}
