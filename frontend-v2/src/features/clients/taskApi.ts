import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'
import { clientsKey } from './api'

/** Aufgabe einer Klient:in (`ClientTaskResponse`); Personen nur mit Name. */
export interface ClientTaskItem {
  id: number
  clientId: number
  title: string
  description: string
  dueDate: string
  createdAt: string
  createdByName: string
  done: boolean
  overdue: boolean
  completedByName: string | null
  completedOn: string | null
  completedAt: string | null
  completionComment: string | null
}

export interface TaskAuditEntry {
  id: number
  action: 'CREATE' | 'UPDATE' | 'COMPLETE' | 'DELETE'
  changedAt: string
  actor: string
  beforeTitle: string | null
  afterTitle: string | null
  beforeDescription: string | null
  afterDescription: string | null
  beforeDueDate: string | null
  afterDueDate: string | null
  comment: string | null
}

export const tasksKey = ['client-tasks'] as const

export function useOpenTasks(clientId: number) {
  return useQuery({ queryKey: [...tasksKey, clientId, 'open'], queryFn: () => apiFetch<ClientTaskItem[]>(`/api/client_tasks/client/${clientId}`), enabled: clientId > 0 })
}

const PAGE_SIZE = 10

/** Erledigte Aufgaben, seitenweise (`GET /api/client_tasks/client/{id}/completed`). */
export function useCompletedTasks(clientId: number) {
  return useInfiniteQuery({
    queryKey: [...tasksKey, clientId, 'completed'],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      apiFetch<{ content: ClientTaskItem[]; page: number; totalPages: number; totalElements: number }>(`/api/client_tasks/client/${clientId}/completed?page=${pageParam}&size=${PAGE_SIZE}`),
    getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
    enabled: clientId > 0,
  })
}

export function useTaskHistory(taskId: number) {
  return useQuery({ queryKey: [...tasksKey, 'history', taskId], queryFn: () => apiFetch<TaskAuditEntry[]>(`/api/client_tasks/${taskId}/history`) })
}

export interface TaskInput {
  title: string
  description: string
  dueDate: string
}

/**
 * Nach jeder Änderung Überblick (Hub) und Aufgabenseite neu laden. Nicht abwarten: Das Formular muss nach dem Speichern sofort
 * weiterleiten können, bevor die Listen neu geladen sind (sonst verschwindet die erledigte Aufgabe unter ihm und die Seite zeigt „nicht gefunden“).
 */
function useRefresh() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: clientsKey })
    void queryClient.invalidateQueries({ queryKey: tasksKey })
  }
}

export function useCreateTask(clientId: number) {
  const refresh = useRefresh()
  return useMutation({ mutationFn: (input: TaskInput) => apiFetch<ClientTaskItem>('/api/client_tasks', { method: 'POST', body: JSON.stringify({ clientId, ...input }) }), onSuccess: refresh })
}

export function useUpdateTask(id: number) {
  const refresh = useRefresh()
  return useMutation({ mutationFn: (input: TaskInput) => apiFetch<ClientTaskItem>(`/api/client_tasks/${id}/change`, { method: 'PUT', body: JSON.stringify(input) }), onSuccess: refresh })
}

export function useCompleteTask(id: number) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (input: { comment: string; completedOn: string }) => apiFetch<ClientTaskItem>(`/api/client_tasks/${id}/complete`, { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: refresh,
  })
}
