package de.vinz.openfls.domains.contingents.service

import de.vinz.openfls.domains.absence.service.AbsenceService
import de.vinz.openfls.domains.contingents.dto.ContingentCalendarPeriodResponse
import de.vinz.openfls.domains.contingents.entity.Contingent
import de.vinz.openfls.domains.contingents.dto.ContingentCalendarDayResponse
import de.vinz.openfls.domains.contingents.dto.ContingentCalendarResponse
import de.vinz.openfls.domains.services.service.ServiceService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters
import kotlin.math.ceil
import kotlin.math.round

@Service
@Transactional(readOnly = true)
class ContingentCalendarService(
    private val serviceService: ServiceService,
    private val contingentService: ContingentService,
    private val contingentCalculationService: ContingentCalculationService,
    private val absenceService: AbsenceService,
    private val clock: Clock
) {

    private val warningPercent = 95.0

    fun generateContingentCalendarFor(employeeId: Long, end: LocalDate): ContingentCalendarResponse {
        val start = end.minusYears(1)
        val contingents = contingentService.getAllEntitiesByEmployeeId(employeeId)
        val absenceDates = absenceService.getAllEntitiesByEmployeeId(employeeId).map { it.absenceDate }
        val calendarDayInformations =
            generateContingentCalendarDaysFor(employeeId, start, end, contingents, absenceDates.toSet())
        val serviceDates = calendarDayInformations.map { it.date }.toSet()
        val absenceDays = absenceDates.filter { it !in serviceDates }.map { date ->
            generate(date, 0, 0, true)
        }

        val todayInformation = generateForToday(calendarDayInformations, contingents, absenceDates)
        val lastWeekInformation =
            generateForThisWeek(end, calendarDayInformations, contingents, absenceDates)
        val lastMonthInformation =
            generateForThisMonth(end, calendarDayInformations, contingents, absenceDates)

        val missingDays = generateMissingDays(start, end, serviceDates, absenceDates.toSet(), contingents)

        val allDays = (calendarDayInformations + absenceDays + missingDays).sortedBy { it.date }
        return ContingentCalendarResponse(
            employeeId,
            allDays,
            todayInformation,
            lastWeekInformation,
            lastMonthInformation
        )
    }

    /**
     * Vergangene Tage mit Soll (kein Wochenende, kein Feiertag, Kontingent gültig), an denen weder Leistungen
     * erfasst noch Abwesenheit eingetragen ist: Soll mit 0 geleistet, gelten damit als „nicht erfüllt“. Heute zählt nicht.
     */
    private fun generateMissingDays(
        start: LocalDate,
        end: LocalDate,
        serviceDates: Set<LocalDate>,
        absenceDates: Set<LocalDate>,
        contingents: List<Contingent>
    ): List<ContingentCalendarDayResponse> {
        val lastDay = minOf(end, LocalDate.now(clock).minusDays(1))
        if (lastDay.isBefore(start)) return emptyList()

        return start.datesUntil(lastDay.plusDays(1)).toList()
            .filter { it !in serviceDates && it !in absenceDates }
            .mapNotNull { date ->
                val contingentMinutes =
                    ceil(contingentCalculationService.calculateContingentMinutesForWorkdayBy(date, contingents)).toInt()
                if (contingentMinutes > 0) generate(date, 0, contingentMinutes, false) else null
            }
    }

    private fun generateForToday(
        calendarDayInformations: List<ContingentCalendarDayResponse>,
        contingents: List<Contingent>,
        absenceDates: List<LocalDate>
    ): ContingentCalendarPeriodResponse {
        val contingentMinutes =
            ceil(contingentCalculationService.calculateContingentMinutesForWorkdayBy(LocalDate.now(clock), contingents)).toInt()

        if (absenceDates.contains(LocalDate.now(clock))) {
            return generateContingentPeriodResponse(0, 0)
        }

        val todayCalendarDay = calendarDayInformations.firstOrNull { it.date.isEqual(LocalDate.now(clock)) }
        val executedMinutes = todayCalendarDay?.let { it.executedHours * 60 + it.executedMinutes } ?: 0

        return generateContingentPeriodResponse(executedMinutes, contingentMinutes)
    }

    private fun generateForThisWeek(
        end: LocalDate,
        calendarDayInformations: List<ContingentCalendarDayResponse>,
        contingents: List<Contingent>,
        absenceDates: List<LocalDate>
    ): ContingentCalendarPeriodResponse {
        val thisWeekStart = end.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))

        return generateFor(thisWeekStart, end, calendarDayInformations, contingents, absenceDates)
    }

    private fun generateForThisMonth(
        end: LocalDate,
        calendarDayInformations: List<ContingentCalendarDayResponse>,
        contingents: List<Contingent>,
        absenceDates: List<LocalDate>
    ): ContingentCalendarPeriodResponse {
        val thisMonthStart = end.withDayOfMonth(1)

        return generateFor(thisMonthStart, end, calendarDayInformations, contingents, absenceDates)
    }

    private fun generateFor(
        start: LocalDate,
        end: LocalDate,
        calendarDayInformations: List<ContingentCalendarDayResponse>,
        contingents: List<Contingent>,
        absenceDates: List<LocalDate>
    ): ContingentCalendarPeriodResponse {
        val contingentMinutes = contingentCalculationService.calculateContingentMinutesFor(start, end, contingents)
        val executedMinutes = sumExecutedMinutesFor(start, end, calendarDayInformations)
        val absenceMinutes = absenceDates
            .filter { !it.isBefore(start) && !it.isAfter(end) }
            .sumOf { contingentCalculationService.calculateContingentMinutesForWorkdayBy(it, contingents).toInt() }

        return generateContingentPeriodResponse(executedMinutes, contingentMinutes - absenceMinutes)
    }

    private fun generateContingentCalendarDaysFor(
        employeeId: Long,
        start: LocalDate,
        end: LocalDate,
        contingents: List<Contingent>,
        absenceDates: Set<LocalDate>
    ): List<ContingentCalendarDayResponse> {
        return serviceService.getCalendarServicesByEmployeeIdAndStartAndEnd(employeeId, start, end)
            .groupBy { it.start.toLocalDate() }
            .map {
                val minutes = it.value.sumOf { service -> service.minutes }
                val contingentMinutes =
                    ceil(contingentCalculationService.calculateContingentMinutesForWorkdayBy(it.key, contingents)).toInt()
                generate(it.key, minutes, contingentMinutes, absenceDates.contains(it.key))
            }
    }

    /** Abwesenheit wiegt schwerer als Leistungen: Leistungen an Abwesenheitstagen zählen nicht. */
    private fun sumExecutedMinutesFor(
        start: LocalDate,
        end: LocalDate,
        calendarDayInformations: List<ContingentCalendarDayResponse>
    ): Int {
        return calendarDayInformations.filter { !it.absence && !it.date.isBefore(start) && !it.date.isAfter(end) }
            .sumOf { it.executedHours * 60 + it.executedMinutes }
    }

    private fun generate(
        date: LocalDate,
        executedMinutes: Int,
        contingentMinutes: Int,
        absent: Boolean
    ): ContingentCalendarDayResponse {
        val differenceMinutes = executedMinutes - contingentMinutes
        val executedPercentage = if (contingentMinutes == 0) {
            1.0
        } else {
            executedMinutes.toDouble() / contingentMinutes.toDouble()
        }

        return ContingentCalendarDayResponse(
            date = date,
            absence = absent,
            executedPercentage = round(executedPercentage * 10000) / 100,
            serviceCount = 0,
            executedHours = executedMinutes / 60,
            executedMinutes = executedMinutes % 60,
            contingentHours = contingentMinutes / 60,
            contingentMinutes = contingentMinutes % 60,
            differenceHours = differenceMinutes / 60,
            differenceMinutes = differenceMinutes % 60
        )
    }

    private fun generateContingentPeriodResponse(
        executedMinutes: Int,
        contingentMinutes: Int
    ): ContingentCalendarPeriodResponse {
        val differenceMinutes = executedMinutes - contingentMinutes
        val executedPercentage = if (contingentMinutes == 0) {
            1.0
        } else {
            executedMinutes.toDouble() / contingentMinutes.toDouble()
        }

        return ContingentCalendarPeriodResponse(
            executedPercentage = round(executedPercentage * 10000) / 100,
            warningPercent = warningPercent,
            executedHours = executedMinutes / 60,
            executedMinutes = executedMinutes % 60,
            contingentHours = contingentMinutes / 60,
            contingentMinutes = contingentMinutes % 60,
            differenceHours = differenceMinutes / 60,
            differenceMinutes = differenceMinutes % 60
        )
    }
}
