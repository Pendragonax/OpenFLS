package de.vinz.openfls.domains.contingents.service

import de.vinz.openfls.domains.absence.service.AbsenceService
import de.vinz.openfls.domains.contingents.dto.EmployeeContingentEvaluationResult
import de.vinz.openfls.domains.contingents.entity.Contingent
import de.vinz.openfls.domains.employees.entity.Employee
import de.vinz.openfls.domains.services.dto.ContingentEvaluationServiceDto
import de.vinz.openfls.domains.services.service.ServiceService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.whenever
import java.time.LocalDate
import java.time.LocalDateTime

/** Auswertung einer einzelnen Person: nur ihre Werte, Soll bis heute nur im laufenden Jahr. */
class ContingentEmployeeEvaluationTest {

    private val contingentService: ContingentService = mock()
    private val serviceService: ServiceService = mock()
    private val absenceService: AbsenceService = mock()
    private val service = ContingentEvaluationService(contingentService, ContingentCalculationService(), serviceService, absenceService)

    private val max = Employee(id = 10, firstname = "Max", lastname = "Muster")
    private val erika = Employee(id = 11, firstname = "Erika", lastname = "Beispiel")

    private fun contingent(id: Long, employee: Employee) =
        Contingent(id = id, start = LocalDate.of(2026, 1, 1), end = null, weeklyMinutes = 1200, employee = employee)

    private fun serviceEntry(employeeId: Long, minutes: Int) = ContingentEvaluationServiceDto(
        id = 1,
        employeeId = employeeId,
        start = LocalDateTime.of(2026, 11, 3, 10, 0),
        minutes = minutes
    )

    @Test
    fun getEmployeeEvaluation_returnsOnlyTheRequestedEmployeeWithExpectedMinutes() {
        whenever(contingentService.getAllEntitiesByInstitutionAndYear(5L, 2026)).thenReturn(listOf(contingent(1, max), contingent(2, erika)))
        whenever(serviceService.getContingentEvaluationServicesByInstitutionIdAndYear(5L, 2026))
            .thenReturn(listOf(serviceEntry(10, 90), serviceEntry(11, 600)))
        whenever(absenceService.getAllEntitiesByYear(2026)).thenReturn(emptyList())

        val result = service.getEmployeeEvaluationByInstitutionIdAndEmployeeIdAndYear(5L, 10L, 2026, today = LocalDate.of(2026, 11, 4))

        val response = (result as EmployeeContingentEvaluationResult.Success).response
        assertThat(response.evaluation.employeeId).isEqualTo(10)
        assertThat(response.evaluation.executedHours[11]).isEqualTo(1.30)
        assertThat(response.month).isEqualTo(11)
        // 20 Wochenstunden = 240 Minuten je Arbeitstag; 02.–04.11.2026 sind 3 Arbeitstage.
        assertThat(response.expectedMinutesMonth).isEqualTo(3 * 240)
        assertThat(response.expectedMinutesYear).isGreaterThan(response.expectedMinutesMonth)
    }

    @Test
    fun getEmployeeEvaluation_pastYearHasNoExpectedMinutes() {
        whenever(contingentService.getAllEntitiesByInstitutionAndYear(5L, 2025)).thenReturn(listOf(contingent(1, max)))
        whenever(serviceService.getContingentEvaluationServicesByInstitutionIdAndYear(5L, 2025)).thenReturn(emptyList())
        whenever(absenceService.getAllEntitiesByYear(2025)).thenReturn(emptyList())

        val result = service.getEmployeeEvaluationByInstitutionIdAndEmployeeIdAndYear(5L, 10L, 2025, today = LocalDate.of(2026, 11, 4))

        val response = (result as EmployeeContingentEvaluationResult.Success).response
        assertThat(response.expectedMinutesMonth).isNull()
        assertThat(response.expectedMinutesYear).isNull()
    }

    @Test
    fun getEmployeeEvaluation_withoutContingentOfThePerson_isNotFound() {
        whenever(contingentService.getAllEntitiesByInstitutionAndYear(5L, 2026)).thenReturn(listOf(contingent(2, erika)))

        val result = service.getEmployeeEvaluationByInstitutionIdAndEmployeeIdAndYear(5L, 10L, 2026, today = LocalDate.of(2026, 11, 4))

        assertThat(result).isEqualTo(EmployeeContingentEvaluationResult.NotFound)
    }

    @Test
    fun getEmployeeEvaluation_archivedEmployeeOnlyWhenIncluded() {
        max.archived = true
        whenever(contingentService.getAllEntitiesByInstitutionAndYear(5L, 2026)).thenReturn(listOf(contingent(1, max)))
        whenever(serviceService.getContingentEvaluationServicesByInstitutionIdAndYear(any(), any())).thenReturn(emptyList())
        whenever(absenceService.getAllEntitiesByYear(2026)).thenReturn(emptyList())

        val hidden = service.getEmployeeEvaluationByInstitutionIdAndEmployeeIdAndYear(5L, 10L, 2026, today = LocalDate.of(2026, 11, 4))
        val shown = service.getEmployeeEvaluationByInstitutionIdAndEmployeeIdAndYear(5L, 10L, 2026, includeArchivedEmployees = true, today = LocalDate.of(2026, 11, 4))

        assertThat(hidden).isEqualTo(EmployeeContingentEvaluationResult.NotFound)
        assertThat(shown).isInstanceOf(EmployeeContingentEvaluationResult.Success::class.java)
    }
}
