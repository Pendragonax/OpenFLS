import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'

export interface Category {
  id: number
  title: string
  shortcut: string
  description: string
  faceToFace: boolean
  categoryTemplateId: number
}

export interface CategoryTemplate {
  id: number
  title: string
  description: string
  withoutClient: boolean
  categories: Category[]
}

export type CategoryInput = Pick<Category, 'title' | 'shortcut' | 'description' | 'faceToFace'>
export type TemplateInput = Pick<CategoryTemplate, 'title' | 'description' | 'withoutClient'>

export const templatesKey = ['category-templates'] as const

export function useCategoryTemplates() {
  return useQuery({ queryKey: templatesKey, queryFn: () => apiFetch<CategoryTemplate[]>('/api/categories') })
}

/** Die Liste enthält die Kategorien schon; Detail und Unterseiten suchen die Vorlage dort. */
export function useCategoryTemplate(id: number) {
  const query = useCategoryTemplates()
  return { query, template: query.data?.find((t) => t.id === id) }
}

function refresh(queryClient: ReturnType<typeof useQueryClient>) {
  // Nicht abwarten: Die Formularseite muss sofort weiterleiten können.
  void queryClient.invalidateQueries({ queryKey: templatesKey })
}

export function useCreateTemplate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: TemplateInput) => apiFetch<CategoryTemplate>('/api/categories', { method: 'POST', body: JSON.stringify({ ...input, categories: [] }) }),
    onSuccess: () => refresh(queryClient),
  })
}

/**
 * Das Backend ersetzt die Kategorien einer Vorlage mit jedem Speichern (fehlende werden gelöscht, `id` 0 ist neu).
 * Darum senden alle Änderungen immer die vollständige Liste; v2 lässt nie eine Kategorie weg.
 */
export function useUpdateTemplate(template: CategoryTemplate) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (change: { template?: TemplateInput; categories?: (CategoryInput & { id: number })[] }) => {
      const body = {
        id: template.id,
        ...(change.template ?? { title: template.title, description: template.description, withoutClient: template.withoutClient }),
        categories: (change.categories ?? template.categories).map((c) => ({ id: c.id, title: c.title, shortcut: c.shortcut, description: c.description, faceToFace: c.faceToFace })),
      }
      return apiFetch<CategoryTemplate>(`/api/categories/${template.id}`, { method: 'PUT', body: JSON.stringify(body) })
    },
    onSuccess: () => refresh(queryClient),
  })
}
