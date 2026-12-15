package de.vinz.openfls.domains.clients.service

import de.vinz.openfls.domains.clients.dto.ClientProjectionOutlook
import de.vinz.openfls.domains.services.dto.ClientServiceMinutesDto
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.LocalDate
import java.time.LocalDateTime

class ClientProjectionCalculatorTest {

    private val rangeStart = LocalDate.of(2026, 2, 2) // Montag
    private val rangeEnd = LocalDate.of(2026, 3, 29) // 56 Tage
    private val today = LocalDate.of(2026, 3, 10) // Dienstag

    private fun weekly(minutes: Int, start: LocalDate = rangeStart, weeks: Int = 5) = (0 until weeks).map {
        ClientServiceMinutesDto(start.plusWeeks(it.toLong()).atTime(9, 0), minutes)
    }

    private fun calculate(
        executed: List<ClientServiceMinutesDto>,
        from: Double = 600.0,
        till: Double = 600.0,
        start: LocalDate = rangeStart,
        end: LocalDate = rangeEnd
    ) = ClientProjectionCalculator.calculate(start, end, today, from, till, executed)

    @Test
    fun calculate_slowPace_projectsBelowExactPlan() {
        val result = calculate(weekly(300))!!

        assertThat(result.longTerm.paceWeeklyMinutes).isEqualTo(300)
        assertThat(result.longTerm.paceWeeks).isEqualTo(5)
        assertThat(result.longTerm.projectedEndMinutes).isEqualTo(2314) // 1500 + 300/7 * 19 Tage
        assertThat(result.sollEndFromMinutes).isEqualTo(4800)
        assertThat(result.longTerm.outlook).isEqualTo(ClientProjectionOutlook.BELOW)
        assertThat(result.longTerm.differenceMinutes).isEqualTo(2314 - 4800)
    }

    @Test
    fun calculate_youngRange_hasNoSeparateRecentScenario() {
        val result = calculate(weekly(300))!!

        assertThat(result.recent).isNull()
        assertThat(result.points).allMatch { it.projectedRecentMinutes == null }
    }

    @Test
    fun calculate_longRange_comparesWholePastWithLastThreeMonths() {
        val start = LocalDate.of(2025, 12, 1) // Montag, 14 abgeschlossene Wochen bis heute
        val executed = weekly(0, start, 1) + weekly(600, start.plusWeeks(1), 13)

        val result = calculate(executed, start = start, end = LocalDate.of(2026, 6, 28))!!

        assertThat(result.longTerm.paceWeeks).isEqualTo(14)
        assertThat(result.longTerm.paceWeeklyMinutes).isEqualTo(557) // 13 * 600 / 14
        assertThat(result.recent!!.paceWeeks).isEqualTo(13)
        assertThat(result.recent!!.paceWeeklyMinutes).isEqualTo(600)
        assertThat(result.recent!!.projectedEndMinutes).isGreaterThan(result.longTerm.projectedEndMinutes)
        assertThat(result.points.last().projectedRecentMinutes).isEqualTo(result.recent!!.projectedEndMinutes)
    }

    @Test
    fun calculate_longTermLooksBackAtMostTwelveMonths() {
        val start = LocalDate.of(2024, 1, 1)
        val executed = weekly(600, LocalDate.of(2025, 3, 10), 52) // letzte 52 Wochen vor heute (Mo 9.3.2026)

        val result = calculate(executed, start = start, end = LocalDate.of(2026, 12, 28))!!

        assertThat(result.longTerm.paceWeeks).isEqualTo(52)
    }

    @Test
    fun calculate_pacePlanFits_isWithinTolerance() {
        val result = calculate(weekly(600))!!

        assertThat(result.longTerm.projectedEndMinutes).isEqualTo(4629)
        assertThat(result.longTerm.outlook).isEqualTo(ClientProjectionOutlook.WITHIN)
        assertThat(result.longTerm.differenceMinutes).isZero()
    }

    @Test
    fun calculate_corridorPlan_usesCorridorBoundsWithoutTolerance() {
        assertThat(calculate(weekly(600), from = 300.0, till = 600.0)!!.longTerm.outlook).isEqualTo(ClientProjectionOutlook.WITHIN)

        val above = calculate(weekly(900), from = 300.0, till = 600.0)!!.longTerm
        assertThat(above.outlook).isEqualTo(ClientProjectionOutlook.ABOVE)
        assertThat(above.differenceMinutes).isEqualTo(above.projectedEndMinutes - 2400 * 2) // Obergrenze 600/Woche * 8 Wochen = 4800
    }

    @Test
    fun calculate_points_splitIstAndProjectionAtToday() {
        val points = calculate(weekly(300))!!.points

        assertThat(points.first().date).isEqualTo(rangeStart)
        assertThat(points.last().date).isEqualTo(rangeEnd)
        val todayPoint = points.single { it.date == today }
        assertThat(todayPoint.istMinutes).isEqualTo(1500)
        assertThat(todayPoint.projectedLongTermMinutes).isEqualTo(1500)
        assertThat(points.filter { it.date.isBefore(today) }).allMatch { it.projectedLongTermMinutes == null && it.istMinutes != null }
        assertThat(points.filter { it.date.isAfter(today) }).allMatch { it.istMinutes == null && it.projectedLongTermMinutes != null }
        assertThat(points.map { it.date }).isSorted().doesNotHaveDuplicates()
    }

    @Test
    fun calculate_noCompleteWeekYet_returnsNull() {
        assertThat(calculate(emptyList(), start = LocalDate.of(2026, 3, 9))).isNull()
    }

    @Test
    fun calculate_ignoresMinutesOfCurrentWeekForPace() {
        val executed = weekly(300) + ClientServiceMinutesDto(LocalDateTime.of(2026, 3, 9, 9, 0), 5000)

        assertThat(calculate(executed)!!.longTerm.paceWeeklyMinutes).isEqualTo(300)
    }
}
