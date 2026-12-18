import { useState } from 'react'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/api/errors'
import { toast } from 'sonner'
import { useChangeStatus, type Scope } from './api'
import { formatConflictDates, overlapDates } from './model'

const options: { value: Scope; label: string }[] = [
  { value: 'THIS', label: 'Nur dieser Termin' },
  { value: 'THIS_AND_FOLLOWING', label: 'Dieser und alle folgenden' },
  { value: 'ALL', label: 'Die ganze Serie' },
]

/** Absagen oder Reaktivieren mit Geltungsbereich. Übernommene Termine bleiben immer unberührt. */
export function ScopeDialog({ id, action, open, onOpenChange, label }: { id: number; action: 'cancel' | 'reactivate'; open: boolean; onOpenChange: (open: boolean) => void; label: string }) {
  const [scope, setScope] = useState<Scope>('THIS')
  const mutation = useChangeStatus(id, action)
  const conflicts = overlapDates(mutation.error)
  const verb = action === 'cancel' ? 'absagen' : 'reaktivieren'

  function confirm() {
    mutation.mutate(scope, {
      onSuccess: (r) => {
        toast.success(`${r.affected} ${r.affected === 1 ? 'Termin' : 'Termine'} ${action === 'cancel' ? 'abgesagt' : 'reaktiviert'}.${r.skippedTakenOver > 0 ? ` ${r.skippedTakenOver} übernommene blieben unverändert.` : ''}`)
        onOpenChange(false)
      },
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{action === 'cancel' ? 'Termin absagen?' : 'Termin reaktivieren?'}</AlertDialogTitle>
          <AlertDialogDescription>
            {label}
            {action === 'reactivate' ? ' Die Überschneidung mit anderen Terminen wird erneut geprüft.' : ' Abgesagte Termine bleiben sichtbar und können reaktiviert werden.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {(
          <fieldset className="space-y-1.5">
            <legend className="sr-only">Welche Termine sollen {verb === 'absagen' ? 'abgesagt' : 'reaktiviert'} werden?</legend>
            {options.map((o) => (
              <label key={o.value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-input px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring md:min-h-9">
                <input type="radio" name="scope" className="size-4 accent-primary" checked={scope === o.value} onChange={() => setScope(o.value)} />
                {o.label}
              </label>
            ))}
          </fieldset>
        )}
        {mutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(mutation.error)}
            {conflicts && conflicts.length > 0 && ` Betroffene Tage: ${formatConflictDates(conflicts)}.`}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>Abbrechen</AlertDialogCancel>
          <Button disabled={mutation.isPending} onClick={confirm}>
            {mutation.isPending ? 'Bitte warten …' : action === 'cancel' ? 'Absagen' : 'Reaktivieren'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
