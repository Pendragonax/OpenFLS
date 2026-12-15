import { ApiError, errorMessage } from '@/api/errors'

/** Meldung beim Speichern eines Hilfeplans: die Fachfälle des Backends (400/403/409) verständlich, sonst die allgemeine Meldung. */
export function planSaveMessage(error: unknown, kind: 'create' | 'update'): string {
  if (!(error instanceof ApiError)) return errorMessage(error)
  const detail = error.detail ?? ''
  if (error.status === 400 && detail.includes('end must be after start')) return 'Das Ende muss nach dem Beginn liegen.'
  if (error.status === 403) {
    if (detail.includes('only admins may remove goals')) return 'Ziele entfernen dürfen nur Admins.'
    return kind === 'create'
      ? 'Hilfepläne können nur in Bereichen angelegt werden, in denen Schreibrecht besteht.'
      : 'Diesen Plan dürfen nur Admins und zugehörige Mitarbeitende seines bisherigen Bereichs ändern.'
  }
  if (error.status === 409) {
    const outside = detail.match(/^(\d+) services/)
    if (outside) return `${outside[1]} Leistungen des Plans lägen außerhalb des neuen Zeitraums.`
    const inUse = detail.match(/goal '(.*)' cannot be removed: (\d+) services and (\d+) evaluations/)
    if (inUse) return `Ziel „${inUse[1]}“ kann nicht entfernt werden: ${inUse[2]} Leistungen und ${inUse[3]} Evaluationen sind verknüpft.`
  }
  return errorMessage(error)
}
