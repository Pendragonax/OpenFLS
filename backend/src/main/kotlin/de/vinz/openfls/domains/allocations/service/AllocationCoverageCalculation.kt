package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.common.time.DateService
import de.vinz.openfls.domains.allocations.dto.AllocationCoverageStatus
import de.vinz.openfls.domains.allocations.service.AllocationCalculation.PlanInput
import de.vinz.openfls.domains.allocations.service.AllocationCalculation.SetInput
import java.time.Duration
import java.time.LocalDate
import java.time.LocalDateTime
import kotlin.math.abs

/** Reine Rechenregeln der Wochenplanung (Soll gegen Geleistet und offen Geplantes) ohne Datenzugriff. */
object AllocationCoverageCalculation {

    /** Soll in Minuten je Person und für den ganzen Plan (inklusive des nicht zugeteilten Rests). */
    data class Target(val minutesByEmployeeId: Map<Long, Double>, val totalMinutes: Double)

    /**
     * Soll einer Woche: je Arbeitstag ([DateService.isWorkday]) im Planzeitraum die zu planenden Wochenminuten ÷ 5 (Faktor des Jahres
     * in [factorOf]) mal Anteil des an dem Tag gültigen Stands. An Abwesenheitstagen einer Person entfällt ihr Anteil; der nicht
     * zugeteilte Rest bleibt im Gesamtsoll des Plans.
     */
    fun target(
        weekDays: List<LocalDate>,
        plan: PlanInput,
        sets: List<SetInput>,
        factorOf: (Int) -> Double,
        absenceDatesByEmployeeId: Map<Long, Set<LocalDate>>
    ): Target {
        val byEmployee = HashMap<Long, Double>()
        var total = 0.0
        for (day in weekDays) {
            if (day.isBefore(plan.start) || day.isAfter(plan.end) || !DateService.isWorkday(day)) continue
            val daily = plan.weeklyMinutes * factorOf(day.year) / 5.0
            val set = AllocationCalculation.activeSet(sets, day)
            var allocatedPercent = 0
            var presentPercent = 0
            set?.percentByEmployeeId?.forEach { (employeeId, percent) ->
                allocatedPercent += percent
                val present = absenceDatesByEmployeeId[employeeId]?.contains(day) != true
                if (present) presentPercent += percent
                byEmployee.merge(employeeId, if (present) daily * percent / 100.0 else 0.0, Double::plus)
            }
            total += daily * (presentPercent + (100 - allocatedPercent)) / 100.0
        }
        return Target(byEmployee, total)
    }

    /**
     * Ob ein offener geplanter Termin noch aussteht: Termine mit Uhrzeit, die schon zu Ende sind, und Termine ohne Uhrzeit an einem
     * vergangenen Tag gelten als verpasst und zählen nicht.
     */
    fun isPending(date: LocalDate, end: LocalDateTime?, now: LocalDateTime): Boolean =
        if (end != null) !end.isBefore(now) else !date.isBefore(now.toLocalDate())

    /** Dauer in Minuten; null bei Termin ohne Uhrzeit. */
    fun minutesOf(start: LocalDateTime?, end: LocalDateTime?): Int? =
        if (start != null && end != null) Duration.between(start, end).toMinutes().toInt() else null

    /** Ab [thresholdMinutes] Abweichung (Differenz ungleich 0) gilt der Stand als zu wenig bzw. zu viel geplant. */
    fun statusOf(differenceMinutes: Int, thresholdMinutes: Int): AllocationCoverageStatus = when {
        differenceMinutes < 0 && abs(differenceMinutes) >= thresholdMinutes -> AllocationCoverageStatus.UNDER
        differenceMinutes > 0 && differenceMinutes >= thresholdMinutes -> AllocationCoverageStatus.OVER
        else -> AllocationCoverageStatus.OK
    }
}
