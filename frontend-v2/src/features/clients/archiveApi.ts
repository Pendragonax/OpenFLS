import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, apiFetchBlob } from '@/api/client'
import { clientsKey } from './api'

export type { ArchiveActionInput, ArchiveActionType, ArchiveHistoryEntry } from '@/features/archive/ArchivePanels'
import type { ArchiveActionInput, ArchiveHistoryEntry } from '@/features/archive/ArchivePanels'

export interface ArchiveExportStatus {
  ready: boolean
  format: string
  requestedAt: string | null
  downloadLink: { downloadLink: string; downloadLinkExpiresAt: string | null; downloadedAt: string | null } | null
}

const archiveKey = (id: number) => [...clientsKey, 'archive', id] as const

export function useArchiveHistory(id: number, enabled: boolean) {
  return useQuery({ queryKey: [...archiveKey(id), 'history'], queryFn: () => apiFetch<ArchiveHistoryEntry[]>(`/api/clients/${id}/archive/history`), enabled: enabled && id > 0 })
}

export function useArchiveExportStatus(id: number, enabled: boolean) {
  return useQuery({ queryKey: [...archiveKey(id), 'export'], queryFn: () => apiFetch<ArchiveExportStatus>(`/api/clients/${id}/archive/export`), enabled: enabled && id > 0 })
}

/** Archivieren oder Reaktivieren; aktualisiert Hub, Liste, Stammdaten und Verlauf. */
export function useArchiveAction(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ archive, ...input }: ArchiveActionInput & { archive: boolean }) =>
      apiFetch<ArchiveHistoryEntry>(`/api/clients/${id}/${archive ? 'archive' : 'reactivate'}`, { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: clientsKey }),
  })
}

export function useRequestArchiveExport(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (anonymize: boolean) => apiFetch<ArchiveExportStatus>(`/api/clients/${id}/archive/export`, { method: 'POST', body: JSON.stringify({ format: 'JSON', anonymize }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: archiveKey(id) }),
  })
}

/** Lädt den einmaligen Export mit Anmeldung und startet den Download; der Link ist danach verbraucht. */
export async function downloadArchiveExport(clientId: number, link: string, queryClient: ReturnType<typeof useQueryClient>): Promise<void> {
  const blob = await apiFetchBlob(`/api${link}`)
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `klient-${clientId}-export.json`
  anchor.click()
  URL.revokeObjectURL(url)
  await queryClient.invalidateQueries({ queryKey: archiveKey(clientId) })
}
