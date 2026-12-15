import { zodResolver } from '@hookform/resolvers/zod'
import { Check, Circle, Eye, EyeOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ApiError } from '@/api/client'
import { errorMessage } from '@/api/errors'
import { FormField, fieldProps } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useAutofocusAllowed } from '@/hooks/useAutofocusAllowed'
import { useChangePassword } from './api'
import { passwordRules, passwordSchema, type PasswordFormValues } from './schema'
import { pageWidth } from '@/lib/layout'
import { FormActions } from '@/components/form-actions'

const accountPath = '/account'
const trail = [{ to: accountPath, label: 'Mein Konto' }]

/** Passwort ändern (`/account/password`) als eigene Seite; Regeln stehen vorab, Speichern bleibt bis alles gültig ist gesperrt. */
export function PasswordPage() {
  const navigate = useNavigate()
  const canAutofocus = useAutofocusAllowed() // mobil kein Autofokus (Tastatur)
  const change = useChangePassword()
  const [done, setDone] = useState(false)
  const [wrongOld, setWrongOld] = useState(false)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isDirty, isValid, touchedFields },
  } = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    mode: 'onTouched',
    defaultValues: { oldPassword: '', newPassword: '', repeat: '' },
  })
  const guard = useUnsavedChangesGuard(isDirty && !done)
  const [oldValue, newValue, repeatValue] = useWatch({ control, name: ['oldPassword', 'newPassword', 'repeat'] })

  // Erst nach dem Rendern weiterleiten, damit der Schutz nicht mehr greift.
  useEffect(() => {
    if (done) navigate(accountPath, { replace: true })
  }, [done, navigate])

  const open = [
    ...(oldValue ? [] : ['altes Passwort']),
    ...(passwordRules.every((r) => r.test(newValue)) ? [] : ['Regeln für das neue Passwort']),
    ...(repeatValue !== '' && repeatValue === newValue ? [] : ['Wiederholung']),
  ]

  const onSubmit = handleSubmit((values) => {
    setWrongOld(false)
    change.mutate(
      { oldPassword: values.oldPassword, newPassword: values.newPassword },
      {
        onSuccess: () => {
          toast.success('Passwort geändert.')
          setDone(true)
        },
        // 400 ohne Fehlercode = altes Passwort falsch; `password.weak` meldet die Regelverletzung über `errorMessage`.
        onError: (error) => setWrongOld(error instanceof ApiError && error.status === 400 && !error.code),
      },
    )
  })

  return (
    <div className={`${pageWidth.form} space-y-6`}>
      <PageHeader trail={trail} current="Passwort ändern" title="Passwort ändern" description="Nach dem Ändern bleibst du angemeldet." />
      <form onSubmit={onSubmit} className="space-y-4 rounded-md border bg-card p-4 md:p-6" noValidate>
        <FormField id="oldPassword" label="Altes Passwort" required error={wrongOld ? 'Das alte Passwort stimmt nicht.' : errors.oldPassword?.message}>
          <PasswordInput {...fieldProps('oldPassword', wrongOld ? 'x' : errors.oldPassword?.message)} autoComplete="current-password" autoFocus={canAutofocus} {...register('oldPassword', { onChange: () => setWrongOld(false) })} />
        </FormField>
        <FormField id="newPassword" label="Neues Passwort" required error={touchedFields.newPassword ? errors.newPassword?.message : undefined}>
          <PasswordInput {...fieldProps('newPassword', touchedFields.newPassword ? errors.newPassword?.message : undefined)} autoComplete="new-password" aria-describedby="password-rules" {...register('newPassword')} />
        </FormField>
        <ul id="password-rules" aria-label="Regeln für das neue Passwort" className="grid gap-1 text-sm sm:grid-cols-2">
          {passwordRules.map((r) => {
            const ok = r.test(newValue)
            return (
              <li key={r.key} className={ok ? 'flex items-center gap-1.5 text-success' : 'flex items-center gap-1.5 text-muted-foreground'}>
                {ok ? <Check className="size-4 shrink-0" aria-hidden /> : <Circle className="size-4 shrink-0" aria-hidden />}
                <span>{r.label}</span>
                <span className="sr-only">{ok ? ' erfüllt' : ' offen'}</span>
              </li>
            )
          })}
        </ul>
        <FormField id="repeat" label="Passwort wiederholen" required error={errors.repeat?.message}>
          <PasswordInput {...fieldProps('repeat', errors.repeat?.message)} autoComplete="new-password" {...register('repeat')} />
        </FormField>
        {open.length > 0 && (
          <p aria-live="polite" className="text-xs text-muted-foreground">
            Noch offen: {open.join(', ')}
          </p>
        )}
        {change.isError && !wrongOld && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(change.error)}
          </p>
        )}
        <FormActions cancelTo={accountPath} pending={change.isPending} disabled={!isValid || change.isPending || done} submitLabel="Passwort ändern" />
        {guard}
      </form>
    </div>
  )
}

/** Passwortfeld mit Anzeigen-Umschalter (Zielgröße `h-11`, Desktop `md:h-9`). */
function PasswordInput({ ref, ...props }: React.ComponentProps<typeof Input>) {
  const [shown, setShown] = useState(false)
  return (
    <div className="relative">
      <Input ref={ref} {...props} type={shown ? 'text' : 'password'} className="pr-12" />
      <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 size-11 md:size-9" aria-label={shown ? 'Passwort verbergen' : 'Passwort anzeigen'} aria-pressed={shown} onClick={() => setShown((s) => !s)}>
        {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
      </Button>
    </div>
  )
}
