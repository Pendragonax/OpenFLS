package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.domains.allocations.dto.AllocationCoverageStatus
import de.vinz.openfls.domains.allocations.service.AllocationCalculation.PlanInput
import de.vinz.openfls.domains.allocations.service.AllocationCalculation.SetInput
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.LocalDate
import java.time.LocalDateTime

class AllocationCoverageCalculationTest {

    // Woche vom 9. bis 15. März 2026 ohne Feiertag.
    private val monday = LocalDate.of(2026, 3, 9)
    private val week = (0L..6L).map { monday.plusDays(it) }
    private val plan = PlanInput(1, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31), 600)
    private val sets = listOf(SetInput(LocalDate.of(2026, 1, 1), mapOf(7L to 60, 8L to 30)))

    private fun target(
        plan: PlanInput = this.plan, sets: List<SetInput> = this.sets, factor: Double = 1.0, absent: Map<Long, Set<LocalDate>> = emptyMap(),
        days: List<LocalDate> = week
    ) = AllocationCoverageCalculation.target(days, plan, sets, { factor }, absent)

    @Test
    fun target_splitsWeeklyMinutesByShareAndKeepsTheUnallocatedRestInTheTotal() {
        val result = target()

        assertThat(result.minutesByEmployeeId[7L]).isEqualTo(360.0)
        assertThat(result.minutesByEmployeeId[8L]).isEqualTo(180.0)
        assertThat(result.totalMinutes).isEqualTo(600.0)
    }

    @Test
    fun target_appliesThePlanningFactor() {
        assertThat(target(factor = 1.5).minutesByEmployeeId[7L]).isEqualTo(540.0)
    }

    @Test
    fun target_absenceDayRemovesOnlyThatPersonsShare() {
        val result = target(absent = mapOf(7L to setOf(monday.plusDays(4))))

        assertThat(result.minutesByEmployeeId[7L]).isEqualTo(288.0)
        assertThat(result.minutesByEmployeeId[8L]).isEqualTo(180.0)
        assertThat(result.totalMinutes).isEqualTo(600.0 - 72.0)
    }

    @Test
    fun target_holidayAndWeekendDoNotCount() {
        // Karfreitag 3. April 2026 (hessischer Feiertag): Woche vom 30. März hat vier Arbeitstage.
        val easterWeek = (0L..6L).map { LocalDate.of(2026, 3, 30).plusDays(it) }

        assertThat(target(days = easterWeek).totalMinutes).isEqualTo(480.0)
    }

    @Test
    fun target_planStartingMidWeekOnlyCountsDaysInThePlan() {
        val shortPlan = plan.copy(start = monday.plusDays(3))

        assertThat(target(plan = shortPlan).totalMinutes).isEqualTo(240.0)
    }

    @Test
    fun target_standChangingMidWeekUsesTheStandOfEachDay() {
        val changing = listOf(
            SetInput(LocalDate.of(2026, 1, 1), mapOf(7L to 100)),
            SetInput(monday.plusDays(2), mapOf(8L to 100))
        )

        val result = target(sets = changing)

        assertThat(result.minutesByEmployeeId[7L]).isEqualTo(240.0)
        assertThat(result.minutesByEmployeeId[8L]).isEqualTo(360.0)
    }

    @Test
    fun isPending_openSlotsKeepCountingUntilTheyEnd() {
        val now = LocalDateTime.of(2026, 3, 10, 10, 0)

        assertThat(AllocationCoverageCalculation.isPending(now.toLocalDate(), now.plusHours(1), now)).isTrue()
        assertThat(AllocationCoverageCalculation.isPending(now.toLocalDate(), now.minusMinutes(1), now)).isFalse()
        assertThat(AllocationCoverageCalculation.isPending(now.toLocalDate(), null, now)).isTrue()
        assertThat(AllocationCoverageCalculation.isPending(now.toLocalDate().minusDays(1), null, now)).isFalse()
    }

    @Test
    fun minutesOf_isNullWithoutTime() {
        val start = LocalDateTime.of(2026, 3, 10, 9, 0)

        assertThat(AllocationCoverageCalculation.minutesOf(start, start.plusMinutes(90))).isEqualTo(90)
        assertThat(AllocationCoverageCalculation.minutesOf(null, null)).isNull()
    }

    @Test
    fun statusOf_flagsFromTheThresholdOn() {
        assertThat(AllocationCoverageCalculation.statusOf(-29, 30)).isEqualTo(AllocationCoverageStatus.OK)
        assertThat(AllocationCoverageCalculation.statusOf(-30, 30)).isEqualTo(AllocationCoverageStatus.UNDER)
        assertThat(AllocationCoverageCalculation.statusOf(30, 30)).isEqualTo(AllocationCoverageStatus.OVER)
        assertThat(AllocationCoverageCalculation.statusOf(0, 0)).isEqualTo(AllocationCoverageStatus.OK)
        assertThat(AllocationCoverageCalculation.statusOf(1, 0)).isEqualTo(AllocationCoverageStatus.OVER)
    }
}
