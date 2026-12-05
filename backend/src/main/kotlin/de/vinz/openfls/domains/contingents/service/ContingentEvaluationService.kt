package de.vinz.openfls.domains.contingents.service

import de.vinz.openfls.domains.absence.service.AbsenceService
import de.vinz.openfls.architecture.InternalEntityApi
import de.vinz.openfls.domains.absence.entity.Absence
import de.vinz.openfls.domains.contingents.entity.Contingent
import de.vinz.openfls.domains.contingents.dto.ContingentCsvMetric
import de.vinz.openfls.domains.contingents.dto.ContingentEvaluationCsvResponse
import de.vinz.openfls.domains.contingents.dto.ContingentEvaluationResponse
import de.vinz.openfls.domains.contingents.dto.ContingentExpectedMinutesDto
import de.vinz.openfls.domains.contingents.dto.ContingentServiceEntryDto
import de.vinz.openfls.domains.contingents.dto.EmployeeContingentEvaluationDetailResponse
import de.vinz.openfls.domains.contingents.dto.EmployeeContingentEvaluationResponse
import de.vinz.openfls.domains.contingents.dto.EmployeeContingentEvaluationResult
import de.vinz.openfls.domains.services.service.ServiceService
import de.vinz.openfls.common.time.TimeDoubleService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.LocalDate
import java.time.LocalDateTime
import kotlin.math.ceil
import kotlin.math.max

@Service
class ContingentEvaluationService(
    private val contingentService: ContingentService,
    private val contingentCalculationService: ContingentCalculationService,
    private val serviceService: ServiceService,
    private val absenceService: AbsenceService
) {

    @Transactional(readOnly = true)
    fun generateContingentEvaluationFor(
        year: Int,
        institutionId: Long,
        includeArchivedEmployees: Boolean = false
    ): ContingentEvaluationResponse {
        val services = serviceService.getContingentEvaluationServicesByInstitutionIdAndYear(institutionId, year)
            .map { ContingentServiceEntryDto(it.employeeId, it.start, it.minutes) }
        val contingents = contingentService.getAllEntitiesByInstitutionAndYear(institutionId, year)
            .filter { includeArchivedEmployees || it.employee?.archived != true }
        val yearlyAbsences = absenceService.getAllEntitiesByYear(year)
        val employeeContingentEvaluations =
            getEmployeeContingentEvaluations(year, contingents, services, yearlyAbsences)

        return ContingentEvaluationResponse(institutionId, employeeContingentEvaluations)
    }

    /** Auswertung nur einer Mitarbeiter:in in einem Bereich; dieselben Werte wie [generateContingentEvaluationFor], dazu das Soll bis [today] (nur im laufenden Jahr). */
    @Transactional(readOnly = true)
    fun getEmployeeEvaluationByInstitutionIdAndEmployeeIdAndYear(
        institutionId: Long,
        employeeId: Long,
        year: Int,
        includeArchivedEmployees: Boolean = false,
        today: LocalDate = LocalDate.now()
    ): EmployeeContingentEvaluationResult {
        val contingents = contingentService.getAllEntitiesByInstitutionAndYear(institutionId, year)
            .filter { it.employee?.id == employeeId && (includeArchivedEmployees || it.employee?.archived != true) }
        if (contingents.isEmpty()) return EmployeeContingentEvaluationResult.NotFound

        val services = serviceService.getContingentEvaluationServicesByInstitutionIdAndYear(institutionId, year)
            .filter { it.employeeId == employeeId }
            .map { ContingentServiceEntryDto(it.employeeId, it.start, it.minutes) }
        val yearlyAbsences = absenceService.getAllEntitiesByYear(year)
        val evaluation = getEmployeeContingentEvaluations(year, contingents, services, yearlyAbsences).single()

        val isCurrentYear = today.year == year
        return EmployeeContingentEvaluationResult.Success(
            EmployeeContingentEvaluationDetailResponse(
                institutionId = institutionId,
                year = year,
                month = today.monthValue,
                evaluation = evaluation,
                expectedMinutesMonth = if (isCurrentYear) expectedMinutes(today.withDayOfMonth(1), today, contingents, yearlyAbsences, employeeId) else null,
                expectedMinutesYear = if (isCurrentYear) expectedMinutes(LocalDate.of(year, 1, 1), today, contingents, yearlyAbsences, employeeId) else null
            )
        )
    }

    @Transactional(readOnly = true)
    fun getCsvByInstitutionIdAndYear(
        institutionId: Long,
        year: Int,
        metric: ContingentCsvMetric,
        includeArchivedEmployees: Boolean = false
    ): ContingentEvaluationCsvResponse {
        val evaluation = generateContingentEvaluationFor(year, institutionId, includeArchivedEmployees)
        return ContingentEvaluationCsvResponse(
            fileName = "kontingente_bereich_${institutionId}_${year}_${metric.fileName}.csv",
            csv = ContingentEvaluationCsv.format(evaluation.employees, metric)
        )
    }

    /**
     * Soll bis zum Stichtag: Kontingentminuten vom Monatsanfang bzw. 1. Januar bis [until] (einschließlich),
     * nur Arbeitstage und ohne Abwesenheitstage. Der Monat läuft bis zu seinem letzten Tag, darum wäre
     * ein Vergleich mit dem ganzen Monatskontingent vor Monatsende immer zu niedrig.
     */
    @Transactional(readOnly = true)
    fun getExpectedMinutesUntil(institutionId: Long, until: LocalDate): List<ContingentExpectedMinutesDto> {
        val year = until.year
        val contingentsByEmployeeId = contingentService.getAllEntitiesByInstitutionAndYear(institutionId, year)
            .filter { it.employee != null && !it.employee!!.archived }
            .groupBy { it.employee?.id ?: 0 }
        val yearlyAbsences = absenceService.getAllEntitiesByYear(year)

        return contingentsByEmployeeId.map { (employeeId, contingents) ->
            ContingentExpectedMinutesDto(
                employeeId = employeeId,
                monthMinutes = expectedMinutes(until.withDayOfMonth(1), until, contingents, yearlyAbsences, employeeId),
                yearMinutes = expectedMinutes(LocalDate.of(year, 1, 1), until, contingents, yearlyAbsences, employeeId)
            )
        }
    }

    private fun expectedMinutes(
        from: LocalDate,
        until: LocalDate,
        contingents: List<Contingent>,
        yearlyAbsences: List<Absence>,
        employeeId: Long
    ): Int {
        val planned = contingentCalculationService.calculateContingentMinutesFor(from, until, contingents)
        val absent = yearlyAbsences
            .filter { it.employeeId == employeeId && !it.absenceDate.isBefore(from) && !it.absenceDate.isAfter(until) }
            .map { it.absenceDate }
            .distinct()
            .sumOf { contingentCalculationService.calculateContingentMinutesForWorkdayBy(it, contingents) }

        return max(0, planned - ceil(absent).toInt())
    }

    @InternalEntityApi
    fun getEmployeeContingentEvaluations(
        year: Int,
        contingents: List<Contingent>,
        services: List<ContingentServiceEntryDto>,
        yearlyAbsences: List<Absence>
    ): List<EmployeeContingentEvaluationResponse> {
        val employeeEvaluations = ArrayList<EmployeeContingentEvaluationResponse>()

        for (contingent in contingents) {
            val employee = contingent.employee ?: continue
            val employeeId = employee.id ?: 0
            val contingentHours = contingentCalculationService.calculateContingentHoursBy(year, contingent, yearlyAbsences)

            // employee got NO evaluation
            if (employeeEvaluations.none { it.employeeId == employeeId }) {
                val executedEmployeeHours = getExecutedHoursByYearAndEmployee(year, employeeId, services, yearlyAbsences)
                val summedExecutedPercent = getSummedExecutedPercent(contingentHours, executedEmployeeHours)
                val executedPercent = getExecutedPercent(contingentHours, executedEmployeeHours)
                val missingHours = getMissingHours(contingentHours, executedEmployeeHours)
                val absenceDays = getAbsenceDaysByYearAndEmployee(
                    year,
                    employeeId,
                    yearlyAbsences
                )

                employeeEvaluations.add(
                    EmployeeContingentEvaluationResponse(
                        employeeId = employeeId,
                        lastname = employee.lastname,
                        firstname = employee.firstname,
                        archived = employee.archived,
                        contingentHours = contingentHours,
                        executedHours = executedEmployeeHours,
                        executedPercent = executedPercent,
                        summedExecutedPercent = summedExecutedPercent,
                        missingHours = missingHours,
                        absenceDays = absenceDays
                    )
                )
            }
            // employee got an evaluation
            else {
                val contingentEmployeeEvaluation: EmployeeContingentEvaluationResponse =
                    employeeEvaluations.first { it.employeeId == employeeId }
                employeeEvaluations.remove(contingentEmployeeEvaluation)

                val employeeContingentHours = contingentEmployeeEvaluation.contingentHours
                    .mapIndexed { index, value -> TimeDoubleService.sumTimeDoubles(value, contingentHours[index]) }
                val employeeExecutedPercent = getExecutedPercent(
                    employeeContingentHours, contingentEmployeeEvaluation.executedHours
                )
                val employeeSummedExecutedPercent = getSummedExecutedPercent(
                    employeeContingentHours, contingentEmployeeEvaluation.executedHours
                )
                val employeeMissingHours = getMissingHours(
                    employeeContingentHours, contingentEmployeeEvaluation.executedHours
                )

                employeeEvaluations.add(
                    EmployeeContingentEvaluationResponse(
                        employeeId = employeeId,
                        lastname = employee.lastname,
                        firstname = employee.firstname,
                        archived = employee.archived,
                        contingentHours = employeeContingentHours,
                        executedHours = contingentEmployeeEvaluation.executedHours,
                        executedPercent = employeeExecutedPercent,
                        summedExecutedPercent = employeeSummedExecutedPercent,
                        missingHours = employeeMissingHours,
                        absenceDays = contingentEmployeeEvaluation.absenceDays
                    )
                )
            }
        }

        return employeeEvaluations.sortedBy { it.lastname }
    }

    private fun getAbsenceDaysByYearAndEmployee(
        year: Int,
        employeeId: Long,
        yearlyAbsences: List<Absence>
    ): List<Int> {
        val absenceDatesForEmployee = yearlyAbsences
            .filter { it.employeeId == employeeId }
            .map { it.absenceDate }
        val monthlyAbsenceDays = List(13) { 0 }.toMutableList()

        for (month in 1..12) {
            val absenceDaysInMonth = absenceDatesForEmployee
                .filter { it.year == year && it.monthValue == month }
                .distinct()
                .count()

            monthlyAbsenceDays[month] = absenceDaysInMonth
            monthlyAbsenceDays[0] += absenceDaysInMonth
        }

        return monthlyAbsenceDays
    }

    @InternalEntityApi
    fun getExecutedHoursByYearAndEmployee(
        year: Int,
        employeeId: Long,
        services: List<ContingentServiceEntryDto>,
        yearlyAbsences: List<Absence>
    ): List<Double> {
        val employeeServices = services.filter { it.employeeId == employeeId }
        val monthlyHours = List(13) { 0 }.toMutableList()

        for (month in 1..12) {
            for (service in employeeServices) {
                if (isAbsent(employeeId, service.start, yearlyAbsences)) {
                    continue
                }

                if ((service.start.year == year) && (service.start.monthValue == month)) {
                    monthlyHours[month] += service.minutes
                    monthlyHours[0] += service.minutes
                }
            }
        }

        return monthlyHours.map { TimeDoubleService.convertMinutesToTimeDouble(it) }
    }

    fun getMissingHours(contingentHours: List<Double>, executedHours: List<Double>): List<Double> {
        return contingentHours
            .mapIndexed { index, hours ->
                if (hours <= 0) 0.0 else TimeDoubleService.diffTimeDoubles(
                    hours,
                    executedHours[index]
                )
            }
            .map { TimeDoubleService.roundDoubleToTwoDigits(it) }
            .toList()
    }

    fun getExecutedPercent(contingentHours: List<Double>, executedHours: List<Double>): List<Double> {
        return contingentHours
            .mapIndexed { index, hours -> calculatePercent(executedHours[index], hours) }
            .map { TimeDoubleService.roundDoubleToTwoDigits(it) }
            .toList()
    }

    private fun calculatePercent(timeDouble: Double, timeDoubleOf: Double): Double {
        if (timeDoubleOf <= 0) {
            return 0.0
        }

        return TimeDoubleService.convertTimeDoubleToDouble(timeDouble) * 100 /
                TimeDoubleService.convertTimeDoubleToDouble(timeDoubleOf)
    }

    fun getSummedExecutedPercent(contingentHours: List<Double>, executedHours: List<Double>): List<Double> {
        val contingentsHoursWithoutAll = contingentHours.drop(1)
            .map { TimeDoubleService.convertDoubleToTimeDouble(TimeDoubleService.convertTimeDoubleToDouble(it)) }
        val executedHoursWithoutAll = executedHours.drop(1)
        val monthlyPercent = contingentsHoursWithoutAll.indices
            .map { index -> calculateSummedPercent(executedHoursWithoutAll, contingentsHoursWithoutAll, index) }
            .map { TimeDoubleService.roundDoubleToTwoDigits(it) }
        val allPercent =
            TimeDoubleService.roundDoubleToTwoDigits(calculatePercent(executedHours.first(), contingentHours.first()))

        return listOf(allPercent) + monthlyPercent
    }

    private fun calculateSummedPercent(timeDoubles: List<Double>, timeDoublesOf: List<Double>, index: Int): Double {
        val summedTimeDoubles = timeDoubles
            .take(index + 1)
            .reduce { acc, d -> TimeDoubleService.sumTimeDoubles(acc, d) }
        val summedTimeDoublesOf = timeDoublesOf
            .take(index + 1)
            .reduce { acc, d -> TimeDoubleService.sumTimeDoubles(acc, d) }

        if (summedTimeDoublesOf <= 0) {
            return 0.0
        }

        return TimeDoubleService.convertTimeDoubleToDouble(summedTimeDoubles) * 100 /
                TimeDoubleService.convertTimeDoubleToDouble(summedTimeDoublesOf)
    }

    private fun isAbsent(employeeId: Long, date: LocalDateTime, yearlyAbsences: List<Absence>): Boolean {
        return yearlyAbsences.any { it.employeeId == employeeId && it.absenceDate == date.toLocalDate() }
    }
}
