package de.vinz.openfls.domains.clients.service

import de.vinz.openfls.domains.clients.dto.ClientProjectionOutlook
import de.vinz.openfls.domains.clients.dto.ClientProjectionPointResponse
import de.vinz.openfls.domains.clients.dto.ClientProjectionScenarioResponse
import de.vinz.openfls.domains.services.dto.ClientServiceMinutesDto
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.time.temporal.TemporalAdjusters
import kotlin.math.roundToInt

/**
 * Reine Rechnung der Hochrechnung. Das Soll folgt der Regel der Hilfeplan-Vorschau
 * (Wochenvorgabe / 7 je Tag, Starttag und heutiger Tag eingeschlossen), damit der Stand von heute
 * mit der Zahl im Hilfeplan-Panel übereinstimmt.
 */
object ClientProjectionCalculator {

    /** Bei festen Plänen gilt der Endstand bis zu dieser Abweichung vom Soll als „im Plan“. */
    const val EXACT_TOLERANCE = 0.05

    /** Tempo „gesamte bisherige Zeit“: höchstens die letzten 12 Monate (52 Wochen). */
    const val LONG_TERM_WEEKS = 52

    /** Tempo „letzte 3 Monate“ (13 Wochen). */
    const val RECENT_WEEKS = 13

    data class Result(
        val points: List<ClientProjectionPointResponse>,
        val longTerm: ClientProjectionScenarioResponse,
        /** `null`, wenn es auf denselben Wochen beruht wie [longTerm]. */
        val recent: ClientProjectionScenarioResponse?,
        val sollEndFromMinutes: Int,
        val sollEndTillMinutes: Int
    )

    /**
     * @param executed Leistungen im Zeitraum bis heute (nur Beginn und Minuten).
     * @return `null`, wenn es keine abgeschlossene Woche gibt, aus der ein Tempo abgeleitet werden könnte.
     */
    fun calculate(
        rangeStart: LocalDate,
        rangeEnd: LocalDate,
        today: LocalDate,
        weeklyFromMinutes: Double,
        weeklyTillMinutes: Double,
        executed: List<ClientServiceMinutesDto>
    ): Result? {
        val currentWeekStart = mondayOf(today)
        val longWeeks = paceWeekStarts(currentWeekStart, LONG_TERM_WEEKS, rangeStart)
        if (longWeeks.isEmpty()) {
            return null
        }
        val recentWeeks = paceWeekStarts(currentWeekStart, RECENT_WEEKS, rangeStart)

        val executedByDay = executed.groupBy { it.start.toLocalDate() }.mapValues { (_, rows) -> rows.sumOf { it.minutes } }
        val minutesByWeek = executed.groupBy { mondayOf(it.start.toLocalDate()) }.mapValues { (_, rows) -> rows.sumOf { it.minutes } }
        fun pace(weeks: List<LocalDate>) = weeks.sumOf { minutesByWeek[it] ?: 0 }.toDouble() / weeks.size
        val longPace = pace(longWeeks)
        val recentPace = if (recentWeeks == longWeeks) null else pace(recentWeeks)

        val istToday = executed.filter { !it.start.toLocalDate().isAfter(today) }.sumOf { it.minutes }
        val clampedToday = today.coerceIn(rangeStart, rangeEnd)

        val dates = (generateSequence(rangeStart) { it.plusWeeks(1) }.takeWhile { it.isBefore(rangeEnd) }.toList() +
            listOf(clampedToday, rangeEnd)).distinct().sorted()

        fun soll(weekly: Double, date: LocalDate) = weekly * (ChronoUnit.DAYS.between(rangeStart, date) + 1) / 7.0
        fun projected(pace: Double, date: LocalDate): Int? =
            if (date.isBefore(today)) null else (istToday + pace / 7.0 * ChronoUnit.DAYS.between(today, date).coerceAtLeast(0)).roundToInt()

        val points = dates.map { date ->
            ClientProjectionPointResponse(
                date = date,
                sollFromMinutes = soll(weeklyFromMinutes, date).roundToInt(),
                sollTillMinutes = soll(weeklyTillMinutes, date).roundToInt(),
                istMinutes = if (date.isAfter(today)) null else executedByDay.filterKeys { !it.isAfter(date) }.values.sum(),
                projectedLongTermMinutes = projected(longPace, date),
                projectedRecentMinutes = recentPace?.let { projected(it, date) }
            )
        }

        val end = points.last()
        val corridor = weeklyFromMinutes != weeklyTillMinutes
        fun scenario(pace: Double, weeks: Int): ClientProjectionScenarioResponse {
            val projectedEnd = projected(pace, rangeEnd) ?: istToday
            val lower = if (corridor) end.sollFromMinutes.toDouble() else end.sollFromMinutes * (1 - EXACT_TOLERANCE)
            val upper = if (corridor) end.sollTillMinutes.toDouble() else end.sollTillMinutes * (1 + EXACT_TOLERANCE)
            val (outlook, difference) = when {
                projectedEnd < lower -> ClientProjectionOutlook.BELOW to projectedEnd - end.sollFromMinutes
                projectedEnd > upper -> ClientProjectionOutlook.ABOVE to projectedEnd - end.sollTillMinutes
                else -> ClientProjectionOutlook.WITHIN to 0
            }
            return ClientProjectionScenarioResponse(pace.roundToInt(), weeks, outlook, difference, projectedEnd)
        }

        return Result(
            points = points,
            longTerm = scenario(longPace, longWeeks.size),
            recent = recentPace?.let { scenario(it, recentWeeks.size) },
            sollEndFromMinutes = end.sollFromMinutes,
            sollEndTillMinutes = end.sollTillMinutes
        )
    }

    /** Montage der letzten [count] abgeschlossenen Wochen vor der laufenden, nur ab Beginn des Zeitraums. */
    private fun paceWeekStarts(currentWeekStart: LocalDate, count: Int, rangeStart: LocalDate): List<LocalDate> =
        (1..count).map { currentWeekStart.minusWeeks(it.toLong()) }.filter { !it.isBefore(rangeStart) }

    private fun mondayOf(date: LocalDate): LocalDate = date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
}
