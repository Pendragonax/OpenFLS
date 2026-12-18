package de.vinz.openfls.domains.goalTimeEvaluations.service

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvMetric
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvView
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodGranularity
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodRowDto
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodsResponse
import java.time.temporal.IsoFields
import kotlin.math.abs

/**
 * CSV der Stundentabelle je Zeitraum (Woche, Monat, Quartal): je Kennzahl (bei „Alle“ drei Blöcke) Hilfeplan und Ziele
 * als Zeilen, Zeiträume als Spalten, Summenspalte nur pro Zeitraum. Dauer als h:mm, negative Werte mit Minus, 0 als
 * leere Zelle. Ziele ohne eigene Stunden erscheinen nur unter „Geleistet“.
 */
object GoalTimePeriodsCsv {

    private val months = listOf("Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez")

    private enum class Block(val title: String) { EXECUTED("Geleistet"), APPROVED("Genehmigt"), LEFT("Übrig") }

    private fun values(row: GoalTimePeriodRowDto, block: Block, summed: Boolean) = when (block) {
        Block.EXECUTED -> if (summed) row.summedExecutedMinutes else row.executedMinutes
        Block.APPROVED -> if (summed) row.summedApprovedMinutes else row.approvedMinutes
        Block.LEFT -> if (summed) row.summedLeftMinutes else row.leftMinutes
    }

    fun format(response: GoalTimePeriodsResponse, view: GoalTimeEvaluationCsvView, metric: GoalTimeEvaluationCsvMetric): String {
        val summed = view == GoalTimeEvaluationCsvView.SUMMED
        val corridor = response.hourMode == AssistancePlanHourMode.CORRIDOR
        val blocks = when (metric) {
            GoalTimeEvaluationCsvMetric.EXECUTED -> listOf(Block.EXECUTED)
            GoalTimeEvaluationCsvMetric.APPROVED -> listOf(Block.APPROVED)
            GoalTimeEvaluationCsvMetric.LEFT -> listOf(Block.LEFT)
            GoalTimeEvaluationCsvMetric.ALL -> Block.entries
        }

        val header = listOf("Kennzahl", "Name") + response.periods.map { label(response.granularity, it.from) } +
                if (summed) emptyList() else listOf("Summe")
        val lines = blocks.flatMap { block ->
            // Korridor: Geleistet ist in allen drei Zeilen gleich, daher nur eine Zeile „Hilfeplan“.
            val planRows = if (corridor && block == Block.EXECUTED) response.plan.take(1).map { it to "Hilfeplan" }
            else response.plan.map { it to it.title }
            val goalRows = (if (block == Block.EXECUTED) response.goals else response.goals.filter { it.approvedMinutes.any { m -> m != 0 } })
                    .map { it to "Ziel: ${it.title}" }
            (planRows + goalRows).map { (row, name) ->
                val v = values(row, block, summed)
                listOf(block.title, name) + v.map(::value) + if (summed) emptyList() else listOf(value(v.sum()))
            }
        }
        return (listOf(header) + lines).joinToString("\n") { line -> line.joinToString(";") { cell(it) } }
    }

    private fun label(granularity: GoalTimePeriodGranularity, from: java.time.LocalDate): String = when (granularity) {
        GoalTimePeriodGranularity.MONTH -> months[from.monthValue - 1]
        GoalTimePeriodGranularity.QUARTER -> "Q${from.get(IsoFields.QUARTER_OF_YEAR)}"
        GoalTimePeriodGranularity.WEEK -> "KW ${from.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR)}"
    }

    private fun value(minutes: Int): String =
        if (minutes == 0) "" else "${if (minutes < 0) "-" else ""}${abs(minutes) / 60}:${(abs(minutes) % 60).toString().padStart(2, '0')}"

    private fun cell(text: String): String =
        if (text.any { it == '"' || it == ';' || it == '\n' || it == '\r' }) "\"${text.replace("\"", "\"\"")}\"" else text
}
