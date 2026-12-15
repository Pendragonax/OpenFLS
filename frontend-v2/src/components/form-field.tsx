import type { ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

interface FormFieldProps {
  /** Muss der `id` des Eingabeelements entsprechen. */
  id: string
  label: string
  /** Validierungsfehler; wird direkt unter dem Feld angezeigt. */
  error?: string
  hint?: string
  required?: boolean
  className?: string
  children: ReactNode
}

/**
 * Beschriftung, Eingabe, Hinweis und Fehler eines Formularfelds. Das Eingabeelement
 * setzt `aria-invalid` und `aria-describedby={fieldDescribedBy(id, ...)}` selbst
 * (siehe `fieldProps`), damit Screenreader den Fehler vorlesen.
 */
export function FormField({ id, label, error, hint, required, className, children }: FormFieldProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id}>
        {label}
        {required && <span aria-hidden> *</span>}
      </Label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

/** Gemeinsame Attribute fuer das Eingabeelement eines `FormField`. */
export function fieldProps(id: string, error?: string, hasHint = false) {
  return {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : hasHint ? `${id}-hint` : undefined,
  } as const
}
