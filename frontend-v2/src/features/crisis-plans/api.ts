import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, apiFetchBlob } from '@/api/client'

/** `NONE`: archivierte Klient:in, für die es keinen Handlungsbedarf gibt. */
export type CrisisPlanStatus = 'CURRENT' | 'REVIEW_DUE' | 'MISSING' | 'NONE'

/** Krisenplan einer Klient:in ohne Inhalt; ohne Plan sind alle Angaben außer `status` leer. */
export interface CrisisPlan {
  status: CrisisPlanStatus
  fileName: string | null
  sizeBytes: number | null
  /** `LocalDate`: gültig bzw. eingestellt am. */
  issuedOn: string | null
  /** `LocalDateTime` ohne Zeitzone. */
  lastReviewedAt: string | null
  lastReviewedBy: string | null
  uploadedAt: string | null
  uploadedBy: string | null
  /** Letzter Tag, an dem der Plan noch als aktuell gilt. */
  nextReviewDue: string | null
  daysOverdue: number
}

export interface CrisisPlanListItem {
  clientId: number
  firstName: string
  lastName: string
  institutionId: number
  institutionName: string
  status: CrisisPlanStatus
  issuedOn: string | null
  lastReviewedAt: string | null
  nextReviewDue: string | null
  daysOverdue: number
  /** Darf die angemeldete Person diesen Krisenplan hochladen, ersetzen, prüfen und löschen? */
  canManage: boolean
}

/** Größtes erlaubtes PDF; das Backend lehnt darüber mit 413 ab. */
export const maxCrisisPlanBytes = 10 * 1024 * 1024

const key = ['crisis-plans'] as const
const path = (clientId: number) => `/api/clients/${clientId}/crisis_plan`

export function useCrisisPlans() {
  return useQuery({ queryKey: key, queryFn: () => apiFetch<CrisisPlanListItem[]>('/api/crisis_plans') })
}

export function useCrisisPlan(clientId: number) {
  return useQuery({ queryKey: [...key, clientId], queryFn: () => apiFetch<CrisisPlan>(path(clientId)), enabled: clientId > 0 })
}

/** Das PDF als Bytes (mit Anmeldung geholt, daher kein `<iframe src>`); wird nicht zwischengespeichert. */
export function useCrisisPlanFile(clientId: number, enabled: boolean) {
  return useQuery({
    queryKey: [...key, clientId, 'file'],
    queryFn: () => apiFetchBlob(`${path(clientId)}/content`),
    enabled: enabled && clientId > 0,
    gcTime: 0,
    staleTime: 0,
  })
}

/** Hochgeladene, geprüfte oder gelöschte Pläne ändern die Liste und den Hub der Klient:in. */
function useInvalidate() {
  const queryClient = useQueryClient()
  return () => Promise.all([queryClient.invalidateQueries({ queryKey: key }), queryClient.invalidateQueries({ queryKey: ['clients'] }), queryClient.invalidateQueries({ queryKey: ['institutions'] })])
}

export function useUploadCrisisPlan() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ clientId, file, issuedOn }: { clientId: number; file: File; issuedOn: string }) => {
      const body = new FormData()
      body.append('file', file)
      body.append('issuedOn', issuedOn)
      return apiFetch<CrisisPlan>(path(clientId), { method: 'PUT', body })
    },
    onSuccess: invalidate,
  })
}

export function useReviewCrisisPlan() {
  const invalidate = useInvalidate()
  return useMutation({ mutationFn: (clientId: number) => apiFetch<CrisisPlan>(`${path(clientId)}/review`, { method: 'POST' }), onSuccess: invalidate })
}

export function useDeleteCrisisPlan() {
  const invalidate = useInvalidate()
  return useMutation({ mutationFn: (clientId: number) => apiFetch<CrisisPlan>(path(clientId), { method: 'DELETE' }), onSuccess: invalidate })
}
