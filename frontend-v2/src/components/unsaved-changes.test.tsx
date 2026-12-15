import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { useUnsavedChangesGuard } from './unsaved-changes'

function DirtyPage() {
  const guard = useUnsavedChangesGuard(true)
  return (
    <>
      <p>Formular</p>
      {guard}
    </>
  )
}

const routes = [
  { path: '/', element: <p>Start</p> },
  { path: '/form', element: <DirtyPage /> },
]

/** Browser-Historie statt Memory-Router: nur dort läuft „Zurück“ asynchron (popstate) wie im echten Browser. */
function renderInBrowserHistory() {
  window.history.replaceState(null, '', '/')
  const router = createBrowserRouter(routes)
  render(<RouterProvider router={router} />)
  return router
}

const back = () => act(async () => window.history.back())

describe('useUnsavedChangesGuard', () => {
  it('führt nach „Zurück“ und „Verwerfen“ wirklich zurück (bleibt nicht im Formular stecken)', async () => {
    const router = renderInBrowserHistory()
    await act(() => router.navigate('/form'))
    await back()
    await userEvent.click(await screen.findByRole('button', { name: 'Verwerfen' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(screen.getByText('Start')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('bleibt nach „Abbrechen“ im Formular', async () => {
    const router = renderInBrowserHistory()
    await act(() => router.navigate('/form'))
    await back()
    await userEvent.click(await screen.findByRole('button', { name: 'Abbrechen' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(router.state.location.pathname).toBe('/form')
  })
})
