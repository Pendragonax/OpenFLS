package de.vinz.openfls.domains.plannedServices.service

import de.vinz.openfls.domains.plannedServices.PlannedServiceRecurrenceType
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters

/** Berechnet die Termintage einer Serie. Reine Kalenderlogik, unabhängig von Zeitzone und Uhrzeit. */
object PlannedServiceRecurrence {

    const val MAX_OCCURRENCES = 1000

    fun weekdaysToMask(weekdays: Set<DayOfWeek>): Int = weekdays.fold(0) { mask, day -> mask or (1 shl (day.value - 1)) }

    /** Liefert höchstens `MAX_OCCURRENCES + 1` Tage, damit der Aufrufer ein Überschreiten erkennt, ohne unbegrenzt zu rechnen. */
    fun expand(
        type: PlannedServiceRecurrenceType,
        intervalCount: Int,
        weekdays: Set<DayOfWeek>,
        first: LocalDate,
        until: LocalDate
    ): List<LocalDate> {
        if (type == PlannedServiceRecurrenceType.NONE) return listOf(first)
        val limit = MAX_OCCURRENCES + 1
        val dates = mutableListOf<LocalDate>()

        if (type == PlannedServiceRecurrenceType.DAILY) {
            var day = first
            while (!day.isAfter(until) && dates.size < limit) {
                dates.add(day)
                day = day.plusDays(intervalCount.toLong())
            }
            return dates
        }

        val days = (weekdays.ifEmpty { setOf(first.dayOfWeek) }).sorted()
        var weekStart = first.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
        while (!weekStart.isAfter(until) && dates.size < limit) {
            for (weekday in days) {
                val day = weekStart.with(weekday)
                if (!day.isBefore(first) && !day.isAfter(until) && dates.size < limit) dates.add(day)
            }
            weekStart = weekStart.plusWeeks(intervalCount.toLong())
        }
        return dates
    }
}
