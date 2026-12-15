import { Route, Routes } from 'react-router-dom'
import { CategoriesPage } from './CategoriesPage'
import { CategoryFormPage } from './CategoryFormPage'
import { CategoryTemplateDetailPage } from './CategoryTemplateDetailPage'
import { CategoryTemplateFormPage } from './CategoryTemplateFormPage'

/** Routen unter `/categories`: Liste, Vorlage anlegen/bearbeiten/Detail, Kategorie anlegen/bearbeiten. */
export function CategoriesRoutes() {
  return (
    <Routes>
      <Route index element={<CategoriesPage />} />
      <Route path="new" element={<CategoryTemplateFormPage />} />
      <Route path=":id" element={<CategoryTemplateDetailPage />} />
      <Route path=":id/edit" element={<CategoryTemplateFormPage />} />
      <Route path=":id/items/new" element={<CategoryFormPage />} />
      <Route path=":id/items/:itemId" element={<CategoryFormPage />} />
    </Routes>
  )
}
