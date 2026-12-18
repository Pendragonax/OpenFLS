import { pageWidth } from '@/lib/layout'
import { PlannedCalendar } from './PlannedCalendar'

/** `/planned-services`: Kalender über alle Bereiche, in denen die Person Schreibrecht hat (plus eigene Leistungen). */
export function PlannedCalendarPage() {
  return (
    <div className={pageWidth.full}>
      <PlannedCalendar source={{ kind: 'me' }} createTo={(date) => `/planned-services/new?date=${date}`}
        createServiceTo={(date) => `/services/new?date=${date}&von=kalender`} />
    </div>
  )
}
