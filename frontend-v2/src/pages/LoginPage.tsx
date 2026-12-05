import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, Eye, EyeOff, Info, LogIn } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { FormField, fieldProps } from '@/components/form-field'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useAutofocusAllowed } from '@/hooks/useAutofocusAllowed'
import { login } from '../auth/authApi'
import { hasDraft } from '../auth/drafts'
import { isLoggedIn } from '../auth/tokenStorage'
import { loginSchema, type LoginForm } from './loginSchema'

/** Ziel nach der Anmeldung: die zuvor angefragte Seite, sonst der Start. */
function targetAfterLogin(state: unknown): string {
  const from = (state as { from?: { pathname?: string; search?: string } } | null)?.from
  return from?.pathname && from.pathname !== '/login' ? `${from.pathname}${from.search ?? ''}` : '/'
}

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const canAutofocus = useAutofocusAllowed()
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema), defaultValues: { username: '', password: '' } })

  const expired = (location.state as { expired?: boolean } | null)?.expired === true

  if (isLoggedIn()) {
    return <Navigate to={targetAfterLogin(location.state)} replace />
  }

  const onSubmit = handleSubmit(async ({ username, password }) => {
    setError(null)
    try {
      if (await login(username, password)) {
        navigate(targetAfterLogin(location.state), { replace: true })
      } else {
        setError('Benutzername oder Passwort ist falsch.')
      }
    } catch {
      setError('Anmeldung nicht möglich. Bitte später erneut versuchen.')
    }
  })

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm gap-6 p-6 sm:p-8">
        <div className="space-y-1 text-center">
          <Logo variant="full" className="mx-auto mb-3 h-20 w-auto" />
          <p className="text-sm font-semibold tracking-wide text-primary">OpenFLS</p>
          <h1 className="text-2xl font-semibold">Anmelden</h1>
        </div>
        {expired && !error && (
          <p role="status" className="flex items-start gap-2 rounded-md border bg-info-soft p-3 text-sm text-info">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> Die Sitzung ist abgelaufen. Bitte erneut anmelden; danach geht es auf der letzten Seite weiter.{hasDraft() && ' Ungespeicherte Eingaben wurden gesichert und lassen sich dort wiederherstellen.'}
          </p>
        )}
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <FormField id="username" label="Benutzername" required error={errors.username?.message}>
            <Input
              {...fieldProps('username', errors.username?.message)}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus={canAutofocus}
              {...register('username')}
            />
          </FormField>
          <FormField id="password" label="Passwort" required error={errors.password?.message}>
            <div className="relative">
              <Input
                {...fieldProps('password', errors.password?.message)}
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                className="pr-12"
                {...register('password')}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute top-0 right-0"
                aria-label={showPassword ? 'Passwort verbergen' : 'Passwort anzeigen'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </Button>
            </div>
          </FormField>
          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-md border bg-danger-soft p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            <LogIn /> {isSubmitting ? 'Anmeldung läuft …' : 'Anmelden'}
          </Button>
        </form>
      </Card>
      <p className="fixed right-4 bottom-3 text-xs text-muted-foreground">v.{__APP_VERSION__}</p>
    </main>
  )
}
