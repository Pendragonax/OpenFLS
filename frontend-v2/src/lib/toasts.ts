import { toast } from 'sonner'

/** Erfolgsmeldung nach Anlegen („Vorlage angelegt.“) oder Ändern („Vorlage geändert.“); `edit` = bestehender Eintrag. */
export function savedToast(noun: string, edit: boolean): void {
  toast.success(`${noun} ${edit ? 'geändert' : 'angelegt'}.`)
}
