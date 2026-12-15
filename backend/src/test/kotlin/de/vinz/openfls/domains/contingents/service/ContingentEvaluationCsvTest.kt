package de.vinz.openfls.domains.contingents.service

import de.vinz.openfls.domains.contingents.dto.ContingentCsvMetric
import de.vinz.openfls.domains.contingents.dto.EmployeeContingentEvaluationResponse
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class ContingentEvaluationCsvTest {
    private fun employee(archived: Boolean = false) = EmployeeContingentEvaluationResponse(
        employeeId = 1, lastname = "Muster", firstname = "Anna", archived = archived,
        contingentHours = listOf(10.3) + List(12) { 0.3 },
        executedHours = listOf(-1.3) + List(12) { 0.0 },
        executedPercent = listOf(87.55) + List(12) { 100.0 },
        summedExecutedPercent = List(13) { 50.0 },
        missingHours = List(13) { 0.0 },
        absenceDays = listOf(4) + List(12) { 0 }
    )

    @Test
    fun format_hoursAsHoursAndMinutesWithNegativeSign() {
        val lines = ContingentEvaluationCsv.format(listOf(employee()), ContingentCsvMetric.EXECUTED).lines()
        assertThat(lines[0]).isEqualTo("Name;Gesamt;Jan;Feb;Mär;Apr;Mai;Jun;Jul;Aug;Sep;Okt;Nov;Dez")
        assertThat(lines[1]).startsWith("Muster, Anna;-1:30;0:00")
        assertThat(ContingentEvaluationCsv.format(listOf(employee()), ContingentCsvMetric.CONTINGENT).lines()[1]).contains(";10:30;0:30")
    }

    @Test
    fun format_percentWithCommaAndAbsenceDaysAsCount_archivedMarked() {
        assertThat(ContingentEvaluationCsv.format(listOf(employee()), ContingentCsvMetric.PERCENT).lines()[1]).contains(";87,6;100,0")
        val absence = ContingentEvaluationCsv.format(listOf(employee(archived = true)), ContingentCsvMetric.ABSENCE_DAYS).lines()[1]
        assertThat(absence).startsWith("Muster, Anna (archiviert);4;0;0")
    }
}
