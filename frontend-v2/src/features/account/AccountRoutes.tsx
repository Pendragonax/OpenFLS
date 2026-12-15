import { Route, Routes } from 'react-router-dom'
import { AccountPage } from './AccountPage'
import { PasswordPage } from './PasswordPage'

/** Routen unter `/account`: Mein Konto, Passwort ändern. */
export function AccountRoutes() {
  return (
    <Routes>
      <Route index element={<AccountPage />} />
      <Route path="password" element={<PasswordPage />} />
    </Routes>
  )
}
