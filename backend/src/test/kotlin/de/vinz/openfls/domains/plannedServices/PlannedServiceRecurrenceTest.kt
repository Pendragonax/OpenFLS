package de.vinz.openfls.domains.plannedServices

import de.vinz.openfls.domains.plannedServices.service.PlannedServiceRecurrence
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalTime

class PlannedServiceRecurrenceTest {

    private fun expand(
        type: PlannedServiceRecurrenceType,
        interval: Int,
        weekdays: Set<DayOfWeek>,
        first: String,
        until: String
    ) = PlannedServiceRecurrence.expand(type, interval, weekdays, LocalDate.parse(first), LocalDate.parse(until))

    @Test
    fun none_returnsOnlyFirstDay() {
        assertThat(expand(PlannedServiceRecurrenceType.NONE, 1, emptySet(), "2026-05-04", "2026-05-04"))
            .containsExactly(LocalDate.of(2026, 5, 4))
    }

    @Test
    fun daily_everyThreeDays_includesUntil() {
        assertThat(expand(PlannedServiceRecurrenceType.DAILY, 3, emptySet(), "2026-05-01", "2026-05-10"))
            .containsExactly(
                LocalDate.of(2026, 5, 1), LocalDate.of(2026, 5, 4), LocalDate.of(2026, 5, 7), LocalDate.of(2026, 5, 10)
            )
    }

    @Test
    fun weekly_withoutWeekdays_usesWeekdayOfFirstDay() {
        // 2026-05-06 ist ein Mittwoch
        assertThat(expand(PlannedServiceRecurrenceType.WEEKLY, 1, emptySet(), "2026-05-06", "2026-05-20"))
            .containsExactly(LocalDate.of(2026, 5, 6), LocalDate.of(2026, 5, 13), LocalDate.of(2026, 5, 20))
    }

    @Test
    fun weekly_everyTwoWeeks_skipsDaysBeforeFirstAndAlternatesWeeks() {
        // Start Mittwoch 2026-05-06; Mo + Mi + Fr alle 2 Wochen: Mo der Startwoche liegt vor dem Start
        val dates = expand(
            PlannedServiceRecurrenceType.WEEKLY, 2,
            setOf(DayOfWeek.MONDAY, DayOfWeek.WEDNESDAY, DayOfWeek.FRIDAY), "2026-05-06", "2026-05-22"
        )
        assertThat(dates).containsExactly(
            LocalDate.of(2026, 5, 6), LocalDate.of(2026, 5, 8),
            LocalDate.of(2026, 5, 18), LocalDate.of(2026, 5, 20), LocalDate.of(2026, 5, 22)
        )
    }

    @Test
    fun daily_overLimit_returnsOneMoreThanMaximum() {
        val dates = expand(PlannedServiceRecurrenceType.DAILY, 1, emptySet(), "2026-01-01", "2030-12-31")
        assertThat(dates).hasSize(PlannedServiceRecurrence.MAX_OCCURRENCES + 1)
    }

    @Test
    fun weekdaysToMask_setsBitPerWeekday() {
        assertThat(PlannedServiceRecurrence.weekdaysToMask(setOf(DayOfWeek.MONDAY, DayOfWeek.SUNDAY))).isEqualTo(1 + 64)
    }

    @Test
    fun daily_overDaylightSavingChange_keepsWallClockTime() {
        // Umstellung auf Sommerzeit am 2026-03-29: die Ortszeit bleibt 10:00
        val dates = expand(PlannedServiceRecurrenceType.DAILY, 1, emptySet(), "2026-03-27", "2026-03-31")
        assertThat(dates.map { it.atTime(LocalTime.of(10, 0)).toLocalTime() }).containsOnly(LocalTime.of(10, 0))
        assertThat(dates).hasSize(5)
    }
}
