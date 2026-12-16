package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.domains.allocations.dto.AllocationGranularity
import de.vinz.openfls.domains.allocations.service.AllocationCalculation.ContingentInput
import de.vinz.openfls.domains.allocations.service.AllocationCalculation.PlanInput
import de.vinz.openfls.domains.allocations.service.AllocationCalculation.SetInput
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.within
import org.junit.jupiter.api.Test
import java.time.LocalDate

class AllocationCalculationTest {

    // KW 11/2026: Montag 2026-03-09 bis Sonntag 2026-03-15 (keine Feiertage)
    private val monday = LocalDate.of(2026, 3, 9)
    private val sunday = LocalDate.of(2026, 3, 15)
    private val plan = PlanInput(1, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31), 600)

    private fun totals(
        start: LocalDate = monday,
        end: LocalDate = sunday,
        sets: Map<Long, List<SetInput>> = emptyMap(),
        contingents: List<ContingentInput> = emptyList(),
        absences: Map<Long, Set<LocalDate>> = emptyMap(),
        plans: List<PlanInput> = listOf(plan),
        today: LocalDate = LocalDate.MAX,
        plannedAbsenceDays: Int = 0
    ) = AllocationCalculation.totals(start, end, plans, sets, contingents, absences, today, plannedAbsenceDays)

    @Test
    fun totals_futureDays_spreadRemainingPlannedAbsenceOverRemainingWorkdays() {
        // Heute Mo 21.12.2026; danach sind 22., 23., 24., 28., 29., 30., 31.12. Arbeitstage (25./26. Feiertage): 7 Tage à 120 Min.
        val result = totals(
            start = LocalDate.of(2026, 12, 22), end = LocalDate.of(2026, 12, 31),
            contingents = listOf(ContingentInput(7, LocalDate.of(2026, 1, 1), null, 600)),
            today = LocalDate.of(2026, 12, 21), plannedAbsenceDays = 1
        )

        assertThat(result.contingent).isCloseTo(720.0, within(0.001)) // 7 Tage × 120, davon 1/7 abwesend
    }

    @Test
    fun totals_futureDays_enteredFutureAbsenceIsKnownAndReducesTheRest() {
        val result = totals(
            start = LocalDate.of(2026, 12, 22), end = LocalDate.of(2026, 12, 31),
            contingents = listOf(ContingentInput(7, LocalDate.of(2026, 1, 1), null, 600)),
            absences = mapOf(7L to setOf(LocalDate.of(2026, 12, 24))),
            today = LocalDate.of(2026, 12, 21), plannedAbsenceDays = 2
        )

        // Rest 1 Tag auf 6 freie Arbeitstage = 1/6; der 24.12. fehlt ganz, die übrigen 6 Tage zählen 100 Min.
        assertThat(result.contingent).isCloseTo(600.0, within(0.001))
    }

    @Test
    fun totals_futureDays_nothingLeftOfThePlanWhenAlreadyEnteredEnough() {
        val entered = (1..3).map { LocalDate.of(2026, 6, it) }.toSet()
        val result = totals(
            start = LocalDate.of(2026, 12, 22), end = LocalDate.of(2026, 12, 31),
            contingents = listOf(ContingentInput(7, LocalDate.of(2026, 1, 1), null, 600)),
            absences = mapOf(7L to entered),
            today = LocalDate.of(2026, 12, 21), plannedAbsenceDays = 3
        )

        assertThat(result.contingent).isEqualTo(840.0)
    }

    @Test
    fun activeSet_picksLatestSetNotAfterDate() {
        val sets = listOf(
            SetInput(LocalDate.of(2026, 1, 1), mapOf(1L to 100)),
            SetInput(LocalDate.of(2026, 3, 1), mapOf(2L to 100))
        )

        assertThat(AllocationCalculation.activeSet(sets, LocalDate.of(2026, 2, 28))?.percentByEmployeeId).containsKey(1L)
        assertThat(AllocationCalculation.activeSet(sets, LocalDate.of(2026, 3, 1))?.percentByEmployeeId).containsKey(2L)
        assertThat(AllocationCalculation.activeSet(sets, LocalDate.of(2025, 12, 31))).isNull()
    }

    @Test
    fun totals_oneFullWeek_equalsWeeklyMinutes() {
        val result = totals(sets = mapOf(1L to listOf(SetInput(plan.start, mapOf(7L to 100)))))

        assertThat(result.approved).isEqualTo(600.0)
        assertThat(result.allocated).isEqualTo(600.0)
    }

    @Test
    fun totals_withoutSet_allocatesNothing() {
        assertThat(totals().allocated).isEqualTo(0.0)
    }

    @Test
    fun totals_setChangesMidWeek_usesPercentOfEachDay() {
        // Mi 2026-03-11: neuer Stand; 3 Tage (Mo–Mi nein: Mo, Di alt = 2 Tage, Mi–Fr neu = 3 Tage); Anteil gesamt immer 100 %
        val sets = mapOf(1L to listOf(SetInput(plan.start, mapOf(7L to 50, 8L to 50)), SetInput(LocalDate.of(2026, 3, 11), mapOf(8L to 100))))

        val result = totals(sets = sets)

        assertThat(result.allocated).isEqualTo(600.0)
    }

    @Test
    fun totals_planOnlyCountsInsideItsPeriod() {
        val shortPlan = PlanInput(2, LocalDate.of(2026, 3, 11), LocalDate.of(2026, 3, 12), 600)

        val result = totals(plans = listOf(shortPlan))

        assertThat(result.approved).isEqualTo(240.0) // 2 Arbeitstage × 120
    }

    @Test
    fun totals_holidayIsNoWorkday() {
        // Karfreitag 2026-04-03 und Ostermontag 2026-04-06 in der Woche 2026-03-30 bis 2026-04-05/06
        val result = totals(start = LocalDate.of(2026, 3, 30), end = LocalDate.of(2026, 4, 5))

        assertThat(result.approved).isEqualTo(480.0) // 4 Arbeitstage (Karfreitag fällt weg)
    }

    @Test
    fun totals_contingentCountsOnlyWhileActive() {
        val contingent = ContingentInput(7, LocalDate.of(2026, 3, 11), LocalDate.of(2026, 3, 12), 1200)

        assertThat(totals(contingents = listOf(contingent)).contingent).isEqualTo(480.0) // 2 Tage × 240
    }

    @Test
    fun totals_contingentLosesEnteredAbsenceDays() {
        val contingent = ContingentInput(7, LocalDate.of(2026, 1, 1), null, 1200)
        val absences = mapOf(7L to setOf(LocalDate.of(2026, 3, 10)))

        assertThat(totals(contingents = listOf(contingent), absences = absences).contingent).isEqualTo(960.0)
    }

    @Test
    fun periodStart_alignsToWeekMonthAndQuarter() {
        val date = LocalDate.of(2026, 5, 14) // Donnerstag

        assertThat(AllocationCalculation.periodStart(AllocationGranularity.WEEK, date)).isEqualTo(LocalDate.of(2026, 5, 11))
        assertThat(AllocationCalculation.periodStart(AllocationGranularity.MONTH, date)).isEqualTo(LocalDate.of(2026, 5, 1))
        assertThat(AllocationCalculation.periodStart(AllocationGranularity.QUARTER, date)).isEqualTo(LocalDate.of(2026, 4, 1))
        assertThat(AllocationCalculation.periodStart(AllocationGranularity.YEAR, date)).isEqualTo(LocalDate.of(2026, 1, 1))
    }

    @Test
    fun plusPeriods_stepsByGranularity() {
        val start = LocalDate.of(2026, 4, 1)

        assertThat(AllocationCalculation.plusPeriods(AllocationGranularity.QUARTER, start, 2)).isEqualTo(LocalDate.of(2026, 10, 1))
        assertThat(AllocationCalculation.plusPeriods(AllocationGranularity.YEAR, LocalDate.of(2026, 1, 1), 2)).isEqualTo(LocalDate.of(2028, 1, 1))
        assertThat(AllocationCalculation.plusPeriods(AllocationGranularity.MONTH, start, -2)).isEqualTo(LocalDate.of(2026, 2, 1))
        assertThat(AllocationCalculation.plusPeriods(AllocationGranularity.WEEK, LocalDate.of(2026, 3, 9), 1)).isEqualTo(LocalDate.of(2026, 3, 16))
    }
}
