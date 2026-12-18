package de.vinz.openfls.domains.goalTimeEvaluations.service

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodDto
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodGranularity
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodRowDto
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodsResponse
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodsResult
import de.vinz.openfls.domains.services.entity.Service as ServiceEntity
import de.vinz.openfls.domains.services.service.ServiceService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.temporal.ChronoUnit
import java.time.temporal.IsoFields
import java.time.temporal.TemporalAdjusters
import kotlin.math.roundToInt

/**
 * Stundenauswertung eines Hilfeplans je Kalenderwoche, Kalendermonat oder Kalenderquartal in ganzen Minuten.
 *
 * - Geleistet: Leistung zählt im Zeitraum ihres Startdatums; bei Zielen anteilig (Minuten ÷ Anzahl Ziele der Leistung).
 * - Genehmigt: Tage des Zeitraums, die im Plan liegen, × Wochenminuten ÷ 7 (je Zeitraum gerundet, daher kann die
 *   Summe kleinerer Zeiträume um Minuten von einem größeren abweichen).
 * - Aufsummiert: seit Planbeginn bis Zeitraumende.
 * - Wochen: nur ISO-Wochen des Jahres, die den Plan berühren; Monat und Quartal immer 12 bzw. 4 Zeiträume.
 */
@Service
@Transactional(readOnly = true)
class GoalTimePeriodEvaluationService(
        private val serviceService: ServiceService,
        private val assistancePlanService: AssistancePlanService,
        private val access: GoalTimeEvaluationAccess
) {

    fun getByAssistancePlanIdAndHourTypeIdAndYear(assistancePlanId: Long,
                                                  hourTypeId: Long,
                                                  year: Int,
                                                  granularity: GoalTimePeriodGranularity): GoalTimePeriodsResult {
        val plan = assistancePlanService.getEntityById(assistancePlanId)
                ?: return GoalTimePeriodsResult.AssistancePlanNotFound

        if (!access.canRead(plan)) {
            return GoalTimePeriodsResult.Forbidden
        }

        val corridor = plan.hourMode == AssistancePlanHourMode.CORRIDOR
        val goalsWithHourType = plan.goals.filter { goal -> goal.hours.any { it.hourType?.id == hourTypeId } }
        if (!corridor && goalsWithHourType.isEmpty() && plan.hours.none { it.hourType?.id == hourTypeId }) {
            return GoalTimePeriodsResult.NoGoalFoundForHourType
        }

        val periods = periodsOf(year, granularity).filter { it.till >= plan.start && it.from <= plan.end }
        val activeCorridor = plan.hourCorridor?.takeIf { corridor && it.hourType?.id == hourTypeId }
        val matches = !corridor || activeCorridor != null

        val services: List<ServiceEntity> = if (matches) {
            serviceService.getAllEntitiesByAssistancePlanIdAndStartBetween(
                    plan.id,
                    LocalDateTime.of(plan.start, LocalTime.MIN),
                    LocalDateTime.of(plan.end, LocalTime.MAX)
            ).filter { it.hourType?.id == hourTypeId }
        } else emptyList()

        val planExecuted = services.map { it.start.toLocalDate() to it.minutes }
        val goalRows = (if (corridor) plan.goals.toList() else goalsWithHourType)
                .map { goal ->
                    val executed = services.filter { s -> s.goals.any { it.id == goal.id } }
                            .map { it.start.toLocalDate() to (it.minutes.toDouble() / it.goals.size).roundToInt() }
                    val weekly = if (corridor) 0.0
                    else goal.hours.first { it.hourType?.id == hourTypeId }.weeklyMinutes.toDouble()
                    row(goal.title, plan, periods, executed, weekly)
                }
                .sortedBy { it.title }

        val planHours = plan.hours.firstOrNull { it.hourType?.id == hourTypeId }
        val planRows = if (corridor) {
            listOf(
                    "Untergrenze" to (activeCorridor?.weeklyMinutesFrom?.toDouble() ?: 0.0),
                    "Obergrenze" to (activeCorridor?.weeklyMinutesTill?.toDouble() ?: 0.0),
                    "Durchschnitt" to (activeCorridor?.let { (it.weeklyMinutesFrom + it.weeklyMinutesTill) / 2.0 } ?: 0.0)
            ).map { (title, weekly) -> row(title, plan, periods, planExecuted, weekly) }
        } else if (planHours == null) {
            // Stunden nur an den Zielen: der Hilfeplan ist die Summe seiner Ziele (genehmigt und geleistet).
            listOf(sumOf("Hilfeplan", goalRows, periods.size))
        } else {
            listOf(row("Hilfeplan", plan, periods, planExecuted, planHours.weeklyMinutes.toDouble()))
        }

        return GoalTimePeriodsResult.Success(GoalTimePeriodsResponse(
                assistancePlanId = plan.id,
                hourMode = plan.hourMode,
                granularity = granularity,
                periods = periods,
                plan = planRows,
                goals = goalRows
        ))
    }

    private fun row(title: String,
                    plan: AssistancePlan,
                    periods: List<GoalTimePeriodDto>,
                    executedEntries: List<Pair<LocalDate, Int>>,
                    weeklyMinutes: Double): GoalTimePeriodRowDto {
        val executed = periods.map { p -> executedEntries.filter { it.first in maxOf(p.from, plan.start)..minOf(p.till, plan.end) }.sumOf { it.second } }
        val summedExecuted = periods.map { p -> executedEntries.filter { it.first in plan.start..minOf(p.till, plan.end) }.sumOf { it.second } }
        val approved = periods.map { p -> approvedMinutes(weeklyMinutes, maxOf(p.from, plan.start), minOf(p.till, plan.end)) }
        val summedApproved = periods.map { p -> approvedMinutes(weeklyMinutes, plan.start, minOf(p.till, plan.end)) }

        return GoalTimePeriodRowDto(
                title = title,
                executedMinutes = executed,
                summedExecutedMinutes = summedExecuted,
                approvedMinutes = approved,
                summedApprovedMinutes = summedApproved,
                leftMinutes = approved.zip(executed) { a, e -> a - e },
                summedLeftMinutes = summedApproved.zip(summedExecuted) { a, e -> a - e }
        )
    }

    private fun sumOf(title: String, rows: List<GoalTimePeriodRowDto>, size: Int): GoalTimePeriodRowDto {
        fun sum(values: (GoalTimePeriodRowDto) -> List<Int>) = List(size) { i -> rows.sumOf { values(it)[i] } }
        return GoalTimePeriodRowDto(
                title = title,
                executedMinutes = sum { it.executedMinutes },
                summedExecutedMinutes = sum { it.summedExecutedMinutes },
                approvedMinutes = sum { it.approvedMinutes },
                summedApprovedMinutes = sum { it.summedApprovedMinutes },
                leftMinutes = sum { it.leftMinutes },
                summedLeftMinutes = sum { it.summedLeftMinutes }
        )
    }

    private fun approvedMinutes(weeklyMinutes: Double, from: LocalDate, till: LocalDate): Int {
        if (till < from) return 0
        return (weeklyMinutes / 7.0 * (ChronoUnit.DAYS.between(from, till) + 1)).roundToInt()
    }

    private fun periodsOf(year: Int, granularity: GoalTimePeriodGranularity): List<GoalTimePeriodDto> = when (granularity) {
        GoalTimePeriodGranularity.MONTH -> (1..12).map {
            val from = LocalDate.of(year, it, 1)
            GoalTimePeriodDto(from, from.with(TemporalAdjusters.lastDayOfMonth()))
        }
        GoalTimePeriodGranularity.QUARTER -> (0..3).map {
            val from = LocalDate.of(year, it * 3 + 1, 1)
            GoalTimePeriodDto(from, from.plusMonths(2).with(TemporalAdjusters.lastDayOfMonth()))
        }
        GoalTimePeriodGranularity.WEEK -> {
            val weeks = LocalDate.of(year, 12, 28).get(IsoFields.WEEK_OF_WEEK_BASED_YEAR)
            val first = LocalDate.of(year, 1, 4).with(TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY))
            (0 until weeks).map { GoalTimePeriodDto(first.plusWeeks(it.toLong()), first.plusWeeks(it.toLong()).plusDays(6)) }
        }
    }
}
