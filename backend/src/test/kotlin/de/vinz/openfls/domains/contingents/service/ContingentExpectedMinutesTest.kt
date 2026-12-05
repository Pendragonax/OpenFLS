package de.vinz.openfls.domains.contingents.service

import de.vinz.openfls.domains.absence.entity.Absence
import de.vinz.openfls.domains.absence.service.AbsenceService
import de.vinz.openfls.domains.contingents.entity.Contingent
import de.vinz.openfls.domains.employees.entity.Employee
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.whenever
import java.time.LocalDate

/** Soll bis zum Stichtag: mit echter Arbeitstagsberechnung (Hessen), 20 Wochenstunden = 4 Stunden (240 Minuten) je Arbeitstag. */
class ContingentExpectedMinutesTest {

    private val contingentService: ContingentService = mock()
    private val absenceService: AbsenceService = mock()
    private val service = ContingentEvaluationService(contingentService, ContingentCalculationService(), mock(), absenceService)

    private val employee = Employee(id = 10, firstname = "Max", lastname = "Muster")

    private fun contingent(start: LocalDate, end: LocalDate? = null, weeklyHours: Double = 20.0) =
        Contingent(id = 1, start = start, end = end, weeklyMinutes = (weeklyHours * 60).toInt(), employee = employee)

    @Test
    fun getExpectedMinutesUntil_countsOnlyWorkdaysFromMonthStartThroughTheCutoffDay() {
        // Mo 02.11.2026 bis Mi 04.11.2026: 3 Arbeitstage; 01.11. ist Sonntag und zählt nicht.
        whenever(contingentService.getAllEntitiesByInstitutionAndYear(5L, 2026)).thenReturn(listOf(contingent(LocalDate.of(2026, 1, 1))))
        whenever(absenceService.getAllEntitiesByYear(2026)).thenReturn(emptyList())

        val result = service.getExpectedMinutesUntil(5L, LocalDate.of(2026, 11, 4)).single()

        assertThat(result.employeeId).isEqualTo(10)
        assertThat(result.monthMinutes).isEqualTo(3 * 240)
    }

    @Test
    fun getExpectedMinutesUntil_subtractsAbsenceDaysWithinTheRangeOnly() {
        whenever(contingentService.getAllEntitiesByInstitutionAndYear(5L, 2026)).thenReturn(listOf(contingent(LocalDate.of(2026, 1, 1))))
        whenever(absenceService.getAllEntitiesByYear(2026)).thenReturn(
            listOf(
                Absence(absenceDate = LocalDate.of(2026, 11, 3), employeeId = 10),
                Absence(absenceDate = LocalDate.of(2026, 11, 20), employeeId = 10),
                Absence(absenceDate = LocalDate.of(2026, 11, 4), employeeId = 99)
            )
        )

        val result = service.getExpectedMinutesUntil(5L, LocalDate.of(2026, 11, 4)).single()

        assertThat(result.monthMinutes).isEqualTo(2 * 240)
    }

    @Test
    fun getExpectedMinutesUntil_yearStartsAtJanuaryFirstOrAtTheContingentStart() {
        // Kontingent ab 02.11.2026: Jahr und Monat sind gleich.
        whenever(contingentService.getAllEntitiesByInstitutionAndYear(5L, 2026)).thenReturn(listOf(contingent(LocalDate.of(2026, 11, 2))))
        whenever(absenceService.getAllEntitiesByYear(2026)).thenReturn(emptyList())

        val result = service.getExpectedMinutesUntil(5L, LocalDate.of(2026, 11, 4)).single()

        assertThat(result.yearMinutes).isEqualTo(result.monthMinutes)
        assertThat(result.yearMinutes).isEqualTo(3 * 240)
    }

    @Test
    fun getExpectedMinutesUntil_ignoresArchivedEmployees() {
        employee.archived = true
        whenever(contingentService.getAllEntitiesByInstitutionAndYear(5L, 2026)).thenReturn(listOf(contingent(LocalDate.of(2026, 1, 1))))
        whenever(absenceService.getAllEntitiesByYear(any())).thenReturn(emptyList())

        assertThat(service.getExpectedMinutesUntil(5L, LocalDate.of(2026, 11, 4))).isEmpty()
    }
}
