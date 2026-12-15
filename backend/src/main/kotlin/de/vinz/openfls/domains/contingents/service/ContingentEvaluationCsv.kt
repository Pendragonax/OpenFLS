package de.vinz.openfls.domains.contingents.service

import de.vinz.openfls.domains.contingents.dto.ContingentCsvMetric
import de.vinz.openfls.domains.contingents.dto.EmployeeContingentEvaluationResponse
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * CSV der Kontingent-Auswertung eines Bereichs: eine Zeile je Mitarbeiter:in, Spalten Gesamt und Monate.
 * Stunden (Zeit-Double 1,30 = 1 h 30) als h:mm, Prozent mit Komma, Abwesenheit als Anzahl Tage.
 */
object ContingentEvaluationCsv {

    private val columns = listOf("Name", "Gesamt", "Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez")

    fun format(employees: List<EmployeeContingentEvaluationResponse>, metric: ContingentCsvMetric): String {
        val lines = employees.map { e ->
            val name = "${e.lastname}, ${e.firstname}${if (e.archived) " (archiviert)" else ""}"
            val values = when (metric) {
                ContingentCsvMetric.CONTINGENT -> e.contingentHours.map(::hours)
                ContingentCsvMetric.EXECUTED -> e.executedHours.map(::hours)
                ContingentCsvMetric.PERCENT -> e.executedPercent.map(::percent)
                ContingentCsvMetric.SUMMED_PERCENT -> e.summedExecutedPercent.map(::percent)
                ContingentCsvMetric.MISSING -> e.missingHours.map(::hours)
                ContingentCsvMetric.ABSENCE_DAYS -> e.absenceDays.map { it.toString() }
            }
            listOf(name) + values
        }
        return (listOf(columns) + lines).joinToString("\n") { line -> line.joinToString(";") { cell(it) } }
    }

    private fun hours(value: Double): String {
        val whole = abs(value).toInt()
        val minutes = whole * 60 + ((abs(value) - whole) * 100).roundToInt()
        return "${if (value < 0) "-" else ""}${minutes / 60}:${(minutes % 60).toString().padStart(2, '0')}"
    }

    private fun percent(value: Double): String = "%.1f".format(java.util.Locale.GERMANY, value)

    private fun cell(text: String): String =
        if (text.any { it == '"' || it == ';' || it == '\n' || it == '\r' }) "\"${text.replace("\"", "\"\"")}\"" else text
}
