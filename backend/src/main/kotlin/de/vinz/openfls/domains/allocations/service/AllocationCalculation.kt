package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.common.time.DateService
import de.vinz.openfls.domains.allocations.dto.AllocationGranularity
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters

/**
 * Reine Rechenregeln der Zuteilungen ohne Datenzugriff. Alle Stunden sind Minuten je Arbeitstag
 * (Wochenminuten ÷ 5); Wochenenden und hessische Feiertage zählen nicht.
 */
object AllocationCalculation {

    data class PlanInput(val assistancePlanId: Long, val start: LocalDate, val end: LocalDate, val weeklyMinutes: Int)

    /** Ein Zuteilungsstand: Prozent je Mitarbeiter:in, gültig ab [validFrom]. */
    data class SetInput(val validFrom: LocalDate, val percentByEmployeeId: Map<Long, Int>)

    data class ContingentInput(val employeeId: Long, val start: LocalDate, val end: LocalDate?, val weeklyMinutes: Int) {
        fun isActiveOn(date: LocalDate) = !start.isAfter(date) && (end == null || !end.isBefore(date))
    }

    /** [contingent] ist das Kontingent nach Abwesenheit (siehe [totals]); [approved] und [allocated] zählen die genehmigten Stunden. */
    data class Totals(val approved: Double, val contingent: Double, val allocated: Double)

    /**
     * Ob ein Kontingent ([start]–[end]) für einen Hilfeplan ([planStart]–[planEnd]) zugeteilt werden darf: Es muss sich mit dem Zeitraum
     * überschneiden, den die Zuteilung betrifft (laufende und kommende Pläne ab [today], beendete Pläne über ihren ganzen Zeitraum).
     */
    fun isEligible(start: LocalDate, end: LocalDate?, planStart: LocalDate, planEnd: LocalDate, today: LocalDate): Boolean {
        val windowStart = if (planEnd.isBefore(today)) planStart else today
        return !start.isAfter(planEnd) && (end == null || !end.isBefore(windowStart))
    }

    /** Der Stand, der an [date] gilt: der jüngste mit Beginn bis einschließlich [date]. [sets] ist nach Beginn aufsteigend sortiert. */
    fun activeSet(sets: List<SetInput>, date: LocalDate): SetInput? = sets.lastOrNull { !it.validFrom.isAfter(date) }

    /**
     * Summen für einen Zeitraum in genehmigten Stunden (ohne Planungsfaktor).
     *
     * Kontingent nach Abwesenheit: Bis einschließlich [today] zählen die eingetragenen Abwesenheitstage. Danach ist die Abwesenheit noch
     * nicht bekannt: Je Person und Jahr gilt Rest = max([plannedAbsenceDays] − eingetragene Tage, 0), gleichmäßig verteilt auf die
     * verbleibenden Arbeitstage ohne Eintrag (Anteil höchstens 1). Eingetragene künftige Tage zählen als bekannt.
     *
     * Mit [employeeId] zählt nur diese Person: ihr Kontingent und ihr Anteil an den Hilfeplänen; genehmigt und zugeteilt sind dann gleich
     * (genehmigte Stunden, die sie übernimmt).
     */
    fun totals(
        start: LocalDate,
        end: LocalDate,
        plans: List<PlanInput>,
        setsByPlanId: Map<Long, List<SetInput>>,
        contingents: List<ContingentInput>,
        absenceDatesByEmployeeId: Map<Long, Set<LocalDate>>,
        today: LocalDate = LocalDate.MAX,
        plannedAbsenceDays: Int = 0,
        employeeId: Long? = null
    ): Totals {
        val futureRates = mutableMapOf<Pair<Long, Int>, Double>()
        fun futureRate(employeeId: Long, year: Int): Double = futureRates.getOrPut(employeeId to year) {
            val absent = absenceDatesByEmployeeId[employeeId].orEmpty().filter { it.year == year }
            val rest = (plannedAbsenceDays - absent.size).coerceAtLeast(0)
            if (rest == 0) return@getOrPut 0.0
            val absentSet = absent.toSet()
            var freeFutureWorkdays = 0
            var day = maxOf(today.plusDays(1), LocalDate.of(year, 1, 1))
            val last = LocalDate.of(year, 12, 31)
            while (!day.isAfter(last)) {
                if (DateService.isWorkday(day) && day !in absentSet) freeFutureWorkdays++
                day = day.plusDays(1)
            }
            if (freeFutureWorkdays == 0) 0.0 else minOf(1.0, rest.toDouble() / freeFutureWorkdays)
        }
        var approved = 0.0
        var contingent = 0.0
        var allocated = 0.0
        var date = start
        while (!date.isAfter(end)) {
            if (DateService.isWorkday(date)) {
                for (plan in plans) {
                    if (date.isBefore(plan.start) || date.isAfter(plan.end)) continue
                    val daily = plan.weeklyMinutes / 5.0
                    val set = activeSet(setsByPlanId[plan.assistancePlanId].orEmpty(), date)
                    if (employeeId == null) {
                        approved += daily
                        if (set != null) allocated += daily * set.percentByEmployeeId.values.sum() / 100.0
                    } else {
                        val share = daily * (set?.percentByEmployeeId?.get(employeeId) ?: 0) / 100.0
                        approved += share
                        allocated += share
                    }
                }
                for (item in contingents) {
                    if (!item.isActiveOn(date) || (employeeId != null && item.employeeId != employeeId)) continue
                    val daily = item.weeklyMinutes / 5.0
                    val absent = absenceDatesByEmployeeId[item.employeeId]?.contains(date) == true
                    contingent += when {
                        absent -> 0.0
                        date.isAfter(today) -> daily * (1.0 - futureRate(item.employeeId, date.year))
                        else -> daily
                    }
                }
            }
            date = date.plusDays(1)
        }
        return Totals(approved, contingent, allocated)
    }

    fun periodStart(granularity: AllocationGranularity, date: LocalDate): LocalDate = when (granularity) {
        AllocationGranularity.WEEK -> date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
        AllocationGranularity.MONTH -> date.withDayOfMonth(1)
        AllocationGranularity.QUARTER -> LocalDate.of(date.year, (date.monthValue - 1) / 3 * 3 + 1, 1)
        AllocationGranularity.YEAR -> LocalDate.of(date.year, 1, 1)
    }

    fun plusPeriods(granularity: AllocationGranularity, periodStart: LocalDate, count: Long): LocalDate = when (granularity) {
        AllocationGranularity.WEEK -> periodStart.plusWeeks(count)
        AllocationGranularity.MONTH -> periodStart.plusMonths(count)
        AllocationGranularity.QUARTER -> periodStart.plusMonths(3 * count)
        AllocationGranularity.YEAR -> periodStart.plusYears(count)
    }
}
