import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { errorMessage } from '@/api/errors'
import { FormField, fieldProps } from '@/components/form-field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useDraftBackup } from '@/hooks/useDraftBackup'
import { DraftNotice } from '@/components/draft-notice'
import { useAutofocusAllowed } from '@/hooks/useAutofocusAllowed'
import { toDateString } from '@/lib/time'
import { completeSchema, taskSchema, type CompleteFormInput, type CompleteFormOutput, type TaskFormInput, type TaskFormOutput } from './taskSchema'
import { useCompleteTask, useCreateTask, useUpdateTask, type ClientTaskItem } from './taskApi'
import { FormActions } from '@/components/form-actions'
import { savedToast } from '@/lib/toasts'

function Actions({ pending, submitLabel, backPath }: { pending: boolean; submitLabel: string; backPath: string }) {
  return <FormActions cancelTo={backPath} pending={pending} submitLabel={submitLabel} />
}

/** Nach dem Speichern erst nach dem Rendern weiterleiten, damit der Schutz vor ungespeicherten Änderungen nicht mehr greift. */
function useLeaveAfterSave(saved: boolean, backPath: string) {
  const navigate = useNavigate()
  useEffect(() => {
    if (saved) navigate(backPath, { replace: true })
  }, [saved, navigate, backPath])
}

/** Formular zum Anlegen oder Bearbeiten einer Aufgabe; nach dem Speichern geht es zu `backPath`. */
export function TaskForm({ clientId, task, backPath }: { clientId: number; task?: ClientTaskItem; backPath: string }) {
  const idPrefix = 'task'
  const canAutofocus = useAutofocusAllowed() // mobil kein Autofokus (Tastatur)
  const [saved, setSaved] = useState(false)
  const create = useCreateTask(clientId)
  const update = useUpdateTask(task?.id ?? 0)
  const mutation = task ? update : create
  const {
    register,
    handleSubmit,
    getValues,
    reset,
    formState: { errors, isDirty },
  } = useForm<TaskFormInput, unknown, TaskFormOutput>({
    resolver: zodResolver(taskSchema),
    mode: 'onTouched',
    defaultValues: { title: task?.title ?? '', description: task?.description ?? '', dueDate: task?.dueDate ?? toDateString(new Date()) },
  })
  const guard = useUnsavedChangesGuard(isDirty && !saved)
  const draft = useDraftBackup({ getValues, reset }, isDirty && !saved)
  useLeaveAfterSave(saved, backPath)
  const onSubmit = handleSubmit((values) =>
    mutation.mutate(
      { title: values.title, description: values.description, dueDate: values.dueDate },
      {
        onSuccess: () => {
          savedToast('Aufgabe', !!task)
          setSaved(true)
        },
      },
    ),
  )
  return (
    <>
      <DraftNotice savedAt={draft.savedAt} onRestore={draft.restore} onDiscard={draft.discard} />
    <form onSubmit={onSubmit} className="space-y-4 rounded-md border bg-card p-4 md:p-6" noValidate aria-label={task ? 'Aufgabe bearbeiten' : 'Neue Aufgabe'}>
      <FormField id={`${idPrefix}-title`} label="Titel" required error={errors.title?.message}>
        <Input {...fieldProps(`${idPrefix}-title`, errors.title?.message)} maxLength={128} autoComplete="off" autoFocus={canAutofocus && !task} {...register('title')} />
      </FormField>
      <FormField id={`${idPrefix}-description`} label="Beschreibung" error={errors.description?.message}>
        <Textarea {...fieldProps(`${idPrefix}-description`, errors.description?.message)} rows={3} maxLength={1024} {...register('description')} />
      </FormField>
      <FormField id={`${idPrefix}-due`} label="Fällig am" required error={errors.dueDate?.message}>
        <Input {...fieldProps(`${idPrefix}-due`, errors.dueDate?.message)} type="date" className="w-fit" {...register('dueDate')} />
      </FormField>
      {mutation.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(mutation.error)}
        </p>
      )}
      <Actions pending={mutation.isPending || saved} submitLabel="Speichern" backPath={backPath} />
      {guard}
    </form>
    </>
  )
}

/** Aufgabe erledigen: Datum (Vorgabe heute) und optionaler Kommentar. */
export function CompleteForm({ task, backPath }: { task: ClientTaskItem; backPath: string }) {
  const idPrefix = 'complete'
  const [saved, setSaved] = useState(false)
  const complete = useCompleteTask(task.id)
  const {
    register,
    handleSubmit,
    getValues,
    reset,
    formState: { errors, isDirty },
  } = useForm<CompleteFormInput, unknown, CompleteFormOutput>({ resolver: zodResolver(completeSchema), mode: 'onTouched', defaultValues: { comment: '', completedOn: toDateString(new Date()) } })
  const guard = useUnsavedChangesGuard(isDirty && !saved)
  const draft = useDraftBackup({ getValues, reset }, isDirty && !saved)
  useLeaveAfterSave(saved, backPath)
  const onSubmit = handleSubmit((values) =>
    complete.mutate(values, {
      onSuccess: () => {
        toast.success('Aufgabe erledigt.')
        setSaved(true)
      },
    }),
  )
  return (
    <>
      <DraftNotice savedAt={draft.savedAt} onRestore={draft.restore} onDiscard={draft.discard} />
    <form onSubmit={onSubmit} className="space-y-4 rounded-md border bg-card p-4 md:p-6" noValidate aria-label={`Aufgabe erledigen: ${task.title}`}>
      <FormField id={`${idPrefix}-on`} label="Erledigt am" required error={errors.completedOn?.message}>
        <Input {...fieldProps(`${idPrefix}-on`, errors.completedOn?.message)} type="date" className="w-fit" {...register('completedOn')} />
      </FormField>
      <FormField id={`${idPrefix}-comment`} label="Kommentar" error={errors.comment?.message} hint="Optional, z. B. was erreicht wurde.">
        <Textarea {...fieldProps(`${idPrefix}-comment`, errors.comment?.message, true)} rows={3} maxLength={1024} {...register('comment')} />
      </FormField>
      {complete.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(complete.error)}
        </p>
      )}
      <Actions pending={complete.isPending || saved} submitLabel="Als erledigt speichern" backPath={backPath} />
      {guard}
    </form>
    </>
  )
}
