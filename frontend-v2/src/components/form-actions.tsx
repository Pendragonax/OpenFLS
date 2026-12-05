import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'

interface FormActionsProps {
  /** Ziel von „Abbrechen“ (Link, damit der Schutz vor ungespeicherten Änderungen greift); alternativ `onCancel`. */
  cancelTo?: string
  onCancel?: () => void
  /** Beschriftung des Hauptknopfs; „Speichern“, außer die Aktion ist eine andere (z. B. „Passwort ändern“, „Als erledigt speichern“). */
  submitLabel?: string
  /** Speichern läuft: der Knopf zeigt „Speichert …“. */
  pending?: boolean
  disabled?: boolean
  /** Ohne Wert ist der Hauptknopf ein Submit-Knopf des Formulars; mit Wert ein Knopf, der dies aufruft (Seiten ohne `<form>`). */
  onSubmit?: () => void
}

/** Fußzeile jedes Formulars: links „Abbrechen“ (Rahmen), rechts der Hauptknopf; mobil untereinander, Hauptknopf oben. */
export function FormActions({ cancelTo, onCancel, submitLabel = 'Speichern', pending = false, disabled = false, onSubmit }: FormActionsProps) {
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      {cancelTo !== undefined ? (
        <Button asChild variant="outline">
          <Link to={cancelTo}>Abbrechen</Link>
        </Button>
      ) : (
        <Button type="button" variant="outline" onClick={onCancel}>
          Abbrechen
        </Button>
      )}
      <Button type={onSubmit ? 'button' : 'submit'} onClick={onSubmit} disabled={pending || disabled}>
        {pending ? 'Speichert …' : submitLabel}
      </Button>
    </div>
  )
}
